"use client"

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export function FirstLoginPasswordPrompt() {
  const { status } = useSession()
  const [open, setOpen] = useState(false)
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (status !== "authenticated") return
    let active = true
    fetch("/api/account/password-prompt", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { mustChangePassword?: boolean }) => {
        if (active && data?.mustChangePassword) {
          setOpen(true)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [status])

  const handleSkip = async () => {
    setSubmitting(true)
    setError("")
    try {
      await fetch("/api/account/password-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "skip" }),
      })
      setOpen(false)
    } catch {
      setOpen(false)
    } finally {
      setSubmitting(false)
    }
  }

  const handleChangePassword = async () => {
    setError("")
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters long.")
      return
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/account/password-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change",
          newPassword,
          confirmPassword,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setError(data.error || "Failed to update password.")
        return
      }
      setOpen(false)
    } catch {
      setError("Failed to update password.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !submitting) {
          void handleSkip()
        }
      }}
    >
      <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change Your Default Password</DialogTitle>
          <DialogDescription>
            You logged in with a system-generated default password. We recommend setting your own password now, or you can skip for now.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-1">
          {error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </div>
          ) : null}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              New Password <span className="text-destructive">*</span>
            </label>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              disabled={submitting}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Confirm Password <span className="text-destructive">*</span>
            </label>
            <Input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              disabled={submitting}
            />
          </div>
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button type="button" variant="outline" onClick={handleSkip} disabled={submitting}>
            Skip for Now
          </Button>
          <Button type="button" onClick={handleChangePassword} disabled={submitting}>
            {submitting ? <><Spinner className="mr-2" />Saving...</> : "Update Password"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
