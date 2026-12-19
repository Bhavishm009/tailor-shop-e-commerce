import React, { useEffect, useRef } from "react"
import { Animated, Easing, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from "react-native"

const AnimatedPressableBase = Animated.createAnimatedComponent(Pressable)

export function AnimatedPressable({
  children,
  style,
  scaleTo = 0.96,
  onPressIn,
  onPressOut,
  ...props
}: Omit<PressableProps, "children" | "style"> & {
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
  scaleTo?: number
}) {
  const scale = useRef(new Animated.Value(1)).current

  return (
    <AnimatedPressableBase
      {...props}
      onPressIn={(e) => {
        Animated.spring(scale, {
          toValue: scaleTo,
          speed: 32,
          bounciness: 4,
          useNativeDriver: true,
        }).start()
        onPressIn?.(e)
      }}
      onPressOut={(e) => {
        Animated.spring(scale, {
          toValue: 1,
          speed: 24,
          bounciness: 6,
          useNativeDriver: true,
        }).start()
        onPressOut?.(e)
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </AnimatedPressableBase>
  )
}

export function FadeSlideView({
  children,
  triggerKey,
  style,
  distance = 10,
  duration = 240,
}: {
  children: React.ReactNode
  triggerKey?: string | number
  style?: StyleProp<ViewStyle>
  distance?: number
  duration?: number
}) {
  const opacity = useRef(new Animated.Value(0)).current
  const translateY = useRef(new Animated.Value(distance)).current

  useEffect(() => {
    opacity.setValue(0)
    translateY.setValue(distance)
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start()
  }, [distance, duration, opacity, translateY, triggerKey])

  return <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>{children}</Animated.View>
}

/**
 * Keeps tab content permanently mounted (preventing re-fetches on switch) while
 * smoothly cross-fading, scaling, and sliding when switching active tabs.
 */
export function AnimatedTabPane({
  active,
  direction = 1,
  children,
}: {
  active: boolean
  direction?: 1 | -1
  children: React.ReactNode
}) {
  const opacity = useRef(new Animated.Value(active ? 1 : 0)).current
  const translateX = useRef(new Animated.Value(active ? 0 : 18 * direction)).current
  const scale = useRef(new Animated.Value(active ? 1 : 0.98)).current
  const firstRender = useRef(true)

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      if (active) {
        opacity.setValue(1)
        translateX.setValue(0)
        scale.setValue(1)
      }
      return
    }
    if (active) {
      translateX.setValue(22 * direction)
      scale.setValue(0.978)
      opacity.setValue(0)
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 210,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(translateX, {
          toValue: 0,
          damping: 24,
          stiffness: 260,
          mass: 0.85,
          useNativeDriver: true,
        }),
        Animated.spring(scale, {
          toValue: 1,
          damping: 22,
          stiffness: 260,
          useNativeDriver: true,
        }),
      ]).start()
    } else {
      Animated.timing(opacity, {
        toValue: 0,
        duration: 140,
        easing: Easing.in(Easing.quad),
        useNativeDriver: true,
      }).start()
    }
  }, [active, direction, opacity, scale, translateX])

  return (
    <Animated.View
      pointerEvents={active ? "auto" : "none"}
      style={[
        StyleSheet.absoluteFill,
        {
          opacity,
          zIndex: active ? 2 : 0,
          transform: [{ translateX }, { scale }],
        },
      ]}
    >
      {children}
    </Animated.View>
  )
}

export function PulseDot({ color, size = 7 }: { color: string; size?: number }) {
  const pulse = useRef(new Animated.Value(0.55)).current

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 900, useNativeDriver: true }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [pulse])

  return (
    <Animated.View
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        backgroundColor: color,
        opacity: pulse,
      }}
    />
  )
}
