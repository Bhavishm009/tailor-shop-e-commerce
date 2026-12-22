export type ProductLike = {
  id: string
  name: string
  description?: string | null
  category?: string | null
  subcategory?: string | null
  material?: string | null
  clothType?: string | null
  size?: string | null
  color?: string | null
  colors?: unknown
  colorImages?: unknown
  tags?: unknown
  highlights?: unknown
  price?: number | null
  createdAt?: Date | string
}

type BlogLike = {
  id: string
  title: string
  excerpt?: string | null
  category?: string | null
  contentHtml?: string | null
  createdAt?: Date | string
}

export type ParsedSmartSearchQuery = {
  rawQuery: string
  normalizedQuery: string
  cleanedQuery: string
  minPrice?: number
  maxPrice?: number
  colors: string[]
  garments: string[]
  materials: string[]
  sizes: string[]
  tokens: string[]
}

const colorAliases: Record<string, string[]> = {
  red: ["red", "maroon", "crimson", "burgundy", "wine", "rust", "laal", "lal", "लाल", "तांबडा"],
  black: ["black", "jet", "charcoal", "ebony", "kala", "kaala", "काला", "काळा"],
  blue: ["blue", "navy", "sky", "cobalt", "royal", "indigo", "teal", "cyan", "denim", "neela", "नीला", "निळा"],
  white: ["white", "offwhite", "ivory", "cream", "pearl", "safed", "सफेद", "पांढरा"],
  green: ["green", "olive", "emerald", "mint", "sage", "forest", "hara", "हरा", "हिरवा"],
  yellow: ["yellow", "mustard", "amber", "lemon", "peela", "पीला", "पिवळा"],
  pink: ["pink", "rose", "blush", "magenta", "fuchsia", "gulabi", "गुलाबी"],
  orange: ["orange", "terracotta", "coral", "peach", "kesari", "केसरिया", "नारिंगी"],
  brown: ["brown", "khaki", "tan", "beige", "camel", "coffee", "chocolate", "bhura", "भूरा", "तपकिरी"],
  gray: ["gray", "grey", "slate", "silver", "ash", "dhusar", "धूसर", "राखाडी"],
  purple: ["purple", "violet", "lavender", "plum", "lilac", "baingani", "जामुनी"],
  gold: ["gold", "golden", "champagne", "zari", "sunehra", "सुनहरा"],
}

const garmentAliases: Record<string, string[]> = {
  shirt: ["shirt", "shirts", "tshirt", "tshirts", "tee", "tees", "top", "tops", "शर्ट"],
  kurta: ["kurta", "kurtas", "kurti", "kurtis", "pathani", "कुर्ता", "कुर्ती"],
  pant: ["pant", "pants", "trouser", "trousers", "chinos", "jeans", "denim", "lower", "pajama", "pyjama", "पैंट", "पॅंट", "पतलून"],
  saree: ["saree", "sarees", "sari", "saris", "साड़ी", "साडी"],
  lehenga: ["lehenga", "lehengas", "lehnga", "chaniya", "ghagra", "लहंगा"],
  blouse: ["blouse", "blouses", "choli", "ब्लाउज"],
  dress: ["dress", "dresses", "gown", "gowns", "frock", "anarkali", "salwar", "suit", "suits", "ड्रेस", "गाउन"],
  jacket: ["jacket", "jackets", "blazer", "blazers", "coat", "coats", "nehru", "bandhgala", "sherwani", "जैकेट", "कोट"],
}

const materialAliases: Record<string, string[]> = {
  cotton: ["cotton", "khadi", "muslin", "poplin", "सूती"],
  silk: ["silk", "banarasi", "tussar", "kanjivaram", "chanderi", "zari", "रेशमी"],
  linen: ["linen"],
  wool: ["wool", "woolen", "woollen", "tweed", "cashmere"],
  polyester: ["polyester", "poly", "synthetic"],
  blend: ["blend", "blended", "rayon", "viscose", "georgette", "chiffon", "velvet", "crepe", "satin", "organza"],
}

const sizeTokens = new Set([
  "xs",
  "s",
  "m",
  "l",
  "xl",
  "xxl",
  "2xl",
  "3xl",
  "4xl",
  "28",
  "30",
  "32",
  "34",
  "36",
  "38",
  "40",
  "42",
  "44",
])

const stopWords = new Set([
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
  "ruppe",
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
  "looking",
  "need",
  "best",
  "good",
  "only",
  "size",
  "sizes",
  "piece",
  "pieces",
  "item",
  "items",
  "cloth",
  "fabric",
])

export function normalizeText(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function tokenize(input: string) {
  return normalizeText(input).split(" ").filter(Boolean)
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => String(item || "").trim()).filter(Boolean)
}

function toColorImageKeys(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return []
  return Object.keys(value as Record<string, unknown>)
    .map((key) => key.trim())
    .filter(Boolean)
}

function parseNumericToken(rawNum: string, kSuffix?: string) {
  const num = Number(rawNum.replace(/,/g, ""))
  if (!Number.isFinite(num) || num < 0) return undefined
  return kSuffix ? Math.round(num * 1000) : Math.round(num)
}

export function parseSmartSearchQuery(rawQuery: string): ParsedSmartSearchQuery {
  let working = ` ${rawQuery.toLowerCase()} `
  let minPrice: number | undefined
  let maxPrice: number | undefined

  // 1. Price range: "between 500 and 1500", "from 500 to 1500", "500 - 1500"
  const rangePattern =
    /(?:\b(?:between|from)\s+)?(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?)?\s*(?:to|and|-|–)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?)?/gi
  working = working.replace(rangePattern, (full, a, ak, b, bk) => {
    const low = parseNumericToken(a, ak)
    const high = parseNumericToken(b, bk)
    if (low !== undefined && high !== undefined && (high >= 50 || full.includes("rs") || full.includes("rupee") || full.includes("₹") || full.includes("between"))) {
      minPrice = Math.min(low, high)
      maxPrice = Math.max(low, high)
      return " "
    }
    return full
  })

  // 2. Max price: "under 500 rupees", "below rs 500", "less than 1000", "max 500", "<= 500"
  const underPrefixPattern =
    /(?:\b(?:under|below|less(?:er)?\s+than|up\s*to|upto|max(?:imum)?|within|budget|cheaper\s+than)\b|<=|<)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?(?:\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?|\/-))?/gi
  working = working.replace(underPrefixPattern, (_, rawNum, kSuffix) => {
    const val = parseNumericToken(rawNum, kSuffix)
    if (val !== undefined) {
      maxPrice = maxPrice !== undefined ? Math.min(maxPrice, val) : val
    }
    return " "
  })

  // 3. Suffix max price: "500 rupees under", "500 or less"
  const underSuffixPattern =
    /(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?)?\s*\b(?:under|below|or\s+less|and\s+below|max)\b/gi
  working = working.replace(underSuffixPattern, (_, rawNum, kSuffix) => {
    const val = parseNumericToken(rawNum, kSuffix)
    if (val !== undefined) {
      maxPrice = maxPrice !== undefined ? Math.min(maxPrice, val) : val
    }
    return " "
  })

  // 4. Min price: "above 1000", "over rs 1500", "more than 500", "min 500", ">= 500"
  const abovePrefixPattern =
    /(?:\b(?:above|over|more\s+than|greater\s+than|min(?:imum)?|starting(?:\s+from|\s+at)?)\b|>=|>)\s*(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?(?:\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?|\/-))?/gi
  working = working.replace(abovePrefixPattern, (_, rawNum, kSuffix) => {
    const val = parseNumericToken(rawNum, kSuffix)
    if (val !== undefined) {
      minPrice = minPrice !== undefined ? Math.max(minPrice, val) : val
    }
    return " "
  })

  // 5. Suffix min price: "500 above", "1000 onwards"
  const aboveSuffixPattern =
    /(?:rs\.?|inr|₹)?\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|₹|rupees?|ruppees?|ruppes?|rupes?)?\s*\b(?:above|over|and\s+above|onwards|or\s+more)\b/gi
  working = working.replace(aboveSuffixPattern, (_, rawNum, kSuffix) => {
    const val = parseNumericToken(rawNum, kSuffix)
    if (val !== undefined) {
      minPrice = minPrice !== undefined ? Math.max(minPrice, val) : val
    }
    return " "
  })

  // 6. Currency-tagged standalone number fallback (e.g. "shirt rs 500" -> treat as max budget if no constraint yet)
  const standaloneCurrencyPattern =
    /(?:\b(?:rs\.?|inr)\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\b|₹\s*(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?|\b(\d+(?:,\d+)*(?:\.\d+)?)\s*(k)?\s*(?:rs\.?|inr|rupees?|ruppees?|ruppes?|rupes?|\/-)\b)/gi
  working = working.replace(standaloneCurrencyPattern, (_, a, ak, b, bk, c, ck) => {
    const val = parseNumericToken(a || b || c, ak || bk || ck)
    if (val !== undefined && maxPrice === undefined && minPrice === undefined) {
      maxPrice = val
    }
    return " "
  })

  const rawTokens = tokenize(working)
  const colors = new Set<string>()
  const garments = new Set<string>()
  const materials = new Set<string>()
  const sizes = new Set<string>()
  const meaningfulTokens: string[] = []

  const normalizedRawTokens = tokenize(rawQuery)
  const hasSizeContext = normalizedRawTokens.includes("size") || normalizedRawTokens.includes("sizes")

  for (const token of rawTokens) {
    if (stopWords.has(token)) continue

    let matchedColor = false
    for (const [colorKey, aliases] of Object.entries(colorAliases)) {
      if (aliases.some((alias) => normalizeText(alias) === token)) {
        colors.add(colorKey)
        matchedColor = true
      }
    }

    for (const [garmentKey, aliases] of Object.entries(garmentAliases)) {
      if (aliases.some((alias) => normalizeText(alias) === token)) {
        garments.add(garmentKey)
      }
    }

    for (const [matKey, aliases] of Object.entries(materialAliases)) {
      if (aliases.some((alias) => normalizeText(alias) === token)) {
        materials.add(matKey)
      }
    }

    if (
      sizeTokens.has(token) &&
      (hasSizeContext || /^(xs|xxl|2xl|3xl|4xl|xl)$/i.test(token))
    ) {
      sizes.add(token.toUpperCase())
      continue
    }

    if (!matchedColor && /^\d+$/.test(token) && !sizeTokens.has(token)) {
      // Bare number like "500" if user typed "shirt 500" -> treat as max price hint if no other constraint
      const numeric = Number(token)
      if (numeric >= 50 && maxPrice === undefined && minPrice === undefined) {
        maxPrice = numeric
        continue
      }
    }

    meaningfulTokens.push(token)
  }

  return {
    rawQuery: rawQuery.trim(),
    normalizedQuery: normalizeText(rawQuery),
    cleanedQuery: meaningfulTokens.join(" ").trim(),
    minPrice,
    maxPrice,
    colors: Array.from(colors),
    garments: Array.from(garments),
    materials: Array.from(materials),
    sizes: Array.from(sizes),
    tokens: Array.from(new Set(meaningfulTokens)),
  }
}

function levenshtein(a: string, b: string) {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  const dp = Array.from({ length: a.length + 1 }, (_, index) => [index])
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost)
    }
  }
  return dp[a.length][b.length]
}

function stemSingular(token: string) {
  if (token.length > 4 && token.endsWith("es")) return token.slice(0, -2)
  if (token.length > 3 && token.endsWith("s")) return token.slice(0, -1)
  return token
}

function fuzzyTokenMatch(token: string, corpusTokens: string[]) {
  if (!token) return false
  const stem = stemSingular(token)
  if (corpusTokens.includes(token) || corpusTokens.includes(stem)) return true
  for (const candidate of corpusTokens) {
    if (!candidate) continue
    const candStem = stemSingular(candidate)
    if (
      candidate === stem ||
      candStem === stem ||
      candidate.startsWith(token) ||
      (token.length >= 4 && token.startsWith(candidate) && candidate.length >= 3)
    ) {
      return true
    }
    if (token.length >= 4 && candidate.length >= 4) {
      const distance = levenshtein(token, candidate)
      const threshold = token.length <= 5 ? 1 : 2
      if (distance <= threshold) return true
    }
  }
  return false
}

function getProductCorpus(product: ProductLike) {
  const colorList = [
    product.color || "",
    ...toStringArray(product.colors),
    ...toColorImageKeys(product.colorImages),
  ]
  const joined = [
    product.name,
    product.description || "",
    product.category || "",
    product.subcategory || "",
    product.material || "",
    product.clothType || "",
    product.size || "",
    ...colorList,
    ...toStringArray(product.tags),
    ...toStringArray(product.highlights),
  ].join(" ")

  const colorText = normalizeText(colorList.join(" "))
  const colorTokens = tokenize(colorList.join(" "))
  const titleAndCategoryText = normalizeText(
    [product.name, product.category || "", product.subcategory || ""].join(" "),
  )
  const titleAndCategoryTokens = tokenize(
    [product.name, product.category || "", product.subcategory || ""].join(" "),
  )

  return {
    normalized: normalizeText(joined),
    tokens: tokenize(joined),
    colorText,
    colorTokens,
    titleAndCategoryText,
    titleAndCategoryTokens,
    sizeTokens: tokenize(product.size || ""),
  }
}

export function getCandidateSearchTerms(parsed: ParsedSmartSearchQuery): string[] {
  const terms = new Set<string>()
  for (const token of parsed.tokens) {
    terms.add(token)
    terms.add(stemSingular(token))
  }
  for (const colorKey of parsed.colors) {
    terms.add(colorKey)
    for (const alias of colorAliases[colorKey] || []) {
      const norm = normalizeText(alias)
      if (/^[a-z0-9]+$/.test(norm)) terms.add(norm)
    }
  }
  for (const garmentKey of parsed.garments) {
    terms.add(garmentKey)
    for (const alias of garmentAliases[garmentKey] || []) {
      const norm = normalizeText(alias)
      if (/^[a-z0-9]+$/.test(norm)) terms.add(norm)
    }
  }
  for (const matKey of parsed.materials) {
    terms.add(matKey)
    for (const alias of materialAliases[matKey] || []) {
      const norm = normalizeText(alias)
      if (/^[a-z0-9]+$/.test(norm)) terms.add(norm)
    }
  }
  return Array.from(terms).filter((term) => term.length >= 2).slice(0, 14)
}

export function buildSmartProductPrismaWhere(rawQuery: string) {
  const parsed = parseSmartSearchQuery(rawQuery)
  const andClauses: Array<Record<string, unknown>> = [{ isActive: true }]

  if (parsed.minPrice !== undefined || parsed.maxPrice !== undefined) {
    andClauses.push({
      price: {
        ...(parsed.minPrice !== undefined ? { gte: parsed.minPrice } : {}),
        ...(parsed.maxPrice !== undefined ? { lte: parsed.maxPrice } : {}),
      },
    })
  }

  const candidateTerms = getCandidateSearchTerms(parsed)
  if (candidateTerms.length > 0) {
    andClauses.push({
      OR: candidateTerms.flatMap((term) => [
        { name: { contains: term, mode: "insensitive" as const } },
        { description: { contains: term, mode: "insensitive" as const } },
        { category: { contains: term, mode: "insensitive" as const } },
        { subcategory: { contains: term, mode: "insensitive" as const } },
        { material: { contains: term, mode: "insensitive" as const } },
        { clothType: { contains: term, mode: "insensitive" as const } },
        { color: { contains: term, mode: "insensitive" as const } },
      ]),
    })
  }

  return { parsed, where: { AND: andClauses } }
}

function productMatchesColorGroup(corpus: ReturnType<typeof getProductCorpus>, colorKey: string) {
  const aliases = colorAliases[colorKey] || [colorKey]
  for (const alias of aliases) {
    const norm = normalizeText(alias)
    if (!norm) continue
    if (corpus.colorTokens.includes(norm) || corpus.tokens.includes(norm)) {
      return norm === colorKey ? 2 : 1
    }
  }
  return 0
}

function productMatchesTokenOrIntent(
  corpus: ReturnType<typeof getProductCorpus>,
  token: string,
  parsed: ParsedSmartSearchQuery,
) {
  // Check direct or stem match in product corpus
  if (fuzzyTokenMatch(token, corpus.tokens)) return true

  // Check if token belongs to a garment alias group and matches an alias in the product
  for (const garmentKey of parsed.garments) {
    const aliases = garmentAliases[garmentKey] || []
    if (aliases.some((alias) => normalizeText(alias) === token)) {
      if (
        aliases.some((alias) => {
          const norm = normalizeText(alias)
          return corpus.tokens.includes(norm) || corpus.titleAndCategoryText.includes(norm)
        })
      ) {
        return true
      }
    }
  }

  // Check material alias group
  for (const matKey of parsed.materials) {
    const aliases = materialAliases[matKey] || []
    if (aliases.some((alias) => normalizeText(alias) === token)) {
      if (aliases.some((alias) => corpus.tokens.includes(normalizeText(alias)))) {
        return true
      }
    }
  }

  return false
}

export function evaluateProductSmartMatch(product: ProductLike, parsed: ParsedSmartSearchQuery) {
  const price = typeof product.price === "number" ? product.price : null
  if (parsed.minPrice !== undefined && (price === null || price < parsed.minPrice)) {
    return { matchesAll: false, matchedAny: false, score: 0 }
  }
  if (parsed.maxPrice !== undefined && (price === null || price > parsed.maxPrice)) {
    return { matchesAll: false, matchedAny: false, score: 0 }
  }

  const hasAttributeCriteria =
    parsed.colors.length > 0 ||
    parsed.tokens.length > 0 ||
    parsed.sizes.length > 0

  if (!hasAttributeCriteria) {
    // Price-only query like "under 500 rupees"
    if (parsed.minPrice !== undefined || parsed.maxPrice !== undefined) {
      return { matchesAll: true, matchedAny: true, score: 50 }
    }
    return { matchesAll: false, matchedAny: false, score: 0 }
  }

  const corpus = getProductCorpus(product)
  let score = 0
  let requiredGroups = 0
  let matchedGroups = 0

  if (parsed.cleanedQuery && normalizeText(product.name).includes(parsed.cleanedQuery)) {
    score += 45
  }
  if (parsed.cleanedQuery && normalizeText(product.category || "").includes(parsed.cleanedQuery)) {
    score += 24
  }

  // Color intent check
  if (parsed.colors.length > 0) {
    requiredGroups += 1
    let bestColorMatch = 0
    for (const colorKey of parsed.colors) {
      const strength = productMatchesColorGroup(corpus, colorKey)
      if (strength > bestColorMatch) bestColorMatch = strength
    }
    if (bestColorMatch > 0) {
      matchedGroups += 1
      score += bestColorMatch === 2 ? 32 : 20
    }
  }

  // Size intent check
  if (parsed.sizes.length > 0) {
    requiredGroups += 1
    const sizeMatched = parsed.sizes.some(
      (s) =>
        corpus.sizeTokens.includes(s.toLowerCase()) ||
        corpus.tokens.includes(s.toLowerCase()),
    )
    if (sizeMatched) {
      matchedGroups += 1
      score += 18
    }
  }

  // Keyword tokens (excluding color words already checked)
  const nonColorTokens = parsed.tokens.filter((token) => {
    for (const colorKey of parsed.colors) {
      if ((colorAliases[colorKey] || []).some((alias) => normalizeText(alias) === token)) {
        return false
      }
    }
    return true
  })

  for (const token of nonColorTokens) {
    requiredGroups += 1
    if (productMatchesTokenOrIntent(corpus, token, parsed)) {
      matchedGroups += 1
      if (fuzzyTokenMatch(token, corpus.titleAndCategoryTokens)) {
        score += 25
      } else {
        score += 12
      }
    }
  }

  const matchesAll = requiredGroups > 0 && matchedGroups === requiredGroups
  const matchedAny = matchedGroups > 0
  if (matchesAll) score += 100

  return { matchesAll, matchedAny, score }
}

export function filterAndRankProducts<T extends ProductLike>(products: T[], rawQuery: string): T[] {
  const parsed = parseSmartSearchQuery(rawQuery)
  const evaluated = products
    .map((product) => ({
      product,
      evalResult: evaluateProductSmartMatch(product, parsed),
    }))
    .filter((entry) => entry.evalResult.score > 0)

  const exactMatches = evaluated.filter((entry) => entry.evalResult.matchesAll)
  const pool =
    exactMatches.length > 0
      ? exactMatches
      : parsed.tokens.length > 0 || parsed.colors.length > 0
        ? evaluated.filter((entry) => {
            // Do not leak unrelated price-only hits when user asked for specific garment/color
            return entry.evalResult.matchedAny
          })
        : evaluated

  return pool
    .sort((a, b) => {
      if (b.evalResult.score !== a.evalResult.score) return b.evalResult.score - a.evalResult.score
      const timeA = a.product.createdAt ? new Date(a.product.createdAt).getTime() : 0
      const timeB = b.product.createdAt ? new Date(b.product.createdAt).getTime() : 0
      return timeB - timeA
    })
    .map((entry) => entry.product)
}

export function scoreProductSearch(product: ProductLike, query: string) {
  const parsed = parseSmartSearchQuery(query)
  const result = evaluateProductSmartMatch(product, parsed)
  return result.matchesAll ? result.score : result.matchedAny ? Math.floor(result.score / 2) : 0
}

export function scoreBlogSearch(blog: BlogLike, query: string) {
  const normalizedQuery = normalizeText(query)
  const queryTokens = tokenize(query)
  if (!normalizedQuery || queryTokens.length === 0) return 0

  const corpusText = [blog.title, blog.excerpt || "", blog.category || "", blog.contentHtml || ""].join(" ")
  const corpusTokens = tokenize(corpusText)
  let score = 0

  if (normalizeText(blog.title).includes(normalizedQuery)) score += 30
  if ((blog.category || "").toLowerCase().includes(normalizedQuery)) score += 12
  if ((blog.excerpt || "").toLowerCase().includes(normalizedQuery)) score += 10

  for (const token of queryTokens) {
    if (fuzzyTokenMatch(token, corpusTokens)) score += 6
  }

  return score
}
