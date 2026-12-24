"use client"

import type React from "react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn, useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { FeedbackToasts } from "@/components/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { Eye, EyeOff, KeyRound, Lock, Mail, Scissors, Sparkles } from "lucide-react"
import { getDashboardByRole } from "@/lib/role-routes"
import { validateEmail, validateIndianMobile } from "@/lib/validation"

function isValidLoginIdentifier(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  if (trimmed.includes("@")) return validateEmail(trimmed.toLowerCase())
  return validateIndianMobile(trimmed)
}

function sanitizeCallbackUrl(raw: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null
  return trimmed
}

export default function LoginPage() {
  const router = useRouter()
  const { data: session, status, update } = useSession()
  const [authMode, setAuthMode] = useState<"password" | "otp">("password")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [otp, setOtp] = useState("")
  const [otpRequested, setOtpRequested] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")
  const [loading, setLoading] = useState(false)
  const [socialLoading, setSocialLoading] = useState("")
  const [passkeyLoading, setPasskeyLoading] = useState(false)
  const [emailTouched, setEmailTouched] = useState(false)
  const [callbackUrl, setCallbackUrl] = useState<string | null>(null)
  const [providers, setProviders] = useState<{ google: boolean; facebook: boolean }>({ google: false, facebook: false })

  useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const cb = sanitizeCallbackUrl(params.get("callbackUrl"))
    if (cb) setCallbackUrl(cb)
    let emailParam = params.get("email") || ""
    let passwordParam = params.get("password") || ""
    const packed = params.get("c")
    if (packed) {
      try {
        const base64 = packed.replace(/-/g, "+").replace(/_/g, "/")
        const padded = base64 + "===".slice((base64.length + 3) % 4)
        const parsed = JSON.parse(atob(padded)) as { e?: string; p?: string }
        if (parsed.e) emailParam = parsed.e
        if (parsed.p) passwordParam = parsed.p
      } catch {
        // ignore invalid token
      }
    }
    if (emailParam) {
      setEmail(emailParam)
    }
    if (passwordParam) {
      setPassword(passwordParam)
      setAuthMode("password")
      setInfo("Credentials auto-filled. Click Sign In to continue.")
    }
    const resetParam = params.get("reset")
    if (resetParam === "1") {
      setAuthMode("password")
      setInfo("Password reset successful! Sign in with your new password.")
    }
    if (emailParam || passwordParam || packed || resetParam) {
      const nextUrl = cb ? `/login?callbackUrl=${encodeURIComponent(cb)}` : "/login"
      window.history.replaceState({}, "", nextUrl)
    }
  }, [])

  useEffect(() => {
    void (async () => {
      const response = await fetch("/api/auth/providers", { cache: "no-store" })
      if (!response.ok) return
      const data = (await response.json()) as Record<string, unknown>
      setProviders({
        google: Boolean(data.google),
        facebook: Boolean(data.facebook),
      })
    })()
  }, [])

  const isIdentifierValid = isValidLoginIdentifier(email)
  const canSubmitPassword = isIdentifierValid && password.length >= 6 && !loading
  const canRequestOtp = isIdentifierValid && !loading
  const canVerifyOtp = isIdentifierValid && otp.trim().length === 6 && !loading

  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.role) return
    if (callbackUrl && session.user.role === "CUSTOMER") {
      router.replace(callbackUrl)
      return
    }
    router.replace(getDashboardByRole(session.user.role))
  }, [callbackUrl, router, session?.user?.role, status])

  const redirectToRoleDashboard = async () => {
    const updatedSession = await update().catch(() => null)
    if (updatedSession?.user?.role) {
      const target =
        callbackUrl && updatedSession.user.role === "CUSTOMER"
          ? callbackUrl
          : getDashboardByRole(updatedSession.user.role)
      window.location.assign(target)
      return
    }

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const sessionResponse = await fetch("/api/auth/session", { cache: "no-store" })
      const latestSession = (await sessionResponse.json()) as { user?: { role?: string } }
      if (latestSession?.user?.role) {
        const target =
          callbackUrl && latestSession.user.role === "CUSTOMER"
            ? callbackUrl
            : getDashboardByRole(latestSession.user.role)
        window.location.assign(target)
        return
      }
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)))
    }

    window.location.assign(callbackUrl || "/customer/dashboard")
  }

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setInfo("")
    setLoading(true)

    try {
      const cleanIdentifier = email.trim()
      const result = await signIn("password", {
        identifier: cleanIdentifier,
        email: cleanIdentifier,
        password,
        redirect: false,
      })

      if (!result || result.error || (result.url && result.url.includes("error="))) {
        throw new Error("Invalid mobile number, email, or password.")
      }

      await redirectToRoleDashboard()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed")
    } finally {
      setLoading(false)
    }
  }

  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    setInfo("")
    setLoading(true)

    try {
      if (otpRequested) {
        if (otp.trim().length !== 6) {
          throw new Error("Enter the 6-digit OTP sent to your email")
        }

        const cleanIdentifier = email.trim()
        const result = await signIn("credentials", {
          identifier: cleanIdentifier,
          email: cleanIdentifier,
          otp: otp.trim(),
          redirect: false,
        })

        const hasCredentialsError =
          !result ||
          Boolean(result.error) ||
          Boolean(result.url && result.url.includes("error=CredentialsSignin"))

        if (hasCredentialsError) {
          throw new Error("Invalid OTP or expired OTP")
        }

        await redirectToRoleDashboard()
        return
      }

      const otpResponse = await fetch("/api/auth/request-login-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: email.trim(), email: email.trim() }),
      })

      const otpData = (await otpResponse.json()) as { error?: string; message?: string }

      if (!otpResponse.ok) {
        throw new Error(otpData.error || "Login failed")
      }

      setOtpRequested(true)
      setInfo(otpData.message || "OTP sent. Enter it below to continue.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed")
    } finally {
      setLoading(false)
    }
  }

  const handleSocialLogin = async (provider: "google" | "facebook") => {
    setError("")
    setInfo("")
    if ((provider === "google" && !providers.google) || (provider === "facebook" && !providers.facebook)) {
      setError(`${provider === "google" ? "Google" : "Facebook"} login is not configured yet.`)
      return
    }
    setSocialLoading(provider)
    try {
      await signIn(provider)
    } finally {
      setSocialLoading("")
    }
  }

  const handlePasskeyLogin = async () => {
    setError("")
    setInfo("")
    setPasskeyLoading(true)
    try {
      const { startAuthentication } = await import("@simplewebauthn/browser")

      const optionsResponse = await fetch("/api/auth/passkey/auth/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      })
      const optionsData = (await optionsResponse.json()) as {
        error?: string
        challengeId?: string
        options?: unknown
      }

      if (!optionsResponse.ok || !optionsData.challengeId || !optionsData.options) {
        throw new Error(optionsData.error || "Failed to initialize passkey login")
      }

      const credential = await startAuthentication(
        optionsData.options as Parameters<typeof startAuthentication>[0],
      )

      const verifyResponse = await fetch("/api/auth/passkey/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: optionsData.challengeId,
          response: credential,
        }),
      })

      const verifyData = (await verifyResponse.json()) as {
        error?: string
        loginToken?: string
      }

      if (!verifyResponse.ok || !verifyData.loginToken) {
        throw new Error(verifyData.error || "Passkey authentication failed")
      }

      const result = await signIn("passkey", {
        loginToken: verifyData.loginToken,
        redirect: false,
      })

      if (!result || result.error) {
        throw new Error("Passkey sign-in failed")
      }

      await redirectToRoleDashboard()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Passkey login failed")
    } finally {
      setPasskeyLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto flex max-w-6xl items-center justify-center px-4 py-12 md:py-16">
        <div className="grid w-full gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          {/* Left Editorial Panel */}
          <div className="hidden space-y-6 lg:block">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              TailorHub Bespoke Atelier
            </div>
            <h1 className="font-display text-5xl font-semibold leading-tight tracking-tight">
              Crafted to Measure. Built for Every Role.
            </h1>
            <p className="max-w-lg text-base text-muted-foreground leading-relaxed">
              Sign in to access your dedicated portal — whether commissioning custom garments, crafting bespoke fits,
              resolving client care tickets, or governing atelier operations.
            </p>
          </div>

          {/* Right Auth Card */}
          <Card className="w-full max-w-md justify-self-center border-border/80 p-6 shadow-lg sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Scissors className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-2xl font-semibold">Sign In</h2>
                <p className="text-xs text-muted-foreground">Role-based access to your TailorHub workspace</p>
              </div>
            </div>

            <FeedbackToasts error={error} success={info} />

            <Tabs value={authMode} onValueChange={(v) => setAuthMode(v as "password" | "otp")} className="space-y-4">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="password">
                  <Lock className="mr-1.5 h-3.5 w-3.5" />
                  Password
                </TabsTrigger>
                <TabsTrigger value="otp">
                  <Mail className="mr-1.5 h-3.5 w-3.5" />
                  OTP Login
                </TabsTrigger>
              </TabsList>

              <TabsContent value="password">
                <form onSubmit={handlePasswordLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-email">Mobile Number or Email <span className="text-destructive">*</span></Label>
                    <Input
                      id="login-email"
                      type="text"
                      value={email}
                      onBlur={() => setEmailTouched(true)}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="9876543210 or name@tailorhub.com"
                      required
                    />
                    {emailTouched && email.length > 0 && !isIdentifierValid ? (
                      <p className="text-xs text-destructive">Enter a valid 10-digit mobile number or email address.</p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="login-password">Password <span className="text-destructive">*</span></Label>
                      <Link
                        href={(() => {
                          const sp = new URLSearchParams()
                          if (email.trim()) sp.set("email", email.trim())
                          if (callbackUrl) sp.set("callbackUrl", callbackUrl)
                          const qs = sp.toString()
                          return qs ? `/forgot-password?${qs}` : "/forgot-password"
                        })()}
                        className="text-xs font-medium text-accent hover:underline dark:text-primary"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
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

                  <Button type="submit" className="w-full" disabled={!canSubmitPassword}>
                    {loading ? (
                      <>
                        <Spinner className="mr-2 h-4 w-4" />
                        Signing in...
                      </>
                    ) : (
                      "Sign In with Password"
                    )}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="otp">
                <form onSubmit={handleOtpLogin} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="otp-email">Mobile Number or Email <span className="text-destructive">*</span></Label>
                    <Input
                      id="otp-email"
                      type="text"
                      value={email}
                      onBlur={() => setEmailTouched(true)}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="9876543210 or name@tailorhub.com"
                      disabled={otpRequested}
                      required
                    />
                  </div>

                  {otpRequested ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="otp-code">6-Digit OTP <span className="text-destructive">*</span></Label>
                      <Input
                        id="otp-code"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value)}
                        placeholder="123456"
                        maxLength={6}
                        required
                      />
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={otpRequested ? !canVerifyOtp : !canRequestOtp}
                  >
                    {loading ? (
                      <>
                        <Spinner className="mr-2 h-4 w-4" />
                        Processing...
                      </>
                    ) : otpRequested ? (
                      "Verify OTP & Sign In"
                    ) : (
                      "Send Login OTP"
                    )}
                  </Button>

                  {otpRequested ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="w-full"
                      onClick={() => {
                        setOtpRequested(false)
                        setOtp("")
                      }}
                    >
                      Change Email
                    </Button>
                  ) : null}
                </form>
              </TabsContent>
            </Tabs>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-border" />
                <span className="text-xs uppercase tracking-wider text-muted-foreground">Or continue with</span>
                <div className="h-px flex-1 bg-border" />
              </div>

            <div className="space-y-2.5">
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handlePasskeyLogin}
                disabled={passkeyLoading}
              >
                <KeyRound className="mr-2 h-4 w-4" />
                {passkeyLoading ? "Verifying Passkey..." : "Sign In with Passkey"}
              </Button>

              {(providers.google || providers.facebook) && (
                <div className="grid grid-cols-2 gap-2">
                  {providers.google && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleSocialLogin("google")}
                      disabled={Boolean(socialLoading)}
                    >
                      {socialLoading === "google" ? "Connecting..." : "Google"}
                    </Button>
                  )}
                  {providers.facebook && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleSocialLogin("facebook")}
                      disabled={Boolean(socialLoading)}
                    >
                      {socialLoading === "facebook" ? "Connecting..." : "Facebook"}
                    </Button>
                  )}
                </div>
              )}
            </div>

            <p className="mt-6 text-center text-xs text-muted-foreground">
              New to TailorHub?{" "}
              <Link
                href={callbackUrl ? `/signup?callbackUrl=${encodeURIComponent(callbackUrl)}` : "/signup"}
                className="font-semibold text-primary hover:underline"
              >
                Create an account
              </Link>
            </p>
          </Card>
        </div>
      </main>
    </div>
  )
}
