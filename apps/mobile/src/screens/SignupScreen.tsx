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
  onSignedUp,
  embedded = false,
}: {
  onGoLogin: (prefillEmail?: string) => void
  onSignedUp?: () => void
  embedded?: boolean
}) {
  const { tokens } = useMobileTheme()
  const { signupCustomer } = useAuth()

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [dateOfBirth, setDateOfBirth] = useState("")
  const [busy, setBusy] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const digitsPhone = phone.replace(/\D/g, "")
  const normalizedPhone =
    digitsPhone.length === 12 && digitsPhone.startsWith("91")
      ? digitsPhone.slice(2)
      : digitsPhone.length === 11 && digitsPhone.startsWith("0")
        ? digitsPhone.slice(1)
        : digitsPhone
  const isNameValid = name.trim().length >= 2
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const isPhoneValid = /^[6-9]\d{9}$/.test(normalizedPhone)

  const submitSignup = async () => {
    setSubmitted(true)
    setError("")
    setSuccess("")
    if (!isNameValid || !isEmailValid || !isPhoneValid) {
      setError("Please fill all required fields correctly.")
      return
    }

    setBusy(true)
    try {
      const result = await signupCustomer({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: normalizedPhone,
        ...(dateOfBirth.trim() ? { dateOfBirth: dateOfBirth.trim() } : {}),
      })
      setSuccess(result.message)
      if (result.autoSignedIn) {
        onSignedUp?.()
      } else {
        setTimeout(() => {
          onGoLogin(email.trim().toLowerCase())
        }, 700)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed.")
    } finally {
      setBusy(false)
    }
  }

  const cardBody = (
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
          <UserPlus size={20} color={tokens.accent} />
          <Text style={[styles.title, { color: tokens.foreground }]}>Create Customer Account</Text>
        </View>
        <Text style={[styles.subtitle, { color: tokens.mutedForeground }]}>
          Sign up in seconds — you&apos;ll be signed in right away to complete your order.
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
          required
          value={name}
          onChangeText={setName}
          placeholder="Your full name"
          errorText={submitted && !isNameValid ? "Enter your full name (at least 2 characters)." : ""}
        />

        <UnderlineInput
          label="Email"
          required
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          keyboardType="email-address"
          errorText={submitted && !isEmailValid ? "Enter a valid email address." : ""}
        />

        <UnderlineInput
          label="Mobile Number (10-digit Indian)"
          required
          value={phone}
          onChangeText={setPhone}
          placeholder="9876543210"
          keyboardType="phone-pad"
          errorText={submitted && !isPhoneValid ? "Enter a valid 10-digit Indian mobile number." : ""}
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
          label="Date of Birth (Optional)"
          value={dateOfBirth}
          onChangeText={setDateOfBirth}
          placeholder="YYYY-MM-DD (optional)"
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
            <Text style={[styles.submitText, { color: tokens.primaryForeground }]}>Create Account &amp; Continue</Text>
          )}
        </Pressable>

        <Pressable onPress={() => onGoLogin()} style={styles.switchLink}>
          <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
            Already registered? <Text style={{ color: tokens.accent, fontWeight: "700" }}>Sign in</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  )

  if (embedded) return cardBody

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView keyboardShouldPersistTaps="handled">{cardBody}</ScrollView>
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
    lineHeight: 18,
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
