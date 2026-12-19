import React, { useState } from "react"
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text } from "react-native"
import * as Contacts from "expo-contacts"
import { BookUser } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"

export function normalizePickedPhone(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "")
  if (digits.length > 10 && digits.startsWith("91")) return digits.slice(-10)
  return digits.length > 10 ? digits.slice(-10) : digits || (raw || "").trim()
}

export function ContactPickerButton({
  onSelectContact,
}: {
  onSelectContact: (picked: { phone: string; name?: string }) => void
}) {
  const { tokens } = useMobileTheme()
  const [busy, setBusy] = useState(false)

  const handlePick = async () => {
    setBusy(true)
    try {
      const { status } = await Contacts.requestPermissionsAsync()
      if (status !== "granted") {
        Alert.alert("Permission Needed", "Allow Contacts access to pick a phone number.")
        return
      }

      if (typeof Contacts.presentContactPickerAsync === "function") {
        const contact = await Contacts.presentContactPickerAsync()
        const rawPhone = contact?.phoneNumbers?.[0]?.number
        if (rawPhone) {
          onSelectContact({
            phone: normalizePickedPhone(rawPhone),
            name: contact?.name || undefined,
          })
        } else if (contact) {
          Alert.alert("No Phone Number", "The selected contact does not have a phone number.")
        }
        return
      }

      const listRes = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
        pageSize: 1,
      })
      const first = listRes.data.find((c) => c.phoneNumbers && c.phoneNumbers.length > 0)
      if (first?.phoneNumbers?.[0]?.number) {
        onSelectContact({
          phone: normalizePickedPhone(first.phoneNumbers[0].number),
          name: first.name || undefined,
        })
      } else {
        Alert.alert("Contacts", "No contacts with phone numbers found.")
      }
    } catch {
      Alert.alert("Contacts", "Could not open phone contact picker.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Pressable
      disabled={busy}
      onPress={() => void handlePick()}
      style={[
        styles.btn,
        {
          backgroundColor: tokens.sidebarAccent,
          borderColor: tokens.border,
          borderRadius: Math.max(8, tokens.radius - 2),
        },
      ]}
      accessibilityLabel="Pick phone number from contacts"
    >
      {busy ? (
        <ActivityIndicator size="small" color={tokens.sidebarAccentForeground} />
      ) : (
        <>
          <BookUser size={14} color={tokens.sidebarAccentForeground} />
          <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.sidebarAccentForeground }}>Contacts</Text>
        </>
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
})
