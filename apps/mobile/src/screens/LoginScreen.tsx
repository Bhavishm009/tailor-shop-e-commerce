import React, { useState } from "react"
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { Fingerprint, Lock, Mail, ShieldCheck } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { UnderlineInput } from "../components/UnderlineInput"
import { AnimatedPressable } from "../components/Motion"

export function LoginScreen({
  initialEmail = "",
  onGoSignup,
  onSuccess,
  embedded = false,
}: {
  initialEmail?: string
  onGoSignup: () => void
  onSuccess: () => void
  embedded?: boolean
}) {
  const { tokens } = useMobileTheme()
  const {
    loginWithPassword,
    requestLoginOtp,
    loginWithOtp,
    requestPasswordResetOtp,
    resetPasswordWithOtp,
    loginWithBiometrics,
    biometricSupported,
    biometricEnabled,
    biometricEmail,
  } = useAuth()

  const [mode, setMode] = useState<"password" | "otp" | "forgot">("password")
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState("")
  const [otp, setOtp] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [resetOtp, setResetOtp] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmNewPassword, setConfirmNewPassword] = useState("")
  const [resetOtpSent, setResetOtpSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [bioBusy, setBioBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")

  const isEmailValid = (() => {
    const trimmed = email.trim()
    if (!trimmed) return false
    if (trimmed.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    const digits = trimmed.replace(/\D/g, "")
    return /^(?:91|0)?[6-9]\d{9}$/.test(digits)
  })()

  const submitPassword = async () => {
    setSubmitted(true)
    setError("")
    setInfo("")
    if (!isEmailValid || !password) {
      setError("Enter a valid mobile number or email and password.")
      return
    }
    setBusy(true)
    try {
      await loginWithPassword(email, password)
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.")
    } finally {
      setBusy(false)
    }
  }

  const handleRequestOtp = async () => {
    setSubmitted(true)
    setError("")
    setInfo("")
    if (!isEmailValid) {
      setError("Enter a valid registered mobile number or email first.")
      return
    }
    setBusy(true)
    try {
      const msg = await requestLoginOtp(email)
      setOtpSent(true)
      setInfo(msg)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send OTP.")
    } finally {
      setBusy(false)
    }
  }

  const submitOtp = async () => {
    setSubmitted(true)
    setError("")
    setInfo("")
    if (!isEmailValid || otp.trim().length < 4) {
      setError("Enter a valid mobile number or email and OTP code.")
      return
    }
    setBusy(true)
    try {
      await loginWithOtp(email, otp)
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "OTP login failed.")
    } finally {
      setBusy(false)
    }
  }

  const handleBiometricSignIn = async () => {
    setError("")
    setInfo("")
    setBioBusy(true)
    try {
      await loginWithBiometrics()
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Biometric sign-in failed.")
    } finally {
      setBioBusy(false)
    }
  }

  const handleRequestResetOtp = async () => {
    setSubmitted(true)
    setError("")
    setInfo("")
    if (!isEmailValid) {
      setError("Enter a valid registered mobile number or email.")
      return
    }
    setBusy(true)
    try {
      const msg = await requestPasswordResetOtp(email)
      setResetOtpSent(true)
      setInfo(msg)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send reset OTP.")
    } finally {
      setBusy(false)
    }
  }

  const handleResetPassword = async () => {
    setSubmitted(true)
    setError("")
    setInfo("")
    if (!isEmailValid) {
      setError("Enter a valid registered mobile number or email.")
      return
    }
    if (!/^\d{6}$/.test(resetOtp.trim())) {
      setError("Enter the 6-digit OTP sent to your email.")
      return
    }
    if (newPassword.trim().length < 6) {
      setError("New password must be at least 6 characters.")
      return
    }
    if (newPassword !== confirmNewPassword) {
      setError("Passwords do not match.")
      return
    }
    setBusy(true)
    try {
      const msg = await resetPasswordWithOtp(email, resetOtp, newPassword)
      setResetOtpSent(false)
      setResetOtp("")
      setNewPassword("")
      setConfirmNewPassword("")
      setPassword("")
      setMode("password")
      setInfo(msg)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset password.")
    } finally {
      setBusy(false)
    }
  }

  const cardContent = (
    <View style={embedded ? undefined : [styles.container, { paddingBottom: 120 }]}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: tokens.card,
            borderColor: tokens.border,
            borderRadius: tokens.radius + 4,
          },
        ]}
      >
        <View style={styles.titleRow}>
          <ShieldCheck size={20} color={tokens.accent} />
          <Text style={[styles.title, { color: tokens.foreground }]}>Sign In to {tokens.brandName}</Text>
        </View>
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          Sign in with your mobile number or email (password, OTP, or device biometrics).
        </Text>

        {/* Biometric Quick Sign-In */}
        {biometricSupported && biometricEnabled && biometricEmail ? (
          <AnimatedPressable
            disabled={busy || bioBusy}
            onPress={() => void handleBiometricSignIn()}
            style={[
              styles.bioBtn,
              {
                backgroundColor: tokens.sidebarAccent,
                borderColor: tokens.accent,
                borderRadius: tokens.radius,
              },
            ]}
          >
            {bioBusy ? (
              <ActivityIndicator size="small" color={tokens.accent} />
            ) : (
              <Fingerprint size={20} color={tokens.accent} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                {bioBusy ? "Verifying Biometrics..." : "Sign In with Biometrics"}
              </Text>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }} numberOfLines={1}>
                Saved account: {biometricEmail}
              </Text>
            </View>
          </AnimatedPressable>
        ) : null}

        {/* Auth Mode Tabs */}
        <View style={[styles.tabBar, { backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}>
          <Pressable
            onPress={() => {
              setMode("password")
              setError("")
            }}
            style={[
              styles.tabBtn,
              mode === "password" && {
                backgroundColor: tokens.card,
                borderRadius: Math.max(6, tokens.radius - 2),
              },
            ]}
          >
            <Lock size={14} color={mode === "password" ? tokens.foreground : tokens.mutedForeground} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: mode === "password" ? tokens.foreground : tokens.mutedForeground }}>
              Password
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setMode("otp")
              setError("")
            }}
            style={[
              styles.tabBtn,
              mode === "otp" && {
                backgroundColor: tokens.card,
                borderRadius: Math.max(6, tokens.radius - 2),
              },
            ]}
          >
            <Mail size={14} color={mode === "otp" ? tokens.foreground : tokens.mutedForeground} />
            <Text style={{ fontSize: 13, fontWeight: "600", color: mode === "otp" ? tokens.foreground : tokens.mutedForeground }}>
              OTP Login
            </Text>
          </Pressable>
        </View>

        {error ? (
          <View style={[styles.alert, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}>
            <Text style={{ color: tokens.destructive, fontSize: 13 }}>{error}</Text>
          </View>
        ) : null}

        {info ? (
          <View style={[styles.alert, { borderColor: tokens.accent, borderRadius: tokens.radius }]}>
            <Text style={{ color: tokens.accent, fontSize: 13 }}>{info}</Text>
          </View>
        ) : null}

        <UnderlineInput
          label="Mobile Number or Email"
          required
          value={email}
          onChangeText={setEmail}
          placeholder="9876543210 or you@example.com"
          autoCapitalize="none"
          keyboardType="default"
          errorText={submitted && !isEmailValid ? "Enter a valid 10-digit mobile number or email." : ""}
        />

        {mode === "password" ? (
          <>
            <UnderlineInput
              label="Password"
              required
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              isPassword
              errorText={submitted && !password ? "Password is required." : ""}
            />
            <Pressable
              onPress={() => {
                setMode("forgot")
                setResetOtpSent(false)
                setError("")
                setInfo("")
              }}
              style={{ alignSelf: "flex-end", marginTop: -4 }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Forgot Password?</Text>
            </Pressable>
            <Pressable
              onPress={() => void submitPassword()}
              disabled={busy || bioBusy}
              style={[
                styles.submitBtn,
                {
                  backgroundColor: tokens.primary,
                  borderRadius: tokens.radius,
                  opacity: busy || bioBusy ? 0.7 : 1,
                },
              ]}
            >
              {busy ? (
                <ActivityIndicator color={tokens.primaryForeground} />
              ) : (
                <Text style={[styles.submitText, { color: tokens.primaryForeground }]}>Sign In</Text>
              )}
            </Pressable>
          </>
        ) : mode === "forgot" ? (
          <>
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
              {resetOtpSent
                ? "Enter the 6-digit OTP sent to your email and set a new password."
                : "Enter your registered email to receive a 6-digit password reset OTP."}
            </Text>
            {resetOtpSent ? (
              <>
                <UnderlineInput
                  label="6-Digit Reset OTP"
                  required
                  value={resetOtp}
                  onChangeText={(txt) => setResetOtp(txt.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <UnderlineInput
                  label="New Password"
                  required
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="At least 6 characters"
                  isPassword
                />
                <UnderlineInput
                  label="Confirm Password"
                  required
                  value={confirmNewPassword}
                  onChangeText={setConfirmNewPassword}
                  placeholder="Re-enter new password"
                  isPassword
                />
              </>
            ) : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => void handleRequestResetOtp()}
                disabled={busy || bioBusy}
                style={[
                  styles.outlineBtn,
                  {
                    borderColor: tokens.border,
                    borderRadius: tokens.radius,
                    flex: resetOtpSent ? 1 : undefined,
                  },
                ]}
              >
                <Mail size={15} color={tokens.foreground} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
                  {resetOtpSent ? "Resend OTP" : "Send Reset OTP"}
                </Text>
              </Pressable>
              {resetOtpSent ? (
                <Pressable
                  onPress={() => void handleResetPassword()}
                  disabled={busy || bioBusy}
                  style={[
                    styles.submitBtn,
                    {
                      flex: 1,
                      backgroundColor: tokens.primary,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator color={tokens.primaryForeground} />
                  ) : (
                    <Text style={[styles.submitText, { color: tokens.primaryForeground }]}>Reset Password</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
            <Pressable
              onPress={() => {
                setMode("password")
                setError("")
                setInfo("")
              }}
              style={{ alignSelf: "center", paddingTop: 2 }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Back to Password Sign In</Text>
            </Pressable>
          </>
        ) : (
          <>
            {otpSent ? (
              <UnderlineInput
                label="6-Digit OTP"
                required
                value={otp}
                onChangeText={setOtp}
                placeholder="123456"
                keyboardType="number-pad"
                maxLength={6}
                errorText={submitted && otp.trim().length < 4 ? "Enter your OTP code." : ""}
              />
            ) : null}

            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => void handleRequestOtp()}
                disabled={busy || bioBusy}
                style={[
                  styles.outlineBtn,
                  {
                    borderColor: tokens.border,
                    borderRadius: tokens.radius,
                    flex: otpSent ? 1 : undefined,
                  },
                ]}
              >
                <Mail size={15} color={tokens.foreground} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
                  {otpSent ? "Resend OTP" : "Send Login OTP"}
                </Text>
              </Pressable>

              {otpSent ? (
                <Pressable
                  onPress={() => void submitOtp()}
                  disabled={busy || bioBusy}
                  style={[
                    styles.submitBtn,
                    {
                      flex: 1,
                      backgroundColor: tokens.primary,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator color={tokens.primaryForeground} />
                  ) : (
                    <Text style={[styles.submitText, { color: tokens.primaryForeground }]}>Verify & Sign In</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
          </>
        )}

        <Pressable onPress={onGoSignup} style={styles.switchLink}>
          <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
            New customer?{" "}
            <Text style={{ color: tokens.accent, fontWeight: "700" }}>Create an account</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  )

  if (embedded) return cardContent

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView keyboardShouldPersistTaps="handled">{cardContent}</ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  card: {
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  bioBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  tabBar: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
  },
  alert: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  submitBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  outlineBtn: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  submitText: {
    fontSize: 14,
    fontWeight: "700",
  },
  switchLink: {
    alignItems: "center",
    paddingTop: 4,
  },
})
