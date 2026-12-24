import React, { useState } from "react"
import { Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native"
import { Menu, Moon, Scissors, Search, Sun, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"

export type StorefrontSection = "home" | "features" | "blog" | "products" | "custom-stitching" | "search"
export type PublicRoute = StorefrontSection | "login" | "signup"

const NAV_LINKS: Array<{ key: StorefrontSection; label: string }> = [
  { key: "features", label: "Features" },
  { key: "blog", label: "Blog" },
  { key: "products", label: "Products" },
  { key: "custom-stitching", label: "Custom Stitching" },
]

export function BrandHeader({
  activeRoute,
  onNavigate,
  onSearchSubmit,
  onOpenDashboard,
}: {
  activeRoute: PublicRoute
  onNavigate: (route: PublicRoute) => void
  onSearchSubmit: (query: string) => void
  onOpenDashboard: () => void
}) {
  const { tokens, isDark, toggleTheme } = useMobileTheme()
  const { user } = useAuth()
  const [logoError, setLogoError] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState("")

  const submitSearch = () => {
    setMenuOpen(false)
    onSearchSubmit(query.trim())
  }

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: tokens.background,
          borderBottomColor: tokens.border,
        },
      ]}
    >
      {/* Top Bar matching GlobalNavbar mobile */}
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            setMenuOpen(false)
            onNavigate("home")
          }}
          style={styles.brandRow}
        >
          {tokens.logoUrl && !logoError ? (
            <View
              style={[
                styles.logoBox,
                {
                  backgroundColor: tokens.card,
                  borderColor: tokens.border,
                  borderWidth: 1,
                },
              ]}
            >
              <Image
                source={{ uri: tokens.logoUrl }}
                style={styles.logoImg}
                resizeMode="contain"
                onError={() => setLogoError(true)}
              />
            </View>
          ) : (
            <View style={[styles.logoBox, { backgroundColor: tokens.primary }]}>
              <Scissors size={18} color={tokens.primaryForeground} />
            </View>
          )}
          <Text style={[styles.brandTitle, { color: tokens.foreground }]} numberOfLines={1}>
            {tokens.brandName}
          </Text>
        </Pressable>

        <View style={styles.actions}>
          <Pressable
            onPress={toggleTheme}
            style={[
              styles.iconButton,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.border,
                borderRadius: Math.min(tokens.radius, 10),
              },
            ]}
            accessibilityLabel="Toggle theme"
          >
            {isDark ? <Sun size={18} color={tokens.foreground} /> : <Moon size={18} color={tokens.foreground} />}
          </Pressable>

          <Pressable
            onPress={() => setMenuOpen((prev) => !prev)}
            style={[
              styles.iconButton,
              {
                backgroundColor: tokens.card,
                borderColor: tokens.border,
                borderRadius: Math.min(tokens.radius, 10),
              },
            ]}
            accessibilityLabel="Toggle navigation menu"
          >
            {menuOpen ? <X size={19} color={tokens.foreground} /> : <Menu size={19} color={tokens.foreground} />}
          </Pressable>
        </View>
      </View>

      {/* Expandable Mobile Menu Panel matching GlobalNavbar mobileOpen */}
      {menuOpen ? (
        <View
          style={[
            styles.dropdownCard,
            {
              backgroundColor: tokens.card,
              borderColor: tokens.border,
              borderRadius: tokens.radius + 2,
            },
          ]}
        >
          {/* Search Row */}
          <View style={styles.searchRow}>
            <View style={[styles.searchInputWrap, { borderBottomColor: tokens.input }]}>
              <Search size={15} color={tokens.mutedForeground} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                onSubmitEditing={submitSearch}
                returnKeyType="search"
                placeholder="Search products, stitching..."
                placeholderTextColor={tokens.mutedForeground}
                style={[styles.searchInput, { color: tokens.foreground }]}
              />
            </View>
            <Pressable
              onPress={submitSearch}
              style={[
                styles.goBtn,
                {
                  borderColor: tokens.border,
                  backgroundColor: tokens.background,
                  borderRadius: Math.min(tokens.radius, 10),
                },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Go</Text>
            </Pressable>
          </View>

          {/* Navigation Links */}
          <View style={styles.navGrid}>
            {NAV_LINKS.map((item) => {
              const active = activeRoute === item.key
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    setMenuOpen(false)
                    onNavigate(item.key)
                  }}
                    style={[
                      styles.navLink,
                      {
                        backgroundColor: active ? tokens.sidebarAccent : "transparent",
                        borderRadius: Math.min(tokens.radius, 10),
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 14,
                        fontWeight: active ? "700" : "500",
                        color: active ? tokens.sidebarAccentForeground : tokens.foreground,
                      }}
                    >
                    {item.label}
                  </Text>
                </Pressable>
              )
            })}
          </View>

          {/* Auth / Dashboard CTA matching GlobalNavbar */}
          {user ? (
            <Pressable
              onPress={() => {
                setMenuOpen(false)
                onOpenDashboard()
              }}
              style={[
                styles.fullBtn,
                { backgroundColor: tokens.primary, borderRadius: Math.min(tokens.radius, 10) },
              ]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                Dashboard ({user.roleLabel})
              </Text>
            </Pressable>
          ) : (
            <View style={styles.authRow}>
              <Pressable
                onPress={() => {
                  setMenuOpen(false)
                  onNavigate("login")
                }}
                style={[
                  styles.halfBtn,
                  {
                    borderColor: tokens.border,
                    backgroundColor: tokens.background,
                    borderWidth: 1,
                    borderRadius: Math.min(tokens.radius, 10),
                  },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: "600", color: tokens.foreground }}>Sign In</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenuOpen(false)
                  onNavigate("signup")
                }}
                style={[
                  styles.halfBtn,
                  {
                    backgroundColor: tokens.primary,
                    borderRadius: Math.min(tokens.radius, 10),
                  },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>Sign Up</Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    borderBottomWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
    zIndex: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  logoBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  logoImg: {
    width: 30,
    height: 30,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dropdownCard: {
    marginTop: 10,
    marginBottom: 4,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderBottomWidth: 1,
    height: 40,
    paddingHorizontal: 2,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 6,
  },
  goBtn: {
    height: 38,
    paddingHorizontal: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  navGrid: {
    gap: 4,
  },
  navLink: {
    minHeight: 42,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  fullBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 18,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  authRow: {
    flexDirection: "row",
    gap: 10,
  },
  halfBtn: {
    flex: 1,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
})
