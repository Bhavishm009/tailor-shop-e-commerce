const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

export type DateInput = Date | string | number | null | undefined

function toValidDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n)
}

/** Formats as "12 Jan 2026" */
export function formatDisplayDate(value: DateInput, fallback = "-"): string {
  const d = toValidDate(value)
  if (!d) return fallback
  return `${pad2(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** Formats as "12 Jan 2026, 09:30 PM" */
export function formatDisplayDateTime(value: DateInput, fallback = "-"): string {
  const d = toValidDate(value)
  if (!d) return fallback
  const hours24 = d.getHours()
  const ampm = hours24 >= 12 ? "PM" : "AM"
  const hours12 = hours24 % 12 || 12
  return `${formatDisplayDate(d)}, ${pad2(hours12)}:${pad2(d.getMinutes())} ${ampm}`
}

/** Formats as "5 mins ago", "2 hours ago", or "12 Jan 2026" after 7 days */
export function formatTimeAgoOrDate(value: DateInput, fallback = "-"): string {
  const d = toValidDate(value)
  if (!d) return fallback
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000)
  if (diffSec < 60 && diffSec >= 0) return "Just now"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin >= 1 && diffMin < 60) return `${diffMin} min${diffMin > 1 ? "s" : ""} ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr >= 1 && diffHr < 24) return `${diffHr} hour${diffHr > 1 ? "s" : ""} ago`
  const diffDays = Math.floor(diffHr / 24)
  if (diffDays >= 1 && diffDays <= 7) return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`
  return formatDisplayDate(d, fallback)
}
