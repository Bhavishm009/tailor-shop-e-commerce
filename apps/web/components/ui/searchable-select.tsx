"use client"

import { useMemo, useState } from "react"
import { Check, ChevronsUpDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { cn } from "@/lib/utils"

export type SearchableSelectOption = {
  value: string
  label: string
  searchText?: string
}

type SearchableSelectProps = {
  id?: string
  value: string
  onValueChange: (value: string) => void
  options: SearchableSelectOption[]
  placeholder?: string
  searchPlaceholder?: string
  emptyLabel?: string
  disabled?: boolean
  className?: string
  maxInitialOptions?: number
  maxSearchResults?: number
}

export function SearchableSelect({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Select option",
  searchPlaceholder = "Search...",
  emptyLabel = "No results found.",
  disabled,
  className,
  maxInitialOptions = 5,
  maxSearchResults = 30,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value) || null,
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

    const tokens = cleanQuery.split(/\s+/).filter(Boolean)
    return options
      .filter((option) => {
        const hay = `${option.label} ${option.searchText || ""}`.toLowerCase()
        return tokens.every((tok) => hay.includes(tok))
      })
      .slice(0, maxSearchResults)
  }, [maxInitialOptions, maxSearchResults, options, query, selectedOption])

  const hasMoreHidden = !query.trim() && options.length > visibleOptions.length

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("h-10 w-full justify-between font-normal", className)}
        >
          <span className={cn("truncate text-left", !selectedOption && "text-muted-foreground")}>
            {selectedOption?.label || placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(calc(100vw-1.5rem),max(var(--radix-popover-trigger-width),260px))] p-0 shadow-lg"
      >
        <Command shouldFilter={false}>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={searchPlaceholder}
          />
          <div className="border-b bg-muted/30 px-3 py-1 text-[11px] text-muted-foreground">
            {query.trim()
              ? `${visibleOptions.length} matching result(s)`
              : hasMoreHidden
                ? `Latest ${visibleOptions.length} of ${options.length} — type to search all`
                : `${options.length} option(s)`}
          </div>
          <CommandList className="max-h-[min(16rem,45dvh)]">
            {visibleOptions.length === 0 ? (
              <CommandEmpty>{emptyLabel}</CommandEmpty>
            ) : (
              <CommandGroup>
                {visibleOptions.map((option) => {
                  const isSelected = value === option.value
                  return (
                    <CommandItem
                      key={option.value}
                      value={option.value}
                      onSelect={() => {
                        onValueChange(option.value)
                        setQuery("")
                        setOpen(false)
                      }}
                      className={cn(
                        "cursor-pointer rounded-sm px-2.5 py-2 text-sm data-[selected=true]:bg-muted data-[selected=true]:text-foreground",
                        isSelected && "bg-primary/10 font-medium text-foreground",
                      )}
                    >
                      <Check className={cn("mr-2 h-4 w-4 shrink-0 text-primary", isSelected ? "opacity-100" : "opacity-0")} />
                      <span className="truncate">{option.label}</span>
                    </CommandItem>
                  )
                })}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
