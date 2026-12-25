import React, { useMemo, useState } from "react"
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native"
import { Plus } from "lucide-react-native"
import { useMobileTheme } from "../context/ThemeContext"
import { MobileSearchableSelect, type MobileSearchableOption } from "./MobileSearchableSelect"

export type MobileSelectableService = {
  id: string
  key: string
  name: string
  category: string
  customerPrice: number
  image?: string | null
}

type MobileServiceSelectorProps = {
  services: MobileSelectableService[]
  selectedKeys: string[]
  onAddService: (service: MobileSelectableService) => void
  onRemoveByKey?: (serviceKey: string) => void
}

export function MobileServiceSelector({
  services,
  selectedKeys,
  onAddService,
}: MobileServiceSelectorProps) {
  const { tokens } = useMobileTheme()
  const [categoryFilter, setCategoryFilter] = useState("ALL")
  const [pickerKey, setPickerKey] = useState("")

  const categories = useMemo(
    () => ["ALL", ...Array.from(new Set(services.map((s) => s.category).filter(Boolean))).sort()],
    [services],
  )

  const filteredServices = useMemo(() => {
    if (categoryFilter === "ALL") return services
    return services.filter((s) => s.category === categoryFilter)
  }, [categoryFilter, services])

  const pickerOptions = useMemo<MobileSearchableOption[]>(
    () =>
      filteredServices.map((svc) => {
        const count = selectedKeys.filter((k) => k === svc.key).length
        return {
          value: svc.key,
          label: svc.name,
          subtitle: `${svc.category} • Rs. ${svc.customerPrice.toLocaleString("en-IN")}`,
          badge: count > 0 ? `Added (${count})` : undefined,
          searchText: `${svc.name} ${svc.category} ${svc.key}`,
        }
      }),
    [filteredServices, selectedKeys],
  )

  return (
    <View style={{ gap: 10 }}>
      {categories.length > 2 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {categories.map((cat) => {
            const active = categoryFilter === cat
            return (
              <Pressable
                key={cat}
                onPress={() => setCategoryFilter(cat)}
                style={[
                  styles.catChip,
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
                    color: active ? tokens.primaryForeground : tokens.mutedForeground,
                  }}
                >
                  {cat === "ALL" ? `All (${services.length})` : cat}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      ) : null}

      <MobileSearchableSelect
        label="Add Tailoring Service *"
        value={pickerKey}
        options={pickerOptions}
        maxInitialOptions={6}
        maxSearchResults={40}
        placeholder={
          selectedKeys.length > 0
            ? `+ Add another service (${selectedKeys.length} selected)`
            : `Browse & select service (${filteredServices.length} available)...`
        }
        modalTitle="Select Tailoring Service"
        searchPlaceholder="Search by service name or category..."
        emptyLabel="No matching tailoring services found."
        onValueChange={(svcKey) => {
          const picked = services.find((s) => s.key === svcKey)
          if (picked) onAddService(picked)
          setPickerKey("")
        }}
      />

      {filteredServices.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {filteredServices.slice(0, 6).map((svc) => {
            const count = selectedKeys.filter((k) => k === svc.key).length
            return (
              <Pressable
                key={svc.id}
                onPress={() => onAddService(svc)}
                style={[
                  styles.quickChip,
                  {
                    backgroundColor: count > 0 ? tokens.secondary : tokens.background,
                    borderColor: count > 0 ? tokens.accent : tokens.border,
                    borderRadius: tokens.radius,
                  },
                ]}
              >
                <Plus size={12} color={tokens.accent} />
                <Text style={{ fontSize: 11, fontWeight: "700", color: tokens.foreground }} numberOfLines={1}>
                  {svc.name}
                  {count > 0 ? ` (${count})` : ""}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  catChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
})
