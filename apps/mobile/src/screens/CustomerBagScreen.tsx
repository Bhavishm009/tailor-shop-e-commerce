import React, { useCallback, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { CheckCircle2, Heart, MapPin, Plus, ShoppingBag, Trash2 } from "lucide-react-native"
import type { AddressItem } from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useCartWishlist } from "../context/CartWishlistContext"
import { UnderlineInput } from "../components/UnderlineInput"
import { ProductImage } from "../components/ProductImage"

export function CustomerBagScreen({
  onRequireLogin,
  onOrderPlaced,
  onGoShop,
}: {
  onRequireLogin: () => void
  onOrderPlaced: () => void
  onGoShop: () => void
}) {
  const { tokens } = useMobileTheme()
  const { user, authFetch } = useAuth()
  const {
    cart,
    wishlist,
    cartCount,
    wishlistCount,
    subtotal,
    updateQuantity,
    removeFromCart,
    clearCart,
    toggleWishlist,
    moveWishlistToCart,
  } = useCartWishlist()

  const [tab, setTab] = useState<"cart" | "wishlist">("cart")
  const [addresses, setAddresses] = useState<AddressItem[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [showAddAddress, setShowAddAddress] = useState(false)
  const [street, setStreet] = useState("")
  const [city, setCity] = useState("")
  const [stateName, setStateName] = useState("")
  const [postalCode, setPostalCode] = useState("")
  const [savingAddr, setSavingAddr] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState("")

  const shipping = subtotal >= 1999 || subtotal === 0 ? 0 : 99
  const tax = Math.round(subtotal * 0.05)
  const grandTotal = subtotal + shipping + tax

  const loadAddresses = useCallback(async () => {
    if (!user) return
    try {
      const res = await authFetch("/api/account/addresses")
      if (!res.ok) return
      const data = (await res.json()) as AddressItem[]
      if (Array.isArray(data)) {
        setAddresses(data)
        const def = data.find((a) => a.isDefault) || data[0]
        if (def) setSelectedAddressId(def.id)
      }
    } catch {
      // ignore offline
    }
  }, [authFetch, user])

  useEffect(() => {
    void loadAddresses()
  }, [loadAddresses])

  const saveAddress = async () => {
    setError("")
    if (!street.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      setError("Fill street, city, state, and postal code.")
      return
    }
    setSavingAddr(true)
    try {
      const res = await authFetch("/api/account/addresses", {
        method: "POST",
        body: JSON.stringify({
          street: street.trim(),
          city: city.trim(),
          state: stateName.trim(),
          postalCode: postalCode.trim(),
          country: "India",
          isDefault: addresses.length === 0,
        }),
      })
      const created = (await res.json().catch(() => ({}))) as AddressItem & { error?: string }
      if (!res.ok || !created.id) {
        setError(created.error || "Could not save address.")
        return
      }
      setAddresses((prev) => [created, ...prev])
      setSelectedAddressId(created.id)
      setShowAddAddress(false)
      setStreet("")
      setCity("")
      setStateName("")
      setPostalCode("")
    } finally {
      setSavingAddr(false)
    }
  }

  const placeOrder = async () => {
    setError("")
    if (!user) {
      onRequireLogin()
      return
    }
    if (cart.length === 0) return
    if (!selectedAddressId) {
      setError("Select or add a delivery address first.")
      return
    }
    setPlacing(true)
    try {
      const res = await authFetch("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          addressId: selectedAddressId,
          totalAmount: grandTotal,
          items: cart.map((item) => ({
            productId: item.id,
            quantity: item.quantity,
            price: item.price,
          })),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setError(data.error || "Could not place order.")
        return
      }
      clearCart()
      onOrderPlaced()
    } finally {
      setPlacing(false)
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      {/* Segmented Header */}
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Text style={[styles.title, { color: tokens.foreground }]}>Bag &amp; Saved</Text>
        <View style={[styles.segmentBar, { backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}>
          <Pressable
            onPress={() => setTab("cart")}
            style={[
              styles.segmentBtn,
              tab === "cart" && { backgroundColor: tokens.card, borderRadius: Math.max(6, tokens.radius - 2) },
            ]}
          >
            <ShoppingBag size={14} color={tab === "cart" ? tokens.accent : tokens.mutedForeground} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: tab === "cart" ? tokens.foreground : tokens.mutedForeground }}>
              Cart ({cartCount})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setTab("wishlist")}
            style={[
              styles.segmentBtn,
              tab === "wishlist" && { backgroundColor: tokens.card, borderRadius: Math.max(6, tokens.radius - 2) },
            ]}
          >
            <Heart size={14} color={tab === "wishlist" ? tokens.accent : tokens.mutedForeground} />
            <Text style={{ fontSize: 13, fontWeight: "700", color: tab === "wishlist" ? tokens.foreground : tokens.mutedForeground }}>
              Wishlist ({wishlistCount})
            </Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.alert, { borderColor: tokens.destructive, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={{ color: tokens.destructive, fontSize: 13 }}>{error}</Text>
          </View>
        ) : null}

        {tab === "wishlist" ? (
          wishlist.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Heart size={28} color={tokens.mutedForeground} />
              <Text style={{ fontSize: 14, color: tokens.mutedForeground }}>No saved wishlist items yet.</Text>
              <Pressable onPress={onGoShop} style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, paddingHorizontal: 18 }]}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Browse Store</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {wishlist.map((item) => (
                <View
                  key={item.id}
                  style={[styles.itemCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={[styles.thumb, { backgroundColor: tokens.secondary }]}>
                    <ProductImage image={item.image} iconSize={16} />
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                      Rs. {item.price.toLocaleString("en-IN")}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => moveWishlistToCart(item)}
                    style={[styles.smallBtn, { backgroundColor: tokens.primary, borderRadius: 8 }]}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.primaryForeground }}>Move to Bag</Text>
                  </Pressable>
                  <Pressable onPress={() => toggleWishlist(item)} style={{ padding: 6 }}>
                    <Trash2 size={16} color={tokens.destructive} />
                  </Pressable>
                </View>
              ))}
            </View>
          )
        ) : cart.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <ShoppingBag size={28} color={tokens.mutedForeground} />
            <Text style={{ fontSize: 14, color: tokens.mutedForeground }}>Your shopping bag is empty.</Text>
            <Pressable onPress={onGoShop} style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, paddingHorizontal: 18 }]}>
              <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Explore Products</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 14 }}>
            {/* Free Shipping Progress */}
            <View style={[styles.shipBanner, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.sidebarAccentForeground }}>
                {subtotal >= 1999
                  ? "Free doorstep shipping unlocked!"
                  : `Add Rs. ${(1999 - subtotal).toLocaleString("en-IN")} more for free shipping.`}
              </Text>
            </View>

            {/* Cart Items */}
            <View style={{ gap: 10 }}>
              {cart.map((item) => (
                <View
                  key={item.id}
                  style={[styles.itemCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}
                >
                  <View style={[styles.thumb, { backgroundColor: tokens.secondary }]}>
                    <ProductImage image={item.image} iconSize={16} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                      {item.name}
                    </Text>
                    {item.size ? (
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>Size: {item.size}</Text>
                    ) : null}
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                      Rs. {(item.price * item.quantity).toLocaleString("en-IN")}
                    </Text>
                  </View>
                  <View style={[styles.qtyBox, { borderColor: tokens.border, backgroundColor: tokens.background }]}>
                    <Pressable onPress={() => updateQuantity(item.id, item.quantity - 1)} style={styles.qtyBtn}>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>-</Text>
                    </Pressable>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground, minWidth: 18, textAlign: "center" }}>
                      {item.quantity}
                    </Text>
                    <Pressable onPress={() => updateQuantity(item.id, item.quantity + 1)} style={styles.qtyBtn}>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>+</Text>
                    </Pressable>
                  </View>
                  <Pressable onPress={() => removeFromCart(item.id)} style={{ padding: 4 }}>
                    <Trash2 size={16} color={tokens.destructive} />
                  </Pressable>
                </View>
              ))}
            </View>

            {/* Saved Address Picker */}
            {user ? (
              <View style={[styles.box, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <View style={styles.boxHead}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MapPin size={15} color={tokens.accent} />
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Delivery Address</Text>
                  </View>
                  <Pressable onPress={() => setShowAddAddress((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Plus size={14} color={tokens.accent} />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                      {showAddAddress ? "Cancel" : "Add New"}
                    </Text>
                  </Pressable>
                </View>

                {showAddAddress ? (
                  <View style={{ gap: 10 }}>
                    <UnderlineInput label="Street" value={street} onChangeText={setStreet} placeholder="House / Street" />
                    <View style={{ flexDirection: "row", gap: 10 }}>
                      <View style={{ flex: 1 }}>
                        <UnderlineInput label="City" value={city} onChangeText={setCity} placeholder="City" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <UnderlineInput label="State" value={stateName} onChangeText={setStateName} placeholder="State" />
                      </View>
                    </View>
                    <UnderlineInput label="Postal Code" value={postalCode} onChangeText={setPostalCode} placeholder="560001" keyboardType="numeric" />
                    <Pressable
                      disabled={savingAddr}
                      onPress={() => void saveAddress()}
                      style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>
                        {savingAddr ? "Saving..." : "Save Address"}
                      </Text>
                    </Pressable>
                  </View>
                ) : addresses.length === 0 ? (
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>No saved address yet. Tap Add New above.</Text>
                ) : (
                  <View style={{ gap: 8 }}>
                    {addresses.map((addr) => {
                      const selected = addr.id === selectedAddressId
                      return (
                        <Pressable
                          key={addr.id}
                          onPress={() => setSelectedAddressId(addr.id)}
                          style={[
                            styles.addrOption,
                            {
                              backgroundColor: tokens.background,
                              borderColor: selected ? tokens.accent : tokens.border,
                              borderRadius: Math.max(8, tokens.radius - 2),
                            },
                          ]}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{addr.street}</Text>
                            <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                              {addr.city}, {addr.state} {addr.postalCode}
                            </Text>
                          </View>
                          {selected ? <CheckCircle2 size={16} color={tokens.accent} /> : null}
                        </Pressable>
                      )
                    })}
                  </View>
                )}
              </View>
            ) : null}

            {/* Summary & Place Order */}
            <View style={[styles.box, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <View style={styles.sumRow}>
                <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>Subtotal</Text>
                <Text style={{ color: tokens.foreground, fontSize: 13 }}>Rs. {subtotal.toLocaleString("en-IN")}</Text>
              </View>
              <View style={styles.sumRow}>
                <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>Shipping</Text>
                <Text style={{ color: tokens.foreground, fontSize: 13 }}>{shipping === 0 ? "Free" : `Rs. ${shipping}`}</Text>
              </View>
              <View style={styles.sumRow}>
                <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>Estimated Tax (5%)</Text>
                <Text style={{ color: tokens.foreground, fontSize: 13 }}>Rs. {tax.toLocaleString("en-IN")}</Text>
              </View>
              <View style={[styles.sumRow, { borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 8, marginTop: 2 }]}>
                <Text style={{ color: tokens.foreground, fontSize: 15, fontWeight: "700" }}>Total</Text>
                <Text style={{ color: tokens.accent, fontSize: 16, fontWeight: "700" }}>
                  Rs. {grandTotal.toLocaleString("en-IN")}
                </Text>
              </View>

              <Pressable
                disabled={placing}
                onPress={() => void placeOrder()}
                style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 6 }]}
              >
                {placing ? (
                  <ActivityIndicator color={tokens.primaryForeground} />
                ) : (
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                    {user ? "Place Order" : "Sign In to Checkout"}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        )}
      </ScrollView>
    </View>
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
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  segmentBar: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  scrollBody: {
    padding: 14,
    gap: 12,
    paddingBottom: 118,
  },
  alert: {
    borderWidth: 1,
    padding: 12,
  },
  emptyCard: {
    borderWidth: 1,
    padding: 28,
    alignItems: "center",
    gap: 12,
  },
  shipBanner: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemCard: {
    borderWidth: 1,
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  thumb: {
    width: 54,
    height: 54,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  fillImg: {
    width: "100%",
    height: "100%",
  },
  qtyBox: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 8,
  },
  qtyBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  box: {
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  boxHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  addrOption: {
    borderWidth: 1,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  primaryBtn: {
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
})
