import { format, formatDistanceToNow, isValid } from "date-fns"

export type DateInput = Date | string | number | null | undefined

function toValidDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null
  const date = value instanceof Date ? value : new Date(value)
  return isValid(date) ? date : null
}

/** Formats as "12 Jan 2026" */
export function formatDisplayDate(value: DateInput, fallback = "-"): string {
  const date = toValidDate(value)
  if (!date) return fallback
  return format(date, "dd MMM yyyy")
}

/** Formats as "12 Jan 2026, 09:30 PM" */
export function formatDisplayDateTime(value: DateInput, fallback = "-"): string {
  const date = toValidDate(value)
  if (!date) return fallback
  return format(date, "dd MMM yyyy, hh:mm a")
}

/** Formats as "09:30 PM" */
export function formatDisplayTime(value: DateInput, fallback = "-"): string {
  const date = toValidDate(value)
  if (!date) return fallback
  return format(date, "hh:mm a")
}

/** Formats as "5 minutes ago" for recent items or "12 Jan 2026" for older dates */
export function formatTimeAgoOrDate(value: DateInput, maxRelativeDays = 7, fallback = "-"): string {
  const date = toValidDate(value)
  if (!date) return fallback
  const diffMs = Math.abs(Date.now() - date.getTime())
  const maxMs = maxRelativeDays * 24 * 60 * 60 * 1000
  if (diffMs <= maxMs) {
    return formatDistanceToNow(date, { addSuffix: true })
  }
  return format(date, "dd MMM yyyy")
}
