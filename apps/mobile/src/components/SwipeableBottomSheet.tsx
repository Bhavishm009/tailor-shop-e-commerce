import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Animated,
  Dimensions,
  type DimensionValue,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useMobileTheme } from "../context/ThemeContext"

const SCREEN_HEIGHT = Dimensions.get("window").height

export function SwipeableBottomSheet({
  visible,
  onClose,
  children,
  header,
  maxHeight = "88%",
}: {
  visible: boolean
  onClose: () => void
  children: React.ReactNode
  header?: React.ReactNode
  maxHeight?: DimensionValue
}) {
  const { tokens } = useMobileTheme()
  const insets = useSafeAreaInsets()
  const [rendered, setRendered] = useState(visible)
  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT)).current
  const backdropOpacity = useRef(new Animated.Value(0)).current
  const closingRef = useRef(false)
  const wasVisibleRef = useRef(false)
  const parentOnCloseRef = useRef(onClose)
  parentOnCloseRef.current = onClose

  const parsedMaxHeight = useMemo(() => {
    if (typeof maxHeight === "number" && Number.isFinite(maxHeight)) return maxHeight
    if (typeof maxHeight === "string" && maxHeight.endsWith("%")) {
      const pct = Number(maxHeight.slice(0, -1))
      if (Number.isFinite(pct) && pct > 0 && pct <= 100) {
        return Math.round((SCREEN_HEIGHT * pct) / 100)
      }
    }
    return Math.round(SCREEN_HEIGHT * 0.85)
  }, [maxHeight])

  const animateClose = useCallback(
    (notifyParent = true) => {
      if (closingRef.current) return
      closingRef.current = true
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: SCREEN_HEIGHT,
          duration: 210,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        closingRef.current = false
        setRendered(false)
        if (notifyParent) parentOnCloseRef.current()
      })
    },
    [backdropOpacity, translateY],
  )

  useEffect(() => {
    const wasVisible = wasVisibleRef.current
    wasVisibleRef.current = visible

    if (visible && !wasVisible) {
      closingRef.current = false
      setRendered(true)
      translateY.setValue(SCREEN_HEIGHT * 0.65)
      backdropOpacity.setValue(0)
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          damping: 22,
          stiffness: 230,
          mass: 0.9,
          useNativeDriver: true,
        }),
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start()
    } else if (!visible && wasVisible) {
      animateClose(false)
    }
  }, [animateClose, backdropOpacity, translateY, visible])

  const onCloseRef = useRef(animateClose)
  onCloseRef.current = animateClose

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dy) > 4 && Math.abs(gs.dy) > Math.abs(gs.dx),
      onPanResponderMove: (_, gs) => {
        if (gs.dy > 0) {
          translateY.setValue(gs.dy)
          const ratio = Math.max(0, 1 - gs.dy / (SCREEN_HEIGHT * 0.5))
          backdropOpacity.setValue(ratio)
        } else {
          // Slight rubber-band resistance upward
          translateY.setValue(gs.dy * 0.15)
        }
      },
      onPanResponderRelease: (_, gs) => {
        if (gs.dy > 85 || gs.vy > 0.65) {
          onCloseRef.current(true)
        } else {
          Animated.parallel([
            Animated.spring(translateY, {
              toValue: 0,
              damping: 20,
              stiffness: 240,
              useNativeDriver: true,
            }),
            Animated.timing(backdropOpacity, {
              toValue: 1,
              duration: 160,
              useNativeDriver: true,
            }),
          ]).start()
        }
      },
    }),
  ).current

  if (!rendered) return null

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={() => animateClose(true)}>
      <View style={[styles.root, { paddingTop: Math.max(insets.top + 12, 20) }]}>
        {/* Outside tap scrim */}
        <Animated.View style={[styles.scrim, { opacity: backdropOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => animateClose(true)} />
        </Animated.View>

        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          pointerEvents="box-none"
          style={styles.kavWrap}
        >
          <Animated.View
            style={[
              styles.sheet,
              {
                maxHeight: parsedMaxHeight,
                paddingBottom: Math.max(insets.bottom + 18, 22),
                backgroundColor: tokens.card,
                borderColor: tokens.border,
                transform: [{ translateY }],
              },
            ]}
          >
            {/* Swipe-down grip header zone */}
            <View {...panResponder.panHandlers} style={styles.handleZone}>
              <View style={[styles.dragHandle, { backgroundColor: tokens.border }]} />
              {header ? <View style={styles.headerInner}>{header}</View> : null}
            </View>

            <View style={styles.bodyWrap}>{children}</View>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end",
  },
  scrim: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  kavWrap: {
    justifyContent: "flex-end",
    width: "100%",
  },
  sheet: {
    width: "100%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingHorizontal: 18,
    paddingBottom: 22,
    overflow: "hidden",
  },
  bodyWrap: {
    width: "100%",
    flexShrink: 1,
    minHeight: 72,
  },
  handleZone: {
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
  },
  dragHandle: {
    width: 44,
    height: 5,
    borderRadius: 999,
    alignSelf: "center",
  },
  headerInner: {
    width: "100%",
  },
})
