"use client"

import { ChangeEvent, DragEvent, useId, useState } from "react"
import { Crop, Film, ImagePlus, SlidersHorizontal, Sparkles, Star, Trash2, Upload } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { isValidImageFile, isValidVideoFile, uploadFile } from "@/lib/file-upload"
import { FeedbackToasts } from "@/components/feedback-toasts"
import {
  autoProcessStudioImage,
  DEFAULT_STUDIO_BG,
  STUDIO_BG_PRESETS,
  STUDIO_BG_STORAGE_KEY,
  STUDIO_FIT_STORAGE_KEY,
  STUDIO_OVERLAY_STORAGE_KEY,
  type StudioFitMode,
  StudioImageCropper,
} from "@/components/studio-image-cropper"

type MediaItem = {
  kind: "image" | "video"
  url: string
}

type Props = {
  value: MediaItem[]
  onChange: (next: MediaItem[]) => void
  folder?: string
  compact?: boolean
}

export function MediaUploader({ value, onChange, folder = "/tailorhub/products", compact = false }: Props) {
  const rawInputId = useId()
  const studioInputId = useId()
  const cropInputId = useId()
  const overlayInputId = useId()

  const [studioBg, setStudioBg] = useState<string>(() => {
    if (typeof window === "undefined") return DEFAULT_STUDIO_BG
    return window.localStorage.getItem(STUDIO_BG_STORAGE_KEY) || DEFAULT_STUDIO_BG
  })
  const [fitMode, setFitMode] = useState<StudioFitMode>(() => {
    if (typeof window === "undefined") return "auto-studio"
    return (window.localStorage.getItem(STUDIO_FIT_STORAGE_KEY) as StudioFitMode | null) || "auto-studio"
  })
  const [overlayDataUrl, setOverlayDataUrl] = useState<string>(() => {
    if (typeof window === "undefined") return ""
    return window.localStorage.getItem(STUDIO_OVERLAY_STORAGE_KEY) || ""
  })
  const [showStudioOpts, setShowStudioOpts] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [cropTargetFile, setCropTargetFile] = useState<File | null>(null)
  const [cropReplaceUrl, setCropReplaceUrl] = useState<string | null>(null)

  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [currentFileName, setCurrentFileName] = useState("")
  const [completedCount, setCompletedCount] = useState(0)
  const [totalCount, setTotalCount] = useState(0)
  const [error, setError] = useState("")
  const [pendingPreviews, setPendingPreviews] = useState<MediaItem[]>([])

  const uploadBatch = async (fileList: File[], autoStudio: boolean, replaceUrl?: string | null) => {
    if (fileList.length === 0) return
    setError("")
    setUploading(true)
    setProgress(0)
    setCompletedCount(0)
    setTotalCount(fileList.length)
    setCurrentFileName("")
    await new Promise((r) => setTimeout(r, 0))

    const localPreviews: MediaItem[] = fileList
      .map((file) => {
        const isImage = isValidImageFile(file)
        const isVideo = isValidVideoFile(file)
        if (!isImage && !isVideo) return null
        return {
          kind: isVideo ? ("video" as const) : ("image" as const),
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
                  fitMode,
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

      if (replaceUrl && results[0]) {
        const updated = value.map((item) => (item.url === replaceUrl && item.kind === "image" ? results[0] : item))
        onChange(Array.from(new Map(updated.map((item) => [`${item.kind}-${item.url}`, item])).values()))
      } else {
        const deduped = Array.from(new Map([...value, ...results].map((item) => [`${item.kind}-${item.url}`, item])).values())
        onChange(deduped)
      }

      if (fileErrors.length > 0) {
        setError(
          results.length === 0 && fileErrors.length === fileList.length
            ? "Use JPG, PNG, WebP, or GIF under 10MB, or MP4/WebM under 100MB."
            : fileErrors.join(" | "),
        )
      }
      setProgress(100)
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Failed to upload media.")
    } finally {
      setUploading(false)
      setCurrentFileName("")
      setPendingPreviews((prev) => {
        for (const item of prev) URL.revokeObjectURL(item.url)
        return []
      })
    }
  }

  const onSelectFiles = (event: ChangeEvent<HTMLInputElement>, autoStudio: boolean) => {
    const files = event.target.files
    if (!files || files.length === 0) return
    const list = Array.from(files)
    event.target.value = ""
    void uploadBatch(list, autoStudio)
  }

  const onSelectSingleCrop = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    if (!isValidImageFile(file)) {
      setError("Please select a valid JPG, PNG, or WebP image under 10MB.")
      return
    }
    setError("")
    setCropReplaceUrl(null)
    setCropTargetFile(file)
  }

  const openCropForExisting = async (item: MediaItem) => {
    if (item.kind !== "image") return
    try {
      setError("")
      const res = await fetch(item.url)
      if (!res.ok) throw new Error("Unable to load existing image for cropping.")
      const blob = await res.blob()
      const file = new File([blob], "product-image.webp", { type: blob.type || "image/png" })
      setCropReplaceUrl(item.url)
      setCropTargetFile(file)
    } catch {
      setError("Remote image cannot be edited directly; upload a new file with Crop & Frame.")
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    if (uploading) return
    const dropped = Array.from(e.dataTransfer.files || [])
    if (dropped.length > 0) {
      void uploadBatch(dropped, true)
    }
  }

  const handleStudioBgChange = (color: string) => {
    setStudioBg(color)
    if (typeof window !== "undefined") window.localStorage.setItem(STUDIO_BG_STORAGE_KEY, color)
  }

  const handleFitModeChange = (nextMode: StudioFitMode) => {
    setFitMode(nextMode)
    if (typeof window !== "undefined") window.localStorage.setItem(STUDIO_FIT_STORAGE_KEY, nextMode)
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
        if (typeof window !== "undefined") window.localStorage.setItem(STUDIO_OVERLAY_STORAGE_KEY, result)
      }
    }
    reader.readAsDataURL(png)
  }

  const clearOverlay = () => {
    setOverlayDataUrl("")
    if (typeof window !== "undefined") window.localStorage.removeItem(STUDIO_OVERLAY_STORAGE_KEY)
  }

  const remove = (item: MediaItem) => {
    onChange(value.filter((entry) => entry.url !== item.url || entry.kind !== item.kind))
  }

  const setAsCover = (item: MediaItem) => {
    if (item.kind !== "image") return
    const rest = value.filter((entry) => entry.url !== item.url || entry.kind !== item.kind)
    onChange([item, ...rest])
  }

  const activePresetLabel = STUDIO_BG_PRESETS.find((p) => p.color === studioBg)?.label || "Custom"
  const firstImageUrl = value.find((entry) => entry.kind === "image")?.url

  return (
    <div className="space-y-2.5">
      <FeedbackToasts error={error} />

      <input
        id={studioInputId}
        type="file"
        className="sr-only"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => onSelectFiles(e, true)}
        disabled={uploading}
        tabIndex={-1}
      />
      <input
        id={cropInputId}
        type="file"
        className="sr-only"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={onSelectSingleCrop}
        disabled={uploading}
        tabIndex={-1}
      />
      <input
        id={rawInputId}
        type="file"
        className="sr-only"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
        onChange={(e) => onSelectFiles(e, false)}
        disabled={uploading}
        tabIndex={-1}
      />
      <input id={overlayInputId} type="file" className="sr-only" accept="image/png" onChange={handleOverlaySelect} tabIndex={-1} />

      {/* Compact Drag & Drop Studio Toolbar */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "rounded-xl border border-dashed transition-colors",
          compact ? "px-3 py-2" : "px-3.5 py-2.5",
          isDragging ? "border-primary bg-primary/5" : "border-border/80 bg-muted/20",
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background text-accent">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-foreground">
                {isDragging ? "Drop files to apply 3:4 Studio framing" : "Drop photos here or upload as 3:4 studio portraits"}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full border border-border" style={{ backgroundColor: studioBg }} />
                  {activePresetLabel}
                </span>
                <span>•</span>
                <span>
                  {fitMode === "auto-studio" ? "Auto Studio" : fitMode === "crop-fill" ? "Fill 3:4" : "Fit Studio"}
                </span>
                <span>•</span>
                <span>900×1200</span>
                <button
                  type="button"
                  onClick={() => setShowStudioOpts((prev) => !prev)}
                  className="ml-1 inline-flex cursor-pointer items-center gap-1 font-medium text-foreground/80 underline-offset-2 hover:text-foreground hover:underline"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  {showStudioOpts ? "Hide options" : "Studio backdrop"}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <label
              htmlFor={studioInputId}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "h-8 cursor-pointer gap-1.5 px-3 text-xs",
                uploading && "pointer-events-none opacity-50",
              )}
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Processing..." : "Studio Upload"}
            </label>
            <label
              htmlFor={cropInputId}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-8 cursor-pointer gap-1.5 px-2.5 text-xs",
                uploading && "pointer-events-none opacity-50",
              )}
            >
              <Crop className="h-3.5 w-3.5" />
              Crop
            </label>
            <label
              htmlFor={rawInputId}
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "h-8 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground",
                uploading && "pointer-events-none opacity-50",
              )}
              title="Upload raw image or video without studio framing"
            >
              <Film className="h-3.5 w-3.5" />
              Raw / Video
            </label>
          </div>
        </div>

        {showStudioOpts ? (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {STUDIO_BG_PRESETS.map((bg) => (
                <button
                  key={bg.color}
                  type="button"
                  onClick={() => handleStudioBgChange(bg.color)}
                  className={cn(
                    "cursor-pointer inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]",
                    studioBg === bg.color ? "border-primary bg-primary/10 font-medium" : "border-border bg-background",
                  )}
                >
                  <span className="h-2.5 w-2.5 rounded-full border border-border" style={{ backgroundColor: bg.color }} />
                  {bg.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-md border border-border bg-background p-0.5 text-[11px]">
                {(
                  [
                    { key: "auto-studio", label: "Auto Studio" },
                    { key: "crop-fill", label: "Fill 3:4" },
                    { key: "studio-fit", label: "Fit" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.key}
                    type="button"
                    onClick={() => handleFitModeChange(mode.key)}
                    className={cn(
                      "cursor-pointer rounded px-2 py-0.5 font-medium",
                      fitMode === mode.key ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <label
                htmlFor={overlayInputId}
                className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-6 cursor-pointer gap-1 px-2 text-[11px]")}
              >
                <ImagePlus className="h-3 w-3" />
                {overlayDataUrl ? "Change PNG" : "+ PNG Logo"}
              </label>
              {overlayDataUrl ? (
                <button type="button" onClick={clearOverlay} className="cursor-pointer text-[11px] text-destructive hover:underline">
                  Remove PNG
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {uploading ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="truncate">
              Uploading {completedCount}/{totalCount}
              {currentFileName ? ` • ${currentFileName}` : ""}
            </span>
            <span>{progress}%</span>
          </div>
          <Progress value={progress} className="h-1.5" />
        </div>
      ) : null}

      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      {/* Compact 3:4 Media Thumbnail Grid */}
      {pendingPreviews.length > 0 || value.length > 0 ? (
        <div
          className={cn(
            "grid gap-2.5",
            compact ? "grid-cols-3 sm:grid-cols-5 md:grid-cols-6" : "grid-cols-3 sm:grid-cols-4 md:grid-cols-6",
          )}
        >
          {value.map((item) => {
            const isCover = item.kind === "image" && item.url === firstImageUrl
            return (
              <div
                key={`${item.kind}-${item.url}`}
                className={cn(
                  "group relative aspect-[3/4] overflow-hidden rounded-lg border bg-muted/30",
                  isCover ? "border-primary/70 ring-1 ring-primary/40" : "border-border/80",
                )}
              >
                {item.kind === "image" ? (
                  <img src={item.url} alt="Product studio media" className="h-full w-full object-cover" />
                ) : (
                  <video src={item.url} className="h-full w-full bg-black object-cover" muted />
                )}

                {isCover ? (
                  <span className="absolute left-1.5 top-1.5 rounded bg-primary/95 px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground shadow-xs">
                    Cover
                  </span>
                ) : item.kind === "video" ? (
                  <span className="absolute left-1.5 top-1.5 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-medium text-white">
                    Video
                  </span>
                ) : null}

                <div className="absolute right-1 top-1 flex items-center gap-1 opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
                  {item.kind === "image" && !isCover ? (
                    <button
                      type="button"
                      onClick={() => setAsCover(item)}
                      title="Set as cover image"
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-background/90 text-foreground shadow-xs backdrop-blur-xs hover:bg-background"
                    >
                      <Star className="h-3 w-3" />
                    </button>
                  ) : null}
                  {item.kind === "image" ? (
                    <button
                      type="button"
                      onClick={() => void openCropForExisting(item)}
                      title="Crop & adjust studio frame"
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-background/90 text-foreground shadow-xs backdrop-blur-xs hover:bg-background"
                    >
                      <Crop className="h-3 w-3" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => remove(item)}
                    title="Remove media"
                    className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-destructive/90 text-destructive-foreground shadow-xs hover:bg-destructive"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            )
          })}

          {pendingPreviews.map((item, index) => (
            <div
              key={`pending-${item.kind}-${index}`}
              className="relative aspect-[3/4] overflow-hidden rounded-lg border border-dashed border-primary/50 bg-muted/40 opacity-75"
            >
              {item.kind === "image" ? (
                <img src={item.url} alt="Uploading preview" className="h-full w-full object-cover" />
              ) : (
                <video src={item.url} className="h-full w-full bg-black object-cover" muted />
              )}
              <span className="absolute inset-x-1 bottom-1 rounded bg-background/85 px-1.5 py-0.5 text-center text-[10px] font-medium">
                Uploading...
              </span>
            </div>
          ))}
        </div>
      ) : null}

      <StudioImageCropper
        open={Boolean(cropTargetFile)}
        file={cropTargetFile}
        initialBgColor={studioBg}
        initialFitMode={fitMode}
        onCancel={() => {
          setCropTargetFile(null)
          setCropReplaceUrl(null)
        }}
        onConfirm={(processedFile) => {
          const replaceTarget = cropReplaceUrl
          setCropTargetFile(null)
          setCropReplaceUrl(null)
          void uploadBatch([processedFile], false, replaceTarget)
        }}
      />
    </div>
  )
}
