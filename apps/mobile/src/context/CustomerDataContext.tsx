import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react"
import type { AddressItem, CustomOrderItem, MeasurementItem, ReadyOrderItem } from "../types/ecommerce"
import { useAuth } from "./AuthContext"

type CustomerDataContextValue = {
  readyOrders: ReadyOrderItem[]
  customOrders: CustomOrderItem[]
  addresses: AddressItem[]
  measurements: MeasurementItem[]
  loading: boolean
  refreshing: boolean
  hasLoadedOnce: boolean
  refreshCustomerData: (silent?: boolean) => Promise<void>
  prependAddress: (addr: AddressItem) => void
  removeAddressLocally: (id: string) => void
}

const CustomerDataContext = createContext<CustomerDataContextValue | null>(null)

export function CustomerDataProvider({ children }: { children: React.ReactNode }) {
  const { user, token, authFetch } = useAuth()
  const [readyOrders, setReadyOrders] = useState<ReadyOrderItem[]>([])
  const [customOrders, setCustomOrders] = useState<CustomOrderItem[]>([])
  const [addresses, setAddresses] = useState<AddressItem[]>([])
  const [measurements, setMeasurements] = useState<MeasurementItem[]>([])
  const [loading, setLoading] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)

  const loadedUserIdRef = useRef<string | null>(null)
  const inflightRef = useRef<Promise<void> | null>(null)

  const fetchCustomerData = useCallback(
    async (force = false, isPull = false) => {
      if (!user || !token) {
        loadedUserIdRef.current = null
        setReadyOrders([])
        setCustomOrders([])
        setAddresses([])
        setMeasurements([])
        setHasLoadedOnce(false)
        return
      }

      if (!force && loadedUserIdRef.current === user.id) {
        return
      }
      if (inflightRef.current) {
        return inflightRef.current
      }

      if (isPull) {
        setRefreshing(true)
      } else if (loadedUserIdRef.current !== user.id) {
        setLoading(true)
      }

      const task = (async () => {
        try {
          const [ordRes, custRes, addrRes, measRes] = await Promise.all([
            authFetch("/api/orders"),
            authFetch("/api/stitching-orders"),
            authFetch("/api/account/addresses"),
            authFetch("/api/measurements"),
          ])
          if (ordRes.ok) {
            const d = (await ordRes.json()) as ReadyOrderItem[]
            if (Array.isArray(d)) setReadyOrders(d)
          }
          if (custRes.ok) {
            const d = (await custRes.json()) as CustomOrderItem[]
            if (Array.isArray(d)) setCustomOrders(d)
          }
          if (addrRes.ok) {
            const d = (await addrRes.json()) as AddressItem[]
            if (Array.isArray(d)) setAddresses(d)
          }
          if (measRes.ok) {
            const d = (await measRes.json()) as MeasurementItem[]
            if (Array.isArray(d)) setMeasurements(d)
          }
          loadedUserIdRef.current = user.id
          setHasLoadedOnce(true)
        } catch {
          // keep cached state offline
        } finally {
          setLoading(false)
          setRefreshing(false)
          inflightRef.current = null
        }
      })()

      inflightRef.current = task
      return task
    },
    [authFetch, token, user],
  )

  useEffect(() => {
    void fetchCustomerData(false, false)
  }, [fetchCustomerData])

  const refreshCustomerData = useCallback(
    async (silent = false) => {
      await fetchCustomerData(true, !silent)
    },
    [fetchCustomerData],
  )

  const prependAddress = useCallback((addr: AddressItem) => {
    setAddresses((prev) => [addr, ...prev.filter((a) => a.id !== addr.id)])
  }, [])

  const removeAddressLocally = useCallback((id: string) => {
    setAddresses((prev) => prev.filter((a) => a.id !== id))
  }, [])

  return (
    <CustomerDataContext.Provider
      value={{
        readyOrders,
        customOrders,
        addresses,
        measurements,
        loading,
        refreshing,
        hasLoadedOnce,
        refreshCustomerData,
        prependAddress,
        removeAddressLocally,
      }}
    >
      {children}
    </CustomerDataContext.Provider>
  )
}

export function useCustomerData() {
  const ctx = useContext(CustomerDataContext)
  if (!ctx) throw new Error("useCustomerData must be used inside CustomerDataProvider")
  return ctx
}
