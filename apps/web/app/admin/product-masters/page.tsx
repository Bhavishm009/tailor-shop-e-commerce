"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { RowActionsMenu } from "@/components/admin/row-actions-menu"
import { usePermissions } from "@/hooks/use-permissions"
import { toast } from "sonner"
import { Plus } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

type ProductMasterType = "CATEGORY" | "SUBCATEGORY" | "CLOTH_TYPE" | "MATERIAL" | "SIZE" | "COLOR"

type MasterItem = {
  id: string
  name: string
  type: ProductMasterType
  parentId?: string | null
  isActive: boolean
}

export default function ProductMastersPage() {
  const { can } = usePermissions()
  const canAdd = can("products", "add")
  const canEdit = can("products", "edit")
  const canDelete = can("products", "delete")
  const [items, setItems] = useState<MasterItem[]>([])
  const [name, setName] = useState("")
  const [type, setType] = useState<ProductMasterType>("CATEGORY")
  const [parentId, setParentId] = useState("")
  const [loading, setLoading] = useState(true)
  const [actingId, setActingId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/admin/product-masters?includeInactive=1", { cache: "no-store" })
      if (!response.ok) {
        toast.error("Failed to load product masters.")
        return
      }
      const data = (await response.json()) as MasterItem[]
      setItems(data)
    } catch {
      toast.error("Failed to load product masters.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const categories = items.filter((item) => item.type === "CATEGORY" && item.isActive)

  const [creating, setCreating] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)

  const create = async () => {
    setCreating(true)
    try {
      const response = await fetch("/api/admin/product-masters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, type, parentId: type === "SUBCATEGORY" ? parentId || null : null }),
      })
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toast.error(data.error || "Failed to create master.")
        return
      }
      toast.success(`Added ${name.trim()} (${type}).`)
      setName("")
      setParentId("")
      setAddModalOpen(false)
      await load()
    } finally {
      setCreating(false)
    }
  }

  const toggleActive = async (item: MasterItem) => {
    setActingId(item.id)
    try {
      const res = await fetch(`/api/admin/product-masters/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error || "Failed to update master status.")
        return
      }
      toast.success(item.isActive ? `${item.name} disabled.` : `${item.name} enabled.`)
      await load()
    } finally {
      setActingId(null)
    }
  }

  const remove = async (id: string) => {
    setActingId(id)
    try {
      const res = await fetch(`/api/admin/product-masters/${id}`, { method: "DELETE" })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        toast.error(data.error || "Failed to delete master.")
        return
      }
      toast.success("Master value deleted.")
      await load()
    } finally {
      setActingId(null)
    }
  }

  return (
    <div className="p-4 md:p-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-bold">Product Masters</h1>
        {canAdd ? (
          <Button onClick={() => setAddModalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Master Value
          </Button>
        ) : null}
      </div>

      <Dialog open={addModalOpen} onOpenChange={setAddModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Master Value</DialogTitle>
            <DialogDescription>Create a new category, subcategory, cloth type, material, size, or color.</DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void create()
            }}
            className="space-y-4"
          >
            <div className="space-y-1">
              <label htmlFor="master-name" className="text-sm font-medium">Name <span className="text-destructive">*</span></label>
              <Input id="master-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" required />
            </div>
            <div className="space-y-1">
              <label htmlFor="master-type" className="text-sm font-medium">Type <span className="text-destructive">*</span></label>
              <select id="master-type" className="h-10 w-full rounded-md border bg-background px-3" value={type} onChange={(e) => setType(e.target.value as ProductMasterType)}>
                <option value="CATEGORY">CATEGORY</option>
                <option value="SUBCATEGORY">SUBCATEGORY</option>
                <option value="CLOTH_TYPE">CLOTH_TYPE</option>
                <option value="MATERIAL">MATERIAL</option>
                <option value="SIZE">SIZE</option>
                <option value="COLOR">COLOR</option>
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="master-parent-category" className="text-sm font-medium">Parent Category</label>
              <select
                id="master-parent-category"
                className="h-10 w-full rounded-md border bg-background px-3"
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                disabled={type !== "SUBCATEGORY"}
              >
                <option value="">Parent Category</option>
                {categories.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating || loading || !name.trim()}>
                {creating ? <><Spinner className="mr-2 h-4 w-4" />Adding...</> : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Card className="p-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left border-b">
                <th className="py-2">Name</th>
                <th className="py-2">Type</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading
                ? Array.from({ length: 8 }).map((_, index) => (
                    <tr key={`skeleton-${index}`} className="border-b">
                      <td className="py-2"><Skeleton className="h-4 w-36" /></td>
                      <td className="py-2"><Skeleton className="h-4 w-24" /></td>
                      <td className="py-2"><Skeleton className="h-4 w-16" /></td>
                      <td className="py-2">
                        <div className="flex justify-end gap-2">
                          <Skeleton className="h-8 w-16" />
                          <Skeleton className="h-8 w-16" />
                        </div>
                      </td>
                    </tr>
                  ))
                : items.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="py-2">{item.name}</td>
                      <td className="py-2">{item.type}</td>
                      <td className="py-2">{item.isActive ? "Active" : "Inactive"}</td>
                      <td className="py-2">
                        <div className="flex justify-end">
                          <RowActionsMenu
                            loading={actingId === item.id}
                            items={[
                              ...(canEdit
                                ? [
                                    {
                                      label: item.isActive ? "Disable" : "Enable",
                                      onSelect: () => void toggleActive(item),
                                    },
                                  ]
                                : []),
                              ...(canDelete
                                ? [
                                    {
                                      label: "Delete",
                                      onSelect: () => void remove(item.id),
                                      destructive: true,
                                      separatorBefore: canEdit,
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
