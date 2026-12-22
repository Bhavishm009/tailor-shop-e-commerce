import type { ProductItem, StitchingServiceItem } from "../types/ecommerce"

export type ParsedMobileSearchQuery = {
  rawQuery: string
  cleanedQuery: string
  minPrice?: number
  maxPrice?: number
  colors: string[]
  garments: string[]
  materials: string[]
  tokens: string[]
}

const COLOR_ALIASES: Record<string, string[]> = {
  red: ["red", "maroon", "crimson", "burgundy", "wine", "rust", "laal", "lal"],
  black: ["black", "jet", "charcoal", "ebony", "kala", "kaala"],
  blue: ["blue", "navy", "sky", "cobalt", "royal", "indigo", "teal", "cyan", "denim", "neela"],
  white: ["white", "offwhite", "ivory", "cream", "pearl", "safed"],
  green: ["green", "olive", "emerald", "mint", "sage", "forest", "hara"],
  yellow: ["yellow", "mustard", "amber", "lemon", "peela"],
  pink: ["pink", "rose", "blush", "magenta", "fuchsia", "gulabi"],
  orange: ["orange", "terracotta", "coral", "peach", "kesari"],
  brown: ["brown", "khaki", "tan", "beige", "camel", "coffee", "chocolate", "bhura"],
  gray: ["gray", "grey", "slate", "silver", "ash"],
  purple: ["purple", "violet", "lavender", "plum", "lilac"],
  gold: ["gold", "golden", "champagne", "zari"],
}

const GARMENT_ALIASES: Record<string, string[]> = {
  shirt: ["shirt", "shirts", "tshirt", "tshirts", "tee", "tees", "top", "tops"],
  kurta: ["kurta", "kurtas", "kurti", "kurtis", "pathani"],
  pant: ["pant", "pants", "trouser", "trousers", "chinos", "jeans", "denim", "lower", "pajama", "pyjama"],
  saree: ["saree", "sarees", "sari", "saris"],
  lehenga: ["lehenga", "lehengas", "lehnga", "chaniya", "ghagra"],
  blouse: ["blouse", "blouses", "choli"],
  dress: ["dress", "dresses", "gown", "gowns", "frock", "anarkali", "salwar", "suit", "suits"],
  jacket: ["jacket", "jackets", "blazer", "blazers", "coat", "coats", "nehru", "bandhgala", "sherwani"],
}

const MATERIAL_ALIASES: Record<string, string[]> = {
  cotton: ["cotton", "khadi", "muslin", "poplin"],
  silk: ["silk", "banarasi", "tussar", "kanjivaram", "chanderi", "zari"],
  linen: ["linen"],
  wool: ["wool", "woolen", "woollen", "tweed", "cashmere"],
  polyester: ["polyester", "poly", "synthetic"],
  blend: ["blend", "blended", "rayon", "viscose", "georgette", "chiffon", "velvet", "crepe", "satin", "organza"],
}

const STOP_WORDS = new Set([
  "color",
  "colors",
  "colour",
  "colours",
  "colored",
  "coloured",
  "in",
  "of",
  "for",
  "with",
  "and",
  "or",
  "the",
  "a",
  "an",
  "rupee",
  "rupees",
  "ruppee",
  "ruppees",
  "rupes",
  "rs",
  "inr",
  "price",
  "priced",
  "rate",
  "cost",
  "budget",
  "range",
  "under",
  "below",
  "less",
  "lesser",
  "than",
  "upto",
  "up",
  "to",
  "max",
  "maximum",
  "within",
  "above",
  "over",
  "more",
  "greater",
  "min",
  "minimum",
  "between",
  "from",
  "starting",
  "show",
  "me",
  "find",
  "want",
  "need",
  "best",
  "good",
  "only",
  "cloth",
  "fabric",
  "item",
  "items",
])

function normalize(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function tokenize(input: string) {
  return normalize(input).split(" ").filter(Boolean)
}

function stemSingular(token: string) {
  if (token.length > 4 && token.endsWith("es")) return token.slice(0, -2)
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1)
  return token
}

function parseNum(rawNum: string, kSuffix?: string) {
  const num = Number(rawNum.replace(/,/g, ""))
  if (!Number.isFinite(num) || num < 0) return undefined
  return kSuffix ? Math.round(num * 1000) : Math.round(num)
}

export function parseSmartSearchQuery(rawQuery: string): ParsedMobileSearchQuery {
  let working = ` ${rawQuery.toLowerCase()} `
  let minPrice: number | undefined
  let maxPrice: number | undefined

  const rangePattern =
    /(?:\b(?:between|from)\s+)?(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?)?\s*(?:to|and|-|–)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?)?/gi
  working = working.replace(rangePattern, (full, a, ak, b, bk) => {
    const low = parseNum(a, ak)
    const high = parseNum(b, bk)
    if (low !== undefined && high !== undefined && (high >= 50 || full.includes("rs") || full.includes("rupee") || full.includes("₹") || full.includes("between"))) {
      minPrice = Math.min(low, high)
      maxPrice = Math.max(low, high)
      return " "
    }
    return full
  })

  const underPrefixPattern =
    /(?:\b(?:under|below|less(?:er)?\s+than|up\s*to|upto|max(?:imum)?|within|budget|cheaper\s+than)\b|<=|<)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?(?:\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?|\/-))?/gi
  working = working.replace(underPrefixPattern, (_, rawNum, kSuffix) => {
    const val = parseNum(rawNum, kSuffix)
    if (val !== undefined) maxPrice = maxPrice !== undefined ? Math.min(maxPrice, val) : val
    return " "
  })

  const underSuffixPattern =
    /(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?)?\s*\b(?:under|below|or\s+less|and\s+below|max)\b/gi
  working = working.replace(underSuffixPattern, (_, rawNum, kSuffix) => {
    const val = parseNum(rawNum, kSuffix)
    if (val !== undefined) maxPrice = maxPrice !== undefined ? Math.min(maxPrice, val) : val
    return " "
  })

  const abovePrefixPattern =
    /(?:\b(?:above|over|more\s+than|greater\s+than|min(?:imum)?|starting(?:\s+from|\s+at)?)\b|>=|>)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?(?:\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?|\/-))?/gi
  working = working.replace(abovePrefixPattern, (_, rawNum, kSuffix) => {
    const val = parseNum(rawNum, kSuffix)
    if (val !== undefined) minPrice = minPrice !== undefined ? Math.max(minPrice, val) : val
    return " "
  })

  const standaloneCurrency =
    /(?:\b(?:rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\b|₹\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?|\b(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|rupees?|ruppees?|ruppes?|rupes?|\/-)\b)/gi
  working = working.replace(standaloneCurrency, (_, a, ak, b, bk, c, ck) => {
    const val = parseNum(a || b || c, ak || bk || ck)
    if (val !== undefined && maxPrice === undefined && minPrice === undefined) maxPrice = val
    return " "
  })

  const rawTokens = tokenize(working)
  const colors = new Set<string>()
  const garments = new Set<string>()
  const materials = new Set<string>()
  const meaningful: string[] = []

  for (const token of rawTokens) {
    if (STOP_WORDS.has(token)) continue
    let matchedColor = false
    for (const [key, aliases] of Object.entries(COLOR_ALIASES)) {
      if (aliases.includes(token)) {
        colors.add(key)
        matchedColor = true
      }
    }
    for (const [key, aliases] of Object.entries(GARMENT_ALIASES)) {
      if (aliases.includes(token)) garments.add(key)
    }
    for (const [key, aliases] of Object.entries(MATERIAL_ALIASES)) {
      if (aliases.includes(token)) materials.add(key)
    }
    if (!matchedColor && /^\d+$/.test(token)) {
      const numeric = Number(token)
      if (numeric >= 50 && maxPrice === undefined && minPrice === undefined) {
        maxPrice = numeric
        continue
      }
    }
    meaningful.push(token)
  }

  return {
    rawQuery: rawQuery.trim(),
    cleanedQuery: meaningful.join(" ").trim(),
    minPrice,
    maxPrice,
    colors: Array.from(colors),
    garments: Array.from(garments),
    materials: Array.from(materials),
    tokens: Array.from(new Set(meaningful)),
  }
}

function tokenMatchesList(token: string, corpusTokens: string[]) {
  const stem = stemSingular(token)
  if (corpusTokens.includes(token) || corpusTokens.includes(stem)) return true
  return corpusTokens.some((cand) => {
    const cStem = stemSingular(cand)
    return cand === stem || cStem === stem || cand.startsWith(token) || (token.length >= 4 && token.startsWith(cand) && cand.length >= 3)
  })
}

export function smartFilterAndRankProducts(products: ProductItem[], rawQuery: string): ProductItem[] {
  if (!rawQuery.trim()) return products
  const parsed = parseSmartSearchQuery(rawQuery)

  const scored = products
    .map((p) => {
      if (parsed.minPrice !== undefined && p.price < parsed.minPrice) return null
      if (parsed.maxPrice !== undefined && p.price > parsed.maxPrice) return null

      const colorList = [
        p.color || "",
        ...(Array.isArray(p.colors) ? p.colors : []),
        ...(p.colorImages ? Object.keys(p.colorImages) : []),
      ]
      const colorTokens = tokenize(colorList.join(" "))
      const titleCatText = normalize(`${p.name} ${p.category}`)
      const titleCatTokens = tokenize(`${p.name} ${p.category}`)
      const fullTokens = tokenize(
        [p.name, p.description || "", p.category, p.clothType || "", p.material || "", p.size || "", ...colorList].join(" "),
      )

      const hasAttrCriteria = parsed.colors.length > 0 || parsed.tokens.length > 0
      if (!hasAttrCriteria) {
        return parsed.minPrice !== undefined || parsed.maxPrice !== undefined ? { product: p, matchesAll: true, score: 50 } : null
      }

      let requiredGroups = 0
      let matchedGroups = 0
      let score = 0

      if (parsed.cleanedQuery && normalize(p.name).includes(parsed.cleanedQuery)) score += 45

      if (parsed.colors.length > 0) {
        requiredGroups += 1
        let best = 0
        for (const colorKey of parsed.colors) {
          const aliases = COLOR_ALIASES[colorKey] || [colorKey]
          for (const alias of aliases) {
            if (colorTokens.includes(alias) || fullTokens.includes(alias)) {
              best = Math.max(best, alias === colorKey ? 2 : 1)
            }
          }
        }
        if (best > 0) {
          matchedGroups += 1
          score += best === 2 ? 32 : 20
        }
      }

      const nonColorTokens = parsed.tokens.filter((t) => !parsed.colors.some((ck) => (COLOR_ALIASES[ck] || []).includes(t)))
      for (const token of nonColorTokens) {
        requiredGroups += 1
        let hit = tokenMatchesList(token, fullTokens)
        if (!hit) {
          for (const gKey of parsed.garments) {
            const aliases = GARMENT_ALIASES[gKey] || []
            if (aliases.includes(token) && aliases.some((a) => fullTokens.includes(a) || titleCatText.includes(a))) {
              hit = true
            }
          }
        }
        if (hit) {
          matchedGroups += 1
          score += tokenMatchesList(token, titleCatTokens) ? 25 : 12
        }
      }

      if (matchedGroups === 0) return null
      const matchesAll = requiredGroups > 0 && matchedGroups === requiredGroups
      if (matchesAll) score += 100
      return { product: p, matchesAll, score }
    })
    .filter((item): item is { product: ProductItem; matchesAll: boolean; score: number } => Boolean(item))

  const exact = scored.filter((s) => s.matchesAll)
  const pool = exact.length > 0 ? exact : scored
  return pool.sort((a, b) => b.score - a.score).map((s) => s.product)
}

export function buildMobileSearchSuggestions(
  products: ProductItem[],
  services: StitchingServiceItem[],
  rawQuery: string,
) {
  const trimmed = rawQuery.trim()
  const parsed = parseSmartSearchQuery(trimmed)

  if (!trimmed) {
    const popularSet = new Set<string>()
    const catCounts = new Map<string, number>()
    for (const p of products) {
      if (p.category) catCounts.set(p.category, (catCounts.get(p.category) || 0) + 1)
    }
    const topCategories = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([c]) => c)

    for (const cat of topCategories.slice(0, 3)) popularSet.add(cat)
    for (const p of products.slice(0, 6)) {
      const col = p.color || (Array.isArray(p.colors) ? p.colors[0] : "")
      if (col && p.category) popularSet.add(`${col} ${p.category}`)
    }
    const niceCap = [500, 1000, 1500, 2000, 3000, 5000].find((cap) => products.some((p) => p.price <= cap))
    if (niceCap) {
      const cat = products.find((p) => p.price <= niceCap)?.category
      popularSet.add(cat ? `${cat} under ${niceCap}` : `Under ${niceCap}`)
    }
    for (const s of services.slice(0, 2)) popularSet.add(s.name)

    return {
      parsed,
      suggestions: Array.from(popularSet).slice(0, 7),
      matchingProducts: [] as ProductItem[],
      matchingServices: [] as StitchingServiceItem[],
    }
  }

  const qNorm = normalize(trimmed)
  const matchingProducts = smartFilterAndRankProducts(products, trimmed).slice(0, 5)
  const matchingServices = services
    .filter((s) => {
      if (parsed.minPrice !== undefined && s.customerPrice < parsed.minPrice) return false
      if (parsed.maxPrice !== undefined && s.customerPrice > parsed.maxPrice) return false
      const hay = `${s.name} ${s.category} ${s.key}`.toLowerCase()
      if (parsed.tokens.length === 0) return parsed.minPrice !== undefined || parsed.maxPrice !== undefined
      return hay.includes(qNorm) || parsed.tokens.some((t) => hay.includes(t)) || parsed.garments.some((g) => hay.includes(g))
    })
    .slice(0, 3)

  const scored = new Map<string, number>()
  const addSugg = (label: string, score: number) => {
    const clean = label.trim()
    if (!clean || clean.toLowerCase() === qNorm) return
    if (score > (scored.get(clean) ?? 0)) scored.set(clean, score)
  }

  for (const p of matchingProducts) {
    addSugg(p.name, normalize(p.name).startsWith(qNorm) ? 100 : 75)
    if (p.category) addSugg(p.category, normalize(p.category).startsWith(qNorm) ? 85 : 62)
    const col = p.color || (Array.isArray(p.colors) ? p.colors[0] : "")
    if (col && p.category) addSugg(`${col} ${p.category}`, 80)
  }
  for (const s of matchingServices) {
    addSugg(s.name, normalize(s.name).startsWith(qNorm) ? 88 : 65)
  }
  if (/\b(under|below|less|max|rs|inr|rupee|ruppee|budget)\b|\d{2,}/.test(qNorm)) {
    const subject = parsed.cleanedQuery || matchingProducts[0]?.category || ""
    for (const cap of [500, 1000, 1500, 2000, 3000, 5000]) {
      if (products.some((p) => p.price <= cap && (!subject || normalize(`${p.name} ${p.category}`).includes(subject)))) {
        addSugg(subject ? `${subject} under ${cap}` : `under ${cap}`, 84)
      }
    }
  } else if (parsed.colors.length > 0 && parsed.garments.length > 0) {
    addSugg(`${parsed.colors[0]} ${parsed.garments[0]}${parsed.maxPrice ? ` under ${parsed.maxPrice}` : ""}`, 92)
  }

  return {
    parsed,
    suggestions: Array.from(scored.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k)
      .slice(0, 6),
    matchingProducts,
    matchingServices,
  }
}
