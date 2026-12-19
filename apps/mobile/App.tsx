import React, { useState } from "react"
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native"
import { StatusBar } from "expo-status-bar"
import { BlurView } from "expo-blur"
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"
import { Download, Home, Scissors, ShoppingBag, Store, User } from "lucide-react-native"
import { MobileThemeProvider, useMobileTheme } from "./src/context/ThemeContext"
import { AuthProvider, useAuth } from "./src/context/AuthContext"
import { CartWishlistProvider, useCartWishlist } from "./src/context/CartWishlistContext"
import {
  NotificationAndUpdateProvider,
  useNotificationsAndUpdate,
} from "./src/context/NotificationAndUpdateContext"
import { CustomerHomeScreen } from "./src/screens/CustomerHomeScreen"
import { CustomerShopScreen } from "./src/screens/CustomerShopScreen"
import { CustomerCustomOrderScreen } from "./src/screens/CustomerCustomOrderScreen"
import { CustomerBagScreen } from "./src/screens/CustomerBagScreen"
import { CustomerAccountScreen } from "./src/screens/CustomerAccountScreen"
import { RoleDashboardScreen } from "./src/screens/RoleDashboardScreen"
import { AnimatedPressable, FadeSlideView } from "./src/components/Motion"

type CustomerTab = "home" | "shop" | "custom" | "bag" | "account"

function AppUpdateModal() {
  const { tokens } = useMobileTheme()
  const insets = useSafeAreaInsets()
  const {
    availableUpdate,
    updateModalVisible,
    dismissUpdateModal,
    downloadingUpdate,
    downloadProgress,
    updateError,
    downloadAndInstallUpdate,
  } = useNotificationsAndUpdate()

  if (!availableUpdate || !updateModalVisible) return null

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={dismissUpdateModal}>
      <Pressable
        style={[
          styles.updateBackdrop,
          {
            paddingTop: Math.max(insets.top + 16, 24),
            paddingBottom: Math.max(insets.bottom + 24, 28),
          },
        ]}
        onPress={() => {
          if (!availableUpdate.isMandatory && !downloadingUpdate) dismissUpdateModal()
        }}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.updateCard,
            { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius + 4 },
          ]}
        >
          <View style={[styles.updateIcon, { backgroundColor: tokens.sidebarAccent }]}>
            <Download size={20} color={tokens.sidebarAccentForeground} />
          </View>
          <Text style={{ fontSize: 18, fontWeight: "700", color: tokens.foreground }}>
            Update Available (v{availableUpdate.versionName})
          </Text>
          <Text style={{ fontSize: 13, lineHeight: 19, color: tokens.mutedForeground }}>
            {availableUpdate.releaseNotes || "A new TailorHub Android release is ready to install."}
          </Text>

          {downloadingUpdate ? (
            <View style={{ gap: 6, width: "100%" }}>
              <View style={[styles.progressTrack, { backgroundColor: tokens.secondary }]}>
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: tokens.accent, width: `${Math.round(downloadProgress * 100)}%` },
                  ]}
                />
              </View>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground, textAlign: "center" }}>
                Downloading APK... {Math.round(downloadProgress * 100)}%
              </Text>
            </View>
          ) : null}

          {updateError ? (
            <Text style={{ fontSize: 12, color: tokens.destructive }}>{updateError}</Text>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10, width: "100%", marginTop: 4 }}>
            {!availableUpdate.isMandatory ? (
              <Pressable
                disabled={downloadingUpdate}
                onPress={dismissUpdateModal}
                style={[styles.updateBtnOutline, { borderColor: tokens.border, borderRadius: tokens.radius }]}
              >
                <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Later</Text>
              </Pressable>
            ) : null}
            <Pressable
              disabled={downloadingUpdate}
              onPress={() => void downloadAndInstallUpdate()}
              style={[
                styles.updateBtnPrimary,
                { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: downloadingUpdate ? 0.7 : 1 },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                {downloadingUpdate ? "Downloading..." : "Update Now"}
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

function AppShell() {
  const { tokens, isDark } = useMobileTheme()
  const { user, hydrating } = useAuth()
  const { cartCount } = useCartWishlist()

  const [tab, setTab] = useState<CustomerTab>("home")
  const [shopCategory, setShopCategory] = useState("All")
  const [customServiceKey, setCustomServiceKey] = useState<string | undefined>(undefined)
  const [accountSection, setAccountSection] = useState<"orders" | "notifications">("orders")
  const [staffPreviewingStore, setStaffPreviewingStore] = useState(false)

  const isStaff = Boolean(user && user.role !== "CUSTOMER")

  return (
    <SafeAreaView
      style={[styles.safeRoot, { backgroundColor: tokens.background }]}
      edges={["top", "bottom"]}
    >
      <StatusBar style={isDark ? "light" : "dark"} />
      <AppUpdateModal />

      {hydrating ? (
        <View style={styles.loaderCenter}>
          <ActivityIndicator size="large" color={tokens.accent} />
        </View>
      ) : isStaff && !staffPreviewingStore ? (
        /* Admin, Tailor, Cutter, Accountant, Customer Care: Dedicated RoleShell (NO Customer Bottom Bar) */
        <RoleDashboardScreen
          onViewStorefront={() => setStaffPreviewingStore(true)}
          onLoggedOut={() => {
            setStaffPreviewingStore(false)
            setTab("account")
          }}
        />
      ) : (
        /* Customer & Guest E-Commerce Experience + Stylish Floating 5-Tab Bottom Bar */
        <View style={{ flex: 1 }}>
          {isStaff && staffPreviewingStore ? (
            <Pressable
              onPress={() => setStaffPreviewingStore(false)}
              style={[styles.returnStaffBanner, { backgroundColor: tokens.primary }]}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
                Return to {user?.roleLabel} Console
              </Text>
            </Pressable>
          ) : null}

          <FadeSlideView triggerKey={tab} style={{ flex: 1 }} distance={8} duration={210}>
            {tab === "home" ? (
              <CustomerHomeScreen
                onGoShop={(cat) => {
                  setShopCategory(cat || "All")
                  setTab("shop")
                }}
                onGoCustom={(serviceKey) => {
                  setCustomServiceKey(serviceKey)
                  setTab("custom")
                }}
                onGoBag={() => setTab("bag")}
                onGoNotifications={() => {
                  setAccountSection("notifications")
                  setTab("account")
                }}
              />
            ) : tab === "shop" ? (
              <CustomerShopScreen initialCategory={shopCategory} onGoBag={() => setTab("bag")} />
            ) : tab === "custom" ? (
              <CustomerCustomOrderScreen
                initialServiceKey={customServiceKey}
                onRequireLogin={() => {
                  setAccountSection("orders")
                  setTab("account")
                }}
                onOrderCreated={() => {
                  setAccountSection("orders")
                  setTab("account")
                }}
              />
            ) : tab === "bag" ? (
              <CustomerBagScreen
                onRequireLogin={() => {
                  setAccountSection("orders")
                  setTab("account")
                }}
                onOrderPlaced={() => {
                  setAccountSection("orders")
                  setTab("account")
                }}
                onGoShop={() => setTab("shop")}
              />
            ) : (
              <CustomerAccountScreen initialSection={accountSection} />
            )}
          </FadeSlideView>

          {/* Frosted Glass Floating Pill Bottom Bar (ONLY for Customers & Guests) */}
          {!isStaff ? (
            <View pointerEvents="box-none" style={styles.floatingDockWrap}>
              <View
                style={[
                  styles.glassShell,
                  {
                    borderColor: isDark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.75)",
                  },
                ]}
              >
                <BlurView
                  intensity={isDark ? 70 : 90}
                  tint={isDark ? "dark" : "light"}
                  experimentalBlurMethod="dimezisBlurView"
                  style={[
                    styles.floatingDock,
                    {
                      backgroundColor: isDark ? "rgba(18,18,22,0.72)" : "rgba(255,255,255,0.68)",
                    },
                  ]}
                >
                  {[
                    { key: "home" as const, label: "Home", icon: Home },
                    { key: "shop" as const, label: "Shop", icon: Store },
                    { key: "custom" as const, label: "Custom", icon: Scissors },
                    { key: "bag" as const, label: "Bag", icon: ShoppingBag, badge: cartCount },
                    { key: "account" as const, label: user ? "Account" : "Sign In", icon: User },
                  ].map((item) => {
                    const Icon = item.icon
                    const active = tab === item.key

                    return (
                      <AnimatedPressable
                        key={item.key}
                        scaleTo={0.92}
                        onPress={() => {
                          if (item.key === "account") setAccountSection("orders")
                          setTab(item.key)
                        }}
                        style={[
                          styles.dockTab,
                          active && {
                            backgroundColor: isDark
                              ? "rgba(229,169,124,0.18)"
                              : "rgba(179,91,40,0.13)",
                            borderRadius: 20,
                          },
                        ]}
                      >
                        <View>
                          <Icon
                            size={18}
                            color={active ? tokens.sidebarAccentForeground : tokens.mutedForeground}
                          />
                          {typeof item.badge === "number" && item.badge > 0 ? (
                            <View style={[styles.cartBadge, { backgroundColor: tokens.accent }]}>
                              <Text style={{ fontSize: 9, fontWeight: "700", color: tokens.accentForeground }}>
                                {item.badge > 99 ? "99+" : item.badge}
                              </Text>
                            </View>
                          ) : null}
                        </View>
                        <Text
                          style={{
                            fontSize: 10,
                            fontWeight: active ? "700" : "500",
                            color: active ? tokens.sidebarAccentForeground : tokens.mutedForeground,
                          }}
                        >
                          {item.label}
                        </Text>
                      </AnimatedPressable>
                    )
                  })}
                </BlurView>
              </View>
            </View>
          ) : null}
        </View>
      )}
    </SafeAreaView>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MobileThemeProvider>
        <AuthProvider>
          <CartWishlistProvider>
            <NotificationAndUpdateProvider>
              <AppShell />
            </NotificationAndUpdateProvider>
          </CartWishlistProvider>
        </AuthProvider>
      </MobileThemeProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
  },
  loaderCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  returnStaffBanner: {
    paddingVertical: 8,
    alignItems: "center",
  },
  floatingDockWrap: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 10,
  },
  glassShell: {
    borderRadius: 28,
    overflow: "hidden",
    borderWidth: 1,
    elevation: 12,
    shadowColor: "#000000",
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
  },
  floatingDock: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  dockTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 2,
  },
  featuredTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    gap: 2,
  },
  cartBadge: {
    position: "absolute",
    top: -5,
    right: -9,
    minWidth: 15,
    height: 15,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  updateBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  updateCard: {
    width: "100%",
    maxWidth: 360,
    borderWidth: 1,
    padding: 20,
    gap: 10,
    alignItems: "center",
  },
  updateIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  progressTrack: {
    width: "100%",
    height: 6,
    borderRadius: 999,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
  },
  updateBtnOutline: {
    flex: 1,
    height: 42,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  updateBtnPrimary: {
    flex: 1.5,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
})
