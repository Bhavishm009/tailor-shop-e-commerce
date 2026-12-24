import React, { useEffect, useRef, useState } from "react"
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { CameraView, useCameraPermissions } from "expo-camera"
import { Camera, CheckCircle2, QrCode, Scissors, UserCheck, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { useAuth } from "../context/AuthContext"
import { normalizeMobileRoles } from "../config/roles"
import { promptWhatsAppShare, type MobileWhatsAppLink } from "../utils/whatsapp"
import { ProductImage } from "./ProductImage"
import { MobileSearchableSelect } from "./MobileSearchableSelect"
import { UnderlineInput } from "./UnderlineInput"

type ScannedOrder = {
  id: string
  orderCode: string
  stitchingService: string
  specialRequirements?: Array<{ id?: string; name: string; extraPrice?: number }> | null
  clothType: string
  clothSource?: string
  clothName?: string | null
  fabricImage?: string | null
  completedImage?: string | null
  status: string
  cutterId?: string | null
  cutterName?: string | null
  cutAt?: string | null
  receivedBackAt?: string | null
  deliveryMethod?: string
  deliveredAt?: string | null
  customer?: { id?: string; name: string }
  tailor?: { id?: string; name: string; role?: string } | null
  measurement?: {
    name?: string | null
    measurementData?: Record<string, unknown> | null
    chest?: number | null
    waist?: number | null
    hip?: number | null
    shoulder?: number | null
    sleeveLength?: number | null
    garmentLength?: number | null
  } | null
  notes?: string | null
}

type StaffCandidate = {
  id: string
  name: string
  specializations?: string
  activeOrders: number
}

const CAMERA_SCAN_HTML = `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<style>
  body { margin:0; background:#000; color:#fff; font-family:system-ui,sans-serif; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; }
  video { width:100%; height:100%; object-fit:cover; }
  #msg { position:fixed; bottom:12px; left:12px; right:12px; text-align:center; background:rgba(0,0,0,0.65); padding:8px 12px; border-radius:8px; font-size:12px; }
</style>
</head>
<body>
<video id="v" autoplay playsinline muted></video>
<div id="msg">Point camera at ST-XXXXXX QR code...</div>
<script>
(async function(){
  const msg = document.getElementById('msg');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    const v = document.getElementById('v');
    v.srcObject = stream;
    await v.play();
    if (!('BarcodeDetector' in window)) {
      msg.textContent = 'Camera ready — if auto-scan does not trigger on this device, enter ST-XXXXXX below.';
      return;
    }
    const det = new window.BarcodeDetector({ formats: ['qr_code'] });
    const loop = async () => {
      try {
        const codes = await det.detect(v);
        if (codes && codes[0] && codes[0].rawValue) {
          stream.getTracks().forEach(t => t.stop());
          if (window.ReactNativeWebView) {
            window.ReactNativeWebView.postMessage(JSON.stringify({ code: codes[0].rawValue }));
          }
          return;
        }
      } catch (e) {}
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } catch (err) {
    msg.textContent = 'Camera access denied or unavailable. Enter ST-XXXXXX below.';
  }
})();
</script>
</body>
</html>`

export function MobileQrScannerModal({
  visible,
  onClose,
  onUpdated,
}: {
  visible: boolean
  onClose: () => void
  onUpdated?: () => void
}) {
  const { tokens } = useMobileTheme()
  const { user, authFetch } = useAuth()
  const [cameraPermission, requestCameraPermission] = useCameraPermissions()
  const scanLockRef = useRef(false)
  const userRoles = user ? normalizeMobileRoles(user.role, user.roles) : []
  const isAdminOrManager = userRoles.includes("ADMIN") || userRoles.includes("MANAGER")
  const isCutter = userRoles.includes("CUTTER")
  const isTailor = userRoles.includes("TAILOR")

  const [codeInput, setCodeInput] = useState("")
  const [cameraOpen, setCameraOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [order, setOrder] = useState<ScannedOrder | null>(null)
  const [cutters, setCutters] = useState<StaffCandidate[]>([])
  const [tailors, setTailors] = useState<StaffCandidate[]>([])
  const [selectedCutterId, setSelectedCutterId] = useState("")
  const [selectedTailorId, setSelectedTailorId] = useState("")
  const [actingAction, setActingAction] = useState<string | null>(null)
  const [orderOptions, setOrderOptions] = useState<Array<{ value: string; label: string; subtitle?: string; searchText?: string }>>([])

  useEffect(() => {
    if (!visible) {
      setCameraOpen(false)
      setError("")
      setMessage("")
      return
    }
    if (!user) return
    void (async () => {
      try {
        const endpoint = isAdminOrManager || userRoles.includes("CUSTOMER_CARE") || userRoles.includes("ACCOUNTANT")
          ? "/api/admin/custom-orders"
          : isCutter || isTailor
            ? "/api/tailor/orders"
            : "/api/stitching-orders"
        const res = await authFetch(endpoint)
        if (!res.ok) return
        const data = (await res.json()) as Array<{
          id: string
          orderNumber?: string
          orderCode?: string
          stitchingService?: string
          status?: string
          customerName?: string
          customer?: { name?: string }
        }>
        if (!Array.isArray(data)) return
        setOrderOptions(
          data.slice(0, 60).map((o) => {
            const code = o.orderCode || o.orderNumber || `ST-${o.id.slice(-6).toUpperCase()}`
            const cust = o.customerName || o.customer?.name || ""
            return {
              value: code,
              label: `${code} • ${o.stitchingService || "Custom Order"}`,
              subtitle: [cust, o.status].filter(Boolean).join(" • "),
              searchText: `${code} ${o.stitchingService || ""} ${cust} ${o.status || ""}`,
            }
          }),
        )
      } catch {
        // ignore order preload errors
      }
    })()
  }, [authFetch, isAdminOrManager, isCutter, isTailor, user, userRoles, visible])

  const runScanAction = async (
    rawCode: string,
    opts?: {
      action?:
        | "LOOKUP"
        | "ASSIGN_CUTTER"
        | "CUTTING_COMPLETED"
        | "ASSIGN_TAILOR"
        | "START_STITCHING"
        | "COMPLETE_STITCHING"
        | "RECEIVE_BACK"
        | "PICKUP"
        | "HOME_DELIVERY"
      cutterId?: string
      tailorId?: string
    },
  ) => {
    const clean = rawCode.trim().toUpperCase()
    if (!clean) return
    setLoading(true)
    setActingAction(opts?.action || "LOOKUP")
    setError("")
    setMessage("")
    try {
      const res = await authFetch("/api/orders/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: clean,
          action: opts?.action,
          cutterId: opts?.cutterId,
          tailorId: opts?.tailorId,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        error?: string
        message?: string
        order?: ScannedOrder
        availableCutters?: StaffCandidate[]
        availableTailors?: StaffCandidate[]
        whatsappLinks?: MobileWhatsAppLink[]
      }
      if (!res.ok) {
        setError(data.error || "Scan failed.")
        if (data.order) setOrder(data.order)
        return
      }
      if (data.order) {
        setOrder(data.order)
        setCodeInput(data.order.orderCode)
      }
      if (Array.isArray(data.availableCutters)) {
        setCutters(data.availableCutters)
        setSelectedCutterId(data.order?.cutterId || data.availableCutters[0]?.id || "")
      }
      if (Array.isArray(data.availableTailors)) {
        setTailors(data.availableTailors)
        setSelectedTailorId(data.order?.tailor?.id || data.availableTailors[0]?.id || "")
      }
      setMessage(data.message || "Order loaded.")
      onUpdated?.()

      const craftWa =
        data.whatsappLinks?.find((l) => l.role === "TAILOR" || l.role === "CUTTER") || data.whatsappLinks?.[0]
      if (craftWa && opts?.action && opts.action !== "LOOKUP") {
        promptWhatsAppShare({
          title: "Stage Updated — Share on WhatsApp",
          message: `Send update to ${craftWa.name || craftWa.role || "recipient"} via WhatsApp?`,
          whatsappMobileUrl: craftWa.whatsappMobileUrl,
          whatsappUrl: craftWa.whatsappUrl,
          primaryLabel: "Send WhatsApp",
          secondaryLabel: "Done",
        })
      }
    } finally {
      setLoading(false)
      setActingAction(null)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: tokens.background, borderColor: tokens.border }]}>
          <View style={[styles.header, { borderBottomColor: tokens.border }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <QrCode size={18} color={tokens.accent} />
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>Order QR Scanner</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={tokens.foreground} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
            <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
              {isAdminOrManager
                ? "Scan garment tag ST-XXXXXX to assign a Cutter, receive cut cloth back & assign a Tailor, or record completion."
                : isCutter || isTailor
                  ? "Scan slip ST-XXXXXX to claim order, view shared fabric photos & measurements, and update stage."
                  : "Scan your garment QR tag to view live tracking, progress stages, and shared cloth/garment photos."}
            </Text>

            {Platform.OS !== "web" ? (
              cameraOpen ? (
                <View style={{ gap: 8 }}>
                  <View style={{ height: 240, borderRadius: tokens.radius, overflow: "hidden", borderWidth: 1, borderColor: tokens.border, backgroundColor: "#000" }}>
                    <CameraView
                      style={{ flex: 1 }}
                      facing="back"
                      barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                      onBarcodeScanned={(scanResult) => {
                        if (scanLockRef.current) return
                        const scanned = scanResult?.data?.trim()
                        if (!scanned) return
                        scanLockRef.current = true
                        setCameraOpen(false)
                        void runScanAction(scanned, { action: isAdminOrManager ? "LOOKUP" : undefined })
                      }}
                    />
                  </View>
                  <Pressable
                    onPress={() => setCameraOpen(false)}
                    style={[styles.btn, { backgroundColor: tokens.secondary, borderRadius: tokens.radius }]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>Close Camera</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  onPress={async () => {
                    scanLockRef.current = false
                    if (!cameraPermission?.granted) {
                      const res = await requestCameraPermission()
                      if (!res.granted) {
                        Alert.alert("Camera Permission Needed", "Please allow Camera permission in Android settings to scan QR codes.")
                        return
                      }
                    }
                    setCameraOpen(true)
                  }}
                  style={[styles.btn, { backgroundColor: tokens.secondary, borderColor: tokens.border, borderWidth: 1, borderRadius: tokens.radius }]}
                >
                  <Camera size={15} color={tokens.foreground} />
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.foreground }}>Open Camera QR Scanner</Text>
                </Pressable>
              )
            ) : null}

            {orderOptions.length > 0 ? (
              <MobileSearchableSelect
                label="Or Select Custom Order"
                value={codeInput}
                options={orderOptions}
                placeholder="Search & pick order (ST-...)"
                modalTitle="Select Custom Order"
                searchPlaceholder="Search by code, customer, service..."
                onValueChange={(val) => {
                  setCodeInput(val)
                  void runScanAction(val, { action: isAdminOrManager ? "LOOKUP" : undefined })
                }}
              />
            ) : null}

            <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <UnderlineInput
                  label="Order QR Code"
                  value={codeInput}
                  onChangeText={setCodeInput}
                  placeholder="Enter or paste ST-XXXXXX"
                  autoCapitalize="characters"
                />
              </View>
              <Pressable
                disabled={loading || !codeInput.trim()}
                onPress={() => void runScanAction(codeInput, { action: isAdminOrManager ? "LOOKUP" : undefined })}
                style={[
                  styles.btn,
                  {
                    backgroundColor: tokens.primary,
                    borderRadius: tokens.radius,
                    opacity: loading || !codeInput.trim() ? 0.6 : 1,
                    paddingHorizontal: 16,
                  },
                ]}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={tokens.primaryForeground} />
                ) : (
                  <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Scan</Text>
                )}
              </Pressable>
            </View>

            {error ? (
              <View style={[styles.alertBox, { borderColor: tokens.destructive, backgroundColor: tokens.card }]}>
                <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.destructive }}>{error}</Text>
              </View>
            ) : null}

            {message ? (
              <View style={[styles.alertBox, { borderColor: "#16A34A", backgroundColor: tokens.card, flexDirection: "row", gap: 8, alignItems: "center" }]}>
                <CheckCircle2 size={15} color="#16A34A" />
                <Text style={{ fontSize: 12, fontWeight: "600", color: "#16A34A", flex: 1 }}>{message}</Text>
              </View>
            ) : null}

            {order ? (
              <View style={[styles.card, { backgroundColor: tokens.card, borderColor: tokens.border, borderRadius: tokens.radius }]}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.accent }}>{order.orderCode}</Text>
                  <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>{order.status}</Text>
                </View>

                <Text style={{ fontSize: 14, fontWeight: "700", color: tokens.foreground }}>
                  {order.stitchingService} • {order.clothType}
                </Text>
                <Text style={{ fontSize: 12, color: tokens.mutedForeground }}>
                  Customer: {order.customer?.name || "-"}
                </Text>
                {Array.isArray(order.specialRequirements) && order.specialRequirements.length > 0 ? (
                  <Text style={{ fontSize: 12, fontWeight: "600", color: tokens.accent }}>
                    Special Req: {order.specialRequirements.map((r) => r.name).join(", ")}
                  </Text>
                ) : null}

                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <View style={[styles.stageChip, { borderColor: tokens.border }]}>
                    <Text style={{ fontSize: 11, color: tokens.foreground }}>
                      1. Cutter: {order.cutAt ? order.cutterName || "Done" : "Pending"}
                    </Text>
                  </View>
                  <View style={[styles.stageChip, { borderColor: tokens.border }]}>
                    <Text style={{ fontSize: 11, color: tokens.foreground }}>
                      2. Cut Return: {order.receivedBackAt ? "Returned" : "Pending"}
                    </Text>
                  </View>
                  <View style={[styles.stageChip, { borderColor: tokens.border }]}>
                    <Text style={{ fontSize: 11, color: tokens.foreground }}>
                      3. Tailor: {order.tailor ? order.tailor.name : "Pending"}
                    </Text>
                  </View>
                </View>

                {order.fabricImage || order.completedImage ? (
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    {order.fabricImage ? (
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={{ height: 110, borderRadius: tokens.radius - 2, overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                          <ProductImage image={order.fabricImage} iconSize={20} />
                        </View>
                        <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>Shared Fabric Photo</Text>
                      </View>
                    ) : null}
                    {order.completedImage ? (
                      <View style={{ flex: 1, gap: 4 }}>
                        <View style={{ height: 110, borderRadius: tokens.radius - 2, overflow: "hidden", borderWidth: 1, borderColor: tokens.border }}>
                          <ProductImage image={order.completedImage} iconSize={20} />
                        </View>
                        <Text style={{ fontSize: 10, color: tokens.mutedForeground }}>Completed Photo</Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {isAdminOrManager && order.status !== "DELIVERED" && order.status !== "CANCELLED" ? (
                  <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: tokens.border, paddingTop: 10 }}>
                    <MobileSearchableSelect
                      label="Assign Master Cutter"
                      value={selectedCutterId}
                      options={cutters.map((c) => ({
                        value: c.id,
                        label: c.name,
                        subtitle: `${c.activeOrders} active cuts`,
                        searchText: `${c.name} ${c.specializations || ""}`,
                      }))}
                      placeholder="Select Cutter"
                      modalTitle="Select Cutter"
                      onValueChange={setSelectedCutterId}
                    />
                    <Pressable
                      disabled={loading || !selectedCutterId}
                      onPress={() =>
                        void runScanAction(order.orderCode, { action: "ASSIGN_CUTTER", cutterId: selectedCutterId })
                      }
                      style={[styles.btn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: loading && actingAction !== "ASSIGN_CUTTER" ? 0.65 : 1 }]}
                    >
                      {actingAction === "ASSIGN_CUTTER" ? (
                        <ActivityIndicator size="small" color={tokens.primaryForeground} />
                      ) : (
                        <Scissors size={14} color={tokens.primaryForeground} />
                      )}
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
                        {actingAction === "ASSIGN_CUTTER" ? "Assigning..." : order.cutterId ? "Reassign Cutter" : "Assign Cutter"}
                      </Text>
                    </Pressable>

                    <MobileSearchableSelect
                      label="On Return — Assign Master Tailor"
                      value={selectedTailorId}
                      options={tailors.map((t) => ({
                        value: t.id,
                        label: t.name,
                        subtitle: `${t.activeOrders} active stitching`,
                        searchText: `${t.name} ${t.specializations || ""}`,
                      }))}
                      placeholder="Select Tailor"
                      modalTitle="Select Tailor"
                      onValueChange={setSelectedTailorId}
                    />
                    <Pressable
                      disabled={loading || !selectedTailorId}
                      onPress={() =>
                        void runScanAction(order.orderCode, { action: "ASSIGN_TAILOR", tailorId: selectedTailorId })
                      }
                      style={[styles.btn, { backgroundColor: tokens.primary, borderRadius: tokens.radius, opacity: loading && actingAction !== "ASSIGN_TAILOR" ? 0.65 : 1 }]}
                    >
                      {actingAction === "ASSIGN_TAILOR" ? (
                        <ActivityIndicator size="small" color={tokens.primaryForeground} />
                      ) : (
                        <UserCheck size={14} color={tokens.primaryForeground} />
                      )}
                      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.primaryForeground }}>
                        {actingAction === "ASSIGN_TAILOR" ? "Assigning..." : order.tailor ? "Reassign Tailor" : "Assign Tailor"}
                      </Text>
                    </Pressable>

                    {!order.receivedBackAt ? (
                      <Pressable
                        disabled={loading}
                        onPress={() => void runScanAction(order.orderCode, { action: "CUTTING_COMPLETED" })}
                        style={[styles.btn, { backgroundColor: tokens.secondary, borderRadius: tokens.radius, opacity: loading && actingAction !== "CUTTING_COMPLETED" ? 0.65 : 1 }]}
                      >
                        {actingAction === "CUTTING_COMPLETED" ? <ActivityIndicator size="small" color={tokens.foreground} /> : null}
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                          {actingAction === "CUTTING_COMPLETED" ? "Updating..." : "Mark Cut Returned from Cutter"}
                        </Text>
                      </Pressable>
                    ) : null}

                    {order.status !== "COMPLETED" ? (
                      <Pressable
                        disabled={loading}
                        onPress={() => void runScanAction(order.orderCode, { action: "RECEIVE_BACK" })}
                        style={[styles.btn, { backgroundColor: tokens.secondary, borderRadius: tokens.radius, opacity: loading && actingAction !== "RECEIVE_BACK" ? 0.65 : 1 }]}
                      >
                        {actingAction === "RECEIVE_BACK" ? <ActivityIndicator size="small" color={tokens.foreground} /> : null}
                        <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>
                          {actingAction === "RECEIVE_BACK" ? "Updating..." : "Mark Stitching Finished & Receive"}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                {isCutter && !isAdminOrManager && !order.receivedBackAt ? (
                  <Pressable
                    disabled={loading}
                    onPress={() => void runScanAction(order.orderCode, { action: "CUTTING_COMPLETED" })}
                    style={[styles.btn, { backgroundColor: "#16A34A", borderRadius: tokens.radius, opacity: loading && actingAction !== "CUTTING_COMPLETED" ? 0.65 : 1 }]}
                  >
                    {actingAction === "CUTTING_COMPLETED" ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Scissors size={14} color="#FFFFFF" />
                    )}
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                      {actingAction === "CUTTING_COMPLETED" ? "Updating..." : "Mark Cutting Done"}
                    </Text>
                  </Pressable>
                ) : null}

                {isTailor && !isAdminOrManager && order.status !== "COMPLETED" && order.status !== "DELIVERED" ? (
                  <Pressable
                    disabled={loading}
                    onPress={() =>
                      void runScanAction(order.orderCode, {
                        action: order.status === "ASSIGNED" ? "START_STITCHING" : "COMPLETE_STITCHING",
                      })
                    }
                    style={[styles.btn, { backgroundColor: "#16A34A", borderRadius: tokens.radius, opacity: loading ? 0.65 : 1 }]}
                  >
                    {actingAction === "START_STITCHING" || actingAction === "COMPLETE_STITCHING" ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : null}
                    <Text style={{ fontSize: 12, fontWeight: "700", color: "#FFFFFF" }}>
                      {actingAction === "START_STITCHING" || actingAction === "COMPLETE_STITCHING"
                        ? "Updating..."
                        : order.status === "ASSIGNED"
                          ? "Start Stitching"
                          : "Mark Stitching Completed"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "90%",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  closeBtn: {
    padding: 4,
  },
  btn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 42,
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  alertBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  card: {
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  stageChip: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
})
