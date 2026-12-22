import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import { Alert } from "react-native"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useAuth } from "./AuthContext"
import { useCartWishlist } from "./CartWishlistContext"

const GUEST_DRAFTS_KEY = "tailorhub_guest_order_drafts_v1"

export type GuestAddressDraft = {
  contactName: string
  contactPhone: string
  street: string
  city: string
  state: string
  postalCode: string
  country: string
}

export type GuestCheckoutDraft = {
  address: GuestAddressDraft
  items: Array<{ id: string; quantity: number; price: number }>
  totalAmount: number
  createdAt: number
}

export type GuestCustomOrderDraft = {
  serviceKey: string
  serviceName: string
  quantity?: number
  fabricMode: "WITH_SHOP_FABRIC" | "WITH_OWN_FABRIC" | "WITHOUT_FABRIC"
  clothType: string
  fabricOptionId?: string
  fabricMeters?: number
  measurementName: string
  measurementData: Record<string, number | string>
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
    if (!hydrated || !user || !token || user.role !== "CUSTOMER") return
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

        // 3. Submit pending Custom Stitching Order if queued (includes saving measurement + contact info online)
        if (drafts.pendingCustomOrder) {
          const c = drafts.pendingCustomOrder
          await authFetch("/api/measurements", {
            method: "POST",
            body: JSON.stringify({
              name: c.measurementName,
              ...c.measurementData,
              notes: c.notes,
            }),
          }).catch(() => undefined)

          const customRes = await authFetch("/api/stitching-orders", {
            method: "POST",
            body: JSON.stringify({
              items: [
                {
                  serviceKey: c.serviceKey,
                  quantity: Math.max(1, c.quantity || 1),
                  fabricMode: c.fabricMode,
                  clothType: c.clothType,
                  fabricOptionId: c.fabricOptionId,
                  fabricMeters: c.fabricMeters,
                  measurementName: c.measurementName,
                  measurementData: c.measurementData,
                  notes: c.notes,
                },
              ],
              contactName: c.address.contactName,
              contactPhone: c.address.contactPhone,
              addressLine1: c.address.street,
              addressCity: c.address.city,
              addressState: c.address.state,
              addressPostalCode: c.address.postalCode,
              addressCountry: c.address.country || "India",
            }),
          })
          if (customRes.ok) {
            delete nextDrafts.pendingCustomOrder
            completedMessages.push(`Your custom ${c.serviceName} booking is confirmed!`)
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
        ? `Sign in to finalize your custom ${drafts.pendingCustomOrder.serviceName} order.`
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
