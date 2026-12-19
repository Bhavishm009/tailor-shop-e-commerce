"use client"

import Link from "next/link"
import { FormEvent, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { MediaUploader } from "@/components/media-uploader"
import { FeedbackToasts } from "@/components/admin/feedback-toasts"
import { Spinner } from "@/components/ui/spinner"
import { Skeleton } from "@/components/ui/skeleton"
import { usePermissions } from "@/hooks/use-permissions"

type ProductMasterType = "CATEGORY" | "SUBCATEGORY" | "CLOTH_TYPE" | "MATERIAL" | "SIZE" | "COLOR"
type MasterItem = {
  id: string
  name: string
  type: ProductMasterType
  parentId?: string | null
}
type FaqItem = {
  id: string
  question: string
  answer: string
}
type ProductApi = {
  id: string
  name: string
  description?: string | null
  price: number
  stock: number
  isActive: boolean
  categoryId?: string | null
  subcategoryId?: string | null
  clothTypeId?: string | null
  materialId?: string | null
  image?: string | null
  videos?: unknown
  images?: unknown
  colorImages?: Record<string, string[]> | null
  tags?: unknown
  highlights?: unknown
  seoTitle?: string | null
  seoDescription?: string | null
  seoKeywords?: string | null
  canonicalUrl?: string | null
  colors?: unknown
  masterSelections?: Array<{ master: MasterItem }>
  faqs?: Array<{ faq: FaqItem }>
}

type ProductFormProps = { productId?: string }

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => (typeof item === "string" ? item.trim() : "")).filter(Boolean) : []

type MediaItem = { kind: "image" | "video"; url: string }

export function ProductForm({ productId }: ProductFormProps) {
  const router = useRouter()
  const isEdit = Boolean(productId)
  const { can, loading: permsLoading } = usePermissions()
  const canSave = can("products", isEdit ? "edit" : "add")
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [price, setPrice] = useState("")
  const [stock, setStock] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [subcategoryId, setSubcategoryId] = useState("")
  const [clothTypeId, setClothTypeId] = useState("")
  const [materialId, setMaterialId] = useState("")
  const [sizeIds, setSizeIds] = useState<string[]>([])
  const [colorIds, setColorIds] = useState<string[]>([])
  const [tagsInput, setTagsInput] = useState("")
  const [highlightsInput, setHighlightsInput] = useState("")
  const [seoTitle, setSeoTitle] = useState("")
  const [seoDescription, setSeoDescription] = useState("")
  const [seoKeywords, setSeoKeywords] = useState("")
  const [canonicalUrl, setCanonicalUrl] = useState("")
  const [isActive, setIsActive] = useState(true)
  const [media, setMedia] = useState<MediaItem[]>([])
  const [colorImages, setColorImages] = useState<Record<string, string[]>>({})
  const [faqSearch, setFaqSearch] = useState("")
  const [faqResults, setFaqResults] = useState<FaqItem[]>([])
  const [selectedFaqs, setSelectedFaqs] = useState<FaqItem[]>([])
  const [newFaqQuestion, setNewFaqQuestion] = useState("")
  const [newFaqAnswer, setNewFaqAnswer] = useState("")
  const [creatingFaq, setCreatingFaq] = useState(false)

  const [masters, setMasters] = useState<MasterItem[]>([])
  const [step, setStep] = useState(0)
  const wizardSteps = [
    { key: "basic", label: "1. Basic Details" },
    { key: "variants", label: "2. Variants & Media" },
    { key: "seo", label: "3. SEO & Tags" },
    { key: "faqs", label: "4. FAQs & Save" },
  ]

  const goNextStep = () => {
    setError("")
    if (step === 0) {
      if (!name.trim() || !price || !categoryId) {
        setError("Please fill Product Name, Price, and Category before continuing.")
        return
      }
    }
    setStep((prev) => Math.min(wizardSteps.length - 1, prev + 1))
  }

  const [loadedColorNames, setLoadedColorNames] = useState<string[]>([])

  useEffect(() => {
    if (loadedColorNames.length === 0 || masters.length === 0) return
    const colorMasters = masters.filter((item) => item.type === "COLOR")
    const matchedIds = colorMasters
      .filter((m) => loadedColorNames.some((n) => n.toLowerCase() === m.name.toLowerCase()))
      .map((m) => m.id)
    if (matchedIds.length > 0) {
      setColorIds((prev) => Array.from(new Set([...prev, ...matchedIds])))
    }
  }, [loadedColorNames, masters])

  useEffect(() => {
    const loadMasters = async () => {
      const response = await fetch("/api/admin/product-masters", { cache: "no-store" })
      if (!response.ok) return
      const data = (await response.json()) as MasterItem[]
      setMasters(data)
    }
    loadMasters()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const loadFaqs = async () => {
      try {
        const response = await fetch(`/api/admin/faqs?q=${encodeURIComponent(faqSearch)}`, {
          cache: "no-store",
          signal: controller.signal,
        })
        if (!response.ok) return
        const data = (await response.json()) as FaqItem[]
        setFaqResults(data)
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return
      }
    }
    loadFaqs()
    return () => controller.abort()
  }, [faqSearch])

  useEffect(() => {
    if (!isEdit || !productId) return
    const load = async () => {
      const response = await fetch(`/api/products/${productId}`, { cache: "no-store" })
      if (!response.ok) {
        setError("Failed to load product.")
        setLoading(false)
        return
      }
      const data = (await response.json()) as ProductApi
      setName(data.name)
      setDescription(data.description || "")
      setPrice(String(data.price))
      setStock(String(data.stock))
      setCategoryId(data.categoryId || "")
      setSubcategoryId(data.subcategoryId || "")
      setClothTypeId(data.clothTypeId || "")
      setMaterialId(data.materialId || "")
      setIsActive(data.isActive)
      setTagsInput(toStringArray(data.tags).join(", "))
      setHighlightsInput(toStringArray(data.highlights).join(", "))
      setSeoTitle(data.seoTitle || "")
      setSeoDescription(data.seoDescription || "")
      setSeoKeywords(data.seoKeywords || "")
      setCanonicalUrl(data.canonicalUrl || "")
      setSelectedFaqs((data.faqs || []).map((item) => item.faq))
      const selectedMasters = data.masterSelections?.map((item) => item.master) || []
      setSizeIds(selectedMasters.filter((item) => item.type === "SIZE").map((item) => item.id))
      setColorIds(selectedMasters.filter((item) => item.type === "COLOR").map((item) => item.id))
      setLoadedColorNames(toStringArray(data.colors))
      const images = toStringArray(data.images)
      const videos = toStringArray(data.videos)
      const merged: MediaItem[] = [
        ...(data.image ? [{ kind: "image" as const, url: data.image }] : []),
        ...images.map((url) => ({ kind: "image" as const, url })),
        ...videos.map((url) => ({ kind: "video" as const, url })),
      ]
      setMedia(Array.from(new Map(merged.map((item) => [`${item.kind}-${item.url}`, item])).values()))
      setColorImages(data.colorImages && typeof data.colorImages === "object" && !Array.isArray(data.colorImages) ? data.colorImages : {})
      setLoading(false)
    }
    load()
  }, [isEdit, productId])

  const categories = masters.filter((item) => item.type === "CATEGORY")
  const subcategories = masters.filter((item) => item.type === "SUBCATEGORY" && item.parentId === categoryId)
  const clothTypes = masters.filter((item) => item.type === "CLOTH_TYPE")
  const materials = masters.filter((item) => item.type === "MATERIAL")
  const sizes = masters.filter((item) => item.type === "SIZE")
  const colors = masters.filter((item) => item.type === "COLOR")

  const selectedColors = colors.filter((item) => colorIds.includes(item.id))
  const selectedFaqIds = useMemo(() => selectedFaqs.map((faq) => faq.id), [selectedFaqs])

  const toggleListItem = (id: string, list: string[], setList: (v: string[]) => void) => {
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  }

  const createFaqAndAdd = async () => {
    if (!newFaqQuestion.trim() || !newFaqAnswer.trim()) return
    setCreatingFaq(true)
    try {
      const response = await fetch("/api/admin/faqs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: newFaqQuestion, answer: newFaqAnswer }),
      })
      const data = (await response.json()) as FaqItem & { error?: string }
      if (!response.ok) {
        setError(data.error || "Failed to create FAQ.")
        return
      }
      setSelectedFaqs((prev) => [...prev, data])
      setNewFaqQuestion("")
      setNewFaqAnswer("")
      setFaqResults((prev) => [data, ...prev])
    } finally {
      setCreatingFaq(false)
    }
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")
    try {
      const endpoint = isEdit ? `/api/products/${productId}` : "/api/products"
      const method = isEdit ? "PATCH" : "POST"
      const images = media.filter((item) => item.kind === "image").map((item) => item.url)
      const videos = media.filter((item) => item.kind === "video").map((item) => item.url)
      const activeColorNames = new Set(selectedColors.map((item) => item.name))
      const sanitizedColorImages: Record<string, string[]> = {}
      for (const [colorName, urls] of Object.entries(colorImages)) {
        if (activeColorNames.has(colorName) && Array.isArray(urls) && urls.length > 0) {
          sanitizedColorImages[colorName] = urls
        }
      }
      const firstColorImage = Object.values(sanitizedColorImages)[0]?.[0] || null

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description,
          price: Number(price),
          stock: Number(stock),
          categoryId: categoryId || null,
          subcategoryId: subcategoryId || null,
          clothTypeId: clothTypeId || null,
          materialId: materialId || null,
          sizeIds,
          colorIds,
          image: images[0] || firstColorImage || null,
          images,
          colorImages: sanitizedColorImages,
          videos,
          tags: tagsInput.split(",").map((item) => item.trim()).filter(Boolean),
          highlights: highlightsInput.split(",").map((item) => item.trim()).filter(Boolean),
          seoTitle,
          seoDescription,
          seoKeywords,
          canonicalUrl,
          faqIds: selectedFaqIds,
          isActive,
        }),
      })

      const data = await response.json().catch(() => ({ error: "Failed to save product." }))
      if (!response.ok) {
        setError(data.error || "Failed to save product.")
        return
      }
      router.push("/admin/products")
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  if (loading || permsLoading) {
    return (
      <div className="p-8">
        <Card className="space-y-3 p-6">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-44 w-full" />
        </Card>
      </div>
    )
  }

  if (!canSave) {
    return (
      <div className="p-8">
        <Card className="p-6 space-y-4 max-w-lg">
          <h1 className="text-xl font-bold">Access Restricted</h1>
          <p className="text-sm text-muted-foreground">
            You do not have permission to {isEdit ? "edit" : "create"} products.
          </p>
          <Button type="button" variant="outline" asChild>
            <Link href="/admin/products">Back to Products</Link>
          </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl md:text-3xl font-bold">{isEdit ? "Edit Product" : "Create Product"}</h1>
        <Button type="button" variant="outline" asChild>
          <Link href="/admin/products">Back</Link>
        </Button>
      </div>
      <FeedbackToasts error={error} />

      <form onSubmit={onSubmit} className="space-y-6">
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2">
          {wizardSteps.map((item, idx) => (
            <Button
              key={item.key}
              type="button"
              size="sm"
              variant={step === idx ? "default" : "ghost"}
              onClick={() => setStep(idx)}
              className="rounded-lg"
            >
              {item.label}
            </Button>
          ))}
        </div>

        {step === 0 && (
        <Card className="p-4 space-y-3">
          <h2 className="text-lg font-semibold">Basic Details</h2>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="product-name" className="text-sm font-medium">
                Product Name <span className="text-destructive">*</span>
              </label>
              <Input id="product-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Product Name" required />
            </div>
            <div className="space-y-1">
              <label htmlFor="product-price" className="text-sm font-medium">
                Price <span className="text-destructive">*</span>
              </label>
              <Input id="product-price" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price" type="number" min="0" required />
            </div>
            <div className="space-y-1">
              <label htmlFor="product-stock" className="text-sm font-medium">
                Stock <span className="text-destructive">*</span>
              </label>
              <Input id="product-stock" value={stock} onChange={(e) => setStock(e.target.value)} placeholder="Stock" type="number" min="0" required />
            </div>
            <div className="space-y-1">
              <label htmlFor="product-category" className="text-sm font-medium">Category</label>
              <select id="product-category" className="h-10 w-full rounded-md border bg-background px-3" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setSubcategoryId("") }}>
              <option value="">Select Category</option>
              {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="product-subcategory" className="text-sm font-medium">Subcategory</label>
              <select id="product-subcategory" className="h-10 w-full rounded-md border bg-background px-3" value={subcategoryId} onChange={(e) => setSubcategoryId(e.target.value)} disabled={!categoryId}>
              <option value="">Select Subcategory</option>
              {subcategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="product-clothtype" className="text-sm font-medium">Cloth Type</label>
              <select id="product-clothtype" className="h-10 w-full rounded-md border bg-background px-3" value={clothTypeId} onChange={(e) => setClothTypeId(e.target.value)}>
              <option value="">Select Cloth Type</option>
              {clothTypes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="product-material" className="text-sm font-medium">Material</label>
              <select id="product-material" className="h-10 w-full rounded-md border bg-background px-3" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>
              <option value="">Select Material</option>
              {materials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <label htmlFor="product-description" className="text-sm font-medium">Description</label>
            <Textarea id="product-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" />
          </div>
        </Card>
        )}

        {step === 1 && (
        <>
        <Card className="p-4 space-y-4">
          <h2 className="text-lg font-semibold">Variants (Multiple Sizes & Colors)</h2>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Sizes ({sizeIds.length} selected)</p>
                <div className="flex gap-2 text-xs">
                  <button type="button" onClick={() => setSizeIds(sizes.map((s) => s.id))} className="cursor-pointer text-primary underline">
                    Select All
                  </button>
                  <button type="button" onClick={() => setSizeIds([])} className="cursor-pointer text-muted-foreground underline">
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 rounded-lg border border-border p-3">
                {sizes.map((item) => {
                  const selected = sizeIds.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleListItem(item.id, sizeIds, setSizeIds)}
                      className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border bg-background hover:bg-muted/60"
                      }`}
                    >
                      {item.name}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium">Colors ({colorIds.length} selected)</p>
                <div className="flex gap-2 text-xs">
                  <button type="button" onClick={() => setColorIds(colors.map((c) => c.id))} className="cursor-pointer text-primary underline">
                    Select All
                  </button>
                  <button type="button" onClick={() => setColorIds([])} className="cursor-pointer text-muted-foreground underline">
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 rounded-lg border border-border p-3">
                {colors.map((item) => {
                  const selected = colorIds.includes(item.id)
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleListItem(item.id, colorIds, setColorIds)}
                      className={`cursor-pointer inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border bg-background hover:bg-muted/60"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-black/20"
                        style={{ backgroundColor: item.name.toLowerCase() }}
                      />
                      {item.name}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Studio Media</h2>
            <span className="text-[11px] text-muted-foreground">Auto-sized 3:4 portraits (900×1200)</span>
          </div>
          <MediaUploader value={media} onChange={setMedia} folder="/tailorhub/products" />
        </Card>

        {selectedColors.length > 0 && (
          <Card className="p-3.5 space-y-3">
            <div>
              <h2 className="text-base font-semibold">Color Variant Photos</h2>
              <p className="text-xs text-muted-foreground">Optional per-swatch photos displayed when customers select a color.</p>
            </div>
            <div className="space-y-2.5">
              {selectedColors.map((colorItem) => {
                const currentUrls = colorImages[colorItem.name] || []
                const colorMediaItems: MediaItem[] = currentUrls.map((url) => ({ kind: "image", url }))
                return (
                  <div key={colorItem.id} className="rounded-lg border border-border/80 p-2.5 space-y-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3.5 w-3.5 rounded-full border border-black/20"
                        style={{ backgroundColor: colorItem.name.toLowerCase() }}
                      />
                      <span className="text-xs font-semibold">{colorItem.name}</span>
                      <span className="text-[11px] text-muted-foreground">({currentUrls.length} photos)</span>
                    </div>
                    <MediaUploader
                      compact
                      value={colorMediaItems}
                      onChange={(nextItems) => {
                        const nextUrls = nextItems.filter((item) => item.kind === "image").map((item) => item.url)
                        setColorImages((prev) => ({ ...prev, [colorItem.name]: nextUrls }))
                      }}
                      folder="/tailorhub/products"
                    />
                  </div>
                )
              })}
            </div>
          </Card>
        )}
        </>
        )}

        {step === 2 && (
        <Card className="p-4 space-y-3">
          <h2 className="text-lg font-semibold">SEO</h2>
          <div className="space-y-1">
            <label htmlFor="product-seo-title" className="text-sm font-medium">SEO Title</label>
            <Input id="product-seo-title" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} placeholder="SEO Title" />
          </div>
          <div className="space-y-1">
            <label htmlFor="product-seo-description" className="text-sm font-medium">SEO Description</label>
            <Textarea id="product-seo-description" value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} placeholder="SEO Description" />
          </div>
          <div className="space-y-1">
            <label htmlFor="product-seo-keywords" className="text-sm font-medium">SEO Keywords</label>
            <Input id="product-seo-keywords" value={seoKeywords} onChange={(e) => setSeoKeywords(e.target.value)} placeholder="SEO Keywords (comma separated)" />
          </div>
          <div className="space-y-1">
            <label htmlFor="product-canonical-url" className="text-sm font-medium">Canonical URL</label>
            <Input id="product-canonical-url" value={canonicalUrl} onChange={(e) => setCanonicalUrl(e.target.value)} placeholder="Canonical URL" />
          </div>
          <div className="space-y-1">
            <label htmlFor="product-tags" className="text-sm font-medium">Tags</label>
            <Input id="product-tags" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="Tags (comma separated)" />
          </div>
          <div className="space-y-1">
            <label htmlFor="product-highlights" className="text-sm font-medium">Highlights</label>
            <Input id="product-highlights" value={highlightsInput} onChange={(e) => setHighlightsInput(e.target.value)} placeholder="Highlights (comma separated)" />
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Active Product
          </label>
        </Card>
        )}

        {step === 3 && (
        <Card className="p-4 space-y-3">
          <h2 className="text-lg font-semibold">FAQs</h2>
          <div className="space-y-1">
            <label htmlFor="product-faq-search" className="text-sm font-medium">Search Existing FAQs</label>
            <Input id="product-faq-search" value={faqSearch} onChange={(e) => setFaqSearch(e.target.value)} placeholder="Search existing FAQs..." />
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-md border p-2 space-y-2">
              <p className="text-xs text-muted-foreground">Existing FAQs (showing up to 5)</p>
              {faqResults.slice(0, 5).map((item) => (
                <div key={item.id} className="rounded-md border p-2 space-y-1">
                  <p className="text-sm font-medium">{item.question}</p>
                  <p className="text-xs text-muted-foreground line-clamp-2">{item.answer}</p>
                  <Button type="button" size="sm" onClick={() => setSelectedFaqs((prev) => (prev.some((faq) => faq.id === item.id) ? prev : [...prev, item]))}>
                    {selectedFaqIds.includes(item.id) ? "Selected" : "Add"}
                  </Button>
                </div>
              ))}
            </div>
            <div className="rounded-md border p-2 space-y-2">
              <p className="text-xs text-muted-foreground">Selected FAQs ({selectedFaqs.length})</p>
              {selectedFaqs.map((item) => (
                <div key={item.id} className="rounded-md border p-2 space-y-1">
                  <p className="text-sm font-medium">{item.question}</p>
                  <p className="text-xs text-muted-foreground line-clamp-2">{item.answer}</p>
                  <Button type="button" size="sm" variant="destructive" onClick={() => setSelectedFaqs((prev) => prev.filter((faq) => faq.id !== item.id))}>
                    Remove
                  </Button>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-md border p-3 space-y-2">
            <p className="text-sm font-medium">Create New FAQ</p>
            <div className="space-y-1">
              <label htmlFor="product-new-faq-question" className="text-sm font-medium">Question</label>
              <Input id="product-new-faq-question" value={newFaqQuestion} onChange={(e) => setNewFaqQuestion(e.target.value)} placeholder="Question" />
            </div>
            <div className="space-y-1">
              <label htmlFor="product-new-faq-answer" className="text-sm font-medium">Answer</label>
              <Textarea id="product-new-faq-answer" value={newFaqAnswer} onChange={(e) => setNewFaqAnswer(e.target.value)} placeholder="Answer" />
            </div>
            <Button type="button" onClick={createFaqAndAdd} disabled={creatingFaq || !newFaqQuestion.trim() || !newFaqAnswer.trim()}>
              {creatingFaq ? <><Spinner className="mr-2" />Creating...</> : "Create & Add"}
            </Button>
          </div>
        </Card>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t">
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" asChild><Link href="/admin/products">Cancel</Link></Button>
            {step > 0 && (
              <Button type="button" variant="outline" onClick={() => setStep((prev) => Math.max(0, prev - 1))}>
                Previous
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {step < wizardSteps.length - 1 ? (
              <Button type="button" onClick={goNextStep}>
                Next
              </Button>
            ) : null}
            {canSave ? (
              <Button type="submit" disabled={saving}>
                {saving ? <><Spinner className="mr-2" />Saving...</> : isEdit ? "Save Product" : "Create Product"}
              </Button>
            ) : null}
          </div>
        </div>
      </form>
    </div>
  )
}
