import React, { useEffect, useState } from "react"
import { Image, StyleSheet, View } from "react-native"
import { Scissors } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"

export function BrandLogoMark({ size = 32 }: { size?: number }) {
  const { tokens } = useMobileTheme()
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [tokens.logoUrl])

  if (tokens.logoUrl && !imgFailed) {
    return (
      <View
        style={[
          styles.box,
          {
            width: size,
            height: size,
            borderRadius: Math.round(size * 0.28),
            backgroundColor: tokens.card,
            borderColor: tokens.border,
            borderWidth: 1,
          },
        ]}
      >
        <Image
          source={{ uri: tokens.logoUrl }}
          style={{ width: size - 4, height: size - 4 }}
          resizeMode="contain"
          onError={() => setImgFailed(true)}
        />
      </View>
    )
  }

  return (
    <View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.28),
          backgroundColor: tokens.primary,
        },
      ]}
    >
      <Scissors size={Math.round(size * 0.5)} color={tokens.primaryForeground} />
    </View>
  )
}

const styles = StyleSheet.create({
  box: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
})
