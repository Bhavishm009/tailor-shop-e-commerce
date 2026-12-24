import React, { useEffect, useRef, useState } from "react"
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
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  MapPin,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useCartWishlist } from "../context/CartWishlistContext"
import { useCustomerData } from "../context/CustomerDataContext"
import { useGuestDrafts } from "../context/GuestDraftContext"
import { CustomerHeader } from "../components/CustomerHeader"
import { AddressMapPickerModal } from "../components/AddressMapPickerModal"
import { SwipeableBottomSheet } from "../components/SwipeableBottomSheet"
import { UnderlineInput } from "../components/UnderlineInput"
import { ProductImage } from "../components/ProductImage"
import { FadeSlideView } from "../components/Motion"
import { LoginScreen } from "./LoginScreen"
import { SignupScreen } from "./SignupScreen"
import type { AddressItem } from "../types/ecommerce"

type BagViewMode = "cart" | "wishlist"
type CheckoutStep = "cart" | "address" | "auth" | "confirm"

export function CustomerBagScreen({
  onOrderPlaced,
  onGoShop,
  onGoNotifications,
  isActive = true,
  onRegisterBackHandler,
}: {
  onOrderPlaced: () => void
  onGoShop: () => void
  onGoNotifications: () => void
  isActive?: boolean
  onRegisterBackHandler?: (fn: (() => boolean) | null) => void
}) {
  const { tokens } = useMobileTheme()
  const { user, authFetch } = useAuth()
  const { addresses, prependAddress, refreshCustomerData } = useCustomerData()
  const { guestAddress, saveGuestAddress, clearPendingOrders } = useGuestDrafts()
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

  const [bagTab, setBagTab] = useState<BagViewMode>("cart")
  const [step, setStep] = useState<CheckoutStep>("cart")
  const [authSubMode, setAuthSubMode] = useState<"login" | "signup">("login")
  const [prefillEmail, setPrefillEmail] = useState("")

  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [addrSheetOpen, setAddrSheetOpen] = useState(false)
  const [showAddAddress, setShowAddAddress] = useState(false)
  const [mapModalVisible, setMapModalVisible] = useState(false)

  const [street, setStreet] = useState(guestAddress?.street || "")
  const [city, setCity] = useState(guestAddress?.city || "")
  const [stateName, setStateName] = useState(guestAddress?.state || "")
  const [postalCode, setPostalCode] = useState(guestAddress?.postalCode || "")
  const [addressLatitude, setAddressLatitude] = useState<number | null>(guestAddress?.latitude ?? null)
  const [addressLongitude, setAddressLongitude] = useState<number | null>(guestAddress?.longitude ?? null)
  const [savingAddr, setSavingAddr] = useState(false)
  const [addrSubmitted, setAddrSubmitted] = useState(false)
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!isActive || !onRegisterBackHandler) return
    onRegisterBackHandler(() => {
      if (mapModalVisible) {
        setMapModalVisible(false)
        return true
      }
      if (addrSheetOpen) {
        setAddrSheetOpen(false)
        return true
      }
      if (step === "confirm") {
        setError("")
        setStep("address")
        return true
      }
      if (step === "auth") {
        setError("")
        if (authSubMode === "signup") {
          setAuthSubMode("login")
          return true
        }
        setStep("address")
        return true
      }
      if (step === "address") {
        setError("")
        setStep("cart")
        return true
      }
      if (bagTab === "wishlist") {
        setBagTab("cart")
        return true
      }
      return false
    })
  }, [addrSheetOpen, authSubMode, bagTab, isActive, mapModalVisible, onRegisterBackHandler, step])

  const guestInitializedRef = useRef(false)
  useEffect(() => {
    if (!user && guestAddress && !guestInitializedRef.current) {
      guestInitializedRef.current = true
      if (guestAddress.street) setStreet(guestAddress.street)
      if (guestAddress.city) setCity(guestAddress.city)
      if (guestAddress.state) setStateName(guestAddress.state)
      if (guestAddress.postalCode) setPostalCode(guestAddress.postalCode)
    }
  }, [guestAddress, user])

  useEffect(() => {
    if (addresses.length > 0 && !addresses.some((a) => a.id === selectedAddressId)) {
      const def = addresses.find((a) => a.isDefault) || addresses[0]
      if (def) setSelectedAddressId(def.id)
    }
  }, [addresses, selectedAddressId])

  useEffect(() => {
    if (cart.length === 0 && step !== "cart") {
      setStep("cart")
    }
  }, [cart.length, step])

  const shipping = subtotal >= 1999 || subtotal === 0 ? 0 : 99
  const tax = Math.round(subtotal * 0.05)
  const grandTotal = subtotal + shipping + tax

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || null

  const startCheckout = () => {
    setError("")
    clearPendingOrders()
    if (user) {
      setShowAddAddress(addresses.length === 0)
    } else {
      setShowAddAddress(true)
    }
    setStep("address")
  }

  const persistNewAddressOnline = async (addrPayload: {
    street: string
    city: string
    state: string
    postalCode: string
    latitude?: number | null
    longitude?: number | null
  }): Promise<AddressItem | null> => {
    const res = await authFetch("/api/account/addresses", {
      method: "POST",
      body: JSON.stringify({
        street: addrPayload.street.trim(),
        city: addrPayload.city.trim(),
        state: addrPayload.state.trim(),
        postalCode: addrPayload.postalCode.trim(),
        country: "India",
        latitude: addrPayload.latitude ?? addressLatitude,
        longitude: addrPayload.longitude ?? addressLongitude,
        isDefault: addresses.length === 0,
      }),
    })
    const created = (await res.json().catch(() => ({}))) as AddressItem & { error?: string }
    if (!res.ok || !created.id) {
      throw new Error(created.error || "Could not save delivery address.")
    }
    prependAddress(created)
    setSelectedAddressId(created.id)
    return created
  }

  const handleSaveNewAddressAndNext = async () => {
    setAddrSubmitted(true)
    setError("")
    if (!street.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      setError("Enter or pick street, city, state, and postal code on the map.")
      return
    }

    if (!user) {
      saveGuestAddress({
        contactName: "",
        contactPhone: "",
        street: street.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: "India",
        latitude: addressLatitude,
        longitude: addressLongitude,
      })
      setStep("auth")
      return
    }

    setSavingAddr(true)
    try {
      await persistNewAddressOnline({
        street,
        city,
        state: stateName,
        postalCode,
      })
      setShowAddAddress(false)
      setStep("confirm")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save address.")
    } finally {
      setSavingAddr(false)
    }
  }

  const handleAddressContinue = async () => {
    setError("")
    if (showAddAddress || !user || !selectedAddress) {
      await handleSaveNewAddressAndNext()
      return
    }
    setStep("confirm")
  }

  const handleAuthCompletedInCheckout = async () => {
    setError("")
    // Ensure entered guest address is persisted for the newly signed-in / signed-up customer
    if (street.trim() && city.trim() && stateName.trim() && postalCode.trim()) {
      setSavingAddr(true)
      try {
        await persistNewAddressOnline({
          street,
          city,
          state: stateName,
          postalCode,
        })
      } catch {
        // user can pick/retry address in confirm or step 1
      } finally {
        setSavingAddr(false)
      }
    } else {
      await refreshCustomerData(true)
    }
    setShowAddAddress(false)
    setStep("confirm")
  }

  const placeOrder = async () => {
    setError("")
    if (cart.length === 0) return
    if (!user) {
      setStep("auth")
      return
    }
    let addrId = selectedAddressId
    if (!addrId && street.trim() && city.trim() && stateName.trim() && postalCode.trim()) {
      try {
        const created = await persistNewAddressOnline({
          street,
          city,
          state: stateName,
          postalCode,
        })
        if (created) addrId = created.id
      } catch (err) {
        setError(err instanceof Error ? err.message : "Please select a delivery address.")
        setStep("address")
        return
      }
    }
    if (!addrId) {
      setError("Select or add a delivery address first.")
      setStep("address")
      return
    }

    setPlacing(true)
    try {
      const res = await authFetch("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          addressId: addrId,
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
      clearPendingOrders()
      setStep("cart")
      void refreshCustomerData(true)
      onOrderPlaced()
    } finally {
      setPlacing(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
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

      {/* Saved Addresses Sheet (shown only on demand when user taps Change) */}
      <SwipeableBottomSheet visible={addrSheetOpen} onClose={() => setAddrSheetOpen(false)}>
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>
            Choose Saved Address
          </Text>
          {addresses.map((addr) => {
            const active = addr.id === selectedAddressId
            return (
              <Pressable
                key={addr.id}
                onPress={() => {
                  setSelectedAddressId(addr.id)
                  setShowAddAddress(false)
                  setAddrSheetOpen(false)
                }}
                style={[
                  styles.addrOption,
                  {
                    backgroundColor: active ? tokens.sidebarAccent : tokens.background,
                    borderColor: active ? tokens.accent : tokens.border,
                    borderRadius: tokens.radius,
                  },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{addr.street}</Text>
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    {addr.city}, {addr.state} {addr.postalCode}
                  </Text>
                </View>
                {active ? <CheckCircle2 size={16} color={tokens.accent} /> : null}
              </Pressable>
            )
          })}
        </View>
      </SwipeableBottomSheet>

      <CustomerHeader
        title={step === "cart" ? "Bag & Wishlist" : "Checkout"}
        subtitle={
          step === "cart"
            ? `${cartCount} in bag • ${wishlistCount} saved`
            : step === "address"
              ? "Step 1 of 2 • Delivery Address"
              : step === "auth"
                ? "Sign In or Sign Up to Continue"
                : "Step 2 of 2 • Confirm & Place Order"
        }
        onGoSearch={onGoShop}
        onGoNotifications={onGoNotifications}
      />

      {step === "cart" ? (
        <View style={[styles.header, { borderBottomColor: tokens.border }]}>
          <View style={[styles.segmentBar, { backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}>
            <Pressable
              onPress={() => setBagTab("cart")}
              style={[
                styles.segmentBtn,
                bagTab === "cart" && { backgroundColor: tokens.card, borderRadius: Math.max(6, tokens.radius - 2) },
              ]}
            >
              <ShoppingBag size={14} color={bagTab === "cart" ? tokens.accent : tokens.mutedForeground} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: bagTab === "cart" ? tokens.foreground : tokens.mutedForeground }}>
                Cart ({cartCount})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setBagTab("wishlist")}
              style={[
                styles.segmentBtn,
                bagTab === "wishlist" && { backgroundColor: tokens.card, borderRadius: Math.max(6, tokens.radius - 2) },
              ]}
            >
              <Heart size={14} color={bagTab === "wishlist" ? tokens.accent : tokens.mutedForeground} />
              <Text style={{ fontSize: 13, fontWeight: "700", color: bagTab === "wishlist" ? tokens.foreground : tokens.mutedForeground }}>
                Wishlist ({wishlistCount})
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        /* Guided Checkout Step Bar */
        <View style={[styles.stepNavBar, { borderBottomColor: tokens.border, backgroundColor: tokens.card }]}>
          <Pressable
            onPress={() => {
              setError("")
              if (step === "address") setStep("cart")
              else if (step === "auth") setStep("address")
              else setStep("address")
            }}
            style={styles.backChip}
          >
            <ArrowLeft size={14} color={tokens.foreground} />
            <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
              {step === "address" ? "Bag" : "Back"}
            </Text>
          </Pressable>

          <View style={styles.stepPills}>
            <View style={[styles.stepPill, { backgroundColor: step === "address" ? tokens.primary : tokens.secondary }]}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: step === "address" ? tokens.primaryForeground : tokens.mutedForeground }}>
                1. Address
              </Text>
            </View>
            {!user ? (
              <View style={[styles.stepPill, { backgroundColor: step === "auth" ? tokens.primary : tokens.secondary }]}>
                <Text style={{ fontSize: 11, fontWeight: "700", color: step === "auth" ? tokens.primaryForeground : tokens.mutedForeground }}>
                  2. Account
                </Text>
              </View>
            ) : null}
            <View style={[styles.stepPill, { backgroundColor: step === "confirm" ? tokens.primary : tokens.secondary }]}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: step === "confirm" ? tokens.primaryForeground : tokens.mutedForeground }}>
                {user ? "2. Confirm" : "3. Confirm"}
              </Text>
            </View>
          </View>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.alert, { borderColor: tokens.destructive, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={{ color: tokens.destructive, fontSize: 13 }}>{error}</Text>
          </View>
        ) : null}

        {step === "cart" ? (
          bagTab === "wishlist" ? (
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
            /* Clean Cart Screen: Only items + Order Summary + Checkout CTA (NO open addresses/contact picker) */
            <FadeSlideView triggerKey="bag-cart" style={{ gap: 14 }}>
              <View style={[styles.shipBanner, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.sidebarAccentForeground }}>
                  {subtotal >= 1999
                    ? "Free doorstep shipping unlocked!"
                    : `Add Rs. ${(1999 - subtotal).toLocaleString("en-IN")} more for free shipping.`}
                </Text>
              </View>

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
                      {item.color || item.size ? (
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          {[item.color, item.size ? `Size ${item.size}` : ""].filter(Boolean).join(" • ")}
                        </Text>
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
                  onPress={startCheckout}
                  style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 6, flexDirection: "row", gap: 8 }]}
                >
                  <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                    Proceed to Checkout
                  </Text>
                  <ArrowRight size={16} color={tokens.primaryForeground} />
                </Pressable>
              </View>
            </FadeSlideView>
          )
        ) : step === "address" ? (
          /* Step 1: Delivery Address (Single Selected Card + Map Picker + Add New) */
          <FadeSlideView triggerKey="checkout-addr" style={{ gap: 12 }}>
            <View style={[styles.box, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <View style={styles.boxHead}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <MapPin size={16} color={tokens.accent} />
                  <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.foreground }}>
                    Delivery Address
                  </Text>
                </View>
                {user && addresses.length > 0 ? (
                  <Pressable onPress={() => setShowAddAddress((v) => !v)} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Plus size={14} color={tokens.accent} />
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>
                      {showAddAddress ? "Use Saved" : "Add New"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {user && selectedAddress && !showAddAddress ? (
                <View style={{ gap: 10 }}>
                  <View
                    style={[
                      styles.addrOption,
                      {
                        backgroundColor: tokens.sidebarAccent,
                        borderColor: tokens.accent,
                        borderRadius: tokens.radius,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent, textTransform: "uppercase" }}>
                        {selectedAddress.isDefault ? "Default Address" : "Selected Address"}
                      </Text>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground, marginTop: 2 }}>
                        {selectedAddress.street}
                      </Text>
                      <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                        {selectedAddress.city}, {selectedAddress.state} {selectedAddress.postalCode}
                      </Text>
                    </View>
                    <CheckCircle2 size={18} color={tokens.accent} />
                  </View>

                  {addresses.length > 1 ? (
                    <Pressable
                      onPress={() => setAddrSheetOpen(true)}
                      style={[styles.outlineBtn, { borderColor: tokens.border, borderRadius: tokens.radius }]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
                        Change Address ({addresses.length} saved)
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={{ gap: 12 }}>
                  <Pressable
                    onPress={() => setMapModalVisible(true)}
                    style={[
                      styles.mapPickBtn,
                      {
                        backgroundColor: tokens.sidebarAccent,
                        borderColor: tokens.accent,
                        borderRadius: tokens.radius,
                      },
                    ]}
                  >
                    <MapPin size={16} color={tokens.accent} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.accent }}>
                      Select Address on Map
                    </Text>
                  </Pressable>

                  <UnderlineInput
                    label="Street Address"
                    required
                    value={street}
                    onChangeText={setStreet}
                    placeholder="House / Flat / Street / Area"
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
                </View>
              )}

              <Pressable
                disabled={savingAddr}
                onPress={() => void handleAddressContinue()}
                style={[styles.primaryBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, marginTop: 4, flexDirection: "row", gap: 8 }]}
              >
                {savingAddr ? (
                  <ActivityIndicator color={tokens.primaryForeground} />
                ) : (
                  <>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                      {user ? "Continue to Review" : "Continue to Account Step"}
                    </Text>
                    <ArrowRight size={16} color={tokens.primaryForeground} />
                  </>
                )}
              </Pressable>
            </View>
          </FadeSlideView>
        ) : step === "auth" ? (
          /* Step 2 (Guest): Seamless Login OR Create Account directly inside Checkout */
          <FadeSlideView triggerKey={`checkout-auth-${authSubMode}`} style={{ gap: 12 }}>
            <View style={[styles.shipBanner, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.sidebarAccentForeground }}>
                Delivery to {street}, {city}. Sign in or create a quick account to complete your order.
              </Text>
            </View>

            {authSubMode === "login" ? (
              <LoginScreen
                embedded
                initialEmail={prefillEmail}
                onGoSignup={() => setAuthSubMode("signup")}
                onSuccess={() => void handleAuthCompletedInCheckout()}
              />
            ) : (
              <SignupScreen
                embedded
                onGoLogin={(email) => {
                  if (email) setPrefillEmail(email)
                  setAuthSubMode("login")
                }}
                onSignedUp={() => void handleAuthCompletedInCheckout()}
              />
            )}
          </FadeSlideView>
        ) : (
          /* Step 3: Final Review & Place Order */
          <FadeSlideView triggerKey="checkout-confirm" style={{ gap: 12 }}>
            <View style={[styles.box, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <View style={styles.boxHead}>
                <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>Delivering To</Text>
                <Pressable onPress={() => setStep("address")}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Change</Text>
                </Pressable>
              </View>
              {selectedAddress ? (
                <View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{selectedAddress.street}</Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                    {selectedAddress.city}, {selectedAddress.state} {selectedAddress.postalCode}
                  </Text>
                </View>
              ) : (
                <View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{street}</Text>
                  <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                    {city}, {stateName} {postalCode}
                  </Text>
                </View>
              )}
            </View>

            <View style={[styles.box, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                Items ({cartCount})
              </Text>
              {cart.map((item) => (
                <View key={item.id} style={styles.sumRow}>
                  <Text style={{ fontSize: 13, color: tokens.mutedForeground, flex: 1 }} numberOfLines={1}>
                    {item.quantity}x {item.name}
                  </Text>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>
                    Rs. {(item.price * item.quantity).toLocaleString("en-IN")}
                  </Text>
                </View>
              ))}
              <View style={[styles.sumRow, { borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 8, marginTop: 4 }]}>
                <Text style={{ color: tokens.foreground, fontSize: 15, fontWeight: "700" }}>Payable Total</Text>
                <Text style={{ color: tokens.accent, fontSize: 17, fontWeight: "700" }}>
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
                    Place Order • Rs. {grandTotal.toLocaleString("en-IN")}
                  </Text>
                )}
              </Pressable>
            </View>
          </FadeSlideView>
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
  },
  stepNavBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  backChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  stepPills: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  stepPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  segmentBar: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
  },
  scrollBody: {
    padding: 14,
    gap: 12,
    paddingBottom: 120,
  },
  alert: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  emptyCard: {
    borderWidth: 1,
    padding: 28,
    alignItems: "center",
    gap: 10,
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
    width: 56,
    height: 56,
    borderRadius: 10,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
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
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  mapPickBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    height: 42,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  outlineBtn: {
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    height: 42,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  sumRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  primaryBtn: {
    alignSelf: "flex-end",
    minWidth: 180,
    paddingHorizontal: 20,
    minHeight: 44,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
})
