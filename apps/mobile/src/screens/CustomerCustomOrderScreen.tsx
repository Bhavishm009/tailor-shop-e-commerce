import React, { useEffect, useMemo, useState } from "react"
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import * as ImagePicker from "expo-image-picker"
import { Camera, Check, CheckCircle2, Copy, MapPin, Minus, Plus, Ruler, Search, Trash2, Upload } from "lucide-react-native"
import { ProductImage } from "../components/ProductImage"
import type { FabricOptionItem, StitchingServiceItem } from "../types/ecommerce"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { useStoreData } from "../context/StoreDataContext"
import { useCustomerData } from "../context/CustomerDataContext"
import { useGuestDrafts } from "../context/GuestDraftContext"
import { CustomerHeader } from "../components/CustomerHeader"
import { AddressMapPickerModal } from "../components/AddressMapPickerModal"
import { MobileSearchableSelect } from "../components/MobileSearchableSelect"
import { SwipeableBottomSheet } from "../components/SwipeableBottomSheet"
import { UnderlineInput } from "../components/UnderlineInput"
import { appendImageToFormData } from "../utils/formUpload"

type StudioFabricMode = "WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC"

type MobileStudioItem = {
  clientId: string
  serviceKey: string
  quantity: number
  quantityText: string
  fabricMode: StudioFabricMode
  clothType: string
  fabricOptionId: string
  fabricMeters: string
  fabricImageUrl: string
  fabricImageUri: string
  selectedMeasurementId: string
  measurementName: string
  chest: string
  waist: string
  shoulder: string
  garmentLength: string
  hip: string
  sleeveLength: string
  customValues?: Record<string, string>
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }>
  notes: string
}

const makeStudioItemId = () => `m_studio_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`

const createMobileStudioItem = (
  serviceKey = "",
  fabricOptionId = "",
  overrides?: Partial<MobileStudioItem>,
): MobileStudioItem => ({
  clientId: makeStudioItemId(),
  serviceKey,
  quantity: 1,
  quantityText: "1",
  fabricMode: "WITH_SHOP_FABRIC",
  clothType: "COTTON",
  fabricOptionId,
  fabricMeters: "2.5",
  fabricImageUrl: "",
  fabricImageUri: "",
  selectedMeasurementId: "",
  measurementName: "",
  chest: "40",
  waist: "33",
  shoulder: "17.5",
  garmentLength: "29",
  hip: "",
  sleeveLength: "",
  customValues: {},
  specialRequirements: [],
  notes: "",
  ...overrides,
})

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
  const { services, fabrics, specialRequirements, loading: storeLoading } = useStoreData()
  const { addresses, measurements, refreshCustomerData } = useCustomerData()
  const { guestAddress, saveGuestAddress, queuePendingCustomOrder } = useGuestDrafts()

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1)
  const [items, setItems] = useState<MobileStudioItem[]>(() => [createMobileStudioItem()])
  const [activeIdx, setActiveIdx] = useState(0)
  const [serviceSearch, setServiceSearch] = useState("")
  const [serviceCategory, setServiceCategory] = useState("ALL")

  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [addrSheetOpen, setAddrSheetOpen] = useState(false)
  const [mapModalVisible, setMapModalVisible] = useState(false)
  const [contactName, setContactName] = useState(guestAddress?.contactName || "")
  const [contactPhone, setContactPhone] = useState(guestAddress?.contactPhone || "")
  const [street, setStreet] = useState(guestAddress?.street || "")
  const [city, setCity] = useState(guestAddress?.city || "")
  const [stateName, setStateName] = useState(guestAddress?.state || "")
  const [postalCode, setPostalCode] = useState(guestAddress?.postalCode || "")
  const [addressLatitude, setAddressLatitude] = useState<number | null>(guestAddress?.latitude ?? null)
  const [addressLongitude, setAddressLongitude] = useState<number | null>(guestAddress?.longitude ?? null)

  const [submitting, setSubmitting] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [addrSubmitted, setAddrSubmitted] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const handlePickFabricPhoto = async () => {
    setError("")
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      setError("Photo library permission is required to attach a fabric photo.")
      return
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.78,
    })
    if (picked.canceled || !picked.assets || picked.assets.length === 0) return
    const asset = picked.assets[0]
    updateActiveItem({ fabricImageUri: asset.uri })

    if (user) {
      setUploadingPhoto(true)
      try {
        const formData = new FormData()
        await appendImageToFormData(
          formData,
          "file",
          asset.uri,
          asset.fileName || `fabric-${Date.now()}.jpg`,
          asset.mimeType || "image/jpeg",
        )
        formData.append("folder", "/tailorhub/custom-orders/fabric")
        const res = await authFetch("/api/uploads/imagekit", {
          method: "POST",
          body: formData,
        })
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
        if (res.ok && data.url) {
          updateActiveItem({ fabricImageUrl: data.url, fabricImageUri: asset.uri })
        } else {
          setError(data.error || "Could not upload fabric photo.")
        }
      } finally {
        setUploadingPhoto(false)
      }
    }
  }

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, items.length - 1))
  const activeItem = items[safeIdx] || items[0]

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
    if (services.length === 0 && fabrics.length === 0) return
    const preferredKey = initialServiceKey && services.some((s) => s.key === initialServiceKey) ? initialServiceKey : services[0]?.key || ""
    const defaultFabId = (fabrics.find((f) => f.stockMeters > 0) || fabrics[0])?.id || ""
    setItems((prev) =>
      prev.map((it, idx) => ({
        ...it,
        serviceKey: idx === 0 && preferredKey && !it.serviceKey ? preferredKey : it.serviceKey || services[0]?.key || "",
        fabricOptionId: it.fabricOptionId || defaultFabId,
      })),
    )
  }, [fabrics, initialServiceKey, services])

  useEffect(() => {
    if (measurements.length > 0) {
      setItems((prev) =>
        prev.map((it, idx) => (idx === 0 && !it.selectedMeasurementId ? { ...it, selectedMeasurementId: measurements[0].id } : it)),
      )
    }
  }, [measurements])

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

  const updateActiveItem = (patch: Partial<MobileStudioItem>) => {
    setItems((prev) => prev.map((it, idx) => (idx === safeIdx ? { ...it, ...patch } : it)))
  }

  const addAnotherGarment = () => {
    const defaultFabId = (fabrics.find((f) => f.stockMeters > 0) || fabrics[0])?.id || ""
    setItems((prev) => {
      const next = [...prev, createMobileStudioItem(services[0]?.key || "", defaultFabId)]
      setActiveIdx(next.length - 1)
      return next
    })
  }

  const duplicateActiveGarment = () => {
    if (!activeItem) return
    const copy: MobileStudioItem = { ...activeItem, clientId: makeStudioItemId() }
    setItems((prev) => {
      const next = [...prev.slice(0, safeIdx + 1), copy, ...prev.slice(safeIdx + 1)]
      setActiveIdx(safeIdx + 1)
      return next
    })
  }

  const removeGarmentAt = (idxToRemove: number) => {
    setItems((prev) => {
      if (prev.length <= 1) return prev
      const next = prev.filter((_, i) => i !== idxToRemove)
      setActiveIdx((cur) => Math.min(cur, next.length - 1))
      return next
    })
  }

  const copyMeasurementsFromFirst = () => {
    if (items.length < 2 || safeIdx === 0) return
    const first = items[0]
    updateActiveItem({
      selectedMeasurementId: first.selectedMeasurementId,
      measurementName: first.measurementName,
      chest: first.chest,
      waist: first.waist,
      shoulder: first.shoulder,
      garmentLength: first.garmentLength,
      hip: first.hip,
      sleeveLength: first.sleeveLength,
    })
  }

  const serviceCategories = useMemo(
    () => ["ALL", ...Array.from(new Set(services.map((s) => s.category).filter(Boolean)))],
    [services],
  )

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase()
    return services.filter((s) => {
      if (serviceCategory !== "ALL" && s.category !== serviceCategory) return false
      if (!q) return true
      return `${s.name} ${s.category} ${s.key}`.toLowerCase().includes(q)
    })
  }, [serviceCategory, serviceSearch, services])

  const servicePickerOptions = useMemo(
    () =>
      services.map((s: StitchingServiceItem) => ({
        value: s.key,
        label: s.name,
        subtitle: `${s.category} • Rs. ${s.customerPrice.toLocaleString("en-IN")}`,
        searchText: `${s.name} ${s.category} ${s.key}`,
      })),
    [services],
  )

  const fabricPickerOptions = useMemo(
    () =>
      fabrics.map((f: FabricOptionItem) => ({
        value: f.id,
        label: f.name,
        subtitle: `${f.clothType} • Rs. ${f.sellRatePerMeter}/m • ${f.stockMeters > 0 ? `${f.stockMeters.toFixed(1)}m left` : "Out of stock"}`,
        searchText: `${f.name} ${f.clothType}`,
        disabled: f.stockMeters <= 0,
      })),
    [fabrics],
  )

  const measurementPickerOptions = useMemo(
    () =>
      measurements.map((m) => ({
        value: m.id,
        label: m.name,
        subtitle: [m.chest ? `Chest ${m.chest}"` : null, m.waist ? `Waist ${m.waist}"` : null].filter(Boolean).join(" • ") || "Saved",
        badge: m.isVerified ? "Verified" : "Saved",
        searchText: `${m.name}`,
      })),
    [measurements],
  )

  const itemBreakdowns = useMemo(() => {
    return items.map((it) => {
      const svc = services.find((s) => s.key === it.serviceKey) || null
      const fab = it.fabricMode === "WITH_SHOP_FABRIC" ? fabrics.find((f) => f.id === it.fabricOptionId) || null : null
      const meters = Number(it.fabricMeters)
      const safeMeters = Number.isFinite(meters) && meters > 0 ? meters : 2.5
      const qty = Math.max(1, it.quantity || 1)
      const srExtra = (it.specialRequirements || []).reduce((sum, r) => sum + (Number(r.extraPrice) || 0), 0)
      const unitStitch = (svc?.customerPrice || 0) + srExtra
      const unitFab = fab ? Math.round(fab.sellRatePerMeter * safeMeters) : 0
      return {
        item: it,
        svc,
        fab,
        safeMeters,
        qty,
        lineTotal: (unitStitch + unitFab) * qty,
      }
    })
  }, [fabrics, items, services])

  const totalPieces = itemBreakdowns.reduce((sum, b) => sum + b.qty, 0)
  const estimatedTotal = itemBreakdowns.reduce((sum, b) => sum + b.lineTotal, 0)

  const submitCustomOrder = async () => {
    setAddrSubmitted(true)
    setError("")
    setSuccess("")

    const missingIdx = items.findIndex((it) => !it.serviceKey)
    if (missingIdx >= 0) {
      setError(`Please select a garment service for Item #${missingIdx + 1}.`)
      setActiveIdx(missingIdx)
      setStep(1)
      return
    }

    for (let i = 0; i < items.length; i += 1) {
      const it = items[i]
      if (it.fabricMode === "WITH_OWN_FABRIC" && !it.fabricImageUrl && !it.fabricImageUri) {
        setError(`Please upload a photo of your own cloth for Item #${i + 1}.`)
        setActiveIdx(i)
        setStep(2)
        return
      }
      if (it.fabricMode === "WITH_SHOP_FABRIC") {
        const fab = fabrics.find((f) => f.id === it.fabricOptionId)
        if (!fab) {
          setError(`Select an atelier fabric for Item #${i + 1}.`)
          setActiveIdx(i)
          setStep(2)
          return
        }
        if (!fab.image && !it.fabricImageUrl && !it.fabricImageUri) {
          setError(`Please upload a bundle photo for ${fab.name} on Item #${i + 1}.`)
          setActiveIdx(i)
          setStep(2)
          return
        }
      }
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
      const draftAddr = {
        contactName: contactName.trim(),
        contactPhone: contactPhone.trim(),
        street: street.trim(),
        city: city.trim(),
        state: stateName.trim(),
        postalCode: postalCode.trim(),
        country: "India",
        latitude: addressLatitude,
        longitude: addressLongitude,
      }
      saveGuestAddress(draftAddr)
      queuePendingCustomOrder({
        items: items.map((it) => {
          const svc = services.find((s) => s.key === it.serviceKey)
          const fab = fabrics.find((f) => f.id === it.fabricOptionId)
          const parsedMeters = Number(it.fabricMeters)
          const safeMeters = Number.isFinite(parsedMeters) && parsedMeters > 0 ? parsedMeters : 2.5
          const mData: Record<string, number | string> = {
            chest: Number(it.chest) || 40,
            waist: Number(it.waist) || 33,
            shoulder: Number(it.shoulder) || 17.5,
            garmentLength: Number(it.garmentLength) || 29,
          }
          if (Number(it.hip) > 0) mData.hip = Number(it.hip)
          if (Number(it.sleeveLength) > 0) mData.sleeveLength = Number(it.sleeveLength)
          if (it.customValues) {
            for (const [k, raw] of Object.entries(it.customValues)) {
              if (!raw?.trim()) continue
              const n = Number(raw)
              mData[k] = Number.isFinite(n) ? n : raw.trim()
            }
          }
          return {
            serviceKey: it.serviceKey,
            serviceName: svc?.name || "Garment",
            quantity: Math.max(1, it.quantity || 1),
            fabricMode: it.fabricMode,
            clothType: it.fabricMode === "WITH_SHOP_FABRIC" && fab ? fab.clothType : it.clothType,
            fabricOptionId: it.fabricMode === "WITH_SHOP_FABRIC" ? it.fabricOptionId : undefined,
            fabricMeters: it.fabricMode === "WITH_SHOP_FABRIC" ? safeMeters : undefined,
            fabricImageUrl:
              it.fabricMode === "WITH_OWN_FABRIC" || it.fabricMode === "WITHOUT_FABRIC"
                ? it.fabricImageUrl || undefined
                : it.fabricMode === "WITH_SHOP_FABRIC"
                  ? it.fabricImageUrl || fab?.image || undefined
                  : undefined,
            fabricImageUri: it.fabricImageUri || undefined,
            measurementName: it.measurementName.trim() || `${svc?.name || "Garment"} Custom Fit`,
            measurementData: mData,
            specialRequirements: it.specialRequirements && it.specialRequirements.length > 0 ? it.specialRequirements : undefined,
            notes: it.notes.trim() || undefined,
          }
        }),
        address: draftAddr,
        createdAt: Date.now(),
      })
      onRequireLogin()
      return
    }

    const existingAddr = addresses.find((a) => a.id === selectedAddressId) || addresses[0]
    if (!existingAddr && (!street.trim() || !city.trim() || !postalCode.trim())) {
      setError("Enter a delivery address or select a location on Map first.")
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
            addressLatitude,
            addressLongitude,
          }

      const payloadItems = items.map((it) => {
        const svc = services.find((s) => s.key === it.serviceKey)
        const fab = fabrics.find((f) => f.id === it.fabricOptionId)
        const parsedMeters = Number(it.fabricMeters)
        const safeMeters = Number.isFinite(parsedMeters) && parsedMeters > 0 ? parsedMeters : 2.5
        const measurementData: Record<string, number | string> = {
          chest: Number(it.chest) || 40,
          waist: Number(it.waist) || 33,
          shoulder: Number(it.shoulder) || 17.5,
          garmentLength: Number(it.garmentLength) || 29,
        }
        if (Number(it.hip) > 0) measurementData.hip = Number(it.hip)
        if (Number(it.sleeveLength) > 0) measurementData.sleeveLength = Number(it.sleeveLength)
        if (it.customValues) {
          for (const [k, raw] of Object.entries(it.customValues)) {
            if (!raw?.trim()) continue
            const n = Number(raw)
            measurementData[k] = Number.isFinite(n) ? n : raw.trim()
          }
        }

        return {
          serviceKey: it.serviceKey,
          quantity: Math.max(1, it.quantity || 1),
          fabricMode: it.fabricMode,
          clothType: it.fabricMode === "WITH_SHOP_FABRIC" && fab ? fab.clothType : it.clothType,
          fabricOptionId: it.fabricMode === "WITH_SHOP_FABRIC" ? it.fabricOptionId : undefined,
          fabricMeters: it.fabricMode === "WITH_SHOP_FABRIC" ? safeMeters : undefined,
          fabricImage:
            it.fabricMode === "WITH_OWN_FABRIC" || it.fabricMode === "WITHOUT_FABRIC"
              ? it.fabricImageUrl || null
              : it.fabricMode === "WITH_SHOP_FABRIC"
                ? it.fabricImageUrl || fab?.image || null
                : null,
          measurementId: it.selectedMeasurementId || undefined,
          measurementName: it.selectedMeasurementId
            ? undefined
            : it.measurementName.trim() || `${svc?.name || "Garment"} Custom Fit`,
          measurementData: it.selectedMeasurementId ? undefined : measurementData,
          specialRequirements: it.specialRequirements && it.specialRequirements.length > 0 ? it.specialRequirements : undefined,
          notes: it.notes.trim() || undefined,
        }
      })

      const res = await authFetch("/api/stitching-orders", {
        method: "POST",
        body: JSON.stringify({
          items: payloadItems,
          ...addrPayload,
        }),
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

  const renderGarmentStrip = () => (
    <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 8 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
          GARMENTS ({items.length}) • {totalPieces} PC
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable onPress={duplicateActiveGarment} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Copy size={12} color={tokens.accent} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Duplicate</Text>
          </Pressable>
          <Pressable onPress={addAnotherGarment} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Plus size={12} color={tokens.accent} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Add Garment</Text>
          </Pressable>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {items.map((it, idx) => {
          const svcName = services.find((s) => s.key === it.serviceKey)?.name || "Pick garment"
          const active = idx === safeIdx
          return (
            <View
              key={it.clientId}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                borderWidth: 1,
                borderRadius: 999,
                paddingVertical: 5,
                paddingHorizontal: 10,
                backgroundColor: active ? tokens.primary : tokens.background,
                borderColor: active ? tokens.primary : tokens.border,
              }}
            >
              <Pressable onPress={() => setActiveIdx(idx)}>
                <Text
                  numberOfLines={1}
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: active ? tokens.primaryForeground : tokens.foreground,
                    maxWidth: 150,
                  }}
                >
                  {idx + 1}. {svcName} × {it.quantity}
                </Text>
              </Pressable>
              {items.length > 1 ? (
                <Pressable onPress={() => removeGarmentAt(idx)}>
                  <Trash2 size={12} color={active ? tokens.primaryForeground : tokens.destructive} />
                </Pressable>
              ) : null}
            </View>
          )
        })}
      </View>
    </View>
  )

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: tokens.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <AddressMapPickerModal
        visible={mapModalVisible}
        onClose={() => setMapModalVisible(false)}
        initialLat={addressLatitude ?? 12.9716}
        initialLng={addressLongitude ?? 77.5946}
        onConfirm={(picked) => {
          setStreet(picked.street)
          if (picked.city) setCity(picked.city)
          if (picked.state) setStateName(picked.state)
          if (picked.postalCode) setPostalCode(picked.postalCode.replace(/\D/g, "").slice(0, 6))
          setAddressLatitude(picked.lat)
          setAddressLongitude(picked.lng)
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
        subtitle="Build 1 or more garments • Sign in only to book"
        onGoSearch={onGoShop}
        onGoNotifications={onGoNotifications}
      />
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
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
        ) : step === 1 && activeItem ? (
          <View style={{ gap: 10 }}>
            {renderGarmentStrip()}

            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <Text style={[styles.stepHeading, { color: tokens.foreground }]}>
                Item #{safeIdx + 1}: Garment Service
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>Qty</Text>
                <Pressable
                  onPress={() => {
                    const n = Math.max(1, (activeItem.quantity || 1) - 1)
                    updateActiveItem({ quantity: n, quantityText: String(n) })
                  }}
                  style={[styles.qtyBtn, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                >
                  <Minus size={14} color={tokens.foreground} />
                </Pressable>
                <TextInput
                  value={activeItem.quantityText}
                  keyboardType="number-pad"
                  onChangeText={(txt) => {
                    const digits = txt.replace(/\D/g, "")
                    const parsed = digits ? Number.parseInt(digits, 10) : 1
                    updateActiveItem({
                      quantityText: digits,
                      quantity: Number.isFinite(parsed) && parsed > 0 ? Math.min(50, parsed) : 1,
                    })
                  }}
                  onBlur={() => {
                    const parsed = activeItem.quantityText ? Number.parseInt(activeItem.quantityText, 10) : 1
                    const norm = Number.isFinite(parsed) && parsed > 0 ? Math.min(50, parsed) : 1
                    updateActiveItem({ quantity: norm, quantityText: String(norm) })
                  }}
                  style={{
                    minWidth: 34,
                    textAlign: "center",
                    fontSize: 14,
                    fontWeight: "700",
                    color: tokens.foreground,
                    borderBottomWidth: 1,
                    borderBottomColor: tokens.border,
                    paddingVertical: 2,
                  }}
                />
                <Pressable
                  onPress={() => {
                    const n = Math.min(50, (activeItem.quantity || 1) + 1)
                    updateActiveItem({ quantity: n, quantityText: String(n) })
                  }}
                  style={[styles.qtyBtn, { borderColor: tokens.border, backgroundColor: tokens.card }]}
                >
                  <Plus size={14} color={tokens.foreground} />
                </Pressable>
              </View>
            </View>

            <MobileSearchableSelect
              label="Quick Select With Search"
              value={activeItem.serviceKey}
              options={servicePickerOptions}
              placeholder="Search & pick stitching service"
              modalTitle="Select Garment Service"
              searchPlaceholder="Search shirt, kurta, blazer, blouse..."
              onValueChange={(val) => updateActiveItem({ serviceKey: val })}
            />

            {/* Inline Filterable Vertical Cards (no horizontal scroll) */}
            <View style={[styles.searchBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
              <Search size={14} color={tokens.mutedForeground} />
              <TextInput
                value={serviceSearch}
                onChangeText={setServiceSearch}
                placeholder="Filter garments below..."
                placeholderTextColor={tokens.mutedForeground}
                style={{ flex: 1, fontSize: 13, color: tokens.foreground, paddingVertical: 7 }}
              />
            </View>

            {serviceCategories.length > 2 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {serviceCategories.map((cat) => {
                  const active = serviceCategory === cat
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setServiceCategory(cat)}
                      style={[
                        styles.chipPill,
                        {
                          backgroundColor: active ? tokens.primary : tokens.card,
                          borderColor: active ? tokens.primary : tokens.border,
                        },
                      ]}
                    >
                      <Text style={{ fontSize: 11, fontWeight: "700", color: active ? tokens.primaryForeground : tokens.foreground }}>
                        {cat === "ALL" ? "All" : cat}
                      </Text>
                    </Pressable>
                  )
                })}
              </View>
            ) : null}

            {filteredServices.length === 0 ? (
              <Text style={{ color: tokens.mutedForeground, fontSize: 13 }}>
                No matching stitching services found.
              </Text>
            ) : (
              filteredServices.map((svc) => {
                const selected = activeItem.serviceKey === svc.key
                return (
                  <Pressable
                    key={svc.id}
                    onPress={() => updateActiveItem({ serviceKey: svc.key })}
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
        ) : step === 2 && activeItem ? (
          <View style={{ gap: 12 }}>
            {items.length > 1 ? renderGarmentStrip() : null}

            <Text style={[styles.stepHeading, { color: tokens.foreground }]}>
              {items.length > 1 ? `Item #${safeIdx + 1}: ` : ""}Choose Fabric Option
            </Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {[
                { id: "WITH_SHOP_FABRIC" as const, label: "Atelier" },
                { id: "WITH_OWN_FABRIC" as const, label: "Own Cloth" },
                { id: "WITHOUT_FABRIC" as const, label: "Stitch Only" },
              ].map((m) => (
                <Pressable
                  key={m.id}
                  onPress={() => {
                    const patch: Partial<MobileStudioItem> = { fabricMode: m.id }
                    if (m.id === "WITH_SHOP_FABRIC" && !activeItem.fabricOptionId && fabrics.length > 0) {
                      patch.fabricOptionId = (fabrics.find((f) => f.stockMeters > 0) || fabrics[0]).id
                    }
                    updateActiveItem(patch)
                  }}
                  style={[
                    styles.modeBtn,
                    {
                      backgroundColor: activeItem.fabricMode === m.id ? tokens.primary : tokens.card,
                      borderColor: activeItem.fabricMode === m.id ? tokens.primary : tokens.border,
                      borderRadius: tokens.radius,
                    },
                  ]}
                >
                  <Text style={{ fontSize: 12, fontWeight: "700", color: activeItem.fabricMode === m.id ? tokens.primaryForeground : tokens.foreground }}>
                    {m.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {activeItem.fabricMode === "WITH_SHOP_FABRIC" ? (
              <>
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.mutedForeground }}>Required Meters (per piece)</Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {["1.5", "2", "2.5", "3", "3.5"].map((preset) => {
                      const active = activeItem.fabricMeters === preset
                      return (
                        <Pressable
                          key={preset}
                          onPress={() => updateActiveItem({ fabricMeters: preset })}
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

                <MobileSearchableSelect
                  label="Select Atelier Fabric"
                  value={activeItem.fabricOptionId}
                  options={fabricPickerOptions}
                  placeholder="Search & pick fabric"
                  modalTitle="Select Atelier Fabric"
                  searchPlaceholder="Search cotton, linen, silk..."
                  onValueChange={(fabId) => {
                    const fab = fabrics.find((f) => f.id === fabId)
                    updateActiveItem({ fabricOptionId: fabId, clothType: fab?.clothType || activeItem.clothType })
                  }}
                />

                {fabrics.slice(0, 6).map((fab) => {
                  const selected = activeItem.fabricOptionId === fab.id
                  return (
                    <Pressable
                      key={fab.id}
                      disabled={fab.stockMeters <= 0}
                      onPress={() => updateActiveItem({ fabricOptionId: fab.id, clothType: fab.clothType })}
                      style={[
                        styles.selectCard,
                        {
                          backgroundColor: tokens.card,
                          borderColor: selected ? tokens.accent : tokens.border,
                          borderRadius: tokens.radius,
                          opacity: fab.stockMeters <= 0 ? 0.5 : 1,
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
                          {fab.clothType} • Rs. {fab.sellRatePerMeter}/m • {fab.stockMeters.toFixed(1)}m left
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
                      const active = activeItem.clothType === ct
                      return (
                        <Pressable
                          key={ct}
                          onPress={() => updateActiveItem({ clothType: ct })}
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
                {activeItem.fabricMode === "WITH_OWN_FABRIC" || activeItem.fabricMode === "WITHOUT_FABRIC" ? (
                  <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 10 }]}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Camera size={15} color={tokens.accent} />
                      <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                        {activeItem.fabricMode === "WITH_OWN_FABRIC"
                          ? "Upload Cloth Photo * (Required)"
                          : "Customer Cloth Photo (Optional)"}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                      {activeItem.fabricMode === "WITH_OWN_FABRIC"
                        ? "Take or choose a clear photo of your cloth so the cutter and tailor identify the pattern & texture accurately."
                        : "Optionally share a photo of your cloth so the cutter, tailor, and your receipt keep the fabric reference."}
                    </Text>
                    {activeItem.fabricImageUrl || activeItem.fabricImageUri ? (
                      <View style={{ gap: 8 }}>
                        <Image
                          source={{ uri: activeItem.fabricImageUri || activeItem.fabricImageUrl }}
                          style={{ width: "100%", height: 150, borderRadius: tokens.radius - 2 }}
                          resizeMode="cover"
                        />
                        <Pressable
                          disabled={uploadingPhoto}
                          onPress={() => void handlePickFabricPhoto()}
                          style={[styles.nextBtn, { alignSelf: "flex-start", backgroundColor: tokens.secondary, borderRadius: tokens.radius, borderWidth: 1, borderColor: tokens.border }]}
                        >
                          {uploadingPhoto ? <ActivityIndicator size="small" color={tokens.foreground} /> : null}
                          <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                            {uploadingPhoto ? "Uploading..." : "Change Cloth Photo"}
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        disabled={uploadingPhoto}
                        onPress={() => void handlePickFabricPhoto()}
                        style={[styles.nextBtn, { alignSelf: "flex-start", backgroundColor: tokens.secondary, borderRadius: tokens.radius, borderWidth: 1, borderColor: tokens.border }]}
                      >
                        {uploadingPhoto ? <ActivityIndicator size="small" color={tokens.foreground} /> : <Upload size={14} color={tokens.foreground} />}
                        <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                          {uploadingPhoto
                            ? "Uploading..."
                            : activeItem.fabricMode === "WITH_OWN_FABRIC"
                              ? "Upload Cloth Photo *"
                              : "Upload Reference Photo (Optional)"}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                ) : null}
              </View>
            )}

            {activeItem.fabricMode === "WITH_SHOP_FABRIC" ? (
              <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 8 }]}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                  Bundle / Reference Fabric Photo {fabrics.find((f) => f.id === activeItem.fabricOptionId)?.image ? "(Optional)" : "* (Required)"}
                </Text>
                {activeItem.fabricImageUri || activeItem.fabricImageUrl ? (
                  <Image
                    source={{ uri: activeItem.fabricImageUri || activeItem.fabricImageUrl }}
                    style={{ width: "100%", height: 120, borderRadius: tokens.radius - 2 }}
                    resizeMode="cover"
                  />
                ) : null}
                <Pressable
                  disabled={uploadingPhoto}
                  onPress={() => void handlePickFabricPhoto()}
                  style={[styles.nextBtn, { alignSelf: "flex-start", backgroundColor: tokens.secondary, borderRadius: tokens.radius, borderWidth: 1, borderColor: tokens.border }]}
                >
                  {uploadingPhoto ? <ActivityIndicator size="small" color={tokens.foreground} /> : <Upload size={14} color={tokens.foreground} />}
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                    {uploadingPhoto ? "Uploading..." : activeItem.fabricImageUri || activeItem.fabricImageUrl ? "Change Bundle Photo" : "Upload Bundle Photo"}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              onPress={() => {
                setError("")
                for (let i = 0; i < items.length; i += 1) {
                  const it = items[i]
                  if (it.fabricMode === "WITH_OWN_FABRIC" && !it.fabricImageUrl && !it.fabricImageUri) {
                    setError(`Please upload a photo of your own cloth for Item #${i + 1} before continuing.`)
                    setActiveIdx(i)
                    return
                  }
                  if (it.fabricMode === "WITH_SHOP_FABRIC") {
                    const fab = fabrics.find((f) => f.id === it.fabricOptionId)
                    if (!fab) {
                      setError(`Select an atelier fabric for Item #${i + 1}.`)
                      setActiveIdx(i)
                      return
                    }
                    if (!fab.image && !it.fabricImageUrl && !it.fabricImageUri) {
                      setError(`Upload a bundle photo for ${fab.name} on Item #${i + 1}.`)
                      setActiveIdx(i)
                      return
                    }
                  }
                }
                setStep(3)
              }}
              style={[styles.nextBtn, { backgroundColor: tokens.primary, borderRadius: tokens.radius }]}
            >
              <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>Continue to Measurements</Text>
            </Pressable>
          </View>
        ) : step === 3 && activeItem ? (
          <View style={{ gap: 12 }}>
            {items.length > 1 ? renderGarmentStrip() : null}

            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Ruler size={16} color={tokens.accent} />
                <Text style={[styles.stepHeading, { color: tokens.foreground }]}>
                  {items.length > 1 ? `Item #${safeIdx + 1} Fit` : "Measurements"}
                </Text>
              </View>
              {items.length > 1 && safeIdx > 0 ? (
                <Pressable onPress={copyMeasurementsFromFirst} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Copy size={13} color={tokens.accent} />
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent }}>Copy Item #1 Fit</Text>
                </Pressable>
              ) : null}
            </View>

            {measurements.length > 0 ? (
              <MobileSearchableSelect
                label="Saved Fit Profile (Optional)"
                value={activeItem.selectedMeasurementId}
                options={measurementPickerOptions}
                placeholder="Choose saved profile or enter manually below"
                modalTitle="Saved Fit Profiles"
                searchPlaceholder="Search measurement profiles..."
                allowClear
                clearLabel="Enter New Fit Manually"
                onValueChange={(mId) => updateActiveItem({ selectedMeasurementId: mId })}
              />
            ) : null}

            {!activeItem.selectedMeasurementId ? (
              <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 10 }]}>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 6 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Quick Fit (inches)</Text>
                  <Pressable
                    onPress={() =>
                      updateActiveItem({
                        measurementName: "Measure at Pickup / Tailor Visit",
                        notes: activeItem.notes || "Customer requested tailor measurement at pickup/shop.",
                      })
                    }
                    style={{
                      borderWidth: 1,
                      borderColor: activeItem.measurementName === "Measure at Pickup / Tailor Visit" ? tokens.accent : tokens.border,
                      backgroundColor: activeItem.measurementName === "Measure at Pickup / Tailor Visit" ? tokens.sidebarAccent : tokens.secondary,
                      borderRadius: 999,
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                    }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>
                      Measure at Pickup (No Tape)
                    </Text>
                  </Pressable>
                </View>
                <UnderlineInput
                  label="Profile Label (optional)"
                  value={activeItem.measurementName}
                  onChangeText={(txt) => updateActiveItem({ measurementName: txt })}
                  placeholder={`${services.find((s) => s.key === activeItem.serviceKey)?.name || "Garment"} Custom Fit`}
                />
                {(() => {
                  const activeSvc = services.find((s) => s.key === activeItem.serviceKey)
                  const customFields = activeSvc?.measurementFields || []
                  if (customFields.length > 0) {
                    return (
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
                        {customFields.map((field) => (
                          <View key={field.key} style={{ width: "47%", gap: 4 }}>
                            {field.image ? (
                              <View style={{ height: 54, borderRadius: 6, overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                                <ProductImage image={field.image} iconSize={14} />
                              </View>
                            ) : null}
                            <UnderlineInput
                              label={`${field.label}${field.unit ? ` (${field.unit})` : ""}`}
                              value={activeItem.customValues?.[field.key] || ""}
                              onChangeText={(v) =>
                                updateActiveItem({
                                  customValues: { ...(activeItem.customValues || {}), [field.key]: v },
                                })
                              }
                              keyboardType="decimal-pad"
                              placeholder="0.0"
                            />
                          </View>
                        ))}
                      </View>
                    )
                  }
                  return (
                    <>
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput label="Chest" value={activeItem.chest} onChangeText={(v) => updateActiveItem({ chest: v })} keyboardType="numeric" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput label="Waist" value={activeItem.waist} onChangeText={(v) => updateActiveItem({ waist: v })} keyboardType="numeric" />
                        </View>
                      </View>
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput label="Shoulder" value={activeItem.shoulder} onChangeText={(v) => updateActiveItem({ shoulder: v })} keyboardType="numeric" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput label="Length" value={activeItem.garmentLength} onChangeText={(v) => updateActiveItem({ garmentLength: v })} keyboardType="numeric" />
                        </View>
                      </View>
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput label="Hip (optional)" value={activeItem.hip} onChangeText={(v) => updateActiveItem({ hip: v })} keyboardType="numeric" placeholder="Optional" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <UnderlineInput label="Sleeve (optional)" value={activeItem.sleeveLength} onChangeText={(v) => updateActiveItem({ sleeveLength: v })} keyboardType="numeric" placeholder="Optional" />
                        </View>
                      </View>
                    </>
                  )
                })()}
              </View>
            ) : null}

            {specialRequirements.length > 0 ? (
              <View style={[styles.infoCard, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius, gap: 8 }]}>
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                  Special Requirements (Select Multiple • {(activeItem.specialRequirements || []).length})
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {specialRequirements.map((sr) => {
                    const picked = (activeItem.specialRequirements || []).some((r) => r.id === sr.id)
                    return (
                      <Pressable
                        key={sr.id}
                        onPress={() => {
                          const cur = activeItem.specialRequirements || []
                          updateActiveItem({
                            specialRequirements: picked
                              ? cur.filter((r) => r.id !== sr.id)
                              : [...cur, { id: sr.id, name: sr.name, extraPrice: sr.extraPrice || 0 }],
                          })
                        }}
                        style={[
                          styles.chipPill,
                          {
                            backgroundColor: picked ? tokens.primary : tokens.secondary,
                            borderColor: picked ? tokens.primary : tokens.border,
                          },
                        ]}
                      >
                        <Text style={{ fontSize: 11, fontWeight: "700", color: picked ? tokens.primaryForeground : tokens.foreground }}>
                          {sr.name}
                          {sr.extraPrice > 0 ? ` (+Rs. ${sr.extraPrice})` : ""}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>
              </View>
            ) : null}

            <UnderlineInput
              label="Tailoring Notes (optional)"
              value={activeItem.notes}
              onChangeText={(txt) => updateActiveItem({ notes: txt })}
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
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.mutedForeground }}>
                GARMENTS ({items.length} line{items.length > 1 ? "s" : ""} • {totalPieces} piece{totalPieces > 1 ? "s" : ""})
              </Text>
              {itemBreakdowns.map((b, idx) => (
                <View key={b.item.clientId} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                      {idx + 1}. {b.svc?.name || "Garment"} × {b.qty}
                    </Text>
                    <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                      {b.item.fabricMode === "WITH_SHOP_FABRIC"
                        ? `${b.fab?.name || "Atelier Fabric"} (${b.safeMeters}m)`
                        : b.item.fabricMode === "WITH_OWN_FABRIC"
                          ? `Own Cloth (${b.item.clothType})`
                          : `Stitching Only (${b.item.clothType})`}
                    </Text>
                    {b.item.specialRequirements && b.item.specialRequirements.length > 0 ? (
                      <Text style={{ fontSize: 11, fontWeight: "600", color: tokens.accent }}>
                        Req: {b.item.specialRequirements.map((r) => r.name).join(", ")}
                      </Text>
                    ) : null}
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>
                    Rs. {b.lineTotal.toLocaleString("en-IN")}
                  </Text>
                </View>
              ))}
              <View style={{ borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>Estimated Total</Text>
                <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.accent }}>
                  Rs. {estimatedTotal.toLocaleString("en-IN")}
                </Text>
              </View>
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
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Pick Real Location</Text>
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
                  onChangeText={(v) => setPostalCode(v.replace(/\D/g, "").slice(0, 6))}
                  placeholder="560001"
                  keyboardType="numeric"
                  errorText={addrSubmitted && !postalCode.trim() ? "Postal code is required." : ""}
                />
                {addressLatitude !== null && addressLongitude !== null ? (
                  <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                    GPS Pin: {addressLatitude.toFixed(5)}, {addressLongitude.toFixed(5)}
                  </Text>
                ) : null}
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
                  {user ? `Place Custom Order (${totalPieces} piece${totalPieces > 1 ? "s" : ""})` : "Sign In & Book Order"}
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
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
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
    alignSelf: "flex-end",
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 22,
    paddingVertical: 10,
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
