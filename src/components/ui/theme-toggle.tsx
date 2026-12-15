
"use client"

import {
  MonitorIcon,
  MoonIcon,
  PaletteIcon,
  SunIcon,
} from "lucide-react"
import { useTheme } from "@/components/ui/theme-provider"

import { cn } from "@/lib/cn"

const themes = [
  { value: "light", icon: SunIcon, label: "Light" },
  { value: "dark", icon: MoonIcon, label: "Dark" },
  { value: "system", icon: MonitorIcon, label: "System" },
] as const

interface ThemeToggleProps {
  compact?: boolean
  className?: string
}

export function ThemeToggle({ compact = false, className }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme()

  const toggleTheme = () => {
    const isCurrentlyDark =
      theme === "dark" ||
      (theme === "system" &&
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark"))
    setTheme(isCurrentlyDark ? "light" : "dark")
  }

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        title="Toggle light/dark mode"
        className={cn(
          "flex size-8 items-center justify-center rounded-full bg-background transition-colors hover:bg-muted cursor-pointer",
          className
        )}
      >
        <SunIcon className="size-4 block dark:hidden" />
        <MoonIcon className="size-4 hidden dark:block" />
      </button>
    )
  }

  return (
    <div className="flex items-center justify-between px-2 py-1.5">
      <div className="flex items-center gap-2 text-sm">
        <PaletteIcon className="size-4 text-muted-foreground" />
        <span className="font-medium">Theme</span>
      </div>

      <div className="relative flex items-center gap-0.5 rounded-full border bg-muted/50 p-0.5">
        {themes.map(({ value, icon: Icon, label }) => {
          const active = theme === value

          return (
            <button
              key={value}
              type="button"
              onClick={() => setTheme(value)}
              aria-label={label}
              className={cn(
                "relative flex size-6 items-center justify-center rounded-full transition-colors",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {active && (
                <span className="absolute inset-0 rounded-full bg-background shadow-sm ring-1 ring-border" />
              )}

              <Icon className="relative size-3" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
