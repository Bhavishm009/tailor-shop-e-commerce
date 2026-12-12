"use client"
import { ChangeEvent, useId, useState } from "react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { isValidImageFile, isValidVideoFile, uploadFile } from "@/lib/file-upload"
import { FeedbackToasts } from "@/components/feedback-toasts"
import {
  autoProcessStudioImage,
  STUDIO_BG_PRESETS,
  STUDIO_BG_STORAGE_KEY,
  STUDIO_OVERLAY_STORAGE_KEY,
} from "@/components/studio-image-cropper"

type MediaItem = {
  kind: "image" | "video"
  url: string
}

type Props = {
  value: MediaItem[]
  onChange: (next: MediaItem[]) => void
  folder?: string
}

export function MediaUploader({ value, onChange, folder = "/tailorhub/products" }: Props) {
  const fileInputId = useId()
  const studioInputId = useId()
  const overlayInputId = useId()
  const [studioBg, setStudioBg] = useState<string>(() => {
    if (typeof window === "undefined") return "#F5F3EF"
    return window.localStorage.getItem(STUDIO_BG_STORAGE_KEY) || "#F5F3EF"
  })
  const [overlayDataUrl, setOverlayDataUrl] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return window.localStorage.getItem(STUDIO_OVERLAY_STORAGE_KEY) || ""
  })
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [currentFileName, setCurrentFileName] = useState("")
  const [completedCount, setCompletedCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [error, setError] = useState("")
  const [pendingPreviews, setPendingPreviews] = useState<MediaItem[]>([])

  const onSelectFiles = async (event: ChangeEvent<HTMLInputElement>, autoStudio = false) => {
    const input = event.target
    const files = input.files
    if (!files || files.length === 0) {
      setError("No files selected.")
      return
    }
    // Copy file list before clearing input — clearing empties the live FileList in some browsers
    const fileList = Array.from(files)
    input.value = ""
    setError("")
    setUploading(true)
    setProgress(0)
    setCompletedCount(0)
    setTotalCount(fileList.length)
    setCurrentFileName("")
    // Yield so React paints "Uploading..." before we block on the network
    await new Promise((r) => setTimeout(r, 0))
    const localPreviews: MediaItem[] = fileList
      .map((file) => {
        const isImage = isValidImageFile(file)
        const isVideo = isValidVideoFile(file)
        if (!isImage && !isVideo) return null
        return {
          kind: isVideo ? "video" as const : "image" as const,
          url: URL.createObjectURL(file),
        }
      })
      .filter((item): item is MediaItem => item !== null)
    setPendingPreviews(localPreviews)

    try {
      const results: MediaItem[] = []
      const fileErrors: string[] = []
      for (let i = 0; i < fileList.length; i += 1) {
        const file = fileList[i]
        setCurrentFileName(file.name)
        const isImage = isValidImageFile(file)
        const isVideo = isValidVideoFile(file)
        if (!isImage && !isVideo) {
          fileErrors.push(`${file.name}: unsupported type or size`)
          setCompletedCount((prev) => prev + 1)
          continue
        }
        try {
          const fileToUpload =
            autoStudio && isImage
              ? await autoProcessStudioImage(file, {
                  aspectKey: "3:4",
                  bgColor: studioBg,
                  overlayDataUrl,
                })
              : file
          const uploaded = await uploadFile(fileToUpload, folder, (percent) => {
            const base = Math.floor((i / fileList.length) * 100)
            const normalized = Math.min(100, Math.floor(base + percent / fileList.length))
            setProgress(normalized)
          })
          results.push({
            kind: isVideo ? "video" : "image",
            url: uploaded.url,
          })
          setCompletedCount((prev) => prev + 1)
        } catch (fileError) {
          const message = fileError instanceof Error ? fileError.message : "Upload failed."
          fileErrors.push(`${file.name}: ${message}`)
          setCompletedCount((prev) => prev + 1)
        }
      }

      const deduped = Array.from(new Map([...value, ...results].map((item) => [`${item.kind}-${item.url}`, item])).values())
      onChange(deduped)
      if (fileErrors.length > 0) {
        setError(fileErrors.join(" | "))
      }
      if (results.length === 0 && fileErrors.length > 0) {
        setError(fileErrors.length === fileList.length ? "No valid files. Use JPG, PNG, WebP or GIF under 10MB, or MP4/WebM video under 100MB." : fileErrors.join(" | "))
      }
      setProgress(100)
    } catch (uploadError) {
      const message = uploadError instanceof Error ? uploadError.message : "Failed to upload media."
      setError(message)
    } finally {
      setUploading(false)
      setCurrentFileName("")
      setPendingPreviews((prev) => {
        for (const item of prev) {
          URL.revokeObjectURL(item.url)
        }
        return []
      })
    }
  }

  const handleStudioBgChange = (color: string) => {
    setStudioBg(color)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STUDIO_BG_STORAGE_KEY, color)
    }
  }

  const handleOverlaySelect = (event: ChangeEvent<HTMLInputElement>) => {
    const png = event.target.files?.[0]
    event.target.value = ""
    if (!png) return
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : ""
      if (result) {
        setOverlayDataUrl(result)
        if (typeof window !== "undefined") {
          window.localStorage.setItem(STUDIO_OVERLAY_STORAGE_KEY, result)
        }
      }
    }
    reader.readAsDataURL(png)
  }

  const clearOverlay = () => {
    setOverlayDataUrl("")
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STUDIO_OVERLAY_STORAGE_KEY)
    }
  }

  const remove = (item: MediaItem) => {
    onChange(value.filter((entry) => entry.url !== item.url || entry.kind !== item.kind))
  }

  return (
    <div className="space-y-3">
      <FeedbackToasts error={error} />
      <input
        id={fileInputId}
        type="file"
        className="sr-only"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
        onChange={(e) => void onSelectFiles(e, false)}
        disabled={uploading}
        tabIndex={-1}
      />
      <input
        id={studioInputId}
        type="file"
        className="sr-only"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => void onSelectFiles(e, true)}
        disabled={uploading}
        tabIndex={-1}
      />
      <input
        id={overlayInputId}
        type="file"
        className="sr-only"
        accept="image/png"
        onChange={handleOverlaySelect}
        tabIndex={-1}
      />

      <div className="rounded-lg border border-border/70 bg-muted/25 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Auto Studio Preset: 3:4 Portrait (900×1200) • Uniform Background</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {STUDIO_BG_PRESETS.map((bg) => (
              <button
                key={bg.color}
                type="button"
                onClick={() => handleStudioBgChange(bg.color)}
                className={cn(
                  "cursor-pointer inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs",
                  studioBg === bg.color ? "border-primary ring-1 ring-primary font-medium" : "border-border",
                )}
              >
                <span className="h-2.5 w-2.5 rounded-full border border-border" style={{ backgroundColor: bg.color }} />
                {bg.label}
              </button>
            ))}
            <label
              htmlFor={overlayInputId}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-6 cursor-pointer px-2 text-xs")}
            >
              {overlayDataUrl ? "Change PNG Logo" : "+ PNG Logo"}
            </label>
            {overlayDataUrl ? (
              <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs" onClick={clearOverlay}>
                Remove PNG
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={studioInputId}
            className={cn(
              buttonVariants({ variant: "default" }),
              "cursor-pointer",
              uploading && "pointer-events-none opacity-50"
            )}
          >
            {uploading ? "Processing & Uploading..." : "Auto Studio Multi-Upload (Images)"}
          </label>
          <label
            htmlFor={fileInputId}
            className={cn(
              buttonVariants({ variant: "outline" }),
              "cursor-pointer",
              uploading && "pointer-events-none opacity-50"
            )}
          >
            {uploading ? "Uploading..." : "Raw Upload (Images / Videos)"}
          </label>
        </div>
      </div>
      {uploading ? (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">
            Uploading {completedCount}/{totalCount} files{currentFileName ? ` - ${currentFileName}` : ""} ({progress}%)
          </p>
          <Progress value={progress} />
        </div>
      ) : null}
      {error ? <p className="text-xs text-red-600">{error}</p> : null}
      {pendingPreviews.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Preview while uploading</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingPreviews.map((item, index) => (
              <div key={`${item.kind}-${item.url}-${index}`} className="border rounded-md p-2 space-y-2 opacity-80">
                {item.kind === "image" ? (
                  <div className="overflow-hidden rounded bg-muted/30">
                    <img src={item.url} alt="Pending upload" className="aspect-video w-full object-contain" />
                  </div>
                ) : (
                  <video src={item.url} controls className="aspect-video w-full rounded object-contain bg-black" />
                )}
                <p className="text-xs text-muted-foreground uppercase">{item.kind} - uploading...</p>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {value.length > 0 ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {value.map((item) => (
            <div key={`${item.kind}-${item.url}`} className="border rounded-md p-2 space-y-2">
              {item.kind === "image" ? (
                <div className="overflow-hidden rounded bg-muted/30">
                  <img src={item.url} alt="Media" className="aspect-video w-full object-contain" />
                </div>
              ) : (
                <video src={item.url} controls className="aspect-video w-full rounded object-contain bg-black" />
              )}
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground uppercase">{item.kind}</p>
                <Button type="button" variant="destructive" size="sm" onClick={() => remove(item)}>
                  Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
