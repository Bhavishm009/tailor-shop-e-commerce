import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useAuth } from "./AuthContext"

const CART_KEY = "tailorhub_mobile_cart"
const WISHLIST_KEY = "tailorhub_mobile_wishlist"

export type MobileCartItem = {
  id: string
  slug?: string | null
  name: string
  price: number
  image?: string | null
  size?: string | null
  color?: string | null
  quantity: number
}

export type MobileWishlistItem = {
  id: string
  slug?: string | null
  name: string
  price: number
  image?: string | null
}

type CartWishlistContextValue = {
  cart: MobileCartItem[]
  wishlist: MobileWishlistItem[]
  cartCount: number
  wishlistCount: number
  subtotal: number
  addToCart: (item: Omit<MobileCartItem, "quantity">, qty?: number) => void
  updateQuantity: (id: string, quantity: number) => void
  removeFromCart: (id: string) => void
  clearCart: () => void
  toggleWishlist: (item: MobileWishlistItem) => void
  isInWishlist: (id: string) => boolean
  moveWishlistToCart: (item: MobileWishlistItem) => void
}

const CartWishlistContext = createContext<CartWishlistContextValue | null>(null)

export function CartWishlistProvider({ children }: { children: React.ReactNode }) {
  const { user, token, authFetch } = useAuth()
  const [cart, setCart] = useState<MobileCartItem[]>([])
  const [wishlist, setWishlist] = useState<MobileWishlistItem[]>([])
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const [rawCart, rawWish] = await Promise.all([
          AsyncStorage.getItem(CART_KEY),
          AsyncStorage.getItem(WISHLIST_KEY),
        ])
        if (rawCart) setCart(JSON.parse(rawCart) as MobileCartItem[])
        if (rawWish) setWishlist(JSON.parse(rawWish) as MobileWishlistItem[])
      } catch {
        // ignore cache error
      } finally {
        setHydrated(true)
      }
    })()
  }, [])

  useEffect(() => {
    if (!hydrated) return
    void AsyncStorage.setItem(CART_KEY, JSON.stringify(cart))
  }, [cart, hydrated])

  useEffect(() => {
    if (!hydrated) return
    void AsyncStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist))
  }, [wishlist, hydrated])

  // Sync with backend when signed in
  useEffect(() => {
    if (!user || !token || !hydrated) return
    void (async () => {
      try {
        const res = await authFetch("/api/account/cart-wishlist")
        if (!res.ok) return
        const data = (await res.json()) as { cart?: MobileCartItem[]; wishlist?: MobileWishlistItem[] }
        if (Array.isArray(data.cart) && data.cart.length > 0) {
          setCart((prev) => {
            const map = new Map<string, MobileCartItem>()
            for (const c of data.cart || []) map.set(c.id, c)
            for (const c of prev) {
              if (!map.has(c.id)) map.set(c.id, c)
            }
            return Array.from(map.values())
          })
        }
        if (Array.isArray(data.wishlist) && data.wishlist.length > 0) {
          setWishlist((prev) => {
            const map = new Map<string, MobileWishlistItem>()
            for (const w of data.wishlist || []) map.set(w.id, w)
            for (const w of prev) {
              if (!map.has(w.id)) map.set(w.id, w)
            }
            return Array.from(map.values())
          })
        }
      } catch {
        // ignore sync failure
      }
    })()
  }, [authFetch, hydrated, token, user])

  const syncRemote = useCallback(
    (nextCart: MobileCartItem[], nextWishlist: MobileWishlistItem[]) => {
      if (!user || !token) return
      void authFetch("/api/account/cart-wishlist", {
        method: "PUT",
        body: JSON.stringify({ cart: nextCart, wishlist: nextWishlist }),
      }).catch(() => undefined)
    },
    [authFetch, token, user],
  )

  const addToCart = useCallback(
    (item: Omit<MobileCartItem, "quantity">, qty = 1) => {
      setCart((prev) => {
        const idx = prev.findIndex((x) => x.id === item.id)
        const next =
          idx >= 0
            ? prev.map((x, i) => (i === idx ? { ...x, quantity: x.quantity + qty } : x))
            : [...prev, { ...item, quantity: qty }]
        syncRemote(next, wishlist)
        return next
      })
    },
    [syncRemote, wishlist],
  )

  const updateQuantity = useCallback(
    (id: string, quantity: number) => {
      setCart((prev) => {
        const next =
          quantity <= 0
            ? prev.filter((x) => x.id !== id)
            : prev.map((x) => (x.id === id ? { ...x, quantity } : x))
        syncRemote(next, wishlist)
        return next
      })
    },
    [syncRemote, wishlist],
  )

  const removeFromCart = useCallback(
    (id: string) => {
      setCart((prev) => {
        const next = prev.filter((x) => x.id !== id)
        syncRemote(next, wishlist)
        return next
      })
    },
    [syncRemote, wishlist],
  )

  const clearCart = useCallback(() => {
    setCart([])
    syncRemote([], wishlist)
  }, [syncRemote, wishlist])

  const toggleWishlist = useCallback(
    (item: MobileWishlistItem) => {
      setWishlist((prev) => {
        const exists = prev.some((x) => x.id === item.id)
        const next = exists ? prev.filter((x) => x.id !== item.id) : [item, ...prev]
        syncRemote(cart, next)
        return next
      })
    },
    [cart, syncRemote],
  )

  const isInWishlist = useCallback((id: string) => wishlist.some((x) => x.id === id), [wishlist])

  const moveWishlistToCart = useCallback(
    (item: MobileWishlistItem) => {
      addToCart(item, 1)
      setWishlist((prev) => {
        const next = prev.filter((x) => x.id !== item.id)
        return next
      })
    },
    [addToCart],
  )

  // Distinct item count in bag (e.g. 1 product with qty 3 => 1; 2 different products => 2)
  const cartCount = cart.length
  const wishlistCount = wishlist.length
  const subtotal = useMemo(() => cart.reduce((acc, x) => acc + x.price * x.quantity, 0), [cart])

  return (
    <CartWishlistContext.Provider
      value={{
        cart,
        wishlist,
        cartCount,
        wishlistCount,
        subtotal,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        toggleWishlist,
        isInWishlist,
        moveWishlistToCart,
      }}
    >
      {children}
    </CartWishlistContext.Provider>
  )
}

export function useCartWishlist() {
  const ctx = useContext(CartWishlistContext)
  if (!ctx) throw new Error("useCartWishlist must be used inside CartWishlistProvider")
  return ctx
}
