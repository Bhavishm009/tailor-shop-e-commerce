export type SelectedSpecialRequirement = {
  id?: string
  name: string
  extraPrice?: number
}

export function normalizeSelectedSpecialRequirements(raw: unknown): SelectedSpecialRequirement[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: SelectedSpecialRequirement[] = []

  for (const item of raw) {
    if (typeof item === "string") {
      const name = item.trim()
      if (!name) continue
      const key = name.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      result.push({ name, extraPrice: 0 })
      continue
    }
    if (item && typeof item === "object") {
      const obj = item as { id?: unknown; name?: unknown; extraPrice?: unknown }
      const name = typeof obj.name === "string" ? obj.name.trim() : ""
      if (!name) continue
      const key = typeof obj.id === "string" && obj.id.trim() ? `id:${obj.id.trim()}` : `name:${name.toLowerCase()}`
      if (seen.has(key)) continue
      seen.add(key)
      const parsedPrice = Number(obj.extraPrice)
      result.push({
        ...(typeof obj.id === "string" && obj.id.trim() ? { id: obj.id.trim() } : {}),
        name,
        extraPrice: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0,
      })
    }
  }

  return result
}

export async function resolveOrderSpecialRequirements(
  lookupByIds: (ids: string[]) => Promise<Array<{ id: string; name: string; extraPrice: number }>>,
  raw: unknown,
  opts?: { allowCustomPrice?: boolean },
): Promise<{ items: SelectedSpecialRequirement[]; extraTotal: number }> {
  const normalized = normalizeSelectedSpecialRequirements(raw)
  if (normalized.length === 0) return { items: [], extraTotal: 0 }

  const ids = normalized.map((i) => i.id).filter((id): id is string => Boolean(id))
  const dbRows = ids.length > 0 ? await lookupByIds(ids) : []
  const byId = new Map(dbRows.map((row) => [row.id, row]))

  const resolved: SelectedSpecialRequirement[] = []
  const seen = new Set<string>()
  for (const item of normalized) {
    if (item.id && byId.has(item.id)) {
      const row = byId.get(item.id)!
      const key = `id:${row.id}`
      if (seen.has(key)) continue
      seen.add(key)
      resolved.push({
        id: row.id,
        name: row.name,
        extraPrice: row.extraPrice > 0 ? row.extraPrice : 0,
      })
    } else if (!item.id) {
      const key = `name:${item.name.toLowerCase()}`
      if (seen.has(key)) continue
      seen.add(key)
      resolved.push({
        name: item.name,
        extraPrice: opts?.allowCustomPrice && item.extraPrice && item.extraPrice > 0 ? item.extraPrice : 0,
      })
    }
  }

  const extraTotal = resolved.reduce((sum, r) => sum + (r.extraPrice || 0), 0)
  return { items: resolved, extraTotal }
}

export function formatSpecialRequirementsSummary(raw: unknown): string {
  const list = normalizeSelectedSpecialRequirements(raw)
  if (list.length === 0) return ""
  return list
    .map((r) => (r.extraPrice && r.extraPrice > 0 ? `${r.name} (+Rs. ${r.extraPrice})` : r.name))
    .join(", ")
}
