import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import {
  filterAndRankProducts,
  parseSmartSearchQuery,
} from "@/lib/search-ranking"

function normalize(value: string) {
  return value.toLowerCase().trim()
}

function getProductColors(p: { color?: string | null; colors?: unknown }): string[] {
  const list: string[] = []
  if (p.color) {
    for (const part of p.color.split(",")) {
      const trimmed = part.trim()
      if (trimmed) list.push(trimmed)
    }
  }
  if (Array.isArray(p.colors)) {
    for (const c of p.colors) {
      const trimmed = String(c || "").trim()
      if (trimmed) list.push(trimmed)
    }
  }
  return Array.from(new Set(list))
}

export async function GET(request: NextRequest) {
  try {
    const q = (request.nextUrl.searchParams.get("q") || "").trim()
    const parsed = parseSmartSearchQuery(q)

    const priceWhere =
      parsed.minPrice !== undefined || parsed.maxPrice !== undefined
        ? {
            price: {
              ...(parsed.minPrice !== undefined ? { gte: parsed.minPrice } : {}),
              ...(parsed.maxPrice !== undefined ? { lte: parsed.maxPrice } : {}),
            },
          }
        : {}

    const [activeProducts, activeServices, masters] = await Promise.all([
      db.product.findMany({
        where: {
          isActive: true,
          ...priceWhere,
        },
        select: {
          id: true,
          slug: true,
          name: true,
          description: true,
          price: true,
          image: true,
          category: true,
          subcategory: true,
          material: true,
          clothType: true,
          size: true,
          color: true,
          colors: true,
          colorImages: true,
          tags: true,
          highlights: true,
          stock: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      }),
      db.stitchingService.findMany({
        where: {
          isActive: true,
          ...(parsed.minPrice !== undefined || parsed.maxPrice !== undefined
            ? {
                customerPrice: {
                  ...(parsed.minPrice !== undefined ? { gte: parsed.minPrice } : {}),
                  ...(parsed.maxPrice !== undefined ? { lte: parsed.maxPrice } : {}),
                },
              }
            : {}),
        },
        select: {
          id: true,
          key: true,
          name: true,
          category: true,
          customerPrice: true,
          image: true,
        },
        orderBy: { createdAt: "desc" },
        take: 60,
      }),
      db.productMaster.findMany({
        where: { isActive: true, type: { in: ["CATEGORY", "COLOR", "CLOTH_TYPE", "MATERIAL"] } },
        select: { name: true, type: true },
        orderBy: { name: "asc" },
      }),
    ])

    // When nothing is typed: return real catalog-backed popular & possible searches ONLY (no matching products/services list)
    if (!q) {
      const popularSet = new Set<string>()
      const categoryCounts = new Map<string, number>()
      const colorCategoryPairs: string[] = []
      const prices: number[] = []

      for (const p of activeProducts) {
        if (p.category) categoryCounts.set(p.category, (categoryCounts.get(p.category) || 0) + 1)
        if (typeof p.price === "number" && p.price > 0) prices.push(p.price)
        const cols = getProductColors(p)
        if (cols[0] && p.category && colorCategoryPairs.length < 4) {
          colorCategoryPairs.push(`${cols[0]} ${p.category}`)
        }
      }

      const topCategories = Array.from(categoryCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([cat]) => cat)

      for (const cat of topCategories.slice(0, 3)) {
        popularSet.add(cat)
      }
      for (const pair of colorCategoryPairs.slice(0, 2)) {
        popularSet.add(pair)
      }

      // Add a realistic price-tier suggestion backed by actual product prices
      if (prices.length > 0 && topCategories[0]) {
        const sortedPrices = [...prices].sort((a, b) => a - b)
        const medianPrice = sortedPrices[Math.floor(sortedPrices.length / 2)] || 1500
        const niceCap = [500, 1000, 1500, 2000, 3000, 5000].find((cap) =>
          activeProducts.some((p) => p.price <= cap),
        )
        if (niceCap) {
          const matchingCat = activeProducts.find((p) => p.price <= niceCap)?.category
          popularSet.add(matchingCat ? `${matchingCat} under ${niceCap}` : `Under ${niceCap}`)
        } else if (medianPrice > 0) {
          popularSet.add(`${topCategories[0]} under ${Math.ceil(medianPrice / 500) * 500}`)
        }
      }

      for (const svc of activeServices.slice(0, 2)) {
        popularSet.add(svc.name)
      }

      return NextResponse.json(
        {
          parsed: {
            minPrice: null,
            maxPrice: null,
            colors: [],
            garments: [],
            cleanedQuery: "",
          },
          suggestions: Array.from(popularSet).slice(0, 8),
          categories: topCategories.slice(0, 6),
          products: [],
          services: [],
        },
        { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } },
      )
    }

    // Live typing state: rank matching products, services, and generate realistic autocomplete queries
    const rankedProducts = filterAndRankProducts(activeProducts, q)

    const tokenList = parsed.tokens
    const serviceCandidates = activeServices.filter((svc) => {
      if (tokenList.length === 0 && parsed.colors.length === 0) {
        return parsed.minPrice !== undefined || parsed.maxPrice !== undefined
      }
      const haystack = `${svc.name} ${svc.category} ${svc.key}`.toLowerCase()
      return (
        haystack.includes(normalize(q)) ||
        tokenList.some((token) => haystack.includes(token)) ||
        parsed.garments.some((g) => haystack.includes(g))
      )
    })

    const qNorm = normalize(q)
    const scoredSuggestions = new Map<string, number>()

    const addSuggestion = (label: string, score: number) => {
      const clean = label.trim()
      if (!clean) return
      const key = clean.toLowerCase()
      if (key === qNorm) return
      const existing = scoredSuggestions.get(clean) ?? 0
      if (score > existing) scoredSuggestions.set(clean, score)
    }

    // 1. Direct prefix & substring matches from product names, categories, colors, materials, clothTypes
    for (const p of rankedProducts.slice(0, 10)) {
      const nameNorm = normalize(p.name)
      addSuggestion(p.name, nameNorm.startsWith(qNorm) ? 100 : 75)

      const cols = getProductColors(p)
      if (cols[0] && p.category) {
        const combo = `${cols[0]} ${p.category}`
        if (normalize(combo).includes(qNorm) || parsed.colors.length > 0 || parsed.garments.length > 0) {
          addSuggestion(combo, 82)
        }
      }
      if (p.clothType && p.category) {
        const clothCombo = `${p.clothType} ${p.category}`
        if (normalize(clothCombo).includes(qNorm)) {
          addSuggestion(clothCombo, 72)
        }
      }
    }

    // 2. Real catalog master terms (categories, colors, materials, cloth types) matching typed input
    for (const m of masters) {
      const mNorm = normalize(m.name)
      if (mNorm.startsWith(qNorm)) {
        addSuggestion(m.name, 90)
        if (parsed.maxPrice !== undefined) {
          addSuggestion(`${m.name} under ${parsed.maxPrice}`, 92)
        }
      } else if (mNorm.includes(qNorm) || tokenList.some((t) => t.length >= 2 && mNorm.includes(t))) {
        addSuggestion(m.name, 68)
      }
    }

    // 3. Stitching services matching typed input
    for (const svc of serviceCandidates.slice(0, 4)) {
      const sNorm = normalize(svc.name)
      addSuggestion(svc.name, sNorm.startsWith(qNorm) ? 88 : 65)
    }

    // 4. Smart price-budget autocomplete if user typed "under", "below", "rs", or digits
    if (/\b(under|below|less|max|rs|inr|rupee|ruppee|budget)\b|₹|\d{2,}/.test(qNorm)) {
      const baseSubject = parsed.cleanedQuery || (rankedProducts[0]?.category ?? "")
      const priceBrackets = [500, 1000, 1500, 2000, 3000, 5000]
      for (const cap of priceBrackets) {
        if (parsed.maxPrice && Math.abs(cap - parsed.maxPrice) > 1500 && cap !== parsed.maxPrice) continue
        const hasRealItems = activeProducts.some(
          (p) =>
            p.price <= cap &&
            (!baseSubject ||
              normalize(`${p.name} ${p.category} ${p.color || ""} ${p.clothType || ""}`).includes(baseSubject)),
        )
        if (hasRealItems) {
          addSuggestion(baseSubject ? `${baseSubject} under ${cap}` : `under ${cap}`, 85)
        }
      }
    } else if (parsed.colors.length > 0 && parsed.garments.length > 0) {
      addSuggestion(
        `${parsed.colors[0]} ${parsed.garments[0]}${parsed.maxPrice ? ` under ${parsed.maxPrice}` : ""}`,
        94,
      )
    } else if (rankedProducts.length > 0 && parsed.cleanedQuery) {
      // Suggest a realistic price refinement for the current query
      const minMatchedPrice = Math.min(...rankedProducts.map((p) => p.price))
      const nextCap = [500, 1000, 1500, 2500, 5000].find((cap) => cap >= minMatchedPrice)
      if (nextCap) {
        addSuggestion(`${parsed.cleanedQuery} under ${nextCap}`, 60)
      }
    }

    const suggestions = Array.from(scoredSuggestions.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label]) => label)
      .slice(0, 7)

    return NextResponse.json(
      {
        parsed: {
          minPrice: parsed.minPrice ?? null,
          maxPrice: parsed.maxPrice ?? null,
          colors: parsed.colors,
          garments: parsed.garments,
          cleanedQuery: parsed.cleanedQuery,
        },
        suggestions,
        categories: [],
        products: rankedProducts.slice(0, 6).map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          price: p.price,
          category: p.category,
          clothType: p.clothType,
          color: p.color,
          colors: Array.isArray(p.colors) ? p.colors : [],
          image: p.image,
        })),
        services: serviceCandidates.slice(0, 4),
      },
      { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=60" } },
    )
  } catch (error) {
    console.error("[search/suggestions]", error)
    return NextResponse.json({ error: "Failed to load search suggestions" }, { status: 500 })
  }
}
