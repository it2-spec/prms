"use client"

import * as React from "react"

export type Theme = "light" | "dark" | "system"

type ThemeContextValue = {
  theme: Theme
  setTheme: (theme: Theme) => void
}

const ThemeContext = React.createContext<ThemeContextValue | undefined>(
  undefined
)

function withoutTransitions(fn: () => void) {
  const style = document.createElement("style")
  style.appendChild(
    document.createTextNode(
      "*, *::before, *::after { transition: none !important; animation: none !important; }"
    )
  )
  document.head.appendChild(style)
  fn()
  void window.getComputedStyle(document.body).opacity
  requestAnimationFrame(() => {
    setTimeout(() => {
      style.remove()
    }, 0)
  })
}

export function ThemeProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [theme, setThemeState] = React.useState<Theme>("system")
  const [isInitialized, setIsInitialized] = React.useState(false)

  // Load saved theme after mounting without overwriting pre-paint theme before read
  React.useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as Theme | null

    if (
      savedTheme === "light" ||
      savedTheme === "dark" ||
      savedTheme === "system"
    ) {
      setThemeState(savedTheme)
    }
    setIsInitialized(true)
  }, [])

  // Apply theme to document once initialized
  React.useEffect(() => {
    if (!isInitialized) return
    const root = document.documentElement

    const applyTheme = (currentTheme: Theme) => {
      const isDark =
        currentTheme === "dark" ||
        (currentTheme === "system" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches)

      root.classList.toggle("dark", isDark)
      root.classList.toggle("light", !isDark)
      root.style.colorScheme = isDark ? "dark" : "light"
    }

    applyTheme(theme)

    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)")
      const listener = () => withoutTransitions(() => applyTheme("system"))

      mq.addEventListener("change", listener)

      return () => mq.removeEventListener("change", listener)
    }
  }, [theme, isInitialized])

  const setTheme = (newTheme: Theme) => {
    localStorage.setItem("theme", newTheme)
    withoutTransitions(() => {
      setThemeState(newTheme)
    })
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const context = React.useContext(ThemeContext)

  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider")
  }

  return context
}
