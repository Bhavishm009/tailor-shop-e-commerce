import React, { useCallback, useEffect, useState } from "react"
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
import { Check, CheckCircle2, MapPin, Minus, Plus, Ruler } from "lucide-react-native"
import { ProductImage } from "../components/ProductImage"
import type {
  FabricOptionItem,
  StitchingServiceItem,
} from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useStoreData } from "../context/StoreDataContext"
import { useCustomerData } from "../context/CustomerDataContext"
import { useGuestDrafts } from "../context/GuestDraftContext"
import { CustomerHeader } from "../components/CustomerHeader"
import { AddressMapPickerModal } from "../components/AddressMapPickerModal"
import { SwipeableBottomSheet } from "../components/SwipeableBottomSheet"
import { UnderlineInput } from "../components/UnderlineInput"

export function CustomerCustomOrderScreen({
  initialServiceKey,
  onRequireLogin,
  onOrderCreated,
  onGoShop,
  onGoNotifications,
  isActive = true,
  onRegisterBackHandler,
}: {
  initialServiceKey?: string
  onRequireLogin: () => void
  onOrderCreated: () => void
  onGoShop: () => void
  onGoNotifications: () => void
  isActive?: boolean
  onRegisterBackHandler?: (fn: (() => boolean) | null) => void
}) {
  const { tokens } = useMobileTheme()
  const { user, authFetch } = useAuth()
  const { services, fabrics, loading: storeLoading } = useStoreData()
  const { addresses, measurements, refreshCustomerData } = useCustomerData()
  const { guestAddress, saveGuestAddress, queuePendingCustomOrder } = useGuestDrafts()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [selectedService, setSelectedService] = useState<StitchingServiceItem | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [fabricMode, setFabricMode] = useState<"WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC">("WITH_SHOP_FABRIC")
  const [clothType, setClothType] = useState("COTTON")
  const [selectedFabric, setSelectedFabric] = useState<FabricOptionItem | null>(null)
  const [fabricMeters, setFabricMeters] = useState("2.5")
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string>("")
  const [measurementName, setMeasurementName] = useState("")
  const [chest, setChest] = useState("40")
  const [waist, setWaist] = useState("33")
  const [shoulder, setShoulder] = useState("17.5")
  const [garmentLength, setGarmentLength] = useState("29")
  const [hip, setHip] = useState("")
  const [sleeveLength, setSleeveLength] = useState("")
  const [notes, setNotes] = useState("")
  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [addrSheetOpen, setAddrSheetOpen] = useState(false)
  const [mapModalVisible, setMapModalVisible] = useState(false)
  const [contactName, setContactName] = useState(guestAddress?.contactName || "")
  const [contactPhone, setContactPhone] = useState(guestAddress?.contactPhone || "")
  const [street, setStreet] = useState(guestAddress?.street || "")
  const [city, setCity] = useState(guestAddress?.city || "")
  const [stateName, setStateName] = useState(guestAddress?.state || "")
  const [postalCode, setPostalCode] = useState(guestAddress?.postalCode || "")
  const [submitting, setSubmitting] = useState(false)
  const [addrSubmitted, setAddrSubmitted] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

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
      if (step > 1) {
        setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : prev))
        return true
      }
      return false
    })
  }, [addrSheetOpen, isActive, mapModalVisible, onRegisterBackHandler, step])

  useEffect(() => {
    if (services.length > 0) {
      const preferred = initialServiceKey ? services.find((s) => s.key === initialServiceKey) : undefined
      setSelectedService((prev) => preferred || prev || services[0])
    }
    if (fabrics.length > 0) {
      setSelectedFabric((prev) => prev || fabrics[0])
    }
  }, [fabrics, initialServiceKey, services])

  useEffect(() => {
    if (measurements.length > 0 && !selectedMeasurementId) {
      setSelectedMeasurementId(measurements[0].id)
    }
  }, [measurements, selectedMeasurementId])

  useEffect(() => {
    if (addresses.length > 0 && !addresses.some((a) => a.id === selectedAddressId)) {
      const def = addresses.find((x) => x.isDefault) || addresses[0]
      if (def) setSelectedAddressId(def.id)
    }
  }, [addresses, selectedAddressId])

  useEffect(() => {
    if (!user && guestAddress) {
      if (!contactName && guestAddress.contactName) setContactName(guestAddress.contactName)
      if (!contactPhone && guestAddress.contactPhone) setContactPhone(guestAddress.contactPhone)
      if (!street && guestAddress.street) setStreet(guestAddress.street)
      if (!city && guestAddress.city) setCity(guestAddress.city)
      if (!stateName && guestAddress.state) setStateName(guestAddress.state)
      if (!postalCode && guestAddress.postalCode) setPostalCode(guestAddress.postalCode)
    }
  }, [city, contactName, contactPhone, guestAddress, postalCode, stateName, street, user])

  const loading = storeLoading && services.length === 0

  const submitCustomOrder = async () => {
    setAddrSubmitted(true)
    setError("")
    setSuccess("")
    if (!selectedService) {
      setError("Please choose a garment service.")
      return
    }

    if (!user) {
      if (!contactName.trim() || !contactPhone.trim()) {
        setError("Enter your contact name and mobile number first.")
        return
      }
      if (!street.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
        setError("Fill your delivery street, city, state, and postal code first.")
        return
      }
      const parsedMeters = Number(fabricMeters)
      const safeMeters = Number.isFinite(parsedMeters) && parsedMeters > 0 ? parsedMeters : 2.5
      const measurementData: Record<string, number> = {
        chest: Number(chest) || 40,
        waist: Number(waist) || 33,
        shoulder: Number(shoulder) || 17.5,
        garmentLength: Number(garmentLength) || 29,
      }
      if (Number(hip) > 0) measurementData.hip = Number(hip)
      if (Number(sleeveLength) > 0) measurementData.sleeveLength = Number(sleeveLength)

      const draftAddr = {
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        street: street.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: "India",
      }
      saveGuestAddress(draftAddr)
      queuePendingCustomOrder({
        serviceKey: selectedService.key,
        serviceName: selectedService.name,
        quantity,
        fabricMode,
        clothType: fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? selectedFabric.clothType : clothType,
        fabricOptionId: fabricMode === "WITH_SHOP_FABRIC" ? selectedFabric?.id : undefined,
        fabricMeters: fabricMode === "WITH_SHOP_FABRIC" ? safeMeters : undefined,
        measurementName: measurementName.trim() || `${selectedService.name} Custom Fit`,
        measurementData,
        notes: notes.trim() || undefined,
        address: draftAddr,
        createdAt: Date.now(),
      })
      onRequireLogin()
      return
    }

    const existingAddr = addresses.find((a) => a.id === selectedAddressId) || addresses[0]
    if (!existingAddr && (!street.trim() || !city.trim() || !postalCode.trim())) {
      setError("Enter a delivery address below first.")
      return
    }

    setSubmitting(true)
    try {
      const addrPayload = existingAddr
        ? {
            addressLine1: existingAddr.street,
            addressCity: existingAddr.city,
            addressState: existingAddr.state,
            addressPostalCode: existingAddr.postalCode,
            addressCountry: existingAddr.country || "India",
          }
        : {
            contactName: contactName.trim() || user.name,
            contactPhone: contactPhone.trim() || user.phone || undefined,
            addressLine1: street.trim(),
            addressCity: city.trim(),
            addressState: stateName.trim() || city.trim(),
            addressPostalCode: postalCode.trim(),
            addressCountry: "India",
          }

      const parsedMeters = Number(fabricMeters)
      const safeMeters = Number.isFinite(parsedMeters) && parsedMeters > 0 ? parsedMeters : 2.5
      const measurementData: Record<string, number> = {
        chest: Number(chest) || 40,
        waist: Number(waist) || 33,
        shoulder: Number(shoulder) || 17.5,
        garmentLength: Number(garmentLength) || 29,
      }
      if (Number(hip) > 0) measurementData.hip = Number(hip)
      if (Number(sleeveLength) > 0) measurementData.sleeveLength = Number(sleeveLength)

      const payload = {
        items: [
          {
            serviceKey: selectedService.key,
            quantity,
            fabricMode,
            clothType: fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? selectedFabric.clothType : clothType,
            fabricOptionId: fabricMode === "WITH_SHOP_FABRIC" ? selectedFabric?.id : undefined,
            fabricMeters: fabricMode === "WITH_SHOP_FABRIC" ? safeMeters : undefined,
            measurementId: selectedMeasurementId || undefined,
            measurementName: selectedMeasurementId
              ? undefined
              : measurementName.trim() || `${selectedService.name} Custom Fit`,
            measurementData: selectedMeasurementId ? undefined : measurementData,
            notes: notes.trim() || undefined,
          },
        ],
        ...addrPayload,
      }

      const res = await authFetch("/api/stitching-orders", {
        method: "POST",
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setError(data.error || "Could not submit custom order.")
        return
      }
      setSuccess("Custom tailoring order booked!")
      void refreshCustomerData(true)
      onOrderCreated()
    } finally {
      setSubmitting(false)
    }
  }

  const parsedMeters = Number(fabricMeters)
  const safeMeters = Number.isFinite(parsedMeters) && parsedMeters > 0 ? parsedMeters : 2.5
  const estimatedFabricCost =
    fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? Math.round(selectedFabric.sellRatePerMeter * safeMeters) : 0
  const estimatedTotal = ((selectedService?.customerPrice || 0) + estimatedFabricCost) * Math.max(1, quantity)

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
        }}
      />

      <SwipeableBottomSheet visible={addrSheetOpen} onClose={() => setAddrSheetOpen(false)}>
        <View style={{ gap: 10 }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Select Delivery Address</Text>
          {addresses.map((addr) => {
            const active = addr.id === selectedAddressId
            return (
              <Pressable
                key={addr.id}
                onPress={() => {
                  setSelectedAddressId(addr.id)
                  setAddrSheetOpen(false)
                }}
                style={[
                  styles.selectCard,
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
        title="Custom Tailoring Studio"
        subtitle="Select garment, fabric & measurements"
        onGoSearch={onGoShop}
        onGoNotifications={onGoNotifications}
      />
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>

        {/* 4-Step Wizard Indicator */}
        <View style={styles.stepRow}>
          {[
            { id: 1 as const, label: "1. Garment" },
            { id: 2 as const, label: "2. Fabric" },
            { id: 3 as const, label: "3. Fit" },
            { id: 4 as const, label: "4. Book" },
          ].map((s) => {
            const active = step === s.id
            const done = step > s.id
            return (
              <Pressable
                key={s.id}
                onPress={() => setStep(s.id)}
                style={[
                  styles.stepPill,
                  {
                    backgroundColor: active ? tokens.primary : done ? tokens.sidebarAccent : tokens.card,
                    borderColor: active ? tokens.primary : tokens.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active
                      ? tokens.primaryForeground
                      : done
                        ? tokens.sidebarAccentForeground
                        : tokens.mutedForeground,
                  }}
                >
                  {s.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {error ? (
          <View style={[styles.alert, { borderColor: tokens.destructive, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={{ color: tokens.destructive, fontSize: 13 }}>{error}</Text>
          </View>
        ) : null}
        {success ? (
          <View style={[styles.alert, { borderColor: tokens.accent, backgroundColor: tokens.card, borderRadius: tokens.radius }]}>
            <Text style={{ color: tokens.accent, fontSize: 13 }}>{success}</Text>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={tokens.accent} style={{ marginTop: 24 }} />
        ) : step === 1 ? (
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={[styles.stepHeading, { color: tokens.foreground }]}>Select Garment Service</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>Qty</Text>
                <Pressable
                  onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                  style={[styles.qtyBtn, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                >
                  <Minus size={14} color={tokens.foreground} />
                </Pressable>
                <Text style={{ minWidth: 18, textAlign: "center", fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                  {quantity}
                </Text>
                <Pressable
                  onPress={() => setQuantity((q) => Math.min(20, q + 1))}
                  style={[styles.qtyBtn, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                >
                  <Plus size={14} color={tokens.foreground} />
                </Pressable>
              </View>
            </View>
            {services.length === 0 ? (
              <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>
                Pull to refresh or check your connection to load tailoring services.
              </Text>
            ) : (
              services.map((svc) => {
                const selected = selectedService?.id === svc.id
                return (
                  <Pressable
                    key={svc.id}
                    onPress={() => setSelectedService(svc)}
                    style={[
                      styles.selectCard,
                      {
                        backgroundColor: tokens.card,
                        borderColor: selected ? tokens.accent : tokens.border,
                        borderRadius: tokens.radius,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.thumbBox,
                        { backgroundColor: tokens.secondary, borderRadius: Math.max(8, tokens.radius - 4) },
                      ]}
                    >
                      <ProductImage image={svc.image} iconSize={16} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{svc.name}</Text>
                      <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>{svc.category}</Text>
                    </View>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.accent }}>
                      Rs. {svc.customerPrice.toLocaleString("en-IN")}
                    </Text>
                    {selected ? <CheckCircle2 size={16} color={tokens.accent} /> : null}
                  </Pressable>
                )
              })
            )}
            <Pressable
              onPress={() => setStep(2)}
              style={[styles.nextBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>Continue to Fabric</Text>
            </Pressable>
          </View>
        ) : step === 2 ? (
          <View style={{ gap: 12 }}>
            <Text style={[styles.stepHeading, { color: tokens.foreground }]}>Choose Fabric Option</Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {[
                { id: "WITH_SHOP_FABRIC" as const, label: "Atelier" },
                { id: "WITH_OWN_FABRIC" as const, label: "Own Cloth" },
                { id: "WITHOUT_FABRIC" as const, label: "Stitch Only" },
              ].map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => setFabricMode(m.id)}
                  style={[
                    styles.modeBtn,
                    {
                      backgroundColor: fabricMode === m.id ? tokens.primary : tokens.card,
                      borderColor: fabricMode === m.id ? tokens.primary : tokens.border,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: fabricMode === m.id ? tokens.primaryForeground : tokens.foreground }}>
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {fabricMode === "WITH_SHOP_FABRIC" ? (
              <>
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Required Meters</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {["1.5", "2", "2.5", "3", "3.5"].map((preset) => {
                      const active = fabricMeters === preset
                      return (
                        <Pressable
                          key={preset}
                          onPress={() => setFabricMeters(preset)}
                          style={[
                            styles.chipPill,
                            {
                              backgroundColor: active ? tokens.sidebarAccent : tokens.card,
                              borderColor: active ? tokens.accent : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 12, fontWeight: "700", color: active ? tokens.sidebarAccentForeground : tokens.foreground }}>
                            {preset}m
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
                {fabrics.map((fab) => {
                  const selected = selectedFabric?.id === fab.id
                  return (
                    <Pressable
                      key={fab.id}
                      onPress={() => setSelectedFabric(fab)}
                      style={[
                        styles.selectCard,
                        {
                          backgroundColor: tokens.card,
                          borderColor: selected ? tokens.accent : tokens.border,
                          borderRadius: tokens.radius,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.thumbBox,
                          { backgroundColor: tokens.secondary, borderRadius: Math.max(8, tokens.radius - 4) },
                        ]}
                      >
                        <ProductImage image={fab.image} iconSize={16} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{fab.name}</Text>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          {fab.clothType} • Rs. {fab.sellRatePerMeter}/m
                        </Text>
                      </View>
                      {selected ? <Check size={16} color={tokens.accent} /> : null}
                    </Pressable>
                  )
                })}
              </>
            ) : (
              <View style={{ gap: 10 }}>
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Cloth Type</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {["COTTON", "SILK", "WOOL", "LINEN", "POLYESTER", "BLEND", "CUSTOM"].map((ct) => {
                      const active = clothType === ct
                      return (
                        <Pressable
                          key={ct}
                          onPress={() => setClothType(ct)}
                          style={[
                            styles.chipPill,
                            {
                              backgroundColor: active ? tokens.primary : tokens.card,
                              borderColor: active ? tokens.primary : tokens.border,
                            },
                          ]}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                            {ct}
                          </Text>
                        </Pressable>
                      )
                    })}
                  </View>
                </View>
                {fabricMode === "WITH_OWN_FABRIC" ? (
                  <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                    <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
                      Our pickup partner collects your fabric after booking, or you can drop it at the studio.
                    </Text>
                  </View>
                ) : null}
              </View>
            )}

            <Pressable
              onPress={() => setStep(3)}
              style={[styles.nextBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>Continue to Measurements</Text>
            </Pressable>
          </View>
        ) : step === 3 ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ruler size={16} color={tokens.accent} />
              <Text style={[styles.stepHeading, { color: tokens.foreground }]}>Measurements</Text>
            </View>

            {measurements.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Saved Fit Profiles</Text>
                {measurements.map((m) => {
                  const selected = selectedMeasurementId === m.id
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => setSelectedMeasurementId(selected ? "" : m.id)}
                      style={[
                        styles.selectCard,
                        {
                          backgroundColor: tokens.card,
                          borderColor: selected ? tokens.accent : tokens.border,
                          borderRadius: tokens.radius,
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>{m.name}</Text>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          {[m.chest ? `Chest ${m.chest}"` : null, m.waist ? `Waist ${m.waist}"` : null].filter(Boolean).join(" • ") || "Saved"}
                        </Text>
                      </View>
                      {selected ? <CheckCircle2 size={16} color={tokens.accent} /> : null}
                    </Pressable>
                  )
                })}
              </View>
            ) : null}

            {!selectedMeasurementId ? (
              <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 10 }]}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Quick Fit Inputs (inches)</Text>
                <UnderlineInput
                  label="Profile Label (optional)"
                  value={measurementName}
                  onChangeText={setMeasurementName}
                  placeholder={`${selectedService?.name || "Garment"} Custom Fit`}
                />
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput label="Chest" value={chest} onChangeText={setChest} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput label="Waist" value={waist} onChangeText={setWaist} keyboardType="numeric" />
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput label="Shoulder" value={shoulder} onChangeText={setShoulder} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput label="Length" value={garmentLength} onChangeText={setGarmentLength} keyboardType="numeric" />
                  </View>
                </View>
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput label="Hip (optional)" value={hip} onChangeText={setHip} keyboardType="numeric" placeholder="Optional" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <UnderlineInput label="Sleeve (optional)" value={sleeveLength} onChangeText={setSleeveLength} keyboardType="numeric" placeholder="Optional" />
                  </View>
                </View>
              </View>
            ) : null}

            <UnderlineInput
              label="Tailoring Notes (optional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Collar style, cuff fit, pocket preference..."
            />

            <Pressable
              onPress={() => setStep(4)}
              style={[styles.nextBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>Review &amp; Book</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <Text style={[styles.stepHeading, { color: tokens.foreground }]}>Confirm Custom Order</Text>

            <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 8 }]}>
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                {selectedService?.name || "Garment"} × {quantity}
              </Text>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                Fabric:{" "}
                {fabricMode === "WITH_SHOP_FABRIC"
                  ? `${selectedFabric?.name || "Atelier Fabric"} (${safeMeters}m)`
                  : fabricMode === "WITH_OWN_FABRIC"
                    ? `Own Cloth (${clothType})`
                    : `Stitching Only (${clothType})`}
              </Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.accent }}>
                Estimated Total: Rs. {estimatedTotal.toLocaleString("en-IN")}
              </Text>
            </View>

            {user && addresses.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Delivery Address</Text>
                {(() => {
                  const chosen = addresses.find((a) => a.id === selectedAddressId) || addresses[0]
                  return (
                    <View
                      style={[
                        styles.selectCard,
                        {
                          backgroundColor: tokens.sidebarAccent,
                          borderColor: tokens.accent,
                          borderRadius: tokens.radius,
                        },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>{chosen.street}</Text>
                        <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                          {chosen.city}, {chosen.state} {chosen.postalCode}
                        </Text>
                      </View>
                      {addresses.length > 1 ? (
                        <Pressable onPress={() => setAddrSheetOpen(true)}>
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Change</Text>
                        </Pressable>
                      ) : (
                        <CheckCircle2 size={16} color={tokens.accent} />
                      )}
                    </View>
                  )
                })()}
              </View>
            ) : (
              <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 10 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <MapPin size={15} color={tokens.accent} />
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                      {user ? "Delivery Address" : "Pickup & Delivery Details"}
                    </Text>
                  </View>
                  <Pressable onPress={() => setMapModalVisible(true)}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Pick on Map</Text>
                  </Pressable>
                </View>
                <UnderlineInput
                  label="Contact Name"
                  required={!user}
                  value={contactName}
                  onChangeText={setContactName}
                  placeholder="Your full name"
                  errorText={!user && addrSubmitted && !contactName.trim() ? "Contact name is required." : ""}
                />
                <UnderlineInput
                  label="Mobile Number"
                  required={!user}
                  value={contactPhone}
                  onChangeText={setContactPhone}
                  placeholder="9876543210"
                  keyboardType="phone-pad"
                  errorText={!user && addrSubmitted && !contactPhone.trim() ? "Mobile number is required." : ""}
                />
                <UnderlineInput
                  label="Street Address"
                  required
                  value={street}
                  onChangeText={setStreet}
                  placeholder="House / Flat / Street"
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

            {!user ? (
              <Text style={{ fontSize: 12, color: tokens.mutedForeground, textAlign: "center" }}>
                Final step: sign in or create an account to confirm &amp; track your order.
              </Text>
            ) : null}

            <Pressable
              disabled={submitting}
              onPress={() => void submitCustomOrder()}
              style={[styles.nextBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: submitting ? 0.7 : 1 }]}
            >
              {submitting ? (
                <ActivityIndicator color={tokens.primaryForeground} />
              ) : (
                <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
                  {user ? "Place Custom Tailoring Order" : "Sign In & Book Order"}
                </Text>
              )}
            </Pressable>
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
  title: {
    fontSize: 20,
    fontWeight: "700",
  },
  stepRow: {
    flexDirection: "row",
    gap: 6,
  },
  stepPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 6,
    alignItems: "center",
  },
  scrollBody: {
    padding: 14,
    gap: 12,
    paddingBottom: 118,
  },
  stepHeading: {
    fontSize: 16,
    fontWeight: "700",
  },
  selectCard: {
    borderWidth: 1,
    padding: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  thumbBox: {
    width: 48,
    height: 60,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  modeBtn: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  infoCard: {
    borderWidth: 1,
    padding: 14,
  },
  nextBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  alert: {
    borderWidth: 1,
    padding: 12,
  },
  qtyBtn: {
    width: 28,
    height: 28,
    borderWidth: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  chipPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
})
