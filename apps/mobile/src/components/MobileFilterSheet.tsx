import React from "react"
import { Dimensions, Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { RotateCcw, SlidersHorizontal, X } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { AnimatedPressable } from "./Motion"
import { SwipeableBottomSheet } from "./SwipeableBottomSheet"
import { UnderlineInput } from "./UnderlineInput"

export type FilterOptionChip = {
  value: string
  label: string
}

export function MobileFilterTriggerButton({
  activeCount = 0,
  onPress,
  label = "Filters",
}: {
  activeCount?: number
  onPress: () => void
  label?: string
}) {
  const { tokens } = useMobileTheme()
  return (
    <AnimatedPressable
      onPress={onPress}
      style={[
        styles.triggerBtn,
        {
          borderColor: activeCount > 0 ? tokens.primary : tokens.border,
          backgroundColor: activeCount > 0 ? tokens.secondary : tokens.card,
          borderRadius: tokens.radius,
        },
      ]}
    >
      <SlidersHorizontal size={13} color={activeCount > 0 ? tokens.primary : tokens.foreground} />
      <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.foreground }}>{label}</Text>
      {activeCount > 0 ? (
        <View style={[styles.badge, { backgroundColor: tokens.primary }]}>
          <Text style={{ fontSize: 10, fontWeight: "700", color: tokens.primaryForeground }}>{activeCount}</Text>
        </View>
      ) : null}
    </AnimatedPressable>
  )
}

export function FilterChipGroup({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: FilterOptionChip[]
  onChange: (value: string) => void
}) {
  const { tokens } = useMobileTheme()
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.groupLabel, { color: tokens.mutedForeground }]}>{label.toUpperCase()}</Text>
      <View style={styles.chipWrap}>
        {options.map((opt) => {
          const active = value === opt.value
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(opt.value)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? tokens.primary : tokens.background,
                  borderColor: active ? tokens.primary : tokens.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: active ? "700" : "500",
                  color: active ? tokens.primaryForeground : tokens.foreground,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

export function FilterMultiChipGroup({
  label,
  selected,
  options,
  onToggle,
}: {
  label: string
  selected: string[]
  options: FilterOptionChip[]
  onToggle: (value: string) => void
}) {
  const { tokens } = useMobileTheme()
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.groupLabel, { color: tokens.mutedForeground }]}>{label.toUpperCase()}</Text>
      <View style={styles.chipWrap}>
        {options.map((opt) => {
          const active = selected.includes(opt.value)
          return (
            <Pressable
              key={opt.value}
              onPress={() => onToggle(opt.value)}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? tokens.primary : tokens.background,
                  borderColor: active ? tokens.primary : tokens.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: active ? "700" : "500",
                  color: active ? tokens.primaryForeground : tokens.foreground,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

export function FilterDatePresetSection({
  datePreset,
  onDatePresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
}: {
  datePreset: string
  onDatePresetChange: (preset: string) => void
  customFrom: string
  customTo: string
  onCustomFromChange: (value: string) => void
  onCustomToChange: (value: string) => void
}) {
  return (
    <View style={{ gap: 8 }}>
      <FilterChipGroup
        label="Date Filter"
        value={datePreset}
        onChange={onDatePresetChange}
        options={[
          { value: "ALL", label: "All Dates" },
          { value: "TODAY", label: "Today" },
          { value: "YESTERDAY", label: "Yesterday" },
          { value: "THIS_WEEK", label: "This Week" },
          { value: "LAST_WEEK", label: "Last Week" },
          { value: "CUSTOM", label: "Custom Range" },
        ]}
      />
      {datePreset === "CUSTOM" ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}>
            <UnderlineInput
              label="From Date"
              value={customFrom}
              onChangeText={onCustomFromChange}
              placeholder="YYYY-MM-DD"
            />
          </View>
          <View style={{ flex: 1 }}>
            <UnderlineInput
              label="To Date"
              value={customTo}
              onChangeText={onCustomToChange}
              placeholder="YYYY-MM-DD"
            />
          </View>
        </View>
      ) : null}
    </View>
  )
}

export function MobileFilterSheet({
  visible,
  onClose,
  title = "Filters",
  onReset,
  children,
}: {
  visible: boolean
  onClose: () => void
  title?: string
  onReset?: () => void
  children: React.ReactNode
}) {
  const { tokens } = useMobileTheme()

  return (
    <SwipeableBottomSheet
      visible={visible}
      onClose={onClose}
      maxHeight="85%"
      header={
        <View style={styles.sheetHeader}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: tokens.foreground }}>{title}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            {onReset ? (
              <Pressable onPress={onReset} style={styles.resetBtn}>
                <RotateCcw size={12} color={tokens.accent} />
                <Text style={{ fontSize: 12, fontWeight: "700", color: tokens.accent }}>Reset</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={onClose} style={{ padding: 4 }}>
              <X size={18} color={tokens.mutedForeground} />
            </Pressable>
          </View>
        </View>
      }
    >
      <ScrollView
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, maxHeight: Math.round(Dimensions.get("window").height * 0.56) }}
        contentContainerStyle={{ gap: 14, paddingBottom: 14 }}
      >
        {children}
      </ScrollView>

      <View style={[styles.footerRow, { borderTopColor: tokens.border }]}>
        {onReset ? (
          <AnimatedPressable
            onPress={onReset}
            style={[styles.footerBtn, { borderColor: tokens.border, backgroundColor: tokens.background, borderRadius: tokens.radius }]}
          >
            <Text style={{ fontSize: 13, fontWeight: "600", color: tokens.foreground }}>Clear All</Text>
          </AnimatedPressable>
        ) : null}
        <AnimatedPressable
          onPress={onClose}
          style={[styles.footerBtn, { flex: 1, backgroundColor: tokens.primary, borderColor: tokens.primary, borderRadius: tokens.radius }]}
        >
          <Text style={{ fontSize: 13, fontWeight: "700", color: tokens.primaryForeground }}>Apply &amp; Close</Text>
        </AnimatedPressable>
      </View>
    </SwipeableBottomSheet>
  )
}

export function getPresetDateBounds(datePreset: string, customFrom?: string, customTo?: string) {
  const now = new Date()
  const startOfDay = (d: Date) => {
    const x = new Date(d)
    x.setHours(0, 0, 0, 0)
    return x
  }
  const endOfDay = (d: Date) => {
    const x = new Date(d)
    x.setHours(23, 59, 59, 999)
    return x
  }
  const startOfWeek = (d: Date) => {
    const x = startOfDay(d)
    const diff = (x.getDay() + 6) % 7
    x.setDate(x.getDate() - diff)
    return x
  }

  let from: Date | null = null
  let to: Date | null = null
  if (datePreset === "TODAY") {
    from = startOfDay(now)
    to = endOfDay(now)
  } else if (datePreset === "YESTERDAY") {
    const y = new Date(now)
    y.setDate(y.getDate() - 1)
    from = startOfDay(y)
    to = endOfDay(y)
  } else if (datePreset === "THIS_WEEK") {
    from = startOfWeek(now)
    to = endOfDay(now)
  } else if (datePreset === "LAST_WEEK") {
    const thisStart = startOfWeek(now)
    const lastStart = new Date(thisStart)
    lastStart.setDate(lastStart.getDate() - 7)
    const lastEnd = new Date(thisStart)
    lastEnd.setMilliseconds(lastEnd.getMilliseconds() - 1)
    from = lastStart
    to = lastEnd
  } else if (datePreset === "CUSTOM") {
    if (customFrom?.trim()) {
      const f = new Date(customFrom.trim())
      if (!Number.isNaN(f.getTime())) from = startOfDay(f)
    }
    if (customTo?.trim()) {
      const t = new Date(customTo.trim())
      if (!Number.isNaN(t.getTime())) to = endOfDay(t)
    }
  }
  return { from, to }
}

const styles = StyleSheet.create({
  triggerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  resetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  groupLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderTopWidth: 1,
    paddingTop: 12,
  },
  footerBtn: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: "center",
    justifyContent: "center",
  },
})
