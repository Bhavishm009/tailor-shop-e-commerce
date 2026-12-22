"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, ChevronDown, SlidersHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { useI18n } from "@/components/i18n-provider"
import { SmartSearchInput } from "@/components/smart-search-input"
import { localizeCatalogLabel } from "@/lib/localize"
import { cn } from "@/lib/utils"

export type FilterProps = {
  q: string
  selectedCategories: string[]
  selectedMaterials: string[]
  selectedClothTypes: string[]
  selectedColors: string[]
  selectedSizes: string[]
  min: string
  max: string
  sort: string
  categories: string[]
  materials: string[]
  clothTypes: string[]
  sizes: string[]
  colors: string[]
}

function toggleArrayValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value]
}

function buildFilterUrl(
  props: FilterProps,
  overrides: Partial<{
    q: string
    selectedCategories: string[]
    selectedMaterials: string[]
    selectedClothTypes: string[]
    selectedColors: string[]
    selectedSizes: string[]
    min: string
    max: string
    sort: string
  }>,
) {
  const merged = {
    q: overrides.q ?? props.q,
    category: (overrides.selectedCategories ?? props.selectedCategories).join(","),
    material: (overrides.selectedMaterials ?? props.selectedMaterials).join(","),
    clothType: (overrides.selectedClothTypes ?? props.selectedClothTypes).join(","),
    color: (overrides.selectedColors ?? props.selectedColors).join(","),
    size: (overrides.selectedSizes ?? props.selectedSizes).join(","),
    min: overrides.min ?? props.min,
    max: overrides.max ?? props.max,
    sort: overrides.sort ?? props.sort,
  }
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(merged)) {
    if (!v) continue
    if (k === "sort" && v === "newest") continue
    sp.set(k, v)
  }
  const qs = sp.toString()
  return qs ? `/products?${qs}` : "/products"
}

function buildActiveChips(props: FilterProps, language: ReturnType<typeof useI18n>["language"]) {
  const chips: Array<{ key: string; label: string; href: string }> = []
  if (props.q) {
    chips.push({ key: `q:${props.q}`, label: `Query: ${props.q}`, href: buildFilterUrl(props, { q: "" }) })
  }
  for (const item of props.selectedCategories) {
    chips.push({
      key: `cat:${item}`,
      label: localizeCatalogLabel(item, language) || item,
      href: buildFilterUrl(props, { selectedCategories: props.selectedCategories.filter((v) => v !== item) }),
    })
  }
  for (const item of props.selectedMaterials) {
    chips.push({
      key: `mat:${item}`,
      label: localizeCatalogLabel(item, language) || item,
      href: buildFilterUrl(props, { selectedMaterials: props.selectedMaterials.filter((v) => v !== item) }),
    })
  }
  for (const item of props.selectedClothTypes) {
    chips.push({
      key: `cloth:${item}`,
      label: localizeCatalogLabel(item, language) || item,
      href: buildFilterUrl(props, { selectedClothTypes: props.selectedClothTypes.filter((v) => v !== item) }),
    })
  }
  for (const item of props.selectedColors) {
    chips.push({
      key: `color:${item}`,
      label: localizeCatalogLabel(item, language) || item,
      href: buildFilterUrl(props, { selectedColors: props.selectedColors.filter((v) => v !== item) }),
    })
  }
  for (const item of props.selectedSizes) {
    chips.push({
      key: `size:${item}`,
      label: `Size ${item}`,
      href: buildFilterUrl(props, { selectedSizes: props.selectedSizes.filter((v) => v !== item) }),
    })
  }
  if (props.min) {
    chips.push({ key: "min", label: `Min Rs. ${props.min}`, href: buildFilterUrl(props, { min: "" }) })
  }
  if (props.max) {
    chips.push({ key: "max", label: `Max Rs. ${props.max}`, href: buildFilterUrl(props, { max: "" }) })
  }
  return chips
}

function MultiChipSection({
  title,
  options,
  selected,
  onToggle,
  onClear,
  showAllChip = false,
  localize = true,
  language,
  minItemWidth = false,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string
  options: string[]
  selected: string[]
  onToggle: (value: string) => void
  onClear?: () => void
  showAllChip?: boolean
  localize?: boolean
  language: ReturnType<typeof useI18n>["language"]
  minItemWidth?: boolean
  collapsible?: boolean
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen || selected.length > 0)

  useEffect(() => {
    if (selected.length > 0) setOpen(true)
  }, [selected.length])

  if (options.length === 0) return null
  return (
    <div className="space-y-1.5 px-3.5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="flex flex-1 cursor-pointer items-center justify-between text-left text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground"
          >
            <span>
              {title}
              {selected.length > 0 ? <span className="ml-1 text-accent dark:text-primary">({selected.length})</span> : null}
            </span>
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          </button>
        ) : (
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {title}
            {selected.length > 0 ? <span className="ml-1 text-accent dark:text-primary">({selected.length})</span> : null}
          </p>
        )}
        {selected.length > 0 && onClear ? (
          <button
            type="button"
            onClick={onClear}
            className="cursor-pointer text-[10px] font-medium text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {showAllChip && onClear ? (
            <button
              type="button"
              onClick={onClear}
              className={cn(
                "cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
                selected.length === 0
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              All
            </button>
          ) : null}
          {options.map((item) => {
            const active = selected.includes(item)
            const label = localize ? localizeCatalogLabel(item, language) || item : item
            return (
              <button
                key={item}
                type="button"
                aria-pressed={active}
                onClick={() => onToggle(item)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors",
                  minItemWidth && "min-w-8 justify-center",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {active ? <Check className="h-2.5 w-2.5 shrink-0" /> : null}
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

export function ProductsSideFilter(props: FilterProps) {
  const router = useRouter()
  const { dictionary, language } = useI18n()
  const [minPrice, setMinPrice] = useState(props.min)
  const [maxPrice, setMaxPrice] = useState(props.max)

  useEffect(() => {
    setMinPrice(props.min)
    setMaxPrice(props.max)
  }, [props.min, props.max])

  const activeCount = buildActiveChips(props, language).length

  return (
    <aside className="hidden lg:block">
      <div className="sticky top-[69px] max-h-[calc(100dvh-84px)] overflow-y-auto rounded-2xl border border-border bg-card shadow-xs">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card/95 px-3.5 py-2.5 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">{dictionary.common.filters}</h2>
            {activeCount > 0 ? <Badge className="h-4 min-w-4 px-1 text-[10px]">{activeCount}</Badge> : null}
          </div>
          {activeCount > 0 ? (
            <Link href="/products" className="text-[11px] font-medium text-accent hover:underline dark:text-primary">
              Reset all
            </Link>
          ) : null}
        </div>

        <div className="divide-y divide-border/75">
          <MultiChipSection
            title="Category"
            options={props.categories}
            selected={props.selectedCategories}
            showAllChip
            onClear={() => router.push(buildFilterUrl(props, { selectedCategories: [] }))}
            onToggle={(item) =>
              router.push(buildFilterUrl(props, { selectedCategories: toggleArrayValue(props.selectedCategories, item) }))
            }
            language={language}
          />

          <MultiChipSection
            title="Material"
            options={props.materials}
            selected={props.selectedMaterials}
            collapsible
            defaultOpen={props.selectedMaterials.length > 0}
            onClear={() => router.push(buildFilterUrl(props, { selectedMaterials: [] }))}
            onToggle={(item) =>
              router.push(buildFilterUrl(props, { selectedMaterials: toggleArrayValue(props.selectedMaterials, item) }))
            }
            language={language}
          />

          <MultiChipSection
            title="Cloth Type"
            options={props.clothTypes}
            selected={props.selectedClothTypes}
            collapsible
            defaultOpen={props.selectedClothTypes.length > 0}
            onClear={() => router.push(buildFilterUrl(props, { selectedClothTypes: [] }))}
            onToggle={(item) =>
              router.push(buildFilterUrl(props, { selectedClothTypes: toggleArrayValue(props.selectedClothTypes, item) }))
            }
            language={language}
          />

          <MultiChipSection
            title="Color"
            options={props.colors}
            selected={props.selectedColors}
            onClear={() => router.push(buildFilterUrl(props, { selectedColors: [] }))}
            onToggle={(item) =>
              router.push(buildFilterUrl(props, { selectedColors: toggleArrayValue(props.selectedColors, item) }))
            }
            language={language}
          />

          <MultiChipSection
            title="Size"
            options={props.sizes}
            selected={props.selectedSizes}
            onClear={() => router.push(buildFilterUrl(props, { selectedSizes: [] }))}
            onToggle={(item) =>
              router.push(buildFilterUrl(props, { selectedSizes: toggleArrayValue(props.selectedSizes, item) }))
            }
            localize={false}
            minItemWidth
            language={language}
          />

          <form
            onSubmit={(e) => {
              e.preventDefault()
              router.push(buildFilterUrl(props, { min: minPrice.trim(), max: maxPrice.trim() }))
            }}
            className="space-y-2 px-3.5 py-2.5"
          >
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Price Range (Rs.)</p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={dictionary.productsPage.minPrice}
                aria-label={dictionary.productsPage.minPrice}
                className="h-8 w-full px-1 text-xs"
              />
              <input
                type="number"
                min="0"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={dictionary.productsPage.maxPrice}
                aria-label={dictionary.productsPage.maxPrice}
                className="h-8 w-full px-1 text-xs"
              />
              <Button type="submit" variant="outline" size="sm" className="h-8 shrink-0 px-2.5 text-xs">
                Go
              </Button>
            </div>
          </form>
        </div>
      </div>
    </aside>
  )
}

export function ProductsTopToolbar(props: FilterProps & { total: number }) {
  const router = useRouter()
  const { dictionary, language } = useI18n()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [draftCategories, setDraftCategories] = useState(props.selectedCategories)
  const [draftMaterials, setDraftMaterials] = useState(props.selectedMaterials)
  const [draftClothTypes, setDraftClothTypes] = useState(props.selectedClothTypes)
  const [draftColors, setDraftColors] = useState(props.selectedColors)
  const [draftSizes, setDraftSizes] = useState(props.selectedSizes)
  const [draftMin, setDraftMin] = useState(props.min)
  const [draftMax, setDraftMax] = useState(props.max)

  useEffect(() => {
    setDraftCategories(props.selectedCategories)
    setDraftMaterials(props.selectedMaterials)
    setDraftClothTypes(props.selectedClothTypes)
    setDraftColors(props.selectedColors)
    setDraftSizes(props.selectedSizes)
    setDraftMin(props.min)
    setDraftMax(props.max)
  }, [
    props.selectedCategories,
    props.selectedMaterials,
    props.selectedClothTypes,
    props.selectedColors,
    props.selectedSizes,
    props.min,
    props.max,
  ])

  const activeChips = buildActiveChips(props, language)

  const applyDrawerFilters = () => {
    setDrawerOpen(false)
    router.push(
      buildFilterUrl(props, {
        selectedCategories: draftCategories,
        selectedMaterials: draftMaterials,
        selectedClothTypes: draftClothTypes,
        selectedColors: draftColors,
        selectedSizes: draftSizes,
        min: draftMin.trim(),
        max: draftMax.trim(),
      }),
    )
  }

  return (
    <div className="space-y-2.5">
      <div className="md:hidden">
        <SmartSearchInput
          defaultValue={props.q}
          targetPath="/products"
          placeholder="Search blue shirt, kurta under 500..."
          buttonLabel="Go"
        />
      </div>
      <div className="sticky top-[57px] z-30 -mx-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/75 bg-background/95 px-4 py-2 backdrop-blur-md sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:border-b-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
        <div className="flex items-center gap-2">
          <div className="lg:hidden">
            <Drawer direction="bottom" open={drawerOpen} onOpenChange={setDrawerOpen}>
              <DrawerTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 text-xs">
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{dictionary.common.filters}</span>
                  {activeChips.length > 0 ? (
                    <Badge className="h-4 min-w-4 px-1 text-[10px]">{activeChips.length}</Badge>
                  ) : null}
                </Button>
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Filter Products</DrawerTitle>
                  <DrawerDescription>Select one or more options across category, fabric, color, size, or price.</DrawerDescription>
                </DrawerHeader>
                <div className="max-h-[65dvh] divide-y divide-border/75 overflow-y-auto px-1">
                  <MultiChipSection
                    title="Category"
                    options={props.categories}
                    selected={draftCategories}
                    showAllChip
                    onClear={() => setDraftCategories([])}
                    onToggle={(v) => setDraftCategories((prev) => toggleArrayValue(prev, v))}
                    language={language}
                  />
                  <MultiChipSection
                    title="Material"
                    options={props.materials}
                    selected={draftMaterials}
                    onClear={() => setDraftMaterials([])}
                    onToggle={(v) => setDraftMaterials((prev) => toggleArrayValue(prev, v))}
                    language={language}
                  />
                  <MultiChipSection
                    title="Cloth Type"
                    options={props.clothTypes}
                    selected={draftClothTypes}
                    onClear={() => setDraftClothTypes([])}
                    onToggle={(v) => setDraftClothTypes((prev) => toggleArrayValue(prev, v))}
                    language={language}
                  />
                  <MultiChipSection
                    title="Color"
                    options={props.colors}
                    selected={draftColors}
                    onClear={() => setDraftColors([])}
                    onToggle={(v) => setDraftColors((prev) => toggleArrayValue(prev, v))}
                    language={language}
                  />
                  <MultiChipSection
                    title="Size"
                    options={props.sizes}
                    selected={draftSizes}
                    onClear={() => setDraftSizes([])}
                    onToggle={(v) => setDraftSizes((prev) => toggleArrayValue(prev, v))}
                    localize={false}
                    minItemWidth
                    language={language}
                  />
                  <div className="space-y-2 px-3.5 py-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Price Range (Rs.)</p>
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="number"
                        min="0"
                        value={draftMin}
                        onChange={(e) => setDraftMin(e.target.value)}
                        placeholder={dictionary.productsPage.minPrice}
                        className="h-9 w-full px-1 text-sm"
                      />
                      <input
                        type="number"
                        min="0"
                        value={draftMax}
                        onChange={(e) => setDraftMax(e.target.value)}
                        placeholder={dictionary.productsPage.maxPrice}
                        className="h-9 w-full px-1 text-sm"
                      />
                    </div>
                  </div>
                </div>
                <DrawerFooter className="flex-row gap-2">
                  <Button type="button" className="flex-1" onClick={applyDrawerFilters}>
                    {dictionary.common.applyFilters}
                  </Button>
                  <DrawerClose asChild>
                    <Button type="button" variant="outline">
                      {dictionary.common.close}
                    </Button>
                  </DrawerClose>
                </DrawerFooter>
              </DrawerContent>
            </Drawer>
          </div>

          <p className="text-xs font-medium text-muted-foreground tabular-nums sm:text-sm">
            {props.total} items
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeChips.length > 0 ? (
            <Button variant="ghost" size="sm" className="h-8 text-xs lg:hidden" asChild>
              <Link href="/products">Reset</Link>
            </Button>
          ) : null}
          <select
            aria-label="Sort products"
            value={props.sort}
            onChange={(e) => router.push(buildFilterUrl(props, { sort: e.target.value }))}
            className="h-8 w-auto min-w-36 px-2 text-xs"
          >
            <option value="newest">{dictionary.common.newest || "Newest"}</option>
            <option value="price_asc">{dictionary.common.priceLowToHigh}</option>
            <option value="price_desc">{dictionary.common.priceHighToLow}</option>
            <option value="name_asc">{dictionary.common.nameAZ}</option>
          </select>
        </div>
      </div>

      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeChips.map((chip) => (
            <Link
              key={chip.key}
              href={chip.href}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3 text-muted-foreground" />
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  )
}
