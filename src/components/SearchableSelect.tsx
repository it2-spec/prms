"use client";

import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X, Plus } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
};

interface SearchableSelectProps {
  options: SelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  required?: boolean;
  name?: string; // for hidden input (form submission)
  className?: string;
  triggerClassName?: string;
  creatable?: boolean;
  onCreateNew?: (customValue: string) => void;
  creatableText?: (query: string) => string;
  autoFocus?: boolean;
  onSelectComplete?: () => void;
}

export default function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = "-- Select Option --",
  disabled = false,
  required = false,
  name,
  className = "",
  triggerClassName = "",
  creatable = false,
  onCreateNew,
  creatableText,
  autoFocus = false,
  onSelectComplete,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = options.find((o) => o.value === value);

  // Filter options based on active search text
  const filtered = isTyping && search.trim()
    ? options.filter((o) => o.label.toLowerCase().includes(search.toLowerCase()))
    : options;

  const hasExactMatch = options.some(
    (o) => o.label.toLowerCase() === search.trim().toLowerCase()
  );
  const showCreatable = Boolean(creatable && search.trim() && !hasExactMatch);

  // Calculate fixed floating position from triggerRef so dropdown never stretches measurement
  const updateDropdownPos = () => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const openUpwards = spaceBelow < 240 && rect.top > 240;

      setDropdownStyle({
        position: "fixed",
        top: openUpwards ? undefined : `${rect.bottom + 4}px`,
        bottom: openUpwards ? `${window.innerHeight - rect.top + 4}px` : undefined,
        left: `${rect.left}px`,
        width: `${Math.max(rect.width, 280)}px`,
        maxWidth: "calc(100vw - 24px)",
        zIndex: 9999,
      });
    }
  };

  useLayoutEffect(() => {
    if (open) {
      updateDropdownPos();
      window.addEventListener("scroll", updateDropdownPos, true);
      window.addEventListener("resize", updateDropdownPos);
      return () => {
        window.removeEventListener("scroll", updateDropdownPos, true);
        window.removeEventListener("resize", updateDropdownPos);
      };
    }
  }, [open]);

  // Keep highlightedIndex in bounds when filtered options change
  useEffect(() => {
    setHighlightedIndex(0);
  }, [filtered.length]);

  // Close dropdown on outside click (allow clicks inside portaled dropdown)
  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      const insideContainer = containerRef.current?.contains(target);
      const insideDropdown = dropdownRef.current?.contains(target);
      if (!insideContainer && !insideDropdown) {
        setOpen(false);
        setIsTyping(false);
        setSearch("");
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Scroll highlighted item into view
  useEffect(() => {
    if (open && listRef.current) {
      const item = listRef.current.children[highlightedIndex] as HTMLElement;
      if (item) {
        item.scrollIntoView({ block: "nearest" });
      }
    }
  }, [highlightedIndex, open]);

  // Auto-focus input when requested (e.g., newly added row)
  useEffect(() => {
    if (!autoFocus || disabled) return;
    const raf = requestAnimationFrame(() => {
      inputRef.current?.scrollIntoView({ block: "nearest" });
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [autoFocus, disabled]);

  function handleSelect(optValue: string) {
    onChange(optValue);
    setOpen(false);
    setIsTyping(false);
    setSearch("");
    requestAnimationFrame(() => onSelectComplete?.());
  }

  function handleCreateNew(customText: string) {
    if (onCreateNew) {
      onCreateNew(customText);
    } else {
      onChange(customText);
    }
    setOpen(false);
    setIsTyping(false);
    setSearch("");
    requestAnimationFrame(() => onSelectComplete?.());
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onChange("");
    setSearch("");
    setIsTyping(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;

    if (!open) {
      if (e.key === "Enter" && value && onSelectComplete) {
        e.preventDefault();
        onSelectComplete();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setOpen(true);
        e.preventDefault();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < filtered.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : filtered.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filtered[highlightedIndex]) {
        handleSelect(filtered[highlightedIndex].value);
      } else if (showCreatable) {
        handleCreateNew(search.trim());
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setIsTyping(false);
      setSearch("");
    }
  }

  const displayValue = isTyping
    ? search
    : selected
    ? selected.label
    : value || "";

  return (
    <div ref={containerRef} className={`relative w-full ${className}`}>
      {/* Hidden input for native form submission */}
      {name && <input type="hidden" name={name} value={value} required={required} />}

      {/* Main Single Combobox Input */}
      <div
        ref={triggerRef}
        onClick={() => {
          if (!disabled) {
            setOpen(true);
            inputRef.current?.focus();
          }
        }}
        className={`
          w-full flex items-center justify-between gap-2
          px-3.5 py-2.5 text-sm
          border rounded-xl bg-white
          cursor-text transition-all duration-150
          ${disabled
            ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
            : open
            ? "border-blue-500 ring-2 ring-blue-500/15 shadow-xs"
            : "border-slate-200 hover:border-slate-300 shadow-xs"
          }
          ${triggerClassName}
        `}
      >
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={displayValue}
          placeholder={placeholder}
          onChange={(e) => {
            setSearch(e.target.value);
            setIsTyping(true);
            if (!open) setOpen(true);
          }}
          onFocus={(e) => {
            if (!disabled) {
              setOpen(true);
              e.target.select();
            }
          }}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          className="w-full bg-transparent text-sm outline-none text-slate-800 placeholder:text-slate-400 truncate cursor-text"
        />

        <div className="flex items-center gap-1 shrink-0">
          {(value || search) && !disabled && (
            <button
              type="button"
              onClick={handleClear}
              className="p-1 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              title="Clear selection"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              if (!disabled) {
                if (open) {
                  setOpen(false);
                  setIsTyping(false);
                } else {
                  setOpen(true);
                  inputRef.current?.focus();
                }
              }
            }}
            className="p-0.5 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${open ? "rotate-180 text-blue-500" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Floating Dropdown List (Portaled + Fixed position so never clipped or offset) */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={dropdownRef}
            style={dropdownStyle}
            className="fixed bg-popover text-popover-foreground border border-border rounded-xl shadow-2xl overflow-hidden animate-in fade-in-50 zoom-in-98 duration-100"
          >
            {showCreatable && (
              <div
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleCreateNew(search.trim());
                }}
                className="px-3.5 py-2.5 text-xs cursor-pointer flex items-center gap-2 bg-primary/10 hover:bg-primary/15 text-primary font-semibold border-b border-border transition-colors"
              >
                <Plus className="w-4 h-4 text-primary shrink-0" />
                <span className="truncate">
                  {creatableText
                    ? creatableText(search.trim())
                    : `+ Use "${search.trim()}" as New Item`}
                </span>
              </div>
            )}

            <ul ref={listRef} className="max-h-56 overflow-y-auto py-1">
              {filtered.length === 0 && !showCreatable ? (
                <li className="px-4 py-3 text-xs text-muted-foreground text-center">
                  {search.trim() ? (
                    <>No results match &ldquo;{search}&rdquo;</>
                  ) : (
                    "No items available"
                  )}
                </li>
              ) : (
                filtered.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex;
                  return (
                    <li
                      key={opt.value}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelect(opt.value);
                      }}
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      className={`
                      px-3.5 py-2 text-xs cursor-pointer flex items-center justify-between gap-2
                      transition-colors
                      ${
                        isHighlighted
                          ? "bg-accent text-accent-foreground"
                          : "text-popover-foreground"
                      }
                      ${isSelected ? "font-bold text-primary bg-primary/10" : ""}
                    `}
                    >
                      <span className="truncate">{opt.label}</span>
                      {isSelected && <span className="text-primary font-bold shrink-0">✓</span>}
                    </li>
                  );
                })
              )}
            </ul>

            {options.length > 5 && (
              <div className="px-3.5 py-1.5 border-t border-border text-[10px] text-muted-foreground font-medium bg-muted/50 flex items-center justify-between">
                <span>
                  {filtered.length} dari {options.length} item master
                </span>
                {creatable && <span className="italic">Ketik nama lain untuk buat baru</span>}
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
