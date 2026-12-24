import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { Alert } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useAuth } from "./AuthContext"
import { useCartWishlist } from "./CartWishlistContext"
import { normalizeMobileRoles } from "../config/roles"
import { appendImageToFormData } from "../utils/formUpload"

const GUEST_DRAFTS_KEY = "tailorhub_guest_order_drafts_v1"

export type GuestAddressDraft = {
  contactName: string
  contactPhone: string
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  latitude?: number | null
  longitude?: number | null
}

export type GuestCheckoutDraft = {
  address: GuestAddressDraft
  items: Array<{ id: string; quantity: number; price: number }>
  totalAmount: number
  createdAt: number
}

export type GuestCustomOrderItemDraft = {
  serviceKey: string
  serviceName: string
  quantity: number
  fabricMode: "WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC"
  clothType: string
  fabricOptionId?: string
  fabricMeters?: number
  fabricImageUrl?: string
  fabricImageUri?: string
  measurementId?: string
  measurementName: string
  measurementData?: Record<string, number | string>
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }>
  notes?: string
}

export type GuestCustomOrderDraft = {
  items?: GuestCustomOrderItemDraft[]
  // Legacy single-item fallback fields
  serviceKey?: string
  serviceName?: string
  quantity?: number
  fabricMode?: "WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC"
  clothType?: string
  fabricOptionId?: string
  fabricMeters?: number
  measurementName?: string
  measurementData?: Record<string, number | string>
  notes?: string
  address: GuestAddressDraft
  createdAt: number
}

type StoredDrafts = {
  address?: GuestAddressDraft
  pendingCheckout?: GuestCheckoutDraft
  pendingCustomOrder?: GuestCustomOrderDraft
}

type GuestDraftContextValue = {
  guestAddress: GuestAddressDraft | null
  hasPendingOrderAfterLogin: boolean
  pendingLabel: string | null
  saveGuestAddress: (addr: GuestAddressDraft) => void
  queuePendingCheckout: (draft: GuestCheckoutDraft) => void
  queuePendingCustomOrder: (draft: GuestCustomOrderDraft) => void
  clearPendingOrders: () => void
  syncCompletedCount: number
}

const GuestDraftContext = createContext<GuestDraftContextValue | null>(null)

export function GuestDraftProvider({
  onSyncedOrderRedirect,
  children,
}: {
  onSyncedOrderRedirect?: () => void
  children: React.ReactNode
}) {
  const { user, token, authFetch } = useAuth()
  const { clearCart } = useCartWishlist()
  const [drafts, setDrafts] = useState<StoredDrafts>({})
  const [hydrated, setHydrated] = useState(false)
  const [syncCompletedCount, setSyncCompletedCount] = useState(0)
  const syncingRef = useRef(false)
  const redirectRef = useRef(onSyncedOrderRedirect)
  redirectRef.current = onSyncedOrderRedirect

  useEffect(() => {
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(GUEST_DRAFTS_KEY)
        if (raw) {
          setDrafts(JSON.parse(raw) as StoredDrafts)
        }
      } catch {
        // ignore invalid storage
      } finally {
        setHydrated(true)
      }
    })()
  }, [])

  const persist = useCallback((next: StoredDrafts) => {
    setDrafts(next)
    void AsyncStorage.setItem(GUEST_DRAFTS_KEY, JSON.stringify(next))
  }, [])

  const saveGuestAddress = useCallback(
    (addr: GuestAddressDraft) => {
      setDrafts((prev) => {
        const next = { ...prev, address: addr }
        void AsyncStorage.setItem(GUEST_DRAFTS_KEY, JSON.stringify(next))
        return next
      })
    },
    [],
  )

  const queuePendingCheckout = useCallback(
    (draft: GuestCheckoutDraft) => {
      setDrafts((prev) => {
        const next = { ...prev, address: draft.address, pendingCheckout: draft }
        void AsyncStorage.setItem(GUEST_DRAFTS_KEY, JSON.stringify(next))
        return next
      })
    },
    [],
  )

  const queuePendingCustomOrder = useCallback(
    (draft: GuestCustomOrderDraft) => {
      setDrafts((prev) => {
        const next = { ...prev, address: draft.address, pendingCustomOrder: draft }
        void AsyncStorage.setItem(GUEST_DRAFTS_KEY, JSON.stringify(next))
        return next
      })
    },
    [],
  )

  const clearPendingOrders = useCallback(() => {
    setDrafts((prev) => {
      const next: StoredDrafts = { address: prev.address }
      void AsyncStorage.setItem(GUEST_DRAFTS_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  // Auto-upload locally stored address, measurements & pending orders right after login/signup
  useEffect(() => {
    if (!hydrated || !user || !token) return
    const userRoles = normalizeMobileRoles(user.role, user.roles)
    if (!userRoles.includes("CUSTOMER")) return
    if (!drafts.pendingCheckout && !drafts.pendingCustomOrder) return
    if (syncingRef.current) return
    syncingRef.current = true

    void (async () => {
      const completedMessages: string[] = []
      const nextDrafts: StoredDrafts = { ...drafts }

      try {
        // 1. Ensure address is saved online if provided
        let savedAddressId: string | undefined
        const addrSource = drafts.pendingCheckout?.address || drafts.pendingCustomOrder?.address || drafts.address
        if (addrSource && addrSource.street && addrSource.city && addrSource.postalCode) {
          const addrRes = await authFetch("/api/account/addresses", {
            method: "POST",
            body: JSON.stringify({
              street: addrSource.street,
              city: addrSource.city,
              state: addrSource.state,
              postalCode: addrSource.postalCode,
              country: addrSource.country || "India",
              latitude: addrSource.latitude ?? null,
              longitude: addrSource.longitude ?? null,
              isDefault: true,
            }),
          })
          if (addrRes.ok) {
            const createdAddr = (await addrRes.json()) as { id?: string }
            savedAddressId = createdAddr.id
          }
        }

        // 2. Submit pending Ready-Made Checkout if queued
        if (drafts.pendingCheckout && savedAddressId && drafts.pendingCheckout.items.length > 0) {
          const ordRes = await authFetch("/api/orders", {
            method: "POST",
            body: JSON.stringify({
              addressId: savedAddressId,
              totalAmount: drafts.pendingCheckout.totalAmount,
              items: drafts.pendingCheckout.items.map((item) => ({
                productId: item.id,
                quantity: item.quantity,
                price: item.price,
              })),
            }),
          })
          if (ordRes.ok) {
            delete nextDrafts.pendingCheckout
            clearCart()
            completedMessages.push("Your ready-made bag order has been placed!")
          }
        }

        // 3. Submit pending Custom Stitching Order if queued (supports multi-item basket)
        if (drafts.pendingCustomOrder) {
          const c = drafts.pendingCustomOrder
          const draftItems: GuestCustomOrderItemDraft[] =
            Array.isArray(c.items) && c.items.length > 0
              ? c.items
              : c.serviceKey
                ? [
                    {
                      serviceKey: c.serviceKey,
                      serviceName: c.serviceName || "Garment",
                      quantity: Math.max(1, c.quantity || 1),
                      fabricMode: c.fabricMode || "WITH_SHOP_FABRIC",
                      clothType: c.clothType || "COTTON",
                      fabricOptionId: c.fabricOptionId,
                      fabricMeters: c.fabricMeters,
                      measurementName: c.measurementName || "Custom Fit",
                      measurementData: c.measurementData,
                      notes: c.notes,
                    },
                  ]
                : []

          const resolvedItems = []
          for (const it of draftItems) {
            const measId = it.measurementId
            let fabricImg = it.fabricImageUrl || ""
            if (!fabricImg && it.fabricImageUri && it.fabricMode !== "WITHOUT_FABRIC") {
              try {
                const formData = new FormData()
                await appendImageToFormData(formData, "file", it.fabricImageUri, `fabric-${Date.now()}.jpg`, "image/jpeg")
                formData.append("folder", "/tailorhub/custom-orders/fabric")
                const upRes = await authFetch("/api/uploads/imagekit", {
                  method: "POST",
                  body: formData,
                })
                if (upRes.ok) {
                  const upJson = (await upRes.json().catch(() => ({}))) as { url?: string }
                  if (upJson.url) fabricImg = upJson.url
                }
              } catch {
                // Keep the draft so the customer can retry after the upload fails.
              }
              if (!fabricImg) {
                Alert.alert("Order Sync Issue", "Could not upload the fabric photo. Your order draft was kept. Please retry after signing in again.")
                return
              }
            }
            resolvedItems.push({
              serviceKey: it.serviceKey,
              quantity: Math.max(1, it.quantity || 1),
              fabricMode: it.fabricMode,
              clothType: it.clothType,
              fabricOptionId: it.fabricOptionId,
              fabricMeters: it.fabricMeters,
              fabricImage: fabricImg || undefined,
              measurementId: measId || undefined,
              measurementName: measId ? undefined : it.measurementName,
              measurementData: measId ? undefined : it.measurementData,
              specialRequirements: it.specialRequirements,
              notes: it.notes,
            })
          }

          if (resolvedItems.length > 0) {
            const customRes = await authFetch("/api/stitching-orders", {
              method: "POST",
              body: JSON.stringify({
                items: resolvedItems,
                contactName: c.address.contactName,
                contactPhone: c.address.contactPhone,
                addressLine1: c.address.street,
                addressCity: c.address.city,
                addressState: c.address.state,
                addressPostalCode: c.address.postalCode,
                addressCountry: c.address.country || "India",
                addressLatitude: c.address.latitude ?? null,
                addressLongitude: c.address.longitude ?? null,
              }),
            })
            if (customRes.ok) {
              delete nextDrafts.pendingCustomOrder
              const label =
                draftItems.length > 1
                  ? `${draftItems.length} custom garments`
                  : draftItems[0]?.serviceName || "custom garment"
              completedMessages.push(`Your ${label} booking is confirmed!`)
            } else {
              const errBody = (await customRes.json().catch(() => ({}))) as { error?: string }
              Alert.alert("Order Sync Issue", errBody.error || "Could not finalize your custom order. Please retry.")
            }
          }
        }

        persist(nextDrafts)
        if (completedMessages.length > 0) {
          setSyncCompletedCount((n) => n + 1)
          Alert.alert("Order Synced Online", completedMessages.join("\n"))
          redirectRef.current?.()
        }
      } catch {
        // retain drafts for retry on next load
      } finally {
        syncingRef.current = false
      }
    })()
  }, [authFetch, clearCart, drafts, hydrated, persist, token, user])

  const hasPendingOrderAfterLogin = Boolean(drafts.pendingCheckout || drafts.pendingCustomOrder)
  const pendingLabel = drafts.pendingCheckout && drafts.pendingCustomOrder
    ? "Sign in to complete your Bag & Custom Tailoring orders."
    : drafts.pendingCheckout
      ? "Sign in to complete your Bag order."
      : drafts.pendingCustomOrder
        ? `Sign in to finalize your ${(drafts.pendingCustomOrder.items?.length || 0) > 1
          ? "custom garments"
          : drafts.pendingCustomOrder.items?.[0]?.serviceName || drafts.pendingCustomOrder.serviceName || "custom garment"} order.`
        : null

  return (
    <GuestDraftContext.Provider
      value={{
        guestAddress: drafts.address || null,
        hasPendingOrderAfterLogin,
        pendingLabel,
        saveGuestAddress,
        queuePendingCheckout,
        queuePendingCustomOrder,
        clearPendingOrders,
        syncCompletedCount,
      }}
    >
      {children}
    </GuestDraftContext.Provider>
  )
}

export function useGuestDrafts() {
  const ctx = useContext(GuestDraftContext)
  if (!ctx) throw new Error("useGuestDrafts must be used inside GuestDraftProvider")
  return ctx
}
