"use client"

import type { ReactNode } from "react"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"

type ResponsiveFilterModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  desktopContentClassName?: string
}

export function ResponsiveFilterModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: ResponsiveFilterModalProps) {
  if (!open) return null

  return (
    <div className="rounded-lg border border-border/70 bg-muted/25 p-4 space-y-3 animate-in fade-in-0 slide-in-from-top-1 duration-150">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          {footer}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => onOpenChange(false)}
            aria-label="Close filters"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
    </div>
  )
}
