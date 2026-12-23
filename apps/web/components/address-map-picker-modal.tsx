"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import { Crosshair, Loader2, MapPin, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export type PickedMapAddress = {
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  displayName?: string
  lat: number
  lng: number
}

type SearchSuggestion = {
  placeId: string
  displayName: string
  lat: number
  lng: number
  parsed: PickedMapAddress
}

function parseNominatimAddress(
  lat: number,
  lng: number,
  addr: Record<string, string | undefined>,
  displayName?: string,
): PickedMapAddress {
  const streetParts = [
    addr.house_number,
    addr.building,
    addr.road || addr.pedestrian || addr.residential,
    addr.neighbourhood || addr.suburb || addr.quarter,
  ].filter(Boolean)

  const street =
    streetParts.join(", ").trim() ||
    (displayName ? displayName.split(",").slice(0, 2).join(",").trim() : `${lat.toFixed(5)}, ${lng.toFixed(5)}`)
  const city = (addr.city || addr.town || addr.village || addr.state_district || addr.county || "").trim()
  const state = (addr.state || "").trim()
  const postalCode = (addr.postcode || "").trim()
  const country = (addr.country || "India").trim()

  return { street, city, state, postalCode, country, displayName, lat, lng }
}

export function AddressMapPickerModal({
  open,
  onClose,
  onSelectAddress,
  initialLat = 12.9716,
  initialLng = 77.5946,
}: {
  open: boolean
  onClose: () => void
  onSelectAddress: (addr: PickedMapAddress) => void
  initialLat?: number
  initialLng?: number
}) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [searchText, setSearchText] = useState("")
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([])
  const [houseLandmark, setHouseLandmark] = useState("")
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [picked, setPicked] = useState<PickedMapAddress | null>(null)
  const [error, setError] = useState("")

  const mapHtml = useMemo(
    () => `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#e5e5ea;}
.leaflet-control-attribution{font-size:10px!important;}
</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map('map', { zoomControl: true }).setView([${initialLat}, ${initialLng}], 14);
L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap'
}).addTo(map);
const marker = L.marker([${initialLat}, ${initialLng}], { draggable: true }).addTo(map);

function notifyParent(lat, lng) {
  window.parent.postMessage({ type: 'TAILORHUB_MAP_PIN', lat, lng }, '*');
}
map.on('click', function(e) {
  marker.setLatLng(e.latlng);
  notifyParent(e.latlng.lat, e.latlng.lng);
});
marker.on('dragend', function() {
  const pos = marker.getLatLng();
  notifyParent(pos.lat, pos.lng);
});
window.addEventListener('message', function(event) {
  const d = event.data;
  if (d && d.type === 'TAILORHUB_MAP_MOVE' && typeof d.lat === 'number' && typeof d.lng === 'number') {
    map.setView([d.lat, d.lng], 16, { animate: true });
    marker.setLatLng([d.lat, d.lng]);
  }
});
notifyParent(${initialLat}, ${initialLng});
</script>
</body>
</html>`,
    [initialLat, initialLng],
  )

  const reverseGeocode = async (lat: number, lng: number) => {
    setResolving(true)
    setError("")
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`,
        { headers: { Accept: "application/json" } },
      )
      if (!res.ok) throw new Error("Unable to lookup address for this pin.")
      const data = (await res.json()) as {
        display_name?: string
        address?: Record<string, string | undefined>
      }
      setPicked(parseNominatimAddress(lat, lng, data.address || {}, data.display_name))
    } catch {
      setPicked({
        street: `Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        city: "",
        state: "",
        postalCode: "",
        country: "India",
        lat,
        lng,
      })
    } finally {
      setResolving(false)
    }
  }

  useEffect(() => {
    if (!open) return
    const onMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; lat?: number; lng?: number } | null
      if (payload?.type === "TAILORHUB_MAP_PIN" && typeof payload.lat === "number" && typeof payload.lng === "number") {
        void reverseGeocode(payload.lat, payload.lng)
      }
    }
    window.addEventListener("message", onMessage)
    return () => window.removeEventListener("message", onMessage)
  }, [open])

  const moveMapPin = (lat: number, lng: number) => {
    iframeRef.current?.contentWindow?.postMessage({ type: "TAILORHUB_MAP_MOVE", lat, lng }, "*")
    void reverseGeocode(lat, lng)
  }

  useEffect(() => {
    if (!open) {
      setSuggestions([])
      return
    }
    const q = searchText.trim()
    if (q.length < 3) {
      setSuggestions([])
      return
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=5&countrycodes=in`,
          { headers: { Accept: "application/json" } },
        )
        if (!res.ok) return
        const list = (await res.json()) as Array<{
          place_id?: string | number
          lat: string
          lon: string
          display_name?: string
          address?: Record<string, string | undefined>
        }>
        if (!Array.isArray(list)) return
        setSuggestions(
          list.map((item, idx) => {
            const lat = Number(item.lat)
            const lng = Number(item.lon)
            return {
              placeId: String(item.place_id ?? `${idx}-${lat}-${lng}`),
              displayName: item.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
              lat,
              lng,
              parsed: parseNominatimAddress(lat, lng, item.address || {}, item.display_name),
            }
          }),
        )
      } catch {
        // ignore autocomplete errors
      }
    }, 350)
    return () => window.clearTimeout(timer)
  }, [open, searchText])

  const selectSuggestion = (s: SearchSuggestion) => {
    setSuggestions([])
    setError("")
    iframeRef.current?.contentWindow?.postMessage({ type: "TAILORHUB_MAP_MOVE", lat: s.lat, lng: s.lng }, "*")
    setPicked(s.parsed)
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchText.trim()
    if (!q) return
    setSearching(true)
    setError("")
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=5`,
        { headers: { Accept: "application/json" } },
      )
      const list = (await res.json()) as Array<{
        place_id?: string | number
        lat: string
        lon: string
        display_name?: string
        address?: Record<string, string | undefined>
      }>
      if (!Array.isArray(list) || list.length === 0) {
        setError("Location not found. Try a nearby street, area, or PIN code.")
        setSuggestions([])
        return
      }
      const mapped = list.map((item, idx) => {
        const lat = Number(item.lat)
        const lng = Number(item.lon)
        return {
          placeId: String(item.place_id ?? `${idx}-${lat}-${lng}`),
          displayName: item.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          lat,
          lng,
          parsed: parseNominatimAddress(lat, lng, item.address || {}, item.display_name),
        }
      })
      const top = mapped[0]
      iframeRef.current?.contentWindow?.postMessage({ type: "TAILORHUB_MAP_MOVE", lat: top.lat, lng: top.lng }, "*")
      setPicked(top.parsed)
      setSuggestions(mapped.length > 1 ? mapped : [])
    } catch {
      setError("Location search failed. Tap directly on the map instead.")
    } finally {
      setSearching(false)
    }
  }

  const handleUseCurrentGps = () => {
    if (!navigator.geolocation) {
      setError("Browser geolocation is unavailable.")
      return
    }
    setLocating(true)
    setError("")
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        moveMapPin(pos.coords.latitude, pos.coords.longitude)
      },
      () => {
        setLocating(false)
        setError("Location permission denied or unavailable.")
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <DialogContent
        showCloseButton={false}
        className="z-[120] flex max-h-[92dvh] w-full max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-2xl border border-border bg-card p-0 shadow-2xl sm:max-w-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-accent" />
            <div>
              <DialogTitle className="text-base font-semibold">Select Delivery Location on Map</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Search area, use GPS, or drag the pin to fill your address
              </DialogDescription>
            </div>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Close map">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="relative flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5 sm:px-5 sm:py-3">
          <form onSubmit={handleSearch} className="flex min-w-0 flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search area, street, landmark, or PIN code..."
                className="pl-9"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary" disabled={searching}>
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : "Find"}
            </Button>
          </form>
          <Button type="button" size="sm" variant="outline" onClick={handleUseCurrentGps} disabled={locating}>
            {locating ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Crosshair className="mr-1.5 h-3.5 w-3.5" />}
            Current GPS
          </Button>

          {suggestions.length > 0 ? (
            <div className="absolute top-full right-4 left-4 z-30 mt-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-xl sm:right-5 sm:left-5">
              {suggestions.map((item) => (
                <button
                  key={item.placeId}
                  type="button"
                  onClick={() => selectSuggestion(item)}
                  className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-muted"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <span className="line-clamp-2 text-foreground">{item.displayName}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="relative h-60 w-full bg-muted sm:h-76">
          <iframe
            ref={iframeRef}
            title="Select delivery address on map"
            srcDoc={mapHtml}
            className="h-full w-full border-0"
          />
        </div>

        <div className="space-y-3 overflow-y-auto border-t border-border p-4">
          {error ? <p className="text-xs font-medium text-destructive">{error}</p> : null}
          <div className="space-y-2 rounded-xl border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                Pinned Address
              </span>
              {resolving ? (
                <span className="text-xs text-muted-foreground">Resolving address...</span>
              ) : picked ? (
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {picked.lat.toFixed(5)}, {picked.lng.toFixed(5)}
                </span>
              ) : null}
            </div>
            <p className="text-sm font-semibold text-foreground">
              {picked?.street || "Tap anywhere on the map"}
            </p>
            {picked?.city || picked?.state || picked?.postalCode ? (
              <p className="text-xs text-muted-foreground">
                {[picked.city, picked.state, picked.postalCode, picked.country].filter(Boolean).join(", ")}
              </p>
            ) : null}
            <Input
              value={houseLandmark}
              onChange={(e) => setHouseLandmark(e.target.value)}
              placeholder="Optional: Flat / House No. / Shop Floor / Landmark"
              className="h-9 text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!picked || resolving}
              onClick={() => {
                if (!picked) return
                const extra = houseLandmark.trim()
                const finalStreet = extra && !picked.street.toLowerCase().includes(extra.toLowerCase())
                  ? `${extra}, ${picked.street}`
                  : picked.street
                onSelectAddress({ ...picked, street: finalStreet })
                setHouseLandmark("")
                setSuggestions([])
                onClose()
              }}
            >
              Confirm Map Location
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
