import React, { useCallback, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { Check, CheckCircle2, Ruler, Scissors } from "lucide-react-native"
import { ProductImage } from "../components/ProductImage"
import type {
  AddressItem,
  FabricOptionItem,
  MeasurementItem,
  StitchingServiceItem,
} from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { UnderlineInput } from "../components/UnderlineInput"

export function CustomerCustomOrderScreen({
  initialServiceKey,
  onRequireLogin,
  onOrderCreated,
}: {
  initialServiceKey?: string
  onRequireLogin: () => void
  onOrderCreated: () => void
}) {
  const { tokens, apiBaseUrl } = useMobileTheme()
  const { user, authFetch } = useAuth()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [services, setServices] = useState<StitchingServiceItem[]>([])
  const [fabrics, setFabrics] = useState<FabricOptionItem[]>([])
  const [measurements, setMeasurements] = useState<MeasurementItem[]>([])
  const [addresses, setAddresses] = useState<AddressItem[]>([])
  const [loading, setLoading] = useState(true)

  const [selectedService, setSelectedService] = useState<StitchingServiceItem | null>(null)
  const [fabricMode, setFabricMode] = useState<"WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC">("WITH_SHOP_FABRIC")
  const [selectedFabric, setSelectedFabric] = useState<FabricOptionItem | null>(null)
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<string>("")
  const [chest, setChest] = useState("40")
  const [waist, setWaist] = useState("33")
  const [shoulder, setShoulder] = useState("17.5")
  const [garmentLength, setGarmentLength] = useState("29")
  const [notes, setNotes] = useState("")
  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const loadWizardData = useCallback(async () => {
    setLoading(true)
    try {
      const [svcRes, fabRes] = await Promise.all([
        fetch(`${apiBaseUrl}/api/stitching-services`),
        fetch(`${apiBaseUrl}/api/cloth-options`),
      ])
      if (svcRes.ok) {
        const list = (await svcRes.json()) as StitchingServiceItem[]
        if (Array.isArray(list) && list.length > 0) {
          setServices(list)
          const preferred = initialServiceKey ? list.find((s) => s.key === initialServiceKey) : undefined
          setSelectedService((prev) => preferred || prev || list[0])
        }
      }
      if (fabRes.ok) {
        const list = (await fabRes.json()) as FabricOptionItem[]
        if (Array.isArray(list) && list.length > 0) {
          setFabrics(list)
          setSelectedFabric((prev) => prev || list[0])
        }
      }

      if (user) {
        const [measRes, addrRes] = await Promise.all([
          authFetch("/api/measurements"),
          authFetch("/api/account/addresses"),
        ])
        if (measRes.ok) {
          const m = (await measRes.json()) as MeasurementItem[]
          if (Array.isArray(m)) {
            setMeasurements(m)
            if (m[0]) setSelectedMeasurementId(m[0].id)
          }
        }
        if (addrRes.ok) {
          const a = (await addrRes.json()) as AddressItem[]
          if (Array.isArray(a)) {
            setAddresses(a)
            const def = a.find((x) => x.isDefault) || a[0]
            if (def) setSelectedAddressId(def.id)
          }
        }
      }
    } finally {
      setLoading(false)
    }
  }, [apiBaseUrl, authFetch, user])

  useEffect(() => {
    void loadWizardData()
  }, [loadWizardData])

  const submitCustomOrder = async () => {
    setError("")
    setSuccess("")
    if (!user) {
      onRequireLogin()
      return
    }
    if (!selectedService) {
      setError("Please choose a garment service.")
      return
    }

    const addr = addresses.find((a) => a.id === selectedAddressId) || addresses[0]
    if (!addr) {
      setError("Please add a delivery address in Account -> Saved Addresses first.")
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        items: [
          {
            serviceKey: selectedService.key,
            quantity: 1,
            fabricMode,
            clothType: fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? selectedFabric.clothType : "COTTON",
            fabricOptionId: fabricMode === "WITH_SHOP_FABRIC" ? selectedFabric?.id : undefined,
            fabricMeters: fabricMode === "WITH_SHOP_FABRIC" ? 2.5 : undefined,
            measurementId: selectedMeasurementId || undefined,
            measurementName: selectedMeasurementId ? undefined : `${selectedService.name} Custom Fit`,
            measurementData: selectedMeasurementId
              ? undefined
              : {
                  chest: Number(chest) || 40,
                  waist: Number(waist) || 33,
                  shoulder: Number(shoulder) || 17.5,
                  garmentLength: Number(garmentLength) || 29,
                },
            notes: notes.trim() || undefined,
          },
        ],
        addressLine1: addr.street,
        addressCity: addr.city,
        addressState: addr.state,
        addressPostalCode: addr.postalCode,
        addressCountry: addr.country,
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
      onOrderCreated()
    } finally {
      setSubmitting(false)
    }
  }

  const estimatedFabricCost =
    fabricMode === "WITH_SHOP_FABRIC" && selectedFabric ? Math.round(selectedFabric.sellRatePerMeter * 2.5) : 0
  const estimatedTotal = (selectedService?.customerPrice || 0) + estimatedFabricCost

  return (
    <View style={{ flex: 1, backgroundColor: tokens.background }}>
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Scissors size={18} color={tokens.accent} />
          <Text style={[styles.title, { color: tokens.foreground }]}>Custom Tailoring Studio</Text>
        </View>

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
            <Text style={[styles.stepHeading, { color: tokens.foreground }]}>Select Garment Service</Text>
            {services.length === 0 ? (
              <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>
                Sign in or pull to refresh to load stitching services.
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
            <View style={{ flexDirection: "row", gap: 8 }}>
              <Pressable
                onPress={() => setFabricMode("WITH_SHOP_FABRIC")}
                style={[
                  styles.modeBtn,
                  {
                    backgroundColor: fabricMode === "WITH_SHOP_FABRIC" ? tokens.primary : tokens.card,
                    borderColor: fabricMode === "WITH_SHOP_FABRIC" ? tokens.primary : tokens.border,
                    borderRadius: tokens.radius,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: fabricMode === "WITH_SHOP_FABRIC" ? tokens.primaryForeground : tokens.foreground }}>
                  Atelier Fabric
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setFabricMode("WITH_OWN_FABRIC")}
                style={[
                  styles.modeBtn,
                  {
                    backgroundColor: fabricMode === "WITH_OWN_FABRIC" ? tokens.primary : tokens.card,
                    borderColor: fabricMode === "WITH_OWN_FABRIC" ? tokens.primary : tokens.border,
                    borderRadius: tokens.radius,
                  },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: "700", color: fabricMode === "WITH_OWN_FABRIC" ? tokens.primaryForeground : tokens.foreground }}>
                  Send Own Cloth
                </Text>
              </Pressable>
            </View>

            {fabricMode === "WITH_SHOP_FABRIC" ? (
              fabrics.map((fab) => {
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
              })
            ) : (
              <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <Text style={{ fontSize: 13, color: tokens.mutedForeground }}>
                  Our pickup partner collects your fabric after booking, or you can drop it at the studio.
                </Text>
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
                {selectedService?.name || "Garment"}
              </Text>
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                Fabric: {fabricMode === "WITH_SHOP_FABRIC" ? `${selectedFabric?.name || "Atelier Fabric"} (~2.5m)` : "Own Cloth"}
              </Text>
              <Text style={{ fontSize: 15, fontWeight: "700", color: tokens.accent }}>
                Estimated Total: Rs. {estimatedTotal.toLocaleString("en-IN")}
              </Text>
            </View>

            {user ? (
              addresses.length > 0 ? (
                <View style={{ gap: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Delivery Address</Text>
                  {addresses.map((addr) => {
                    const selected = addr.id === selectedAddressId
                    return (
                      <Pressable
                        key={addr.id}
                        onPress={() => setSelectedAddressId(addr.id)}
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
              ) : (
                <Text style={{ fontSize: 12, color: tokens.destructive }}>
                  No saved addresses found. Add an address inside Account -&gt; Saved Addresses.
                </Text>
              )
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
                  {user ? "Place Custom Tailoring Order" : "Sign In to Book Order"}
                </Text>
              )}
            </Pressable>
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
})
