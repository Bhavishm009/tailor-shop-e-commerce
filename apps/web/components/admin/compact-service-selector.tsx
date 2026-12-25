"use client"

import { useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Check, Plus, Scissors, Search, X } from "lucide-react"

export type SelectableStitchingService = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  image?: string | null
}

type CompactServiceSelectorProps = {
  services: SelectableStitchingService[]
  selectedKeys: string[]
  onAddService: (service: SelectableStitchingService) => void
  onToggleService: (service: SelectableStitchingService) => void
  emptyLabel?: string
}

export function CompactServiceSelector({
  services,
  selectedKeys,
  onAddService,
  onToggleService,
  emptyLabel = "No matching tailoring services found.",
}: CompactServiceSelectorProps) {
  const [query, setQuery] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("ALL")

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set(services.map((s) => s.category).filter(Boolean))).sort()],
    [services],
  )

  const filteredServices = useMemo(() => {
    const q = query.trim().toLowerCase()
    return services.filter((svc) => {
      if (categoryFilter !== "ALL" && svc.category !== categoryFilter) return false
      if (!q) return true
      return `${svc.name} ${svc.category} ${svc.key}`.toLowerCase().includes(q)
    })
  }, [categoryFilter, query, services])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tailoring services by name or category..."
            className="pl-8 pr-8"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
        <Badge variant="secondary" className="text-xs">
          {selectedKeys.length} selected • {filteredServices.length} available
        </Badge>
      </div>

      {categories.length > 2 ? (
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => {
            const active = categoryFilter === cat
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat === "ALL" ? "All Categories" : cat}
              </button>
            )
          })}
        </div>
      ) : null}

      {filteredServices.length === 0 ? (
        <div className="rounded-md border p-4 text-center text-xs text-muted-foreground">{emptyLabel}</div>
      ) : (
        <div className="max-h-60 overflow-y-auto pr-1 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filteredServices.map((svc) => {
            const count = selectedKeys.filter((k) => k === svc.key).length
            const selected = count > 0
            return (
              <div
                key={svc.id}
                className={`flex items-center gap-2.5 rounded-lg border p-2 transition-colors ${
                  selected ? "border-primary bg-primary/5" : "border-border bg-card hover:border-accent/50"
                }`}
              >
                {svc.image ? (
                  <img
                    src={svc.image}
                    alt={svc.name}
                    className="h-10 w-10 shrink-0 rounded-md border object-cover bg-muted"
                  />
                ) : (
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-muted/40">
                    <Scissors className="h-4 w-4 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">{svc.name}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {svc.category} • Rs. {svc.customerPrice.toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {selected ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2"
                      title={`Add another ${svc.name}`}
                      onClick={() => onAddService(svc)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    variant={selected ? "default" : "outline"}
                    onClick={() => onToggleService(svc)}
                  >
                    {selected ? (
                      <>
                        <Check className="mr-1 h-3 w-3" />
                        {count > 1 ? count : "Added"}
                      </>
                    ) : (
                      "Select"
                    )}
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
