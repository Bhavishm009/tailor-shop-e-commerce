"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, CheckCircle2, MapPin, Plus, ShoppingBag } from "lucide-react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
import { useCart } from "@/components/cart-provider"
import { AddressMapPickerModal } from "@/components/address-map-picker-modal"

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
  const [step, setStep] = useState<1 | 2>(1)
  const [addresses, setAddresses] = useState<AddressRecord[]>([])
  const [selectedAddressId, setSelectedAddressId] = useState("")
  const [loadingAddresses, setLoadingAddresses] = useState(true)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [showAddAddress, setShowAddAddress] = useState(false)
  const [mapModalOpen, setMapModalOpen] = useState(false)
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

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || null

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
      if (data.length === 0) {
        setShowAddAddress(true)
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
      setPickerOpen(false)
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
      setStep(1)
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
    <div className="space-y-5">
      <AddressMapPickerModal
        open={mapModalOpen}
        onClose={() => setMapModalOpen(false)}
        onSelectAddress={(picked) => {
          setStreet(picked.street)
          if (picked.city) setCity(picked.city)
          if (picked.state) setStateName(picked.state)
          if (picked.postalCode) setPostalCode(picked.postalCode)
          if (picked.country) setCountry(picked.country)
          setShowAddAddress(true)
        }}
      />

      {/* Stepper Header */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
        <button
          type="button"
          onClick={() => setStep(1)}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
            step === 1 ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <span>1. Delivery Address</span>
        </button>
        <ArrowRight className="h-4 w-4 text-muted-foreground" />
        <button
          type="button"
          disabled={!selectedAddressId}
          onClick={() => {
            if (selectedAddressId) setStep(2)
          }}
          className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
            step === 2 ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground disabled:opacity-50"
          }`}
        >
          <span>2. Review &amp; Place Order</span>
        </button>
      </div>

      {error ? (
        <Card className="border-destructive/60 bg-destructive/10 p-3 text-sm text-destructive">{error}</Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {step === 1 ? (
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-accent" />
                  <h2 className="text-lg font-semibold">Step 1: Delivery Address</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setMapModalOpen(true)}>
                    <MapPin className="mr-1.5 h-3.5 w-3.5" />
                    Select on Map
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowAddAddress((v) => !v)
                      setPickerOpen(false)
                    }}
                  >
                    <Plus className="mr-1 h-3.5 w-3.5" />
                    {showAddAddress ? "Cancel" : "Add Address"}
                  </Button>
                </div>
              </div>

              {loadingAddresses ? (
                <p className="text-sm text-muted-foreground">Loading saved address...</p>
              ) : showAddAddress ? (
                <form onSubmit={onSaveAddress} className="grid grid-cols-1 gap-3 rounded-xl border border-border p-4 sm:grid-cols-2">
                  <div className="sm:col-span-2 flex items-center justify-between gap-2 rounded-lg bg-secondary/60 px-3 py-2">
                    <span className="text-xs text-muted-foreground">Auto-fill by dropping a pin on the map</span>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setMapModalOpen(true)}>
                      <MapPin className="mr-1.5 h-3.5 w-3.5" />
                      Open Map
                    </Button>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <Label>Street Address <span className="text-destructive">*</span></Label>
                    <Input value={street} onChange={(e) => setStreet(e.target.value)} placeholder="House / Street / Area" required />
                  </div>
                  <div className="space-y-1">
                    <Label>City <span className="text-destructive">*</span></Label>
                    <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" required />
                  </div>
                  <div className="space-y-1">
                    <Label>State <span className="text-destructive">*</span></Label>
                    <Input value={stateName} onChange={(e) => setStateName(e.target.value)} placeholder="State" required />
                  </div>
                  <div className="space-y-1">
                    <Label>Postal Code <span className="text-destructive">*</span></Label>
                    <Input value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="560001" required />
                  </div>
                  <div className="space-y-1">
                    <Label>Country <span className="text-destructive">*</span></Label>
                    <Input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="India" required />
                  </div>
                  <div className="sm:col-span-2">
                    <Button type="submit" size="sm" disabled={savingAddress}>
                      {savingAddress ? "Saving..." : "Save Delivery Address"}
                    </Button>
                  </div>
                </form>
              ) : selectedAddress ? (
                <div className="space-y-3">
                  {/* Single Selected Address Card */}
                  <div className="rounded-xl border border-accent bg-sidebar-accent/35 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase text-accent">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {selectedAddress.isDefault ? "Default Delivery Address" : "Selected Address"}
                      </span>
                      {addresses.length > 1 ? (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setPickerOpen((v) => !v)}>
                          {pickerOpen ? "Hide Saved" : `Change (${addresses.length})`}
                        </Button>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-sm font-semibold">{selectedAddress.street}</p>
                    <p className="text-xs text-muted-foreground">
                      {selectedAddress.city}, {selectedAddress.state} {selectedAddress.postalCode}, {selectedAddress.country}
                    </p>
                  </div>

                  {pickerOpen ? (
                    <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-background/60 p-3 sm:grid-cols-2">
                      {addresses.map((addr) => {
                        const isSel = addr.id === selectedAddressId
                        return (
                          <button
                            key={addr.id}
                            type="button"
                            onClick={() => {
                              setSelectedAddressId(addr.id)
                              setPickerOpen(false)
                            }}
                            className={`rounded-lg border p-3 text-left transition-colors ${
                              isSel ? "border-accent bg-sidebar-accent/40" : "border-border bg-card hover:border-accent/40"
                            }`}
                          >
                            <p className="text-xs font-semibold text-foreground">{addr.street}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {addr.city}, {addr.state} {addr.postalCode}
                            </p>
                          </button>
                        )
                      })}
                    </div>
                  ) : null}

                  <div className="flex justify-end pt-2">
                    <Button type="button" onClick={() => setStep(2)}>
                      Continue to Review
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No saved address yet. Add one or pick a location on the map.</p>
              )}
            </Card>
          ) : (
            <div className="space-y-4">
              {/* Compact Selected Delivery Summary */}
              {selectedAddress ? (
                <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-accent">Delivering To</p>
                    <p className="truncate text-sm font-semibold">{selectedAddress.street}</p>
                    <p className="text-xs text-muted-foreground">
                      {selectedAddress.city}, {selectedAddress.state} {selectedAddress.postalCode}
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => setStep(1)}>
                    <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                    Change Address
                  </Button>
                </Card>
              ) : null}

              {/* Cart Items Review */}
              <Card className="space-y-3 p-5">
                <h2 className="text-lg font-semibold">Step 2: Review Items ({items.length})</h2>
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
          )}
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

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" asChild>
              <Link href="/cart">Back to Bag</Link>
            </Button>
            {step === 1 ? (
              <Button type="button" size="sm" disabled={!selectedAddressId} onClick={() => setStep(2)}>
                Continue to Review
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button type="button" size="sm" disabled={placingOrder || !selectedAddressId} onClick={() => void onPlaceOrder()}>
                {placingOrder ? (
                  <>
                    <Spinner className="mr-2 h-4 w-4" /> Placing Order...
                  </>
                ) : (
                  "Place Order"
                )}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
