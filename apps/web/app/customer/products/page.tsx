"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CheckCircle2, MapPin, Plus, ShoppingBag } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { useCart } from "@/components/cart-provider"

type AddressRecord = {
  id: string
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  isDefault: boolean
}

export default function CustomerCheckoutPage() {
  const router = useRouter()
  const { items, total, clearCart, updateQuantity, removeItem } = useCart()
  const [addresses, setAddresses] = useState<AddressRecord[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [loadingAddresses, setLoadingAddresses] = useState(true)
  const [showAddAddress, setShowAddAddress] = useState(false)
  const [street, setStreet] = useState("")
  const [city, setCity] = useState("")
  const [stateName, setStateName] = useState("")
  const [postalCode, setPostalCode] = useState("")
  const [country, setCountry] = useState("India")
  const [savingAddress, setSavingAddress] = useState(false)
  const [placingOrder, setPlacingOrder] = useState(false)
  const [error, setError] = useState("")

  const shipping = total >= 1999 || total === 0 ? 0 : 99
  const tax = Math.round(total * 0.05)
  const grandTotal = total + shipping + tax

  const loadAddresses = async () => {
    setLoadingAddresses(true)
    try {
      const res = await fetch("/api/account/addresses", { cache: "no-store" })
      if (!res.ok) return
      const data = (await res.json()) as AddressRecord[]
      setAddresses(data)
      if (data.length > 0 && !selectedAddressId) {
        const def = data.find((a) => a.isDefault) || data[0]
        setSelectedAddressId(def.id)
      }
    } finally {
      setLoadingAddresses(false)
    }
  }

  useEffect(() => {
    void loadAddresses()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!street.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      setError("Please fill all address fields.")
      return
    }
    setSavingAddress(true)
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          street: street.trim(),
          city: city.trim(),
          state: stateName.trim(),
          postalCode: postalCode.trim(),
          country: country.trim() || "India",
          isDefault: addresses.length === 0,
        }),
      })
      const created = (await res.json()) as AddressRecord & { error?: string }
      if (!res.ok) {
        setError(created.error || "Failed to save address.")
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
      setSavingAddress(false)
    }
  }

  const onPlaceOrder = async () => {
    setError("")
    if (items.length === 0) {
      setError("Your cart is empty.")
      return
    }
    if (!selectedAddressId) {
      setError("Please select or add a delivery address.")
      return
    }
    setPlacingOrder(true)
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addressId: selectedAddressId,
          totalAmount: grandTotal,
          items: items.map((item) => ({
            productId: item.id,
            quantity: item.quantity,
            price: item.price,
          })),
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      if (!res.ok || !data.id) {
        setError(data.error || "Failed to place order.")
        return
      }
      clearCart()
      router.push(`/customer/orders/${data.id}`)
    } finally {
      setPlacingOrder(false)
    }
  }

  if (items.length === 0) {
    return (
      <Card className="space-y-4 p-8 text-center">
        <ShoppingBag className="mx-auto h-10 w-10 text-muted-foreground" />
        <h2 className="text-xl font-semibold">Your bag is empty</h2>
        <p className="text-sm text-muted-foreground">Add ready-made garments from the store before checking out.</p>
        <div className="flex justify-center gap-3">
          <Button asChild>
            <Link href="/products">Browse Ready-Made Store</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/customer/orders">Track My Orders</Link>
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        {error ? (
          <Card className="border-destructive/60 bg-destructive/10 p-3 text-sm text-destructive">{error}</Card>
        ) : null}

        {/* Delivery Address Picker */}
        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-accent" />
              <h2 className="text-lg font-semibold">Delivery Address</h2>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAddAddress((v) => !v)}>
              <Plus className="mr-1 h-3.5 w-3.5" />
              {showAddAddress ? "Cancel" : "Add Address"}
            </Button>
          </div>

          {showAddAddress ? (
            <form onSubmit={onSaveAddress} className="grid grid-cols-1 gap-3 rounded-xl border border-border p-4 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1">
                <Label>Street Address</Label>
                <Input value={street} onChange={(e) => setStreet(e.target.value)} placeholder="House / Street / Area" />
              </div>
              <div className="space-y-1">
                <Label>City</Label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" />
              </div>
              <div className="space-y-1">
                <Label>State</Label>
                <Input value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" />
              </div>
              <div className="space-y-1">
                <Label>Postal Code</Label>
                <Input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="560001" />
              </div>
              <div className="space-y-1">
                <Label>Country</Label>
                <Input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="India" />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" size="sm" disabled={savingAddress}>
                  {savingAddress ? "Saving..." : "Save Delivery Address"}
                </Button>
              </div>
            </form>
          ) : null}

          {loadingAddresses ? (
            <p className="text-sm text-muted-foreground">Loading saved addresses...</p>
          ) : addresses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No saved addresses yet. Add one above to continue.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {addresses.map((addr) => {
                const selected = addr.id === selectedAddressId
                return (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => setSelectedAddressId(addr.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      selected ? "border-accent bg-sidebar-accent/40" : "border-border bg-background hover:border-accent/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase text-accent">
                        {addr.isDefault ? "Default Address" : "Saved Address"}
                      </span>
                      {selected ? <CheckCircle2 className="h-4 w-4 text-accent" /> : null}
                    </div>
                    <p className="mt-1 text-sm font-semibold">{addr.street}</p>
                    <p className="text-xs text-muted-foreground">
                      {addr.city}, {addr.state} {addr.postalCode}, {addr.country}
                    </p>
                  </button>
                )
              })}
            </div>
          )}
        </Card>

        {/* Cart Items Review */}
        <Card className="space-y-3 p-5">
          <h2 className="text-lg font-semibold">Items ({items.length})</h2>
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 border-b border-border/60 pb-3 last:border-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">Rs. {item.price.toLocaleString("en-IN")} each</p>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => updateQuantity(item.id, item.quantity - 1)}>-</Button>
                <span className="min-w-6 text-center text-sm font-semibold">{item.quantity}</span>
                <Button type="button" size="sm" variant="outline" onClick={() => updateQuantity(item.id, item.quantity + 1)}>+</Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => removeItem(item.id)}>Remove</Button>
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* Order Summary */}
      <Card className="h-fit space-y-4 p-5">
        <h2 className="text-lg font-semibold">Order Summary</h2>
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Subtotal</span>
            <span>Rs. {total.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Shipping</span>
            <span>{shipping === 0 ? "Free" : `Rs. ${shipping}`}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Estimated Tax (5%)</span>
            <span>Rs. {tax.toLocaleString("en-IN")}</span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-base font-bold">
            <span>Total</span>
            <span className="text-accent">Rs. {grandTotal.toLocaleString("en-IN")}</span>
          </div>
        </div>

        <Button type="button" size="lg" className="w-full" disabled={placingOrder} onClick={onPlaceOrder}>
          {placingOrder ? <><Spinner className="mr-2" />Placing Order...</> : "Place Order"}
        </Button>
      </Card>
    </div>
  )
}
