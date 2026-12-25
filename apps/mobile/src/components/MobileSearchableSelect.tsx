import React, { useMemo, useState } from "react"
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native"
import { Check, ChevronDown, Search, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { SwipeableBottomSheet } from "./SwipeableBottomSheet"

export type MobileSearchableOption = {
  value: string
  label: string
  subtitle?: string
  badge?: string
  searchText?: string
  disabled?: boolean
}

type MobileSearchableSelectProps = {
  label?: string
  required?: boolean
  value: string
  onValueChange: (value: string) => void
  options: MobileSearchableOption[]
  placeholder?: string
  modalTitle?: string
  searchPlaceholder?: string
  emptyLabel?: string
  disabled?: boolean
  maxInitialOptions?: number
  maxSearchResults?: number
  allowClear?: boolean
  clearLabel?: string
}

export function MobileSearchableSelect({
  label,
  required,
  value,
  onValueChange,
  options,
  placeholder = "Select option",
  modalTitle,
  searchPlaceholder = "Search...",
  emptyLabel = "No matching results found.",
  disabled = false,
  maxInitialOptions = 5,
  maxSearchResults = 30,
  allowClear = false,
  clearLabel = "Clear selection",
}: MobileSearchableSelectProps) {
  const { tokens } = useMobileTheme()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value],
  )

  const visibleOptions = useMemo(() => {
    const cleanQuery = query.trim().toLowerCase()
    if (!cleanQuery) {
      const top = options.slice(0, maxInitialOptions)
      if (selectedOption && !top.some((o) => o.value === selectedOption.value)) {
        return [selectedOption, ...top.slice(0, Math.max(0, maxInitialOptions - 1))]
      }
      return top
    }
    const tokensList = cleanQuery.split(/\s+/).filter(Boolean)
    return options
      .filter((opt) => {
        const hay = `${opt.label} ${opt.subtitle || ""} ${opt.badge || ""} ${opt.searchText || ""}`.toLowerCase()
        return tokensList.every((tok) => hay.includes(tok))
      })
      .slice(0, maxSearchResults)
  }, [maxInitialOptions, maxSearchResults, options, query, selectedOption])

  const hasMoreHidden = !query.trim() && options.length > visibleOptions.length

  const closeSheet = () => {
    setOpen(false)
    setQuery("")
  }

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={[styles.label, { color: tokens.mutedForeground }]}>
          {label}
          {required ? <Text style={{ color: tokens.destructive }}> *</Text> : null}
        </Text>
      ) : null}

      <Pressable
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          {
            borderBottomColor: tokens.border,
            backgroundColor: disabled ? tokens.muted : "transparent",
            opacity: disabled ? 0.6 : 1,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 14,
              fontWeight: selectedOption ? "600" : "400",
              color: selectedOption ? tokens.foreground : tokens.mutedForeground,
            }}
          >
            {selectedOption?.label || placeholder}
          </Text>
          {selectedOption?.subtitle ? (
            <Text numberOfLines={1} style={{ fontSize: 11, color: tokens.mutedForeground }}>
              {selectedOption.subtitle}
            </Text>
          ) : null}
        </View>
        <ChevronDown size={16} color={tokens.mutedForeground} />
      </Pressable>

      <SwipeableBottomSheet
        visible={open}
        onClose={closeSheet}
        maxHeight="82%"
        header={
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
              <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>
                {modalTitle || label || "Select Option"}
              </Text>
              <Pressable onPress={closeSheet} style={{ padding: 4 }}>
                <X size={18} color={tokens.mutedForeground} />
              </Pressable>
            </View>
            <View
              style={[
                styles.searchBar,
                {
                  backgroundColor: tokens.background,
                  borderColor: tokens.border,
                  borderRadius: tokens.radius,
                },
              ]}
            >
              <Search size={15} color={tokens.mutedForeground} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={searchPlaceholder}
                placeholderTextColor={tokens.mutedForeground}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ flex: 1, fontSize: 14, color: tokens.foreground, paddingVertical: 8 }}
              />
              {query ? (
                <Pressable onPress={() => setQuery("")} style={{ padding: 2 }}>
                  <X size={14} color={tokens.mutedForeground} />
                </Pressable>
              ) : null}
            </View>
            <Text style={{ fontSize: 11, color: tokens.mutedForeground }}>
              {query.trim()
                ? `${visibleOptions.length} matching result(s)`
                : hasMoreHidden
                  ? `Latest ${visibleOptions.length} of ${options.length} — type above to search all`
                  : `${options.length} option(s)`}
            </Text>
          </View>
        }
      >
        <ScrollView
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          style={{
            flexGrow: 0,
            maxHeight: Math.round(Dimensions.get("window").height * 0.5),
            minHeight: visibleOptions.length > 0 ? Math.min(220, visibleOptions.length * 64 + 18) : 64,
          }}
          contentContainerStyle={{ gap: 6, paddingTop: 2, paddingBottom: 18 }}
        >
          {allowClear && value ? (
            <Pressable
              onPress={() => {
                onValueChange("")
                closeSheet()
              }}
              style={[
                styles.optionRow,
                {
                  borderColor: tokens.border,
                  backgroundColor: tokens.secondary,
                  borderRadius: Math.max(8, tokens.radius - 2),
                },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>{clearLabel}</Text>
            </Pressable>
          ) : null}

          {visibleOptions.length === 0 ? (
            <Text style={{ fontSize: 13, color: tokens.mutedForeground, textAlign: "center", paddingVertical: 20 }}>
              {emptyLabel}
            </Text>
          ) : (
            visibleOptions.map((opt) => {
              const isSelected = value === opt.value
              return (
                <Pressable
                  key={opt.value}
                  disabled={opt.disabled}
                  onPress={() => {
                    onValueChange(opt.value)
                    closeSheet()
                  }}
                  style={[
                    styles.optionRow,
                    {
                      borderColor: isSelected ? tokens.accent : tokens.border,
                      backgroundColor: isSelected ? tokens.sidebarAccent : tokens.background,
                      borderRadius: Math.max(8, tokens.radius - 2),
                      opacity: opt.disabled ? 0.5 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text
                        numberOfLines={1}
                        style={{
                          flexShrink: 1,
                          fontSize: 13,
                          fontWeight: isSelected ? "700" : "600",
                          color: isSelected ? tokens.sidebarAccentForeground : tokens.foreground,
                        }}
                      >
                        {opt.label}
                      </Text>
                      {opt.badge ? (
                        <View
                          style={{
                            borderRadius: 999,
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            backgroundColor: tokens.card,
                            borderWidth: 1,
                            borderColor: tokens.border,
                          }}
                        >
                          <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.accent }}>{opt.badge}</Text>
                        </View>
                      ) : null}
                    </View>
                    {opt.subtitle ? (
                      <Text numberOfLines={2} style={{ fontSize: 11, color: tokens.mutedForeground }}>
                        {opt.subtitle}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected ? <Check size={16} color={tokens.accent} /> : null}
                </Pressable>
              )
            })
          )}
        </ScrollView>
      </SwipeableBottomSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    gap: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  trigger: {
    minHeight: 42,
    borderBottomWidth: 1.5,
    paddingHorizontal: 4,
    paddingVertical: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
  },
  optionRow: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
})
