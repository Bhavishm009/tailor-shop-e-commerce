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

export function StorefrontListingSkeleton() {
  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-7xl space-y-4 px-4 pb-10 pt-3 sm:px-6 md:pt-4 lg:px-8">
        <div className="space-y-2">
          <Skeleton className="h-8 w-44" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
          {/* Desktop Left Filter Sidebar Skeleton */}
          <aside className="hidden lg:block">
            <div className="divide-y divide-border/75 rounded-2xl border border-border bg-card shadow-xs">
              <div className="flex items-center justify-between px-3.5 py-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-3.5 w-14" />
              </div>
              <div className="space-y-2 px-3.5 py-3">
                <Skeleton className="h-3 w-16" />
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-6 w-14 rounded-md" />
                  ))}
                </div>
              </div>
              <div className="space-y-2 px-3.5 py-3">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-3 w-24" />
              </div>
              <div className="space-y-2 px-3.5 py-3">
                <Skeleton className="h-3 w-14" />
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: 8 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-6 w-12 rounded-md" />
                  ))}
                </div>
              </div>
              <div className="space-y-2 px-3.5 py-3">
                <Skeleton className="h-3 w-12" />
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-6 w-9 rounded-md" />
                  ))}
                </div>
              </div>
              <div className="space-y-2 px-3.5 py-3">
                <Skeleton className="h-3 w-28" />
                <div className="flex items-center gap-2">
                  <Skeleton className="h-8 flex-1" />
                  <Skeleton className="h-8 flex-1" />
                  <Skeleton className="h-8 w-10 rounded-md" />
                </div>
              </div>
            </div>
          </aside>

          {/* Right Product Listing Grid Skeleton */}
          <div className="min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-2 py-1">
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-20 rounded-md lg:hidden" />
                <Skeleton className="h-4 w-16" />
              </div>
              <Skeleton className="h-8 w-36" />
            </div>

            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:gap-4 xl:grid-cols-4">
              {Array.from({ length: 12 }).map((_, idx) => (
                <div key={idx} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-2.5 sm:p-3">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-lg">
                    <Skeleton className="h-full w-full rounded-lg" />
                    <Skeleton className="absolute right-2 top-2 h-8 w-8 rounded-full" />
                  </div>
                  <div className="space-y-1.5 px-0.5">
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col items-center justify-between gap-4 border-t border-border/60 pt-4 sm:flex-row">
              <Skeleton className="h-4 w-44" />
              <div className="flex items-center gap-1.5">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} className="h-9 w-9 rounded-md" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export function StorefrontProductDetailSkeleton() {
  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-7xl space-y-8 px-4 pb-10 pt-3 sm:px-6 md:pt-4 lg:px-8">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-3" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-3" />
          <Skeleton className="h-4 w-36" />
        </div>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
          {/* Left Gallery Skeleton */}
          <div className="space-y-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
            <Skeleton className="aspect-[4/5] w-full rounded-xl" />
            <div className="flex gap-2.5 overflow-hidden">
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} className="h-16 w-16 shrink-0 rounded-lg" />
              ))}
            </div>
          </div>

          {/* Right Atelier Buy Box Skeleton */}
          <div className="space-y-6">
            <div className="space-y-3 border-b border-border pb-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-5 w-24 rounded-full" />
              </div>
              <Skeleton className="h-9 w-3/4 sm:h-10" />
              <div className="flex items-baseline justify-between gap-3 pt-1">
                <div className="space-y-1.5">
                  <Skeleton className="h-9 w-40" />
                  <Skeleton className="h-3.5 w-56" />
                </div>
                <Skeleton className="h-7 w-20 rounded-full" />
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-16" />
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-8 w-16 rounded-lg" />
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-12" />
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Skeleton key={idx} className="h-8 w-11 rounded-lg" />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
              <Skeleton className="h-11 w-full rounded-md" />
              <Skeleton className="h-11 w-full rounded-md sm:w-28" />
            </div>

            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>

            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between px-4 py-3">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Skeleton className="h-11 rounded-xl" />
              <Skeleton className="h-11 rounded-xl" />
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export function StorefrontCustomStudioSkeleton() {
  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-6xl space-y-6 px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {Array.from({ length: 4 }).map((_, idx) => (
            <Skeleton key={idx} className="h-9 rounded-full" />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_330px]">
          <div className="space-y-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1.5">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-3.5 w-64 max-w-full" />
              </div>
              <Skeleton className="h-9 w-24 rounded-full" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-3.5 rounded-2xl border border-border p-3">
                  <Skeleton className="aspect-[3/4] w-16 shrink-0 rounded-xl" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-2">
              <Skeleton className="h-10 w-full rounded-md sm:w-44" />
            </div>
          </div>

          <div className="h-fit space-y-4 rounded-2xl border border-border bg-card p-5">
            <Skeleton className="h-5 w-40" />
            <div className="space-y-2.5">
              <div className="flex justify-between">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-28" />
              </div>
              <div className="flex justify-between">
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-28" />
              </div>
            </div>
            <div className="border-t border-border pt-3 flex justify-between">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-20" />
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

export function StorefrontCartSkeleton() {
  return (
    <main className="min-h-screen bg-background">
      <section className="mx-auto max-w-6xl space-y-6 px-4 pb-10 pt-4 sm:px-6 lg:px-8">
        <div className="space-y-2">
          <Skeleton className="h-9 w-40" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                <div className="flex items-center gap-3.5">
                  <Skeleton className="h-16 w-16 shrink-0 rounded-lg" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-4 w-44" />
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-4 w-32" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Skeleton className="h-9 w-24 rounded-md" />
                  <Skeleton className="h-9 w-28 rounded-md" />
                </div>
              </div>
            ))}
          </div>
          <div className="h-fit space-y-4 rounded-xl border border-border bg-card p-5">
            <Skeleton className="h-5 w-32" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-full" />
            </div>
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-10 w-full rounded-md" />
          </div>
        </div>
      </section>
    </main>
  )
}

export function StorefrontAuthSkeleton() {
  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto flex max-w-6xl items-center justify-center px-4 py-12 md:py-16">
        <div className="grid w-full gap-8 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          <div className="hidden space-y-5 lg:block">
            <Skeleton className="h-7 w-48 rounded-full" />
            <Skeleton className="h-12 w-4/5" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-5 w-2/3" />
          </div>
          <div className="mx-auto w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 shadow-sm">
            <Skeleton className="h-7 w-36" />
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-10 w-full rounded-md" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-11 w-full rounded-md" />
          </div>
        </div>
      </div>
    </main>
  )
}

