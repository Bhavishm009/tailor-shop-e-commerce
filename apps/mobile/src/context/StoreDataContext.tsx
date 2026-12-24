import React, { createContext, useCallback, useContext, useEffect, useState } from "react"
import type { FabricOptionItem, ProductItem, SpecialRequirementItem, StitchingServiceItem } from "../types/ecommerce"
import { useMobileTheme } from "./ThemeContext"

type StoreDataContextValue = {
  products: ProductItem[]
  services: StitchingServiceItem[]
  fabrics: FabricOptionItem[]
  specialRequirements: SpecialRequirementItem[]
  loading: boolean
  refreshing: boolean
  refreshStoreData: () => Promise<void>
}

const StoreDataContext = createContext<StoreDataContextValue | null>(null)

export function StoreDataProvider({ children }: { children: React.ReactNode }) {
  const { apiBaseUrl, refreshAppearance } = useMobileTheme()
  const [products, setProducts] = useState<ProductItem[]>([])
  const [services, setServices] = useState<StitchingServiceItem[]>([])
  const [fabrics, setFabrics] = useState<FabricOptionItem[]>([])
  const [specialRequirements, setSpecialRequirements] = useState<SpecialRequirementItem[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchAll = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true)
      try {
        const [prodRes, svcRes, fabRes, reqRes] = await Promise.all([
          fetch(`${apiBaseUrl}/api/products?pageSize=80`, { cache: "no-store" }),
          fetch(`${apiBaseUrl}/api/stitching-services`, { cache: "no-store" }).catch(() => null),
          fetch(`${apiBaseUrl}/api/cloth-options`, { cache: "no-store" }).catch(() => null),
          fetch(`${apiBaseUrl}/api/special-requirements`, { cache: "no-store" }).catch(() => null),
          isManual ? refreshAppearance() : Promise.resolve(),
        ])

        if (prodRes.ok) {
          const data = (await prodRes.json()) as ProductItem[] | { items?: ProductItem[] }
          setProducts(Array.isArray(data) ? data : data.items || [])
        }
        if (svcRes && svcRes.ok) {
          const data = (await svcRes.json()) as StitchingServiceItem[] | { services?: StitchingServiceItem[] }
          setServices(Array.isArray(data) ? data : data.services || [])
        }
        if (fabRes && fabRes.ok) {
          const data = (await fabRes.json()) as FabricOptionItem[]
          setFabrics(Array.isArray(data) ? data : [])
        }
        if (reqRes && reqRes.ok) {
          const data = (await reqRes.json()) as SpecialRequirementItem[]
          setSpecialRequirements(Array.isArray(data) ? data : [])
        }
      } catch {
        // retain already loaded state offline
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [apiBaseUrl, refreshAppearance],
  )

  useEffect(() => {
    void fetchAll(false)
  }, [fetchAll])

  const refreshStoreData = useCallback(async () => {
    await fetchAll(true)
  }, [fetchAll])

  return (
    <StoreDataContext.Provider
      value={{
        products,
        services,
        fabrics,
        specialRequirements,
        loading,
        refreshing,
        refreshStoreData,
      }}
    >
      {children}
    </StoreDataContext.Provider>
  )
}

export function useStoreData() {
  const ctx = useContext(StoreDataContext)
  if (!ctx) throw new Error("useStoreData must be used inside StoreDataProvider")
  return ctx
}
