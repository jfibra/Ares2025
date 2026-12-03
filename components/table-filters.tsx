"use client"

import { useEffect, useMemo, useState } from "react"
import { SlidersHorizontal, X } from "lucide-react"

// The drop-down filters above a table: team, payment, receipt and so on. They narrow the list
// together with the search box, and the spreadsheet export follows them too.

export type TableFilter<T> = {
  key: string
  /** What the filter is about, for screen readers: "Team", "Payment". */
  label: string
  /** The choice that filters nothing: "All teams", "Any payment". */
  all: string
  /** Each label says what it is on its own ("Receipt uploaded", not "Yes"), because the box shows only the choice. */
  options: { value: string; label: string }[]
  test: (row: T, value: string) => boolean
}

/** One option per different value in the rows, A to Z. */
export function optionsFrom<T>(rows: T[], pick: (row: T) => unknown): { value: string; label: string }[] {
  const values = new Set<string>()
  for (const row of rows) {
    const value = String(pick(row) ?? "").trim()
    if (value) values.add(value)
  }
  return [...values].sort((a, b) => a.localeCompare(b)).map((value) => ({ value, label: value }))
}

/**
 * Keeps the chosen filters and applies them. `filters` should be memoised by the caller.
 * `scope` names the list being shown (the tab): a different list starts with no filter chosen.
 */
export function useTableFilters<T>(rows: T[], filters: TableFilter<T>[], scope = "") {
  const [values, setValues] = useState<Record<string, string>>({})
  useEffect(() => setValues({}), [scope])
  // A filter with nothing to choose between is not offered; a choice that no longer exists does not count.
  const offered = useMemo(() => filters.filter((filter) => filter.options.length >= 2), [filters])
  const active = useMemo(
    () => offered.filter((filter) => filter.options.some((option) => option.value === values[filter.key])),
    [offered, values],
  )
  const filtered = useMemo(
    () => (active.length ? rows.filter((row) => active.every((filter) => filter.test(row, values[filter.key]))) : rows),
    [rows, active, values],
  )
  return {
    filters: offered,
    values,
    filtered,
    activeCount: active.length,
    /** Changes whenever the choice changes: for sending a pager back to page 1. */
    signature: active.map((filter) => `${filter.key}=${values[filter.key]}`).join("&"),
    set: (key: string, value: string) => setValues((current) => ({ ...current, [key]: value })),
    clear: () => setValues({}),
  }
}

export function FilterBar<T>({
  filters,
  values,
  activeCount,
  onChange,
  onClear,
  className = "mt-3",
}: {
  filters: TableFilter<T>[]
  values: Record<string, string>
  activeCount: number
  onChange: (key: string, value: string) => void
  onClear: () => void
  className?: string
}) {
  // Phones: the filters fold away behind one button, so the list stays near the top.
  const [open, setOpen] = useState(false)
  if (filters.length === 0) return null
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setOpen((shown) => !shown)}
        aria-expanded={open}
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#2a1458] md:hidden"
      >
        <SlidersHorizontal size={16} className="text-[#b8862b]" /> Filters
        {activeCount ? <span className="rounded-full bg-[#2a1458] px-2 py-0.5 text-xs font-bold text-[#fbe7a1]">{activeCount}</span> : null}
      </button>
      <div className={`${open ? "mt-3 grid" : "hidden"} grid-cols-1 gap-2 min-[420px]:grid-cols-2 md:mt-0 md:flex md:flex-wrap md:items-center`}>
        <span className="hidden items-center gap-1.5 pr-1 text-sm font-semibold text-[#5c4a2a] md:inline-flex">
          <SlidersHorizontal size={16} className="text-[#b8862b]" /> Filter
        </span>
        {filters.map((filter) => {
          const chosen = filter.options.some((option) => option.value === values[filter.key]) ? values[filter.key] : ""
          return (
            <select
              key={filter.key}
              aria-label={filter.label}
              value={chosen}
              onChange={(event) => onChange(filter.key, event.target.value)}
              className={`h-10 min-w-0 max-w-full rounded-xl border px-3 text-sm outline-none transition-colors focus:border-[#c9972f] md:max-w-[15rem] ${
                chosen ? "border-[#2a1458] bg-[#f3eefc] font-semibold text-[#2a1458]" : "border-[#e3d3a8] bg-white text-[#2a1a3d]"
              }`}
            >
              <option value="">{filter.all}</option>
              {filter.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          )
        })}
        {activeCount ? (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-[#9a1c15] underline-offset-2 hover:underline"
          >
            <X size={15} /> Clear {activeCount === 1 ? "filter" : "filters"}
          </button>
        ) : null}
      </div>
    </div>
  )
}
