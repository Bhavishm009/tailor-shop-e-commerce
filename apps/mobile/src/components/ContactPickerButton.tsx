import React, { useMemo, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import * as Contacts from "expo-contacts"
import { BookUser, Search, Smartphone, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"

export function normalizePickedPhone(raw?: string | null): string {
  const digits = (raw || "").replace(/\D/g, "")
  if (digits.length > 10 && digits.startsWith("91")) return digits.slice(-10)
  return digits.length > 10 ? digits.slice(-10) : digits || (raw || "").trim()
}

type ContactEntry = {
  id: string
  name: string
  phone: string
  rawPhone: string
}

export function ContactPickerButton({
  onSelectContact,
}: {
  onSelectContact: (picked: { phone: string; name?: string }) => void
}) {
  const { tokens } = useMobileTheme()
  const [busy, setBusy] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [contactsList, setContactsList] = useState<ContactEntry[]>([])
  const [query, setQuery] = useState("")

  const hasSystemPicker = typeof Contacts.presentContactPickerAsync === "function"

  const openSystemPicker = async () => {
    if (!hasSystemPicker) return
    try {
      const contact = await Contacts.presentContactPickerAsync()
      if (!contact) return
      const rawPhone = contact?.phoneNumbers?.[0]?.number
      const phone = normalizePickedPhone(rawPhone)
      if (phone) {
        onSelectContact({ phone, name: contact?.name || undefined })
        setModalOpen(false)
      } else {
        Alert.alert("No Phone Number", "The selected contact does not have a phone number.")
      }
    } catch {
      Alert.alert("Contacts", "Could not open native picker; pick from the list below.")
    }
  }

  const handlePick = async () => {
    setBusy(true)
    try {
      const { status } = await Contacts.requestPermissionsAsync()
      if (status !== "granted") {
        Alert.alert("Permission Needed", "Allow Contacts access in Android Settings to pick phone numbers.")
        return
      }

      const listRes = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
        pageSize: 800,
        sort: Contacts.SortTypes.FirstName,
      })

      const flattened: ContactEntry[] = []
      const seen = new Set<string>()
      for (const c of listRes.data || []) {
        const displayName = (c.name || "").trim() || "Unnamed Contact"
        for (const p of c.phoneNumbers || []) {
          const rawNum = (p.number || "").trim()
          const norm = normalizePickedPhone(rawNum)
          if (!norm) continue
          const dedupKey = `${displayName.toLowerCase()}::${norm}`
          if (seen.has(dedupKey)) continue
          seen.add(dedupKey)
          flattened.push({
            id: `${c.id || displayName}_${flattened.length}`,
            name: displayName,
            phone: norm,
            rawPhone: rawNum,
          })
        }
      }

      if (flattened.length > 0) {
        setContactsList(flattened)
        setQuery("")
        setModalOpen(true)
        return
      }

      if (hasSystemPicker) {
        await openSystemPicker()
        return
      }

      Alert.alert("Contacts", "No contacts with phone numbers found on this device.")
    } catch {
      if (hasSystemPicker) {
        await openSystemPicker()
      } else {
        Alert.alert("Contacts", "Unable to read contacts on this device.")
      }
    } finally {
      setBusy(false)
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return contactsList
    return contactsList.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.rawPhone.includes(q),
    )
  }, [contactsList, query])

  return (
    <>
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

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
            <View style={[styles.header, { borderBottomColor: tokens.border }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <BookUser size={18} color={tokens.accent} />
                <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>
                  Device Contacts ({contactsList.length})
                </Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                {hasSystemPicker ? (
                  <Pressable
                    onPress={() => void openSystemPicker()}
                    style={[styles.sysBtn, { borderColor: tokens.border, backgroundColor: tokens.secondary }]}
                  >
                    <Smartphone size={13} color={tokens.foreground} />
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>System</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => setModalOpen(false)} style={{ padding: 4 }}>
                  <X size={20} color={tokens.foreground} />
                </Pressable>
              </View>
            </View>

            <View style={[styles.searchRow, { borderBottomColor: tokens.border, backgroundColor: tokens.card }]}>
              <Search size={15} color={tokens.mutedForeground} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search contact name or phone..."
                placeholderTextColor={tokens.mutedForeground}
                style={{ flex: 1, fontSize: 14, color: tokens.foreground, paddingVertical: 8 }}
                autoFocus
              />
            </View>

            <FlatList
              data={filtered}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ padding: 12, gap: 8 }}
              ListEmptyComponent={
                <Text style={{ textAlign: "center", color: tokens.mutedForeground, paddingVertical: 28, fontSize: 13 }}>
                  No matching phone contacts found.
                </Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    onSelectContact({ phone: item.phone, name: item.name })
                    setModalOpen(false)
                  }}
                  style={[
                    styles.contactRow,
                    { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{item.name}</Text>
                    <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{item.rawPhone}</Text>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>{item.phone}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    height: "78%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sysBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderBottomWidth: 1,
  },
  contactRow: {
    borderWidth: 1,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
})
