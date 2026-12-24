import { db } from "@/lib/db"
import { normalizeUserRoles } from "@/lib/role-routes"
import { roleWhere } from "@/lib/role-queries"

export type StaffPayoutMeta = {
  method: string
  reference?: string | null
  note?: string | null
  paidById?: string | null
  paidByName?: string | null
}

export type StaffPayoutTransaction = {
  id: string
  staffId: string
  staffName: string
  staffEmail: string
  staffRole: "TAILOR" | "CUTTER"
  paymentType: "ORDER_PAYOUT" | "ADVANCE"
  targetType: "ASSIGNMENT" | "CUTTER_ORDER" | "ADVANCE"
  targetId: string
  orderId?: string | null
  orderCode?: string | null
  service?: string | null
  customerName?: string | null
  amount: number
  orderTotalDue?: number | null
  orderPaidAfter?: number | null
  orderPendingAfter?: number | null
  method: string
  reference?: string | null
  note?: string | null
  paidById?: string | null
  paidByName?: string | null
  createdAt: string
}

export type StaffPayoutJobRow = {
  id: string
  rowType: "TAILOR_ASSIGNMENT" | "CUTTER_ORDER"
  targetId: string
  tailorId: string
  tailorName: string
  tailorEmail: string
  staffRole: "TAILOR" | "CUTTER"
  orderId: string
  orderCode: string
  service: string
  customerName: string
  orderStatus: string
  totalDue: number
  paidAmount: number
  pendingAmount: number
  payoutStatus: "PENDING" | "APPROVED" | "PAID"
  assignedAt: string
  paidAt: string | null
  payments: Array<{
    id: string
    amount: number
    method: string
    reference?: string | null
    note?: string | null
    paidByName?: string | null
    createdAt: string
  }>
}

export type StaffPayoutSummary = {
  id: string
  name: string
  email: string
  phone?: string | null
  role: "TAILOR" | "CUTTER"
  specializations: string
  totalAssigned: number
  completed: number
  totalPayout: number
  paid: number
  advancePaid: number
  totalPaidWithAdvance: number
  pending: number
  paymentCount: number
  lastPaidAt: string | null
}

const META_PREFIX = "PAYOUT_META:"

export function serializePayoutMeta(meta: Partial<StaffPayoutMeta>): string {
  return `${META_PREFIX}${JSON.stringify({
    method: (meta.method || "CASH").trim().toUpperCase(),
    reference: meta.reference?.trim() || null,
    note: meta.note?.trim() || null,
    paidById: meta.paidById || null,
    paidByName: meta.paidByName || null,
  })}`
}

export function parsePayoutMeta(raw: string | null | undefined): StaffPayoutMeta {
  if (!raw || !raw.startsWith(META_PREFIX)) {
    return { method: "RECORDED", reference: null, note: null, paidById: null, paidByName: null }
  }
  try {
    const parsed = JSON.parse(raw.slice(META_PREFIX.length)) as Partial<StaffPayoutMeta>
    return {
      method: parsed.method || "CASH",
      reference: parsed.reference || null,
      note: parsed.note || null,
      paidById: parsed.paidById || null,
      paidByName: parsed.paidByName || null,
    }
  } catch {
    return { method: "RECORDED", reference: null, note: null, paidById: null, paidByName: null }
  }
}

export function parseNoteTarget(note: string | null | undefined) {
  if (!note) return null
  if (note.startsWith("TAILOR_PAYOUT:")) {
    return { kind: "TAILOR_PAYOUT" as const, id: note.slice("TAILOR_PAYOUT:".length).trim() }
  }
  if (note.startsWith("CUTTER_PAYOUT:")) {
    return { kind: "CUTTER_PAYOUT" as const, id: note.slice("CUTTER_PAYOUT:".length).trim() }
  }
  if (note.startsWith("TAILOR_ADVANCE:")) {
    return { kind: "ADVANCE" as const, id: note.slice("TAILOR_ADVANCE:".length).trim() }
  }
  if (note.startsWith("CUTTER_ADVANCE:")) {
    return { kind: "ADVANCE" as const, id: note.slice("CUTTER_ADVANCE:".length).trim() }
  }
  return null
}

export async function loadUnifiedStaffPayoutLedger(filterUserId?: string) {
  const [staffUsers, assignments, cutterOrders, services, allStaffPayments] = await Promise.all([
    db.user.findMany({
      where: {
        ...roleWhere(["TAILOR", "CUTTER"]),
        ...(filterUserId ? { id: filterUserId } : {}),
      },
      include: {
        tailorProfile: {
          select: { specializations: true, isActive: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.assignment.findMany({
      where: filterUserId ? { tailorId: filterUserId } : undefined,
      include: {
        tailor: {
          select: { id: true, name: true, email: true, phone: true, role: true, roles: true },
        },
        stitchingOrder: {
          select: {
            id: true,
            stitchingService: true,
            status: true,
            createdAt: true,
            customer: { select: { name: true } },
          },
        },
      },
      orderBy: { assignedAt: "desc" },
    }),
    db.stitchingOrder.findMany({
      where: {
        cutterId: filterUserId ? filterUserId : { not: null },
      },
      include: {
        customer: { select: { name: true } },
        assignment: { select: { tailorId: true } },
      },
      orderBy: { cutAt: "desc" },
    }),
    db.stitchingService.findMany({
      select: { key: true, name: true, cutterRate: true, tailorRate: true },
    }),
    db.payment.findMany({
      where: {
        status: "COMPLETED",
        ...(filterUserId ? { customerId: filterUserId } : {}),
        OR: [
          { notes: { startsWith: "TAILOR_PAYOUT:" } },
          { notes: { startsWith: "CUTTER_PAYOUT:" } },
          { notes: { startsWith: "TAILOR_ADVANCE:" } },
          { notes: { startsWith: "CUTTER_ADVANCE:" } },
        ],
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        customerId: true,
        amount: true,
        notes: true,
        stripePaymentId: true,
        createdAt: true,
      },
    }),
  ])

  const staffById = new Map<
    string,
    {
      id: string
      name: string
      email: string
      phone?: string | null
      role: "TAILOR" | "CUTTER"
      specializations: string
    }
  >()

  for (const u of staffUsers) {
    const roles = normalizeUserRoles(u.role, u.roles)
    staffById.set(u.id, {
      id: u.id,
      name: u.name,
      email: u.email || "",
      phone: u.phone,
      role: roles.includes("CUTTER") && !roles.includes("TAILOR") ? "CUTTER" : "TAILOR",
      specializations: u.tailorProfile?.specializations || "",
    })
  }

  const serviceByKey = new Map<string, { cutterRate: number; tailorRate: number }>()
  const serviceByName = new Map<string, { cutterRate: number; tailorRate: number }>()
  for (const s of services) {
    serviceByKey.set(s.key.toLowerCase(), { cutterRate: s.cutterRate, tailorRate: s.tailorRate })
    serviceByName.set(s.name.toLowerCase(), { cutterRate: s.cutterRate, tailorRate: s.tailorRate })
  }

  const paymentsByAssignment = new Map<string, StaffPayoutJobRow["payments"]>()
  const paymentsByCutterOrder = new Map<string, StaffPayoutJobRow["payments"]>()
  const advanceByStaff = new Map<string, number>()

  for (const payment of allStaffPayments) {
    const target = parseNoteTarget(payment.notes)
    if (!target || !target.id) continue
    const meta = parsePayoutMeta(payment.stripePaymentId)
    const entry = {
      id: payment.id,
      amount: payment.amount,
      method: meta.method,
      reference: meta.reference,
      note: meta.note,
      paidByName: meta.paidByName,
      createdAt: payment.createdAt.toISOString(),
    }

    if (target.kind === "TAILOR_PAYOUT") {
      if (!paymentsByAssignment.has(target.id)) paymentsByAssignment.set(target.id, [])
      paymentsByAssignment.get(target.id)!.push(entry)
    } else if (target.kind === "CUTTER_PAYOUT") {
      if (!paymentsByCutterOrder.has(target.id)) paymentsByCutterOrder.set(target.id, [])
      paymentsByCutterOrder.get(target.id)!.push(entry)
    } else if (target.kind === "ADVANCE") {
      advanceByStaff.set(payment.customerId, (advanceByStaff.get(payment.customerId) || 0) + payment.amount)
    }
  }

  const summaryMap = new Map<string, StaffPayoutSummary>()
  for (const u of staffById.values()) {
    summaryMap.set(u.id, {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      specializations: u.specializations,
      totalAssigned: 0,
      completed: 0,
      totalPayout: 0,
      paid: 0,
      advancePaid: 0,
      totalPaidWithAdvance: 0,
      pending: 0,
      paymentCount: 0,
      lastPaidAt: null,
    })
  }

  const ensureSummary = (u: {
    id: string
    name: string
    email?: string | null
    phone?: string | null
    role: string
  }) => {
    if (!summaryMap.has(u.id)) {
      summaryMap.set(u.id, {
        id: u.id,
        name: u.name,
        email: u.email || "",
        phone: u.phone,
        role: u.role === "CUTTER" ? "CUTTER" : "TAILOR",
        specializations: "",
        totalAssigned: 0,
        completed: 0,
        totalPayout: 0,
        paid: 0,
        advancePaid: 0,
        totalPaidWithAdvance: 0,
        pending: 0,
        paymentCount: 0,
        lastPaidAt: null,
      })
    }
    return summaryMap.get(u.id)!
  }

  const jobRows: StaffPayoutJobRow[] = []

  // 1. Tailor Assignments
  for (const assignment of assignments) {
    const staffRole: "TAILOR" | "CUTTER" = assignment.tailor.role === "CUTTER" ? "CUTTER" : "TAILOR"
    const summary = ensureSummary({ ...assignment.tailor, role: staffRole })
    const rawPayments = (paymentsByAssignment.get(assignment.id) || []).slice().reverse()
    const totalDue = assignment.payoutAmount
    const paidAmount = rawPayments.reduce((sum, p) => sum + p.amount, 0)
    const pendingAmount = Math.max(0, totalDue - paidAmount)
    const computedStatus: "PENDING" | "APPROVED" | "PAID" =
      totalDue > 0 && pendingAmount <= 0
        ? "PAID"
        : paidAmount > 0 || assignment.payoutStatus === "APPROVED"
          ? "APPROVED"
          : "PENDING"

    summary.totalAssigned += 1
    if (assignment.stitchingOrder.status === "COMPLETED" || assignment.stitchingOrder.status === "DELIVERED") {
      summary.completed += 1
    }
    summary.totalPayout += totalDue
    summary.paid += paidAmount
    summary.pending += pendingAmount

    jobRows.push({
      id: assignment.id,
      rowType: "TAILOR_ASSIGNMENT",
      targetId: assignment.id,
      tailorId: assignment.tailor.id,
      tailorName: assignment.tailor.name,
      tailorEmail: assignment.tailor.email || "",
      staffRole,
      orderId: assignment.stitchingOrder.id,
      orderCode: `ST-${assignment.stitchingOrder.id.slice(-6).toUpperCase()}`,
      service: assignment.stitchingOrder.stitchingService,
      customerName: assignment.stitchingOrder.customer?.name || "Customer",
      orderStatus: assignment.stitchingOrder.status,
      totalDue,
      paidAmount,
      pendingAmount,
      payoutStatus: computedStatus,
      assignedAt: assignment.assignedAt.toISOString(),
      paidAt: assignment.paidAt ? assignment.paidAt.toISOString() : rawPayments[0]?.createdAt || null,
      payments: rawPayments,
    })
  }

  // 2. Cutter Orders (from QR workflow StitchingOrder.cutterId)
  for (const order of cutterOrders) {
    if (!order.cutterId) continue
    // Avoid duplicating if the same user also owns the Assignment on this order
    if (order.assignment?.tailorId === order.cutterId) continue

    const cutterUser = staffById.get(order.cutterId) || {
      id: order.cutterId,
      name: order.cutterName || "Cutter",
      email: "",
      phone: null,
      role: "CUTTER" as const,
      specializations: "",
    }
    const summary = ensureSummary(cutterUser)

    const matchedSvc =
      (order.serviceKey ? serviceByKey.get(order.serviceKey.toLowerCase()) : undefined) ||
      serviceByName.get(order.stitchingService.toLowerCase())
    const totalDue = matchedSvc?.cutterRate ?? 0
    const rawPayments = (paymentsByCutterOrder.get(order.id) || []).slice().reverse()
    const paidAmount = rawPayments.reduce((sum, p) => sum + p.amount, 0)
    const pendingAmount = Math.max(0, totalDue - paidAmount)
    const isCuttingDone =
      Boolean(order.receivedBackAt) ||
      (Boolean(order.cutAt) &&
        ["STITCHING", "QC", "COMPLETED", "DELIVERED"].includes(order.status))
    const computedStatus: "PENDING" | "APPROVED" | "PAID" =
      totalDue > 0 && pendingAmount <= 0
        ? "PAID"
        : paidAmount > 0 || (isCuttingDone && pendingAmount > 0)
          ? "APPROVED"
          : "PENDING"

    summary.totalAssigned += 1
    if (isCuttingDone || order.status === "COMPLETED" || order.status === "DELIVERED") {
      summary.completed += 1
    }
    summary.totalPayout += totalDue
    summary.paid += paidAmount
    summary.pending += pendingAmount

    jobRows.push({
      id: `cutter-${order.id}`,
      rowType: "CUTTER_ORDER",
      targetId: order.id,
      tailorId: cutterUser.id,
      tailorName: cutterUser.name,
      tailorEmail: cutterUser.email,
      staffRole: "CUTTER",
      orderId: order.id,
      orderCode: `ST-${order.id.slice(-6).toUpperCase()}`,
      service: order.stitchingService,
      customerName: order.customer?.name || "Customer",
      orderStatus: order.status,
      totalDue,
      paidAmount,
      pendingAmount,
      payoutStatus: computedStatus,
      assignedAt: (order.cutAt || order.createdAt).toISOString(),
      paidAt: computedStatus === "PAID" ? rawPayments[0]?.createdAt || null : null,
      payments: rawPayments,
    })
  }

  // Apply advances & build complete chronological ledger
  for (const [staffId, advance] of advanceByStaff.entries()) {
    const summary = summaryMap.get(staffId)
    if (!summary) continue
    summary.advancePaid = advance
    summary.pending = Math.max(0, summary.pending - advance)
  }

  for (const summary of summaryMap.values()) {
    summary.totalPaidWithAdvance = summary.paid + summary.advancePaid
  }

  const jobByKey = new Map<string, StaffPayoutJobRow>()
  for (const row of jobRows) {
    const key = row.rowType === "TAILOR_ASSIGNMENT" ? `TAILOR_PAYOUT:${row.targetId}` : `CUTTER_PAYOUT:${row.targetId}`
    jobByKey.set(key, row)
  }

  const runningPaidByJob = new Map<string, number>()
  const paymentHistoryAsc: StaffPayoutTransaction[] = []

  for (const payment of allStaffPayments) {
    const target = parseNoteTarget(payment.notes)
    if (!target || !target.id) continue
    const meta = parsePayoutMeta(payment.stripePaymentId)
    const staffSummary = summaryMap.get(payment.customerId)
    const staff = staffSummary || staffById.get(payment.customerId)
    const staffRole: "TAILOR" | "CUTTER" =
      staff?.role === "CUTTER" || target.kind === "CUTTER_PAYOUT" || payment.notes?.startsWith("CUTTER_ADVANCE:")
        ? "CUTTER"
        : "TAILOR"

    if (staffSummary) {
      staffSummary.paymentCount += 1
      staffSummary.lastPaidAt = payment.createdAt.toISOString()
    }

    if (target.kind === "ADVANCE") {
      paymentHistoryAsc.push({
        id: payment.id,
        staffId: payment.customerId,
        staffName: staff?.name || "Staff",
        staffEmail: staff?.email || "",
        staffRole,
        paymentType: "ADVANCE",
        targetType: "ADVANCE",
        targetId: payment.customerId,
        orderId: null,
        orderCode: null,
        service: "Advance Payout",
        customerName: null,
        amount: payment.amount,
        orderTotalDue: null,
        orderPaidAfter: null,
        orderPendingAfter: null,
        method: meta.method,
        reference: meta.reference,
        note: meta.note,
        paidById: meta.paidById,
        paidByName: meta.paidByName,
        createdAt: payment.createdAt.toISOString(),
      })
      continue
    }

    const lookupKey = `${target.kind}:${target.id}`
    const job = jobByKey.get(lookupKey)
    const prevRunning = runningPaidByJob.get(lookupKey) || 0
    const nextRunning = prevRunning + payment.amount
    runningPaidByJob.set(lookupKey, nextRunning)

    paymentHistoryAsc.push({
      id: payment.id,
      staffId: payment.customerId,
      staffName: job?.tailorName || staff?.name || "Staff",
      staffEmail: job?.tailorEmail || staff?.email || "",
      staffRole,
      paymentType: "ORDER_PAYOUT",
      targetType: target.kind === "CUTTER_PAYOUT" ? "CUTTER_ORDER" : "ASSIGNMENT",
      targetId: target.id,
      orderId: job?.orderId || null,
      orderCode: job?.orderCode || null,
      service: job?.service || null,
      customerName: job?.customerName || null,
      amount: payment.amount,
      orderTotalDue: job?.totalDue ?? null,
      orderPaidAfter: nextRunning,
      orderPendingAfter: job ? Math.max(0, job.totalDue - nextRunning) : null,
      method: meta.method,
      reference: meta.reference,
      note: meta.note,
      paidById: meta.paidById,
      paidByName: meta.paidByName,
      createdAt: payment.createdAt.toISOString(),
    })
  }

  jobRows.sort((a, b) => new Date(b.assignedAt).getTime() - new Date(a.assignedAt).getTime())
  const paymentHistory = paymentHistoryAsc.reverse()
  const staffList = Array.from(summaryMap.values()).sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name))

  const totals = {
    pendingPayout: staffList.reduce((sum, item) => sum + item.pending, 0),
    paidPayout: staffList.reduce((sum, item) => sum + item.totalPaidWithAdvance, 0),
    totalAdvancePaid: staffList.reduce((sum, item) => sum + item.advancePaid, 0),
    assignmentCount: jobRows.length,
    tailorPending: staffList.filter((s) => s.role === "TAILOR").reduce((sum, item) => sum + item.pending, 0),
    cutterPending: staffList.filter((s) => s.role === "CUTTER").reduce((sum, item) => sum + item.pending, 0),
    paymentCount: paymentHistory.length,
  }

  return {
    tailors: staffList,
    assignments: jobRows,
    paymentHistory,
    totals,
  }
}
