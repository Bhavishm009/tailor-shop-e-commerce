import React, { useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { WebView, type WebViewMessageEvent } from "react-native-webview"
const NativeWebView = WebView as unknown as React.ComponentType<any>
import * as Location from "expo-location"
import { Crosshair, MapPin, Search, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"

export type PickedMobileMapAddress = {
  street: string
  city: string
  state: string
  postalCode: string
  country: string
  displayName?: string
  lat: number
  lng: number
}

function parseNominatim(
  lat: number,
  lng: number,
  addr: Record<string, string | undefined>,
  displayName?: string,
): PickedMobileMapAddress {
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
  visible,
  onClose,
  onConfirm,
  initialLat = 12.9716,
  initialLng = 77.5946,
}: {
  visible: boolean
  onClose: () => void
  onConfirm: (addr: PickedMobileMapAddress) => void
  initialLat?: number
  initialLng?: number
}) {
  const { tokens } = useMobileTheme()
  const insets = useSafeAreaInsets()
  const webRef = useRef<any>(null)

  const [searchQuery, setSearchQuery] = useState("")
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [resolving, setResolving] = useState(false)
  const [picked, setPicked] = useState<PickedMobileMapAddress | null>(null)
  const [error, setError] = useState("")

  const mapHtml = useMemo(
    () => `<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no"/>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<style>
html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#e4e4e9;}
.leaflet-control-attribution{font-size:9px!important;}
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
function sendPin(lat, lng) {
  window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'PIN', lat: lat, lng: lng }));
}
map.on('click', function(e) {
  marker.setLatLng(e.latlng);
  sendPin(e.latlng.lat, e.latlng.lng);
});
marker.on('dragend', function() {
  var pos = marker.getLatLng();
  sendPin(pos.lat, pos.lng);
});
window.movePin = function(lat, lng) {
  map.setView([lat, lng], 16, { animate: true });
  marker.setLatLng([lat, lng]);
};
sendPin(${initialLat}, ${initialLng});
</script>
</body>
</html>`,
    [initialLat, initialLng],
  )

  const reverseLookup = async (lat: number, lng: number) => {
    setResolving(true)
    setError("")
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`,
        { headers: { Accept: "application/json", "User-Agent": "TailorHubMobile/1.1" } },
      )
      if (!res.ok) throw new Error("lookup failed")
      const data = (await res.json()) as {
        display_name?: string
        address?: Record<string, string | undefined>
      }
      setPicked(parseNominatim(lat, lng, data.address || {}, data.display_name))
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

  const moveMapPin = (lat: number, lng: number) => {
    webRef.current?.injectJavaScript(`window.movePin && window.movePin(${lat}, ${lng}); true;`)
    void reverseLookup(lat, lng)
  }

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data) as { type?: string; lat?: number; lng?: number }
      if (msg.type === "PIN" && typeof msg.lat === "number" && typeof msg.lng === "number") {
        void reverseLookup(msg.lat, msg.lng)
      }
    } catch {
      // ignore malformed messages
    }
  }

  const handleSearch = async () => {
    const q = searchQuery.trim()
    if (!q) return
    setSearching(true)
    setError("")
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&addressdetails=1&limit=1`,
        { headers: { Accept: "application/json", "User-Agent": "TailorHubMobile/1.1" } },
      )
      const list = (await res.json()) as Array<{
        lat: string
        lon: string
        display_name?: string
        address?: Record<string, string | undefined>
      }>
      if (!Array.isArray(list) || list.length === 0) {
        setError("Location not found. Try a nearby landmark or PIN code.")
        return
      }
      const top = list[0]
      const lat = Number(top.lat)
      const lng = Number(top.lon)
      moveMapPin(lat, lng)
      setPicked(parseNominatim(lat, lng, top.address || {}, top.display_name))
    } catch {
      setError("Search unavailable. Tap anywhere on the map to pin your address.")
    } finally {
      setSearching(false)
    }
  }

  const handleGps = async () => {
    setLocating(true)
    setError("")
    try {
      const perm = await Location.requestForegroundPermissionsAsync()
      if (perm.status !== "granted") {
        setError("Location permission denied.")
        return
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      moveMapPin(pos.coords.latitude, pos.coords.longitude)
    } catch {
      setError("Could not read GPS location. Tap the map to place your pin.")
    } finally {
      setLocating(false)
    }
  }

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: tokens.background,
            paddingTop: Math.max(insets.top, 14),
            paddingBottom: Math.max(insets.bottom, 14),
          },
        ]}
      >
        {/* Top Bar */}
        <View style={[styles.topBar, { borderBottomColor: tokens.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
            <MapPin size={18} color={tokens.accent} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>
                Select Address on Map
              </Text>
              <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
                Tap map or drag pin to auto-fill delivery address
              </Text>
            </View>
          </View>
          <Pressable onPress={onClose} style={[styles.closeBtn, { borderColor: tokens.border, backgroundColor: tokens.card }]}>
            <X size={16} color={tokens.foreground} />
          </Pressable>
        </View>

        {/* Search & GPS */}
        <View style={styles.searchBarRow}>
          <View style={[styles.searchBox, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <Search size={15} color={tokens.mutedForeground} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search street, area, city or PIN..."
              placeholderTextColor={tokens.mutedForeground}
              onSubmitEditing={() => void handleSearch()}
              returnKeyType="search"
              style={{ flex: 1, fontSize: 13, color: tokens.foreground, paddingVertical: 8 }}
            />
          </View>
          <Pressable
            disabled={searching}
            onPress={() => void handleSearch()}
            style={[styles.smallActionBtn, { backgroundColor: tokens.secondary, borderColor: tokens.border, borderRadius: tokens.radius }]}
          >
            {searching ? (
              <ActivityIndicator size="small" color={tokens.foreground} />
            ) : (
              <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Find</Text>
            )}
          </Pressable>
          <Pressable
            disabled={locating}
            onPress={() => void handleGps()}
            style={[styles.smallActionBtn, { backgroundColor: tokens.sidebarAccent, borderColor: tokens.accent, borderRadius: tokens.radius }]}
          >
            {locating ? (
              <ActivityIndicator size="small" color={tokens.accent} />
            ) : (
              <Crosshair size={16} color={tokens.accent} />
            )}
          </Pressable>
        </View>

        {/* Interactive Map WebView */}
        <View style={styles.mapWrap}>
          <NativeWebView
            ref={webRef}
            originWhitelist={["*"]}
            source={{ html: mapHtml }}
            onMessage={handleMessage}
            javaScriptEnabled
            domStorageEnabled
            style={{ flex: 1 }}
          />
        </View>

        {/* Bottom Pinned Address Card */}
        <View style={[styles.footerCard, { backgroundColor: tokens.card, borderTopColor: tokens.border }]}>
          {error ? <Text style={{ fontSize: 12, color: tokens.destructive }}>{error}</Text> : null}
          <View style={[styles.previewBox, { backgroundColor: tokens.background, borderColor: tokens.border, borderRadius: tokens.radius }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.accent, textTransform: "uppercase" }}>
                Pinned Location
              </Text>
              {resolving ? <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>Looking up address...</Text> : null}
            </View>
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }} numberOfLines={2}>
              {picked?.street || "Tap anywhere on map to place pin"}
            </Text>
            {picked?.city || picked?.state || picked?.postalCode ? (
              <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                {[picked.city, picked.state, picked.postalCode, picked.country].filter(Boolean).join(", ")}
              </Text>
            ) : null}
          </View>

          <Pressable
            disabled={!picked || resolving}
            onPress={() => {
              if (!picked) return
              onConfirm(picked)
              onClose()
            }}
            style={[
              styles.confirmBtn,
              {
                backgroundColor: !picked || resolving ? tokens.muted : tokens.primary,
                borderRadius: tokens.radius,
              },
            ]}
          >
            <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.primaryForeground }}>
              Use This Map Location
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  searchBarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  smallActionBtn: {
    height: 40,
    minWidth: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  mapWrap: {
    flex: 1,
  },
  footerCard: {
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  previewBox: {
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  confirmBtn: {
    height: 46,
    alignItems: "center",
    justifyContent: "center",
  },
})
