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
import { UserPlus } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { ContactPickerButton } from "../components/ContactPickerButton"
import { UnderlineInput } from "../components/UnderlineInput"

export function SignupScreen({
  onGoLogin,
}: {
  onGoLogin: (prefillEmail?: string) => void
}) {
  const { tokens } = useMobileTheme()
  const { signupCustomer } = useAuth()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [dateOfBirth, setDateOfBirth] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const submitSignup = async () => {
    setError("")
    setSuccess("")
    if (!name.trim() || !email.trim() || !phone.trim() || !dateOfBirth.trim()) {
      setError("All fields are required.")
      return
    }

    setBusy(true)
    try {
      const msg = await signupCustomer({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        dateOfBirth: dateOfBirth.trim(),
      })
      setSuccess(msg)
      setTimeout(() => {
        onGoLogin(email.trim().toLowerCase())
      }, 900)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed.")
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
            <UserPlus size={20} color={tokens.accent} />
            <Text style={[styles.title, { color: tokens.foreground }]}>Create Customer Account</Text>
          </View>
          <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
            Register with the same TailorHub customer API and sign in via Email OTP.
          </Text>

          {error ? (
            <View style={[styles.alert, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}>
              <Text style={{ color: tokens.destructive, fontSize: 13 }}>{error}</Text>
            </View>
          ) : null}

          {success ? (
            <View style={[styles.alert, { borderColor: tokens.accent, borderRadius: tokens.radius }]}>
              <Text style={{ color: tokens.accent, fontSize: 13 }}>{success}</Text>
            </View>
          ) : null}

          <UnderlineInput
            label="Full Name"
            value={name}
            onChangeText={setName}
            placeholder="Your full name"
          />

          <UnderlineInput
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <UnderlineInput
            label="Mobile Number (10-digit Indian)"
            value={phone}
            onChangeText={setPhone}
            placeholder="9876543210"
            keyboardType="phone-pad"
            rightElement={
              <ContactPickerButton
                onSelectContact={(picked) => {
                  setPhone(picked.phone)
                  if (!name && picked.name) setName(picked.name)
                }}
              />
            }
          />

          <UnderlineInput
            label="Date of Birth (YYYY-MM-DD)"
            value={dateOfBirth}
            onChangeText={setDateOfBirth}
            placeholder="1998-05-14"
          />

          <Pressable
            onPress={() => void submitSignup()}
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
              <Text style={[styles.submitText, { color: tokens.primaryForeground }]}>Sign Up</Text>
            )}
          </Pressable>

          <Pressable onPress={() => onGoLogin()} style={styles.switchLink}>
            <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
              Already registered?{" "}
              <Text style={{ color: tokens.accent, fontWeight: "700" }}>Sign in instead</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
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
  alert: {
    borderWidth: 1,
    padding: 10,
  },
  submitBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  submitText: {
    fontSize: 15,
    fontWeight: "600",
  },
  switchLink: {
    alignItems: "center",
    paddingTop: 4,
  },
})
