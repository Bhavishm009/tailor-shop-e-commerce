"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, Clock, Package, Scissors, Search, Sparkles, TrendingUp, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { getProductPath } from "@/lib/slug"
import { cn } from "@/lib/utils"

type SuggestionResponse = {
  parsed: {
    minPrice: number | null
    maxPrice: number | null
    colors: string[]
    garments: string[]
    cleanedQuery: string
  }
  suggestions: string[]
  categories?: string[]
  products: Array<{
    id: string
    slug?: string | null
    name: string
    price: number
    category: string
    clothType?: string | null
    color?: string | null
    colors?: string[]
    image?: string | null
  }>
  services: Array<{
    id: string
    key: string
    name: string
    category: string
    customerPrice: number
  }>
}

type SmartSearchInputProps = {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  onSubmitted?: (query: string) => void
  placeholder?: string
  buttonLabel?: string
  hideSubmitButton?: boolean
  submitButtonClassName?: string
  autoFocus?: boolean
  targetPath?: "/search" | "/products"
  className?: string
  inputClassName?: string
  dropdownClassName?: string
}

const RECENT_STORAGE_KEY = "tailorhub_recent_searches"

function readRecentSearches(): string[] {
  if (typeof window === "undefined") return []
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed)
      ? parsed.map((item) => String(item || "").trim()).filter(Boolean).slice(0, 6)
      : []
  } catch {
    return []
  }
}

function saveRecentSearch(term: string) {
  if (typeof window === "undefined") return
  const clean = term.trim()
  if (!clean) return
  try {
    const existing = readRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase())
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify([clean, ...existing].slice(0, 6)))
  } catch {
    // ignore storage errors
  }
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const clean = query.trim()
  if (!clean) return <span>{text}</span>
  const idx = text.toLowerCase().indexOf(clean.toLowerCase())
  if (idx < 0) return <span>{text}</span>
  const before = text.slice(0, idx)
  const match = text.slice(idx, idx + clean.length)
  const after = text.slice(idx + clean.length)
  return (
    <span>
      {before}
      <strong className="font-semibold text-foreground">{match}</strong>
      {after}
    </span>
  )
}

export function SmartSearchInput({
  value,
  defaultValue = "",
  onValueChange,
  onSubmitted,
  placeholder = "Search blue shirt, kurta under 500, blazer...",
  buttonLabel = "Search",
  hideSubmitButton = false,
  submitButtonClassName,
  autoFocus = false,
  targetPath = "/search",
  className,
  inputClassName,
  dropdownClassName,
}: SmartSearchInputProps) {
  const router = useRouter()
  const isControlled = value !== undefined
  const [internalQuery, setInternalQuery] = useState(defaultValue)
  const query = isControlled ? value : internalQuery

  const setQuery = (next: string) => {
    if (!isControlled) setInternalQuery(next)
    onValueChange?.(next)
  }

  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<SuggestionResponse | null>(null)
  const [recentSearches, setRecentSearches] = useState<string[]>([])
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const dropdownRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus()
    }
  }, [autoFocus])

  useEffect(() => {
    if (open) {
      setRecentSearches(readRecentSearches())
      if (dropdownRef.current) {
        dropdownRef.current.scrollTop = 0
      }
    }
  }, [open, query])

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/search/suggestions?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        })
        if (res.ok) {
          const payload = (await res.json()) as SuggestionResponse
          setData(payload)
        }
      } catch {
        // ignore abort
      } finally {
        setLoading(false)
      }
    }, query.trim() ? 150 : 0)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [open, query])

  const submitQuery = (nextQuery: string) => {
    const trimmed = nextQuery.trim()
    setOpen(false)
    if (trimmed) {
      saveRecentSearch(trimmed)
      setRecentSearches(readRecentSearches())
    }
    onSubmitted?.(trimmed)
    if (!trimmed) {
      router.push(targetPath)
      return
    }
    router.push(`${targetPath}?q=${encodeURIComponent(trimmed)}`)
  }

  const clearRecent = () => {
    try {
      localStorage.removeItem(RECENT_STORAGE_KEY)
    } catch {
      // ignore
    }
    setRecentSearches([])
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    submitQuery(query)
  }

  const trimmedQuery = query.trim()
  const isTyping = trimmedQuery.length > 0

  const hasParsedBadges = Boolean(
    isTyping &&
      data &&
      (data.parsed.minPrice !== null ||
        data.parsed.maxPrice !== null ||
        data.parsed.colors.length > 0 ||
        data.parsed.garments.length > 0),
  )

  return (
    <div ref={wrapperRef} className={cn("relative", className)}>
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
            }}
            placeholder={placeholder}
            aria-label={placeholder}
            className={cn("pl-9 pr-8", inputClassName)}
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery("")
                setOpen(true)
                inputRef.current?.focus()
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        {!hideSubmitButton ? (
          <Button type="submit" variant="outline" size="sm" className={cn("shrink-0", submitButtonClassName)}>
            {buttonLabel}
          </Button>
        ) : null}
      </form>

      {open ? (
        <div
          ref={dropdownRef}
          className={cn(
            "absolute left-0 top-[calc(100%+8px)] z-[95] max-h-[70dvh] w-full min-w-full max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover px-3.5 pb-3.5 pt-3 text-popover-foreground shadow-xl md:min-w-[440px]",
            dropdownClassName,
          )}
        >
          {!isTyping ? (
            <div className="space-y-3">
              {recentSearches.length > 0 ? (
                <div>
                  <div className="mb-1.5 flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item)
                          submitQuery(item)
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-secondary/55 px-2.5 py-1 text-xs font-medium transition-colors hover:bg-secondary"
                      >
                        <Clock className="h-3 w-3 text-muted-foreground" />
                        <span>{item}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <p className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <TrendingUp className="h-3 w-3" />
                  Popular &amp; Possible Searches
                </p>
                {data?.suggestions && data.suggestions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {data.suggestions.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item)
                          submitQuery(item)
                        }}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-secondary/45 px-2.5 py-1 text-xs font-medium transition-colors hover:bg-secondary"
                      >
                        <Search className="h-3 w-3 text-muted-foreground" />
                        <span>{item}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="px-1 text-xs text-muted-foreground">
                    Type a garment, color, fabric, or budget (e.g. &quot;blue shirt&quot;, &quot;shirt under 500&quot;)...
                  </p>
                )}
              </div>

              {data?.categories && data.categories.length > 0 ? (
                <div className="border-t border-border/70 pt-2.5">
                  <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Browse Categories
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.categories.map((cat) => (
                      <Link
                        key={cat}
                        href={`/products?category=${encodeURIComponent(cat)}`}
                        onClick={() => setOpen(false)}
                        className="rounded-lg border border-border/80 bg-background px-2.5 py-1 text-xs font-medium transition-colors hover:bg-secondary"
                      >
                        {cat}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              <p className="border-t border-border/70 pt-2 px-1 text-[11px] text-muted-foreground">
                Tip: Try natural searches like <span className="font-medium text-foreground">blue colors shirt</span> or{" "}
                <span className="font-medium text-foreground">shirt under 500 rupees</span>.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {hasParsedBadges ? (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border/70 pb-2">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-accent">
                    <Sparkles className="h-3 w-3" />
                    Smart Match
                  </span>
                  {data?.parsed.colors.map((c) => (
                    <Badge key={c} variant="secondary" className="text-[11px] capitalize">
                      Color: {c}
                    </Badge>
                  ))}
                  {data?.parsed.garments.map((g) => (
                    <Badge key={g} variant="secondary" className="text-[11px] capitalize">
                      {g}
                    </Badge>
                  ))}
                  {data?.parsed.minPrice !== null && data?.parsed.minPrice !== undefined ? (
                    <Badge variant="outline" className="text-[11px]">
                      Min Rs. {data.parsed.minPrice}
                    </Badge>
                  ) : null}
                  {data?.parsed.maxPrice !== null && data?.parsed.maxPrice !== undefined ? (
                    <Badge variant="outline" className="text-[11px]">
                      Under Rs. {data.parsed.maxPrice}
                    </Badge>
                  ) : null}
                </div>
              ) : null}

              {data && data.suggestions.length > 0 ? (
                <div>
                  <p className="mb-1 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Possible Searches
                  </p>
                  <div className="space-y-0.5">
                    {data.suggestions.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item)
                          submitQuery(item)
                        }}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Search className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          <span className="truncate">
                            <HighlightMatch text={item} query={trimmedQuery} />
                          </span>
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0 opacity-50" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {data && data.products.length > 0 ? (
                <div className="space-y-1 border-t border-border/70 pt-2">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Matching Products
                  </p>
                  {data.products.map((product) => {
                    const productHref = getProductPath(product)
                    const subInfo = [product.category, product.color || product.colors?.[0], product.clothType]
                      .filter(Boolean)
                      .join(" • ")
                    return (
                      <Link
                        key={product.id}
                        href={productHref}
                        onClick={() => {
                          saveRecentSearch(trimmedQuery)
                          setOpen(false)
                        }}
                        className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-secondary/70"
                      >
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={product.name}
                            className="h-10 w-10 shrink-0 rounded-lg border border-border/60 object-cover"
                          />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-secondary">
                            <Package className="h-4 w-4 text-muted-foreground" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            <HighlightMatch text={product.name} query={trimmedQuery} />
                          </p>
                          <p className="truncate text-xs text-muted-foreground">{subInfo || "Ready-made"}</p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-accent dark:text-primary">
                          Rs. {product.price.toLocaleString("en-IN")}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              ) : null}

              {data && data.services.length > 0 ? (
                <div className="space-y-1 border-t border-border/70 pt-2">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Stitching Services
                  </p>
                  {data.services.map((service) => (
                    <Link
                      key={service.id}
                      href="/custom-stitching"
                      onClick={() => {
                        saveRecentSearch(trimmedQuery)
                        setOpen(false)
                      }}
                      className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 transition-colors hover:bg-secondary/70"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Scissors className="h-3.5 w-3.5 shrink-0 text-accent" />
                        <span className="truncate text-xs font-medium">
                          <HighlightMatch text={service.name} query={trimmedQuery} />
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {service.category}
                        </Badge>
                      </div>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-muted-foreground">
                        From Rs. {service.customerPrice.toLocaleString("en-IN")}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : null}

              {loading && (!data || (data.products.length === 0 && data.suggestions.length === 0)) ? (
                <p className="py-3 text-center text-xs text-muted-foreground">Searching catalog...</p>
              ) : null}

              {!loading && data && data.products.length === 0 && data.services.length === 0 && data.suggestions.length === 0 ? (
                <p className="py-3 text-center text-xs text-muted-foreground">
                  No direct matches for &quot;{trimmedQuery}&quot;. Press Search to view full catalog options.
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => submitQuery(query)}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl bg-secondary/70 px-3 py-2 text-xs font-semibold transition-colors hover:bg-secondary"
              >
                <span>See all results for &quot;{trimmedQuery}&quot;</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}
