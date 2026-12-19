import React, { useState } from "react"
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from "react-native"
import { Eye, EyeOff } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"

type Props = TextInputProps & {
  label?: string
  required?: boolean
  isPassword?: boolean
  errorText?: string
  rightElement?: React.ReactNode
}

export function UnderlineInput({ label, required = false, isPassword = false, errorText, rightElement, style, ...rest }: Props) {
  const { tokens } = useMobileTheme()
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(isPassword)

  const borderBottomColor = errorText
    ? tokens.destructive
    : focused
      ? tokens.primary
      : tokens.input

  return (
    <View style={styles.wrapper}>
      {label ? (
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          {label}
          {required ? <Text style={{ color: tokens.destructive }}> *</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputRow,
          {
            borderBottomColor,
            backgroundColor: focused
              ? tokens.isDark
                ? "rgba(255,255,255,0.03)"
                : "rgba(0,0,0,0.02)"
              : "transparent",
          },
        ]}
      >
        <TextInput
          placeholderTextColor={tokens.mutedForeground}
          secureTextEntry={hidden}
          importantForAutofill="no"
          cursorColor={tokens.accent}
          selectionColor={`${tokens.accent}33`}
          onFocus={(e) => {
            setFocused(true)
            rest.onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            rest.onBlur?.(e)
          }}
          style={[styles.input, { color: tokens.foreground, backgroundColor: "transparent" }, style]}
          {...rest}
        />
        {rightElement ? <View style={{ marginLeft: 4 }}>{rightElement}</View> : null}
        {isPassword ? (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            style={styles.eyeButton}
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
          >
            {hidden ? (
              <Eye size={18} color={tokens.mutedForeground} />
            ) : (
              <EyeOff size={18} color={tokens.mutedForeground} />
            )}
          </Pressable>
        ) : null}
      </View>
      {errorText ? <Text style={[styles.errorText, { color: tokens.destructive }]}>{errorText}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1.5,
    paddingHorizontal: 4,
  },
  input: {
    flex: 1,
    height: 44,
    fontSize: 15,
  },
  eyeButton: {
    padding: 8,
  },
  errorText: {
    fontSize: 12,
    marginTop: 2,
  },
})
