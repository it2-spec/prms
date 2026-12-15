"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { FileTextIcon, SearchIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"

export type HeaderSearchItem = {
  label: string
  href: string
  group?: string
  icon?: LucideIcon
}

export function HeaderSearch({ items }: { items: HeaderSearchItem[] }) {
  const [open, setOpen] = React.useState(false)
  const router = useRouter()

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        setOpen((value) => !value)
      }
    }

    document.addEventListener("keydown", handleKeyDown)

    return () => {
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  const grouped = React.useMemo(() => {
    const map = new Map<string, HeaderSearchItem[]>()
    for (const item of items) {
      const groupName = item.group ?? "Menu"
      const existing = map.get(groupName)
      if (existing) {
        existing.push(item)
      } else {
        map.set(groupName, [item])
      }
    }
    return Array.from(map.entries())
  }, [items])

  const handleSelect = (href: string) => {
    setOpen(false)
    router.push(href)
  }

  return (
    <>
      {/* Desktop search trigger */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="
          relative hidden w-64 md:block
          rounded-lg
          outline-none
          focus-visible:ring-1
          focus-visible:ring-ring
        "
      >
        <SearchIcon
          className="
            absolute left-2.5 top-1/2
            size-4 -translate-y-1/2
            text-muted-foreground
          "
        />

        <div
          className="
            flex h-8 w-full items-center
            rounded-lg
            border border-border/70
            bg-muted/30
            pl-8 pr-12
            text-left text-sm
            text-muted-foreground
            shadow-none
            transition-colors
            hover:bg-muted/50
          "
        >
          Search menu...
        </div>

        <kbd
          className="
            pointer-events-none
            absolute right-2 top-1/2
            flex h-5 -translate-y-1/2
            items-center gap-0.5
            rounded border border-border/70
            bg-background
            px-1.5
            text-[10px]
            font-medium
            text-muted-foreground
          "
        >
          <span>⌘</span>
          <span>K</span>
        </kbd>
      </button>

      {/* Mobile search */}
      <Button
        variant="ghost"
        size="icon"
        className="
          size-8
          text-muted-foreground
          hover:bg-muted
          hover:text-foreground
          md:hidden
        "
        aria-label="Search menu"
        onClick={() => setOpen(true)}
      >
        <SearchIcon className="size-4" />
      </Button>

      {/* Search dialog */}
      <CommandDialog open={open} onOpenChange={setOpen}>
        <Command>
          <CommandInput placeholder="Search pages or menus..." />

          <CommandList>
            <CommandEmpty>No menu found.</CommandEmpty>

            {grouped.map(([groupName, groupItems], idx) => (
              <React.Fragment key={groupName}>
                {idx > 0 && <CommandSeparator />}
                <CommandGroup heading={groupName}>
                  {groupItems.map((item) => {
                    const Icon = item.icon ?? FileTextIcon
                    return (
                      <CommandItem
                        key={item.href}
                        value={`${item.label} ${groupName} ${item.href}`}
                        onSelect={() => handleSelect(item.href)}
                      >
                        <Icon />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        <span className="shrink-0 text-right text-xs text-muted-foreground">
                          {groupName}
                        </span>
                      </CommandItem>
                    )
                  })}
                </CommandGroup>
              </React.Fragment>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
