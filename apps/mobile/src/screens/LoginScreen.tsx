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
import { KeyRound, Lock, Mail, ShieldCheck } from "lucide-react-native"
import { DEMO_ACCOUNTS } from "../config/roles"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useGuestDrafts } from "../context/GuestDraftContext"
import { UnderlineInput } from "../components/UnderlineInput"

export function LoginScreen({
  initialEmail = "",
  onGoSignup,
  onSuccess,
}: {
  initialEmail?: string
  onGoSignup: () => void
  onSuccess: () => void
}) {
  const { tokens } = useMobileTheme()
  const { loginWithPassword, requestLoginOtp, loginWithOtp } = useAuth()
  const { pendingLabel } = useGuestDrafts()

  const [mode, setMode] = useState<"password" | "otp">("password")
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState("")
  const [otp, setOtp] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")

  const submitPassword = async () => {
    setError("")
    setInfo("")
    if (!email.trim() || !password) {
      setError("Enter both email and password.")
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
    setError("")
    setInfo("")
    if (!email.trim()) {
      setError("Enter your registered email first.")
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
    setError("")
    setInfo("")
    if (!email.trim() || otp.trim().length < 4) {
      setError("Enter email and the OTP code.")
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

  const quickDemoLogin = async (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail)
    setPassword(demoPass)
    setMode("password")
    setError("")
    setInfo("")
    setBusy(true)
    try {
      await loginWithPassword(demoEmail, demoPass)
      onSuccess()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo login failed.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView contentContainerStyle={[styles.container, { paddingBottom: 120 }]} keyboardShouldPersistTaps="handled">
        {pendingLabel ? (
          <View style={[styles.alert, { borderColor: tokens.accent, backgroundColor: tokens.sidebarAccent, borderRadius: tokens.radius, marginBottom: 12 }]}>
            <Text style={{ color: tokens.sidebarAccentForeground, fontSize: 13, fontWeight: "600" }}>
              {pendingLabel}
            </Text>
          </View>
        ) : null}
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
            Access your role workspace with the exact same permissions as web.
          </Text>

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
              <KeyRound size={14} color={mode === "otp" ? tokens.foreground : tokens.mutedForeground} />
              <Text style={{ fontSize: 13, fontWeight: "600", color: mode === "otp" ? tokens.foreground : tokens.mutedForeground }}>
                Email OTP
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
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />

          {mode === "password" ? (
            <>
              <UnderlineInput
                label="Password"
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                isPassword
              />
              <Pressable
                onPress={() => void submitPassword()}
                disabled={busy}
                style={[
                  styles.submitBtn,
                  {
                    backgroundColor: tokens.primary,
                    borderRadius: tokens.radius,
                    opacity: busy ? 0.7 : 1,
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
          ) : (
            <>
              {otpSent ? (
                <UnderlineInput
                  label="6-Digit OTP"
                  value={otp}
                  onChangeText={setOtp}
                  placeholder="Enter OTP code"
                  keyboardType="number-pad"
                />
              ) : null}

              <View style={styles.otpButtons}>
                <Pressable
                  onPress={() => void handleRequestOtp()}
                  disabled={busy}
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
                    disabled={busy}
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

        {/* Quick Demo Role Login */}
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
          <Text style={[styles.demoHeading, { color: tokens.mutedForeground }]}>
            Quick Sign-In by Role (Demo Accounts)
          </Text>
          <View style={styles.demoWrap}>
            {DEMO_ACCOUNTS.map((acc) => (
              <Pressable
                key={acc.role}
                onPress={() => void quickDemoLogin(acc.email, acc.password)}
                disabled={busy}
                style={[
                  styles.demoChip,
                  {
                    backgroundColor: tokens.secondary,
                    borderColor: tokens.border,
                    borderRadius: tokens.radius,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>{acc.role}</Text>
                <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>{acc.email}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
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
    lineHeight: 19,
  },
  tabBar: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  alert: {
    borderWidth: 1,
    padding: 10,
  },
  submitBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  submitText: {
    fontSize: 15,
    fontWeight: "600",
  },
  otpButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  outlineBtn: {
    height: 46,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  switchLink: {
    alignItems: "center",
    paddingTop: 4,
  },
  demoHeading: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  demoWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  demoChip: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: "47%",
    flexGrow: 1,
  },
  serverHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  presetBtn: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
})
