"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { BookUser, Search, Smartphone, Upload } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"

type PhoneInputWithContactProps = {
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  onContactPicked?: (contact: { name?: string; phone: string }) => void
}

type ContactSelectResult = {
  name?: string[]
  tel?: string[]
}

type DirectoryContact = {
  id: string
  name: string
  phone: string
  source: "SHOP" | "VCARD"
}

function normalizePhone(rawPhone: string) {
  const digits = rawPhone.replace(/\D+/g, "")
  if (!digits) return ""
  return digits.length > 10 ? digits.slice(-10) : digits
}

function parseVCardContacts(vcfText: string): DirectoryContact[] {
  const cards = vcfText.split(/END:VCARD/i)
  const parsed: DirectoryContact[] = []
  const seen = new Set<string>()

  for (const card of cards) {
    const fnMatch = /^FN(?:;[^:]*)?:(.+)$/im.exec(card) || /^N(?:;[^:]*)?:(.+)$/im.exec(card)
    const rawName = (fnMatch?.[1] || "").replace(/;/g, " ").trim() || "Contact"
    const telMatches = card.matchAll(/^TEL(?:;[^:]*)?:(.+)$/gim)
    for (const m of telMatches) {
      const phone = normalizePhone(m[1] || "")
      if (!phone) continue
      const key = `${rawName.toLowerCase()}::${phone}`
      if (seen.has(key)) continue
      seen.add(key)
      parsed.push({
        id: `vcf_${parsed.length}_${phone}`,
        name: rawName,
        phone,
        source: "VCARD",
      })
    }
  }
  return parsed
}

export function PhoneInputWithContact({
  id,
  value,
  onChange,
  placeholder = "10-digit mobile number",
  className,
  onContactPicked,
}: PhoneInputWithContactProps) {
  const [nativeSupported, setNativeSupported] = useState(false)
  const [pickingNative, setPickingNative] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [loadingDirectory, setLoadingDirectory] = useState(false)
  const [directoryContacts, setDirectoryContacts] = useState<DirectoryContact[]>([])
  const [vcardContacts, setVcardContacts] = useState<DirectoryContact[]>([])
  const [search, setSearch] = useState("")
  const vcfInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (typeof window === "undefined") return
    const hasPicker =
      "contacts" in navigator &&
      typeof (navigator as Navigator & { contacts?: { select?: unknown } }).contacts?.select === "function"
    setNativeSupported(hasPicker)
  }, [])

  const applySelectedContact = (picked: { name?: string; phone: string }) => {
    onChange(picked.phone)
    onContactPicked?.(picked)
    setDialogOpen(false)
  }

  const pickFromNativeContacts = async () => {
    if (!nativeSupported || pickingNative) return
    setPickingNative(true)
    try {
      const contactApi = (navigator as Navigator & {
        contacts?: {
          select: (properties: Array<"name" | "tel">, options?: { multiple?: boolean }) => Promise<ContactSelectResult[]>
        }
      }).contacts

      if (!contactApi?.select) return
      const selected = await contactApi.select(["name", "tel"], { multiple: false })
      const first = selected?.[0]
      const phoneRaw = first?.tel?.[0] || ""
      const phone = normalizePhone(phoneRaw)
      if (!phone) {
        toast.error("Selected contact does not contain a phone number.")
        return
      }
      applySelectedContact({
        name: first?.name?.[0],
        phone,
      })
    } catch {
      toast.error("Could not open browser phone contacts. Try importing a .vcf contact or picking from shop contacts.")
    } finally {
      setPickingNative(false)
    }
  }

  const loadShopDirectoryContacts = async () => {
    setLoadingDirectory(true)
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" })
      if (!res.ok) return
      const list = (await res.json().catch(() => [])) as Array<{ id: string; name: string; phone?: string | null }>
      if (!Array.isArray(list)) return
      const mapped: DirectoryContact[] = []
      const seen = new Set<string>()
      for (const u of list) {
        const phone = normalizePhone(u.phone || "")
        if (!phone || seen.has(phone)) continue
        seen.add(phone)
        mapped.push({
          id: u.id,
          name: u.name || "User",
          phone,
          source: "SHOP",
        })
      }
      setDirectoryContacts(mapped)
    } catch {
      // ignore directory load error
    } finally {
      setLoadingDirectory(false)
    }
  }

  const openPickerModal = () => {
    setSearch("")
    setDialogOpen(true)
    if (directoryContacts.length === 0) {
      void loadShopDirectoryContacts()
    }
  }

  const combined = useMemo(() => {
    const q = search.trim().toLowerCase()
    const all = [...vcardContacts, ...directoryContacts]
    if (!q) return all.slice(0, 60)
    return all.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)).slice(0, 60)
  }, [directoryContacts, search, vcardContacts])

  return (
    <>
      <div className={`flex w-full min-w-0 items-center gap-2 ${className || ""}`}>
        <Input id={id} type="tel" className="min-w-0 flex-1" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        <Button
          type="button"
          variant="outline"
          className="shrink-0"
          onClick={() => (nativeSupported ? void pickFromNativeContacts() : openPickerModal())}
          disabled={pickingNative}
          title={nativeSupported ? "Pick from phone contacts" : "Pick contact from vCard (.vcf) or shop directory"}
        >
          {pickingNative ? <Spinner className="mr-1.5 h-3.5 w-3.5" /> : <BookUser className="mr-1.5 h-3.5 w-3.5" />}
          {pickingNative ? "Picking..." : "Pick Contact"}
        </Button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookUser className="h-4 w-4 text-accent" />
              Pick Contact Number
            </DialogTitle>
            <DialogDescription>
              Desktop browsers do not expose your local address book directly. Import a <code>.vcf</code> contact card or select from your saved shop directory below.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {nativeSupported ? (
                <Button type="button" size="sm" onClick={() => void pickFromNativeContacts()} disabled={pickingNative}>
                  <Smartphone className="mr-1.5 h-3.5 w-3.5" />
                  Phone Contacts
                </Button>
              ) : null}
              <Button type="button" size="sm" variant="outline" onClick={() => vcfInputRef.current?.click()}>
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Import Contact (.vcf)
              </Button>
              <input
                ref={vcfInputRef}
                type="file"
                accept=".vcf,text/vcard"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ""
                  if (!file) return
                  const text = await file.text()
                  const parsed = parseVCardContacts(text)
                  if (parsed.length === 0) {
                    toast.error("No phone numbers found in that .vcf file.")
                    return
                  }
                  setVcardContacts(parsed)
                  toast.success(`Loaded ${parsed.length} contact(s) from ${file.name}`)
                }}
              />
            </div>

            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or mobile..."
                className="pl-9"
              />
            </div>

            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-md border p-2">
              {loadingDirectory ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Spinner className="h-4 w-4" />
                  Loading contacts...
                </div>
              ) : combined.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No contacts found. Try importing a <code>.vcf</code> vCard file above.
                </p>
              ) : (
                combined.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => applySelectedContact({ name: item.name, phone: item.phone })}
                    className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-xs transition-colors hover:border-accent hover:bg-muted/40"
                  >
                    <div>
                      <p className="font-semibold text-foreground">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.source === "VCARD" ? "Imported vCard" : "Shop Directory"}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-accent">{item.phone}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
