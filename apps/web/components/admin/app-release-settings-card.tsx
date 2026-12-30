"use client"

import { FormEvent, useEffect, useState } from "react"
import { Smartphone } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Spinner } from "@/components/ui/spinner"

export function AppReleaseSettingsCard({
  canEdit,
  onStatus,
}: {
  canEdit: boolean
  onStatus: (status: { error?: string; success?: string }) => void
}) {
  const [versionName, setVersionName] = useState("1.1.0")
  const [versionCode, setVersionCode] = useState("2")
  const [apkUrl, setApkUrl] = useState("/api/app-release/download")
  const [releaseNotes, setReleaseNotes] = useState("")
  const [isMandatory, setIsMandatory] = useState(false)
  const [notifyUsers, setNotifyUsers] = useState(true)
  const [updatedAt, setUpdatedAt] = useState("")
  const [saving, setSaving] = useState(false)
  const [rebroadcasting, setRebroadcasting] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/app-release?platform=android", { cache: "no-store" })
        if (!res.ok) return
        const data = (await res.json()) as {
          versionName?: string
          versionCode?: number
          apkUrl?: string
          releaseNotes?: string
          isMandatory?: boolean
          updatedAt?: string
        }
        if (data.versionName) setVersionName(data.versionName)
        if (typeof data.versionCode === "number") setVersionCode(String(data.versionCode))
        if (data.apkUrl) setApkUrl(data.apkUrl)
        if (typeof data.releaseNotes === "string") setReleaseNotes(data.releaseNotes)
        if (typeof data.isMandatory === "boolean") setIsMandatory(data.isMandatory)
        if (data.updatedAt) setUpdatedAt(data.updatedAt)
      } catch {
        // ignore initial fetch failures
      }
    })()
  }, [])

  const onRebroadcastNotification = async () => {
    onStatus({ error: "", success: "" })
    setRebroadcasting(true)
    try {
      const res = await fetch("/api/admin/notifications/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `TailorHub Android v${versionName.trim()} Available`,
          message:
            releaseNotes.trim() ||
            `A new Android update v${versionName.trim()} is ready. Open TailorHub to install.`,
          type: "APP_UPDATE",
          link: `/api/app-release/download?v=${Number(versionCode) || 1}`,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; sent?: number }
      if (!res.ok) {
        onStatus({ error: data.error || "Failed to rebroadcast update notification." })
        return
      }
      onStatus({
        success: `Re-sent Android v${versionName} update alert to ${data.sent ?? 0} users.`,
      })
    } catch {
      onStatus({ error: "Failed to rebroadcast update notification." })
    } finally {
      setRebroadcasting(false)
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    onStatus({ error: "", success: "" })
    setSaving(true)
    try {
      const res = await fetch("/api/admin/app-release", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          versionName: versionName.trim(),
          versionCode: Number(versionCode),
          apkUrl: apkUrl.trim() || "/api/app-release/download",
          releaseNotes: releaseNotes.trim(),
          isMandatory,
          notifyUsers,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; notifiedCount?: number }
      if (!res.ok) {
        onStatus({ error: data.error || "Failed to publish Android release." })
        return
      }
      onStatus({
        success: `Published Android v${versionName} (code ${versionCode})${
          data.notifiedCount ? ` and notified ${data.notifiedCount} users.` : "."
        }`,
      })
    } catch {
      onStatus({ error: "Failed to publish Android release." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="h-5 w-5 text-accent" />
          <div>
            <h2 className="font-semibold">Android App Release &amp; Auto-Update</h2>
            <p className="text-xs text-muted-foreground">
              Controls the website download button and in-app auto-update check on Android.
              {updatedAt ? ` • Live Synced: ${new Date(updatedAt).toLocaleString()}` : ""}
            </p>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href="/api/app-release/download">Download APK</a>
        </Button>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="rel-ver-name">Version Name</Label>
            <Input
              id="rel-ver-name"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value)}
              placeholder="1.1.0"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rel-ver-code">Version Code (integer)</Label>
            <Input
              id="rel-ver-code"
              type="number"
              min={1}
              value={versionCode}
              onChange={(e) => setVersionCode(e.target.value)}
              placeholder="2"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rel-apk-url">APK Download URL</Label>
          <Input
            id="rel-apk-url"
            value={apkUrl}
            onChange={(e) => setApkUrl(e.target.value)}
            placeholder="/api/app-release/download"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="rel-notes">Release Notes</Label>
          <Input
            id="rel-notes"
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            placeholder="What is new in this release..."
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Switch checked={isMandatory} onCheckedChange={setIsMandatory} />
            <span className="text-sm">Require immediate update</span>
          </div>
          <div className="flex items-center gap-3">
            <Switch checked={notifyUsers} onCheckedChange={setNotifyUsers} />
            <span className="text-sm">Send update notification to users</span>
          </div>
        </div>

        {canEdit ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={saving || rebroadcasting}>
              {saving ? <><Spinner className="mr-2" />Publishing...</> : "Publish Release Update"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={saving || rebroadcasting}
              onClick={() => void onRebroadcastNotification()}
            >
              {rebroadcasting ? <><Spinner className="mr-2" />Sending...</> : "Re-Send Update Alert"}
            </Button>
          </div>
        ) : null}
      </form>
    </Card>
  )
}
