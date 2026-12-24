"use client"

import type React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Eye, EyeOff, KeyRound, Mail, Scissors, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { validateEmail, validateIndianMobile } from "@/lib/validation"

function isValidIdentifier(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  if (trimmed.includes("@")) return validateEmail(trimmed.toLowerCase())
  return validateIndianMobile(trimmed)
}

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [otp, setOtp] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")
  const [callbackUrl, setCallbackUrl] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const initialEmail = params.get("email")?.trim() || ""
    const cb = params.get("callbackUrl")?.trim() || ""
    if (initialEmail) setEmail(initialEmail)
    if (cb.startsWith("/") && !cb.startsWith("//")) setCallbackUrl(cb)
  }, [])

  const isEmailValid = isValidIdentifier(email)

  const requestResetOtp = async (e?: React.FormEvent) => {
    e?.preventDefault()
    setError("")
    setInfo("")
    if (!isEmailValid) {
      setError("Please enter a valid registered mobile number or email address.")
      return
    }

    setLoading(true)
    try {
      const cleanId = email.trim()
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: "request", identifier: cleanId, email: cleanId }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
      if (!res.ok) {
        setError(data.error || "Failed to send reset OTP.")
        return
      }
      setOtpSent(true)
      setInfo(data.message || "Password reset OTP sent to your email.")
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setInfo("")

    if (!isEmailValid) {
      setError("Please enter a valid email address.")
      return
    }
    if (!/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit OTP sent to your email.")
      return
    }
    if (newPassword.trim().length < 6) {
      setError("New password must be at least 6 characters long.")
      return
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setLoading(true)
    try {
      const cleanId = email.trim()
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          step: "reset",
          identifier: cleanId,
          email: cleanId,
          otp: otp.trim(),
          newPassword,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string }
      if (!res.ok) {
        setError(data.error || "Could not reset password.")
        return
      }

      const nextParams = new URLSearchParams()
      nextParams.set("email", email.trim().toLowerCase())
      nextParams.set("reset", "1")
      if (callbackUrl) nextParams.set("callbackUrl", callbackUrl)
      router.replace(`/login?${nextParams.toString()}`)
    } finally {
      setLoading(false)
    }
  }

  const backToLoginHref = (() => {
    const sp = new URLSearchParams()
    if (email.trim()) sp.set("email", email.trim().toLowerCase())
    if (callbackUrl) sp.set("callbackUrl", callbackUrl)
    const qs = sp.toString()
    return qs ? `/login?${qs}` : "/login"
  })()

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto flex max-w-6xl items-center justify-center px-4 py-12 md:py-16">
        <div className="grid w-full gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          <div className="hidden space-y-6 lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              Account Recovery
            </div>
            <h1 className="font-display text-5xl font-semibold leading-tight tracking-tight">
              Reset Your Password Safely.
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
              Verify your registered email with a 6-digit one-time code and choose a fresh password for your TailorHub account.
            </p>
          </div>

          <Card className="w-full max-w-md justify-self-center border-border/80 p-6 shadow-lg sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Scissors className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-2xl font-semibold">Forgot Password</h2>
                <p className="text-xs text-muted-foreground">
                  {otpSent ? "Enter the 6-digit OTP and set a new password" : "We will send a 6-digit verification code to your email"}
                </p>
              </div>
            </div>

            <FeedbackToasts error={error} success={info} />

            {!otpSent ? (
              <form onSubmit={requestResetOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="forgot-email">
                    Registered Mobile Number or Email <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="forgot-email"
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="9876543210 or name@tailorhub.com"
                    required
                  />
                </div>

                <Button type="submit" className="w-full" disabled={!isEmailValid || loading}>
                  {loading ? (
                    <>
                      <Spinner className="mr-2 h-4 w-4" />
                      Sending OTP...
                    </>
                  ) : (
                    <>
                      <Mail className="mr-2 h-4 w-4" />
                      Send Reset OTP
                    </>
                  )}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reset-email">Email Address</Label>
                  <Input id="reset-email" type="email" value={email} disabled />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-otp">
                    6-Digit OTP <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="reset-otp"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    inputMode="numeric"
                    maxLength={6}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-password">
                    New Password <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="reset-password"
                      type={showPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 cursor-pointer text-muted-foreground hover:text-foreground"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reset-confirm">
                    Confirm New Password <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="reset-confirm"
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    required
                  />
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Spinner className="mr-2 h-4 w-4" />
                      Resetting Password...
                    </>
                  ) : (
                    <>
                      <KeyRound className="mr-2 h-4 w-4" />
                      Reset Password
                    </>
                  )}
                </Button>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={loading}
                    onClick={() => {
                      setOtpSent(false)
                      setOtp("")
                      setError("")
                      setInfo("")
                    }}
                  >
                    Change Email
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={loading}
                    onClick={() => void requestResetOtp()}
                  >
                    Resend OTP
                  </Button>
                </div>
              </form>
            )}

            <div className="mt-6 text-center">
              <Link
                href={backToLoginHref}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Sign In
              </Link>
            </div>
          </Card>
        </div>
      </main>
    </div>
  )
}
