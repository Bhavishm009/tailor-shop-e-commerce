"use client"

import Link from "next/link"
import Image from "next/image"
import { SiteFooter } from "@/components/site-footer"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { useCart } from "@/components/cart-provider"
import { useSession } from "next-auth/react"
import { getDashboardByRole } from "@/lib/role-routes"

export default function CartPage() {
  const { data: session } = useSession()
  const { items, total, updateQuantity, removeItem, clearCart, addToWishlist, isInWishlist } = useCart()

  const subtotal = total
  const shipping = subtotal >= 1999 || subtotal === 0 ? 0 : 99
  const tax = subtotal * 0.05
  const grandTotal = subtotal + shipping + tax

  const checkoutHref = !session?.user
    ? "/login?callbackUrl=%2Fcustomer%2Fproducts"
    : session.user.role === "CUSTOMER"
      ? "/customer/products"
      : getDashboardByRole(session.user.role)

  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-6xl space-y-6 px-4 pb-10 pt-4 sm:px-6 lg:px-8">
        <div className="space-y-1">
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Your Cart</h1>
          <p className="text-sm text-muted-foreground">Review your items and proceed to checkout.</p>
        </div>

        {items.length === 0 ? (
          <Card className="space-y-4 p-8 text-center">
            <p className="text-muted-foreground">Your cart is empty.</p>
            <Button asChild>
              <Link href="/products">Browse Products</Link>
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              {items.map((item) => (
                <Card key={item.id} className="p-4 sm:p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3.5">
                      {item.image ? (
                        <Image
                          src={item.image}
                          alt={item.name}
                          width={120}
                          height={120}
                          className="h-16 w-16 shrink-0 rounded-lg border border-border object-cover"
                        />
                      ) : (
                        <div className="h-16 w-16 shrink-0 rounded-lg border border-border bg-muted" />
                      )}
                      <div className="min-w-0">
                        <Link href={`/products/${encodeURIComponent(item.slug || item.id)}`} className="line-clamp-1 font-semibold hover:text-accent hover:underline">
                          {item.name}
                        </Link>
                        <p className="text-sm text-muted-foreground">Unit price: Rs. {item.price.toFixed(2)}</p>
                        <p className="text-sm font-medium text-foreground">
                          Subtotal: Rs. {(item.price * item.quantity).toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center rounded-md border border-border bg-background">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 px-3"
                          aria-label={`Decrease quantity for ${item.name}`}
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                        >
                          -
                        </Button>
                        <span className="min-w-8 text-center text-sm font-medium tabular-nums">{item.quantity}</span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-9 px-3"
                          aria-label={`Increase quantity for ${item.name}`}
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        >
                          +
                        </Button>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isInWishlist(item.id)}
                        onClick={() => {
                          addToWishlist({ id: item.id, name: item.name, price: item.price, image: item.image })
                          removeItem(item.id)
                        }}
                      >
                        {isInWishlist(item.id) ? "In Wishlist" : "Move to Wishlist"}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => removeItem(item.id)}>
                        Remove
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}

              <Button variant="outline" onClick={clearCart}>
                Clear Cart
              </Button>
            </div>

            <Card className="h-fit space-y-4 p-5 lg:sticky lg:top-24">
              <h2 className="text-lg font-semibold">Order Summary</h2>
              <div className="space-y-2 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">Rs. {subtotal.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="tabular-nums">{shipping === 0 ? "Free" : `Rs. ${shipping.toFixed(2)}`}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Tax (5%)</span>
                  <span className="tabular-nums">Rs. {tax.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-border pt-2 font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">Rs. {grandTotal.toFixed(2)}</span>
                </div>
              </div>

              {session?.user ? (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/products">Continue Shopping</Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href={checkoutHref}>
                      {session.user.role === "CUSTOMER" ? "Proceed to Checkout" : "Go to Dashboard"}
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/products">Continue Shopping</Link>
                  </Button>
                  <Button variant="secondary" size="sm" asChild>
                    <Link href="/signup?callbackUrl=%2Fcustomer%2Fproducts">Create Account &amp; Checkout</Link>
                  </Button>
                  <Button size="sm" asChild>
                    <Link href="/login?callbackUrl=%2Fcustomer%2Fproducts">Sign In &amp; Checkout</Link>
                  </Button>
                </div>
              )}
            </Card>
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  )
}
