import React, { useCallback, useEffect, useState } from "react"
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import {
  Bell,
  Fingerprint,
  LogOut,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Ruler,
  Trash2,
  User,
} from "lucide-react-native"
import { Switch } from "react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useCustomerData } from "../context/CustomerDataContext"
import { useNotificationsAndUpdate } from "../context/NotificationAndUpdateContext"
import { useGuestDrafts } from "../context/GuestDraftContext"
import { CustomerHeader } from "../components/CustomerHeader"
import { ProductImage } from "../components/ProductImage"
import { AddressMapPickerModal } from "../components/AddressMapPickerModal"
import { LoginScreen } from "./LoginScreen"
import { SignupScreen } from "./SignupScreen"
import { UnderlineInput } from "../components/UnderlineInput"
import { formatDisplayDate } from "../utils/dateFormat"

type AccountSection = "orders" | "addresses" | "measurements" | "notifications" | "profile"

const READY_STEPS = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"]
const CUSTOM_STEPS = ["PENDING", "ASSIGNED", "STITCHING", "QC", "COMPLETED", "DELIVERED"]

export function CustomerAccountScreen({
  initialSection = "orders",
  onGoShop,
  isActive = true,
  onRegisterBackHandler,
}: {
  initialSection?: AccountSection
  onGoShop: () => void
  isActive?: boolean
  onRegisterBackHandler?: (fn: (() => boolean) | null) => void
}) {
  const { tokens } = useMobileTheme()
  const { user, logout, authFetch, biometricSupported, biometricEnabled, toggleBiometrics } = useAuth()
  const {
    readyOrders,
    customOrders,
    addresses,
    measurements,
    loading,
    refreshing,
    refreshCustomerData,
    prependAddress,
    removeAddressLocally,
  } = useCustomerData()
  const { syncCompletedCount, pendingLabel } = useGuestDrafts()
  const {
    notifications,
    unreadCount,
    currentVersionName,
    checkingUpdate,
    updateError,
    checkForUpdates,
    markAllNotificationsRead,
    refreshNotifications,
    sendTestNotification,
  } = useNotificationsAndUpdate()

  const [authScreen, setAuthScreen] = useState<"login" | "signup">("login")
  const [prefillEmail, setPrefillEmail] = useState("")
  const [section, setSection] = useState<AccountSection>(initialSection)

  // Add Address Form
  const [showAddAddr, setShowAddAddr] = useState(false)
  const [mapModalVisible, setMapModalVisible] = useState(false)
  const [addrSubmitted, setAddrSubmitted] = useState(false)
  const [street, setStreet] = useState("")
  const [city, setCity] = useState("")
  const [stateName, setStateName] = useState("")
  const [postalCode, setPostalCode] = useState("")
  const [addressLatitude, setAddressLatitude] = useState<number | null>(null)
  const [addressLongitude, setAddressLongitude] = useState<number | null>(null)

  // Profile Edit
  const [editName, setEditName] = useState(user?.name || "")
  const [editPhone, setEditPhone] = useState(user?.phone || "")
  const [statusMsg, setStatusMsg] = useState("")

  useEffect(() => {
    if (!isActive || !onRegisterBackHandler) return
    onRegisterBackHandler(() => {
      if (!user) {
        if (authScreen === "signup") {
          setAuthScreen("login")
          return true
        }
        return false
      }
      if (mapModalVisible) {
        setMapModalVisible(false)
        return true
      }
      if (showAddAddr) {
        setShowAddAddr(false)
        return true
      }
      if (section !== "orders") {
        setSection("orders")
        return true
      }
      return false
    })
  }, [authScreen, isActive, mapModalVisible, onRegisterBackHandler, section, showAddAddr, user])

  useEffect(() => {
    setSection(initialSection)
  }, [initialSection])

  useEffect(() => {
    if (user) {
      setEditName(user.name)
      setEditPhone(user.phone || "")
    }
  }, [user])

  useEffect(() => {
    if (syncCompletedCount > 0 && user) {
      void refreshCustomerData(true)
    }
  }, [refreshCustomerData, syncCompletedCount, user])

  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: tokens.background }}>
        <CustomerHeader
          title="Account & Sign In"
          subtitle="Sign in or create an account"
          onGoSearch={onGoShop}
        />
        {pendingLabel ? (
          <View
            style={{
              marginHorizontal: 14,
              marginTop: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: tokens.radius,
              borderWidth: 1,
              borderColor: tokens.accent,
              backgroundColor: tokens.sidebarAccent,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
              {pendingLabel}
            </Text>
          </View>
        ) : null}
        {authScreen === "login" ? (
          <LoginScreen
            initialEmail={prefillEmail}
            onGoSignup={() => setAuthScreen("signup")}
            onSuccess={() => setSection("orders")}
          />
        ) : (
          <SignupScreen
            onGoLogin={(email) => {
              if (email) setPrefillEmail(email)
              setAuthScreen("login")
            }}
            onSignedUp={() => setSection("orders")}
          />
        )}
      </View>
    )
  }

  const addAddress = async () => {
    setAddrSubmitted(true)
    setStatusMsg("")
    if (!street.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      setStatusMsg("Please fill all required address fields.")
      return
    }
    const res = await authFetch("/api/account/addresses", {
      method: "POST",
      body: JSON.stringify({
        street: street.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: "India",
        latitude: addressLatitude,
        longitude: addressLongitude,
        isDefault: addresses.length === 0,
      }),
    })
    if (res.ok) {
      const created = await res.json().catch(() => null)
      if (created?.id) prependAddress(created)
      setStreet("")
      setCity("")
      setStateName("")
      setPostalCode("")
      setAddressLatitude(null)
      setAddressLongitude(null)
      setShowAddAddr(false)
    }
  }

  const deleteAddress = async (id: string) => {
    await authFetch(`/api/account/addresses/${id}`, { method: "DELETE" }).catch(() => undefined)
    removeAddressLocally(id)
  }

  const saveProfile = async () => {
    setStatusMsg("")
    const res = await authFetch("/api/account/profile", {
      method: "PATCH",
      body: JSON.stringify({ name: editName.trim(), phone: editPhone.trim() }),
    })
    if (res.ok) {
      setStatusMsg("Profile saved.")
    } else {
      setStatusMsg("Could not update profile.")
    }
  }

  const renderStepper = (status: string, isCustom: boolean) => {
    if (status === "CANCELLED") {
      return <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.destructive }}>Cancelled</Text>
    }
    const steps = isCustom ? CUSTOM_STEPS : READY_STEPS
    const idx = Math.max(0, steps.indexOf(status))
    return (
      <View style={styles.stepperRow}>
        {steps.map((s, i) => (
          <View key={s} style={{ flex: 1, gap: 3 }}>
            <View
              style={[
                styles.stepBar,
                { backgroundColor: i <= idx ? tokens.accent : tokens.secondary },
              ]}
            />
            <Text
              style={{
                fontSize: 9,
                fontWeight: i <= idx ? "700" : "400",
                color: i <= idx ? tokens.foreground : tokens.mutedForeground,
              }}
              numberOfLines={1}
            >
              {s.replace(/_/g, " ")}
            </Text>
          </View>
        ))}
      </View>
    )
  }

  const initials = (user.name || "U")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <CustomerHeader
        title={user.name}
        subtitle={user.email}
        onGoSearch={onGoShop}
        onGoNotifications={() => setSection("notifications")}
      />
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {[
            { key: "orders" as const, label: "Orders & Tracking", icon: Package },
            { key: "addresses" as const, label: "Addresses", icon: MapPin },
            { key: "measurements" as const, label: "Measurements", icon: Ruler },
            {
              key: "notifications" as const,
              label: unreadCount > 0 ? `Alerts (${unreadCount})` : "Alerts",
              icon: Bell,
            },
            { key: "profile" as const, label: "Profile & App", icon: User },
          ].map((item) => {
            const Icon = item.icon
            const active = section === item.key
            return (
              <Pressable
                key={item.key}
                onPress={() => setSection(item.key)}
                style={[
                  styles.tabPill,
                  {
                    backgroundColor: active ? tokens.primary : tokens.card,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Icon size={13} color={active ? tokens.primaryForeground : tokens.foreground} />
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color: active ? tokens.primaryForeground : tokens.foreground,
                  }}
                >
                  {item.label}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void Promise.all([refreshCustomerData(false), refreshNotifications()])
            }}
            tintColor={tokens.accent}
          />
        }
      >
        <AddressMapPickerModal
          visible={mapModalVisible}
          onClose={() => setMapModalVisible(false)}
          onConfirm={(picked) => {
            setStreet(picked.street)
            if (picked.city) setCity(picked.city)
            if (picked.state) setStateName(picked.state)
            if (picked.postalCode) setPostalCode(picked.postalCode)
            setAddressLatitude(picked.lat)
            setAddressLongitude(picked.lng)
          }}
        />
        {section === "orders" ? (
          loading && readyOrders.length === 0 && customOrders.length === 0 ? (
            <ActivityIndicator color={tokens.accent} />
          ) : (
            <View style={{ gap: 12 }}>
              {customOrders.length === 0 && readyOrders.length === 0 ? (
                <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                  <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
                    No orders placed yet. Explore Shop or Custom Tailoring to place your first order.
                  </Text>
                </View>
              ) : null}

              {customOrders.map((order) => (
                <View
                  key={order.id}
                  style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.accent }}>CUSTOM TAILORING</Text>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>
                        {order.stitchingService}
                      </Text>
                      {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
                        <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.accent }}>
                          Req: {order.specialRequirements.map((r) => r.name).join(", ")}
                        </Text>
                      ) : null}
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        {[
                          order.cutterName ? `Cutter: ${order.cutterName}` : null,
                          `Tailor: ${order.assignment?.tailor?.name || "Awaiting assignment"}`,
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                      Rs. {order.price.toLocaleString("en-IN")}
                    </Text>
                  </View>
                  {order.fabricImage || order.completedImage ? (
                    <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                      {order.fabricImage ? (
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={{ height: 78, borderRadius: Math.max(6, tokens.radius - 2), overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                            <ProductImage image={order.fabricImage} iconSize={16} />
                          </View>
                          <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>Fabric Photo</Text>
                        </View>
                      ) : null}
                      {order.completedImage ? (
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={{ height: 78, borderRadius: Math.max(6, tokens.radius - 2), overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                            <ProductImage image={order.completedImage} iconSize={16} />
                          </View>
                          <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>Completed Garment</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                  {renderStepper(order.status, true)}
                </View>
              ))}

              {readyOrders.map((order) => (
                <View
                  key={order.id}
                  style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.mutedForeground }}>READY-MADE</Text>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>
                        #{order.orderNumber}
                      </Text>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        {formatDisplayDate(order.createdAt)}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                      Rs. {order.totalAmount.toLocaleString("en-IN")}
                    </Text>
                  </View>
                  {renderStepper(order.status, false)}
                </View>
              ))}
            </View>
          )
        ) : section === "addresses" ? (
          <View style={{ gap: 12 }}>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Saved Addresses</Text>
              <Pressable onPress={() => setShowAddAddr((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Plus size={15} color={tokens.accent} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                  {showAddAddr ? "Cancel" : "Add Address"}
                </Text>
              </Pressable>
            </View>

            {showAddAddr ? (
              <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Pressable
                  onPress={() => setMapModalVisible(true)}
                  style={[
                    styles.outlineBtn,
                    { borderColor: tokens.accent, backgroundColor: tokens.sidebarAccent, borderRadius: tokens.radius },
                  ]}
                >
                  <MapPin size={15} color={tokens.accent} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>Select Address on Map</Text>
                </Pressable>
                <UnderlineInput
                  label="Street"
                  required
                  value={street}
                  onChangeText={setStreet}
                  placeholder="House / Street"
                  errorText={addrSubmitted && !street.trim() ? "Street address is required." : ""}
                />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput
                      label="City"
                      required
                      value={city}
                      onChangeText={setCity}
                      placeholder="City"
                      errorText={addrSubmitted && !city.trim() ? "City is required." : ""}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput
                      label="State"
                      required
                      value={stateName}
                      onChangeText={setStateName}
                      placeholder="State"
                      errorText={addrSubmitted && !stateName.trim() ? "State is required." : ""}
                    />
                  </View>
                </View>
                <UnderlineInput
                  label="Postal Code"
                  required
                  value={postalCode}
                  onChangeText={setPostalCode}
                  placeholder="560001"
                  keyboardType="numeric"
                  errorText={addrSubmitted && !postalCode.trim() ? "Postal code is required." : ""}
                />
                <Pressable onPress={() => void addAddress()} style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Save Address</Text>
                </Pressable>
              </View>
            ) : null}

            {addresses.length === 0 ? (
              <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>No saved addresses yet.</Text>
              </View>
            ) : (
              addresses.map((addr) => (
                <View
                  key={addr.id}
                  style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      {addr.isDefault ? (
                        <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.accent }}>DEFAULT</Text>
                      ) : null}
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{addr.street}</Text>
                      <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                        {addr.city}, {addr.state} {addr.postalCode}, {addr.country}
                      </Text>
                    </View>
                    <Pressable onPress={() => void deleteAddress(addr.id)} style={{ padding: 6 }}>
                      <Trash2 size={16} color={tokens.destructive} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>
        ) : section === "measurements" ? (
          <View style={{ gap: 10 }}>
            <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Saved Fit Profiles</Text>
            {measurements.length === 0 ? (
              <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
                  No saved measurements yet. Measurements entered during Custom Tailoring will appear here.
                </Text>
              </View>
            ) : (
              measurements.map((m) => (
                <View key={m.id} style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{m.name}</Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                    {[
                      m.chest ? `Chest ${m.chest}"` : null,
                      m.waist ? `Waist ${m.waist}"` : null,
                      m.shoulder ? `Shoulder ${m.shoulder}"` : null,
                      m.garmentLength ? `Length ${m.garmentLength}"` : null,
                    ]
                      .filter(Boolean)
                      .join(" • ") || "Saved profile"}
                  </Text>
                </View>
              ))
            )}
          </View>
        ) : section === "notifications" ? (
          <View style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Notifications</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Pressable onPress={() => void sendTestNotification()}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Test Alert</Text>
                </Pressable>
                {unreadCount > 0 ? (
                  <Pressable onPress={() => void markAllNotificationsRead()}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Mark all read</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
            {notifications.length === 0 ? (
              <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>No notifications yet.</Text>
              </View>
            ) : (
              notifications.map((n) => (
                <View
                  key={n.id}
                  style={[
                    styles.card,
                    {
                      backgroundColor: n.isRead ? tokens.card : tokens.sidebarAccent,
                      borderColor: tokens.border,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{n.title}</Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{n.message}</Text>
                </View>
              ))
            )}
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>Edit Profile</Text>
              {statusMsg ? <Text style={{ fontSize: 12, color: tokens.accent }}>{statusMsg}</Text> : null}
              <UnderlineInput label="Full Name" required value={editName} onChangeText={setEditName} />
              <UnderlineInput
                label="Mobile Number"
                required
                value={editPhone}
                onChangeText={setEditPhone}
                keyboardType="phone-pad"
              />
              <Pressable onPress={() => void saveProfile()} style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Save Profile</Text>
              </Pressable>
            </View>

            {biometricSupported ? (
              <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <View style={styles.rowBetween}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
                    <Fingerprint size={20} color={tokens.accent} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                        Biometric Sign-In
                      </Text>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        Unlock your account quickly using fingerprint or face unlock.
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={biometricEnabled}
                    onValueChange={(next) => void toggleBiometrics(next)}
                    trackColor={{ false: tokens.border, true: tokens.accent }}
                    thumbColor={tokens.card}
                  />
                </View>
              </View>
            ) : null}

            <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                TailorHub Android v{currentVersionName}
              </Text>
              {updateError ? <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>{updateError}</Text> : null}
              <Pressable
                disabled={checkingUpdate}
                onPress={() => void checkForUpdates(true)}
                style={[styles.outlineBtn, { borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <RefreshCw size={14} color={tokens.foreground} />
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
                  {checkingUpdate ? "Checking..." : "Check for App Update"}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void logout()}
                style={[styles.outlineBtn, { borderColor: tokens.destructive, borderRadius: tokens.radius }]}
              >
                <LogOut size={14} color={tokens.destructive} />
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.destructive }}>Sign Out</Text>
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  tabRow: {
    gap: 8,
  },
  tabPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  scrollBody: {
    padding: 14,
    gap: 12,
    paddingBottom: 118,
  },
  card: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  stepperRow: {
    flexDirection: "row",
    gap: 4,
    marginTop: 4,
  },
  stepBar: {
    height: 4,
    borderRadius: 999,
  },
  primaryBtn: {
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  outlineBtn: {
    height: 42,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
})
