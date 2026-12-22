"use client"

import * as React from "react"

export type ThemeMode = "light" | "dark" | "system"
export type ResolvedTheme = "light" | "dark"

export type ThemeProviderProps = {
  children: React.ReactNode
  attribute?: string
  defaultTheme?: ThemeMode
  enableSystem?: boolean
  disableTransitionOnChange?: boolean
  storageKey?: string
}

type ThemeContextValue = {
  theme: ThemeMode
  setTheme: (theme: ThemeMode | ((prev: ThemeMode) => ThemeMode)) => void
  resolvedTheme: ResolvedTheme
  systemTheme: ResolvedTheme
  themes: ThemeMode[]
}

const ThemeContext = React.createContext<ThemeContextValue | undefined>(undefined)

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function ThemeProvider({
  children,
  attribute = "class",
  defaultTheme = "system",
  enableSystem = true,
  disableTransitionOnChange = false,
  storageKey = "theme",
}: ThemeProviderProps) {
  const [theme, setThemeState] = React.useState<ThemeMode>(() => {
    if (typeof window === "undefined") return defaultTheme
    try {
      const saved = localStorage.getItem(storageKey)
      if (saved === "light" || saved === "dark" || saved === "system") return saved
    } catch {
      // ignore storage errors
    }
    return defaultTheme
  })

  const [systemTheme, setSystemTheme] = React.useState<ResolvedTheme>(() => getSystemTheme())

  const resolvedTheme: ResolvedTheme =
    theme === "system" && enableSystem ? systemTheme : theme === "dark" ? "dark" : "light"

  const applyTheme = React.useCallback(
    (nextResolved: ResolvedTheme) => {
      if (typeof document === "undefined") return
      let cleanup: (() => void) | null = null
      if (disableTransitionOnChange) {
        const style = document.createElement("style")
        style.appendChild(
          document.createTextNode(
            "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}",
          ),
        )
        document.head.appendChild(style)
        cleanup = () => {
          window.getComputedStyle(document.body)
          setTimeout(() => {
            style.remove()
          }, 1)
        }
      }

      const root = document.documentElement
      if (attribute === "class") {
        root.classList.remove("light", "dark")
        root.classList.add(nextResolved)
      } else {
        root.setAttribute(attribute, nextResolved)
      }
      root.style.colorScheme = nextResolved
      cleanup?.()
    },
    [attribute, disableTransitionOnChange],
  )

  React.useEffect(() => {
    applyTheme(resolvedTheme)
  }, [applyTheme, resolvedTheme])

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => setSystemTheme(mq.matches ? "dark" : "light")
    onChange()
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])

  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== storageKey) return
      const next = event.newValue
      if (next === "light" || next === "dark" || next === "system") {
        setThemeState(next)
      } else {
        setThemeState(defaultTheme)
      }
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [defaultTheme, storageKey])

  const setTheme = React.useCallback(
    (value: ThemeMode | ((prev: ThemeMode) => ThemeMode)) => {
      setThemeState((prev) => {
        const next = typeof value === "function" ? value(prev) : value
        try {
          localStorage.setItem(storageKey, next)
        } catch {
          // ignore storage errors
        }
        return next
      })
    },
    [storageKey],
  )

  const ctx = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      resolvedTheme,
      systemTheme,
      themes: enableSystem ? ["light", "dark", "system"] : ["light", "dark"],
    }),
    [enableSystem, resolvedTheme, setTheme, systemTheme, theme],
  )

  return <ThemeContext.Provider value={ctx}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const ctx = React.useContext(ThemeContext)
  if (!ctx) {
    return {
      theme: "system",
      setTheme: () => {},
      resolvedTheme: "light",
      systemTheme: "light",
      themes: ["light", "dark", "system"],
    }
  }
  return ctx
}
