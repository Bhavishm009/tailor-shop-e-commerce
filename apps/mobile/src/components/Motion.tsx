import React, { useEffect, useRef } from "react"
import { Animated, Easing, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native"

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
