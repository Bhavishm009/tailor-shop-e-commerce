import React, { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"
import { Bell, ChevronLeft, Moon, QrCode, Search, Sun } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useNotificationsAndUpdate } from "../context/NotificationAndUpdateContext"
import { normalizeMobileRoles } from "../config/roles"
import { BrandLogoMark } from "./BrandLogoMark"
import { MobileQrScannerModal } from "./MobileQrScannerModal"

export function CustomerHeader({
  title,
  subtitle,
  onBack,
  onGoSearch,
  onGoNotifications,
  rightExtra,
}: {
  title?: string
  subtitle?: string
  onBack?: () => void
  onGoSearch?: () => void
  onGoNotifications?: () => void
  rightExtra?: React.ReactNode
}) {
  const { tokens, isDark, toggleTheme } = useMobileTheme()
  const { user } = useAuth()
  const { unreadCount } = useNotificationsAndUpdate()
  const [scannerOpen, setScannerOpen] = useState(false)
  const userRoles = user ? normalizeMobileRoles(user.role, user.roles) : []
  const canScanWorkshopQr =
    userRoles.includes("ADMIN") ||
    userRoles.includes("MANAGER") ||
    userRoles.includes("CUTTER") ||
    userRoles.includes("TAILOR")

  return (
    <View style={[styles.topBar, { borderBottomColor: tokens.border, backgroundColor: tokens.background }]}>
      {canScanWorkshopQr ? (
        <MobileQrScannerModal visible={scannerOpen} onClose={() => setScannerOpen(false)} />
      ) : null}
      <View style={styles.brandLeft}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Back"
          >
            <ChevronLeft size={18} color={tokens.foreground} />
          </Pressable>
        ) : (
          <BrandLogoMark size={32} />
        )}
        <View style={{ flex: 1 }}>
          <Text style={[styles.brandName, { color: tokens.foreground }]} numberOfLines={1}>
            {title || tokens.brandName}
          </Text>
          <Text style={{ fontSize: 10, color: tokens.mutedForeground }} numberOfLines={1}>
            {subtitle || tokens.tagline || "Bespoke Atelier & Shop"}
          </Text>
        </View>
      </View>

      <View style={styles.topActions}>
        {rightExtra}
        {canScanWorkshopQr ? (
          <Pressable
            onPress={() => setScannerOpen(true)}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Scan Order QR"
          >
            <QrCode size={17} color={tokens.foreground} />
          </Pressable>
        ) : null}
        {onGoSearch ? (
          <Pressable
            onPress={onGoSearch}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Search shop"
          >
            <Search size={17} color={tokens.foreground} />
          </Pressable>
        ) : null}

        {onGoNotifications ? (
          <Pressable
            onPress={onGoNotifications}
            hitSlop={6}
            style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
            accessibilityLabel="Notifications"
          >
            <Bell size={17} color={tokens.foreground} />
            {unreadCount > 0 ? (
              <View style={[styles.badgeDot, { backgroundColor: tokens.accent }]}>
                <Text style={{ fontSize: 9, fontWeight: "700", color: tokens.accentForeground }}>
                  {unreadCount > 9 ? "9+" : unreadCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        ) : null}

        <Pressable
          onPress={toggleTheme}
          hitSlop={6}
          style={[styles.iconBtn, { backgroundColor: tokens.card, borderColor: tokens.border }]}
          accessibilityLabel="Toggle theme"
        >
          {isDark ? <Sun size={17} color={tokens.foreground} /> : <Moon size={17} color={tokens.foreground} />}
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  topBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  brandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  brandName: {
    fontSize: 17,
    fontWeight: "700",
  },
  topActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeDot: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
})
