export function getStatusRowClass(status?: string | null): string {
  const s = (status || "").toUpperCase()
  if (["PENDING", "OPEN"].includes(s)) {
    return "bg-amber-50/70 hover:bg-amber-100/70 dark:bg-amber-950/20 dark:hover:bg-amber-950/35"
  }
  if (["ASSIGNED", "CONFIRMED", "APPROVED"].includes(s)) {
    return "bg-sky-50/70 hover:bg-sky-100/70 dark:bg-sky-950/20 dark:hover:bg-sky-950/35"
  }
  if (["STITCHING", "PROCESSING", "IN_REVIEW"].includes(s)) {
    return "bg-indigo-50/70 hover:bg-indigo-100/70 dark:bg-indigo-950/20 dark:hover:bg-indigo-950/35"
  }
  if (["QC", "SHIPPED", "OUT_FOR_DELIVERY"].includes(s)) {
    return "bg-purple-50/70 hover:bg-purple-100/70 dark:bg-purple-950/20 dark:hover:bg-purple-950/35"
  }
  if (["COMPLETED", "DELIVERED", "PAID", "RESOLVED", "ACTIVE"].includes(s)) {
    return "bg-emerald-50/70 hover:bg-emerald-100/70 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/35"
  }
  if (["CANCELLED", "FAILED", "REJECTED", "INACTIVE", "SUSPENDED"].includes(s)) {
    return "bg-rose-50/70 hover:bg-rose-100/70 dark:bg-rose-950/20 dark:hover:bg-rose-950/35"
  }
  return ""
}
