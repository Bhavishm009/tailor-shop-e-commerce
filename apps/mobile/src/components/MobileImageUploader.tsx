import React, { useState } from "react"
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from "react-native"
import * as ImagePicker from "expo-image-picker"
import { Camera, ImagePlus, Trash2 } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { appendImageToFormData } from "../utils/formUpload"
import { UnderlineInput } from "./UnderlineInput"

export function MobileImageUploader({
  label = "Image",
  value,
  onChange,
  folder = "/tailorhub/products",
  authFetch,
}: {
  label?: string
  value: string
  onChange: (url: string) => void
  folder?: string
  authFetch: (path: string, init?: RequestInit) => Promise<Response>
}) {
  const { tokens } = useMobileTheme()
  const [uploading, setUploading] = useState(false)

  const uploadAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setUploading(true)
    try {
      const form = new FormData()
      const fileName = asset.fileName || `mobile-${Date.now()}.jpg`
      const mimeType = asset.mimeType || "image/jpeg"
      await appendImageToFormData(form, "file", asset.uri, fileName, mimeType)
      form.append("folder", folder)

      const res = await authFetch("/api/uploads/imagekit", {
        method: "POST",
        body: form,
      })
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !json.url) {
        Alert.alert("Upload Failed", json.error || "Could not upload image to ImageKit.")
        return
      }
      onChange(json.url)
    } catch {
      Alert.alert("Upload Failed", "Image upload failed. Please try again.")
    } finally {
      setUploading(false)
    }
  }

  const pickAndUpload = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
      if (!perm.granted) {
        Alert.alert("Permission Needed", "Allow Photo Library access to upload studio images.")
        return
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.88,
      })
      if (picked.canceled || !picked.assets?.[0]) return
      await uploadAsset(picked.assets[0])
    } catch {
      Alert.alert("Upload Failed", "Could not open photo library.")
    }
  }

  const captureFromCamera = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync()
      if (!perm.granted) {
        Alert.alert("Camera Permission Needed", "Allow Camera access in app settings to capture fabric or garment photos.")
        return
      }
      const shot = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [3, 4],
        quality: 0.88,
      })
      if (shot.canceled || !shot.assets?.[0]) return
      await uploadAsset(shot.assets[0])
    } catch {
      Alert.alert("Camera Error", "Could not open camera on this device.")
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={styles.rowBetween}>
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>{label.toUpperCase()}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          {value ? (
            <Pressable onPress={() => onChange("")} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <Trash2 size={13} color={tokens.destructive} />
              <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.destructive }}>Clear</Text>
            </Pressable>
          ) : null}
          <Pressable
            disabled={uploading}
            onPress={() => void captureFromCamera()}
            style={[
              styles.uploadBtn,
              {
                backgroundColor: tokens.secondary,
                borderColor: tokens.border,
                borderRadius: Math.max(8, tokens.radius - 2),
              },
            ]}
          >
            <Camera size={14} color={tokens.foreground} />
            <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }}>Camera</Text>
          </Pressable>
          <Pressable
            disabled={uploading}
            onPress={() => void pickAndUpload()}
            style={[
              styles.uploadBtn,
              {
                backgroundColor: tokens.sidebarAccent,
                borderColor: tokens.accent,
                borderRadius: Math.max(8, tokens.radius - 2),
              },
            ]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={tokens.sidebarAccentForeground} />
            ) : (
              <>
                <ImagePlus size={14} color={tokens.sidebarAccentForeground} />
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.sidebarAccentForeground }}>
                  Gallery
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {value ? (
        <View style={[styles.previewBox, { backgroundColor: tokens.secondary, borderColor: tokens.border, borderRadius: tokens.radius }]}>
          <Image source={{ uri: value }} style={styles.previewImg} resizeMode="contain" />
        </View>
      ) : null}

      <UnderlineInput
        value={value}
        onChangeText={onChange}
        autoCapitalize="none"
        placeholder="https://ik.imagekit.io/... or tap Pick & Upload"
      />
    </View>
  )
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.8,
  },
  uploadBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  previewBox: {
    width: "100%",
    height: 150,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  previewImg: {
    width: "100%",
    height: "100%",
  },
})
