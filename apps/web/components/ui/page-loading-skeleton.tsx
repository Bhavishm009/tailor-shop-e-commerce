"use client"

import { Skeleton } from "@/components/ui/skeleton"

export function ListingPageLoadingSkeleton() {
  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-10 w-36" />
      </div>

      <div className="rounded-lg border p-4 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <Skeleton className="h-10 w-full sm:w-80" />
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-10 w-28" />
        </div>

        <div className="rounded-md border">
          <div className="p-4 space-y-3">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="grid grid-cols-4 md:grid-cols-8 gap-2">
                <Skeleton className="h-5 col-span-1" />
                <Skeleton className="h-5 col-span-2" />
                <Skeleton className="h-5 col-span-1" />
                <Skeleton className="h-5 col-span-2" />
                <Skeleton className="h-5 col-span-1" />
                <Skeleton className="h-5 col-span-1" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function ProductGridLoadingSkeleton() {
  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-10 w-32" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {Array.from({ length: 12 }).map((_, idx) => (
          <div key={idx} className="rounded-lg border p-4 space-y-3">
            <Skeleton className="h-44 w-full rounded-md" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-10 w-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function StorefrontRouteSkeleton({ variant = "grid" }: { variant?: "grid" | "studio" | "cart" | "auth" }) {
  return (
    <main className="min-h-screen bg-background">
      <div className="h-[57px] border-b border-border/75 bg-background/88" />
      <section className="mx-auto max-w-6xl space-y-5 px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <Skeleton className="h-8 w-52" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        {variant === "grid" ? (
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:gap-4 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="rounded-2xl border border-border bg-card p-3 space-y-3">
                <Skeleton className="aspect-[3/4] w-full rounded-xl" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        ) : variant === "auth" ? (
          <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-11 w-full" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
            <div className="space-y-4">
              <Skeleton className="h-36 w-full rounded-2xl" />
              <Skeleton className="h-48 w-full rounded-2xl" />
            </div>
            <Skeleton className="h-64 w-full rounded-2xl" />
          </div>
        )}
      </section>
    </main>
  )
}

