"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { MessageSquare } from "lucide-react"
import { usePermissions } from "@/hooks/use-permissions"

type ComplaintRow = {
  id: string
  title: string
  details: string
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "REJECTED"
  adminNote?: string | null
  createdAt: string
  raisedBy: { id: string; name: string; email: string }
  handledBy?: { id: string; name: string } | null
  stitchingOrder: { id: string; stitchingService: string; status: string; price: number }
}

export default function CustomerCareComplaintsPage() {
  const { can } = usePermissions()
  const canEdit = can("complaints", "edit")
  const [complaints, setComplaints] = useState<ComplaintRow[]>([])
  const [loading, setLoading] = useState(true)
  const [notes, setNotes] = useState<Record<string, string>>({})

  const loadComplaints = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/customer-care/complaints", { cache: "no-store" })
      if (res.ok) {
        const rows = (await res.json()) as ComplaintRow[]
        setComplaints(rows)
        const initNotes: Record<string, string> = {}
        for (const row of rows) initNotes[row.id] = row.adminNote || ""
        setNotes(initNotes)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadComplaints()
  }, [loadComplaints])

  const updateStatus = async (orderId: string, complaintId: string, status: ComplaintRow["status"]) => {
    const res = await fetch(`/api/orders/${orderId}/complaints/${complaintId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adminNote: notes[complaintId] || "" }),
    })
    if (!res.ok) {
      toast.error("Failed to update complaint")
      return
    }
    toast.success(`Complaint marked ${status}`)
    await loadComplaints()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Resolution Desk</p>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Complaints & Returns</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review fit issues, coordinate alterations, and update resolution notes for customers.
        </p>
      </div>

      {loading ? (
        <Card className="p-6 text-sm text-muted-foreground">Loading complaints...</Card>
      ) : complaints.length === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">No complaints filed yet.</Card>
      ) : (
        <div className="space-y-4">
          {complaints.map((item) => (
            <Card key={item.id} className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold">{item.title}</h2>
                    <Badge variant={item.status === "OPEN" ? "destructive" : "secondary"}>{item.status}</Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Order ST-{item.stitchingOrder.id.slice(-6).toUpperCase()} ({item.stitchingOrder.stitchingService}) •{" "}
                    {item.raisedBy.name} ({item.raisedBy.email})
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/customer-care/chats?orderId=${item.stitchingOrder.id}`}>
                    <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                    Open Chat
                  </Link>
                </Button>
              </div>

              <p className="text-sm text-foreground/90">{item.details}</p>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  value={notes[item.id] || ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  placeholder="Resolution note for customer & tailor..."
                  className="flex-1"
                />
                {canEdit ? (
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => void updateStatus(item.stitchingOrder.id, item.id, "IN_REVIEW")}>
                      In Review
                    </Button>
                    <Button size="sm" onClick={() => void updateStatus(item.stitchingOrder.id, item.id, "RESOLVED")}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="destructive" onClick={() => void updateStatus(item.stitchingOrder.id, item.id, "REJECTED")}>
                      Reject
                    </Button>
                  </div>
                ) : null}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
