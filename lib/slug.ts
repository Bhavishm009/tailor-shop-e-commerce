export function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}

export function getProductPath(product: { id: string; slug?: string | null }): string {
  const segment = (product.slug || "").trim() || product.id
  return `/products/${encodeURIComponent(segment)}`
}

export function getCanonicalProductUrl(
  baseUrl: string,
  product: { id: string; slug?: string | null; canonicalUrl?: string | null },
): string {
  const raw = (product.canonicalUrl || "").trim()
  if (raw && !raw.includes(".example.com")) {
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw
    return `${baseUrl}${raw.startsWith("/") ? raw : `/${raw}`}`
  }
  return `${baseUrl}${getProductPath(product)}`
}
