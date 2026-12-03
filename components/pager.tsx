"use client"

import { useEffect, useMemo, useState } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

// Every table in the dashboards shows a page of rows at a time, with this bar under it.

export const PAGE_SIZE = 10

/**
 * Cuts a list into pages. `resetKey` is anything that, when it changes, should send the reader
 * back to page 1 (the search text, the sort, the tab). When rows leave the list (a payment was
 * confirmed, a row deleted) the page stays, unless it no longer exists.
 */
export function usePaged<T>(rows: T[], resetKey: unknown = null, size = PAGE_SIZE) {
  const [wanted, setPage] = useState(1)
  useEffect(() => setPage(1), [resetKey])
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(wanted, pages)
  const start = (page - 1) * size
  const pageRows = useMemo(() => rows.slice(start, start + size), [rows, start, size])
  return { pageRows, page, pages, start, total: rows.length, setPage }
}

/** The page numbers to offer: the first, the last, and those around the current one. 0 stands for a gap. */
function pageNumbers(page: number, pages: number): number[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const wanted = new Set([1, pages, page - 1, page, page + 1])
  if (page <= 3) [2, 3, 4].forEach((n) => wanted.add(n))
  if (page >= pages - 2) [pages - 3, pages - 2, pages - 1].forEach((n) => wanted.add(n))
  const sorted = [...wanted].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  return sorted.flatMap((n, i) => (i > 0 && n - sorted[i - 1] > 1 ? [0, n] : [n]))
}

const stepButton =
  "inline-flex h-10 items-center gap-1 rounded-lg border border-[#e3d3a8] bg-white px-3 text-sm font-semibold text-[#2a1458] transition-colors hover:border-[#c9972f] hover:bg-[#fdf3d7] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#e3d3a8] disabled:hover:bg-white"

export function Pager({
  page,
  pages,
  start,
  total,
  size = PAGE_SIZE,
  onPage,
  noun = "rows",
  note,
  className = "mt-3",
}: {
  page: number
  pages: number
  /** Where the page starts in the whole list, counting from 0. */
  start: number
  total: number
  size?: number
  onPage: (page: number) => void
  /** What is being counted, e.g. "registrations". */
  noun?: string
  /** Extra words after the count, e.g. "Dates are in Philippine time." */
  note?: string
  className?: string
}) {
  if (total === 0) return note ? <p className={`${className} text-xs text-[#7a6a4a]`}>{note}</p> : null
  const last = Math.min(start + size, total)
  return (
    <nav aria-label={`Pages of ${noun}`} className={`${className} flex flex-wrap items-center justify-between gap-x-4 gap-y-3`}>
      <p className="text-xs text-[#7a6a4a]" aria-live="polite">
        Showing {(start + 1).toLocaleString()} to {last.toLocaleString()} of {total.toLocaleString()} {noun}.{note ? ` ${note}` : ""}
      </p>
      {pages > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={stepButton}>
            <ChevronLeft size={16} /> <span className="hidden sm:inline">Previous</span>
            <span className="sr-only sm:hidden">Previous page</span>
          </button>
          {/* Phones: the page count. Wider screens: a button for each page. */}
          <span className="px-2 text-sm font-semibold tabular-nums text-[#2a1458] sm:hidden">
            Page {page} of {pages}
          </span>
          <ul className="hidden items-center gap-1.5 sm:flex">
            {pageNumbers(page, pages).map((n, i) =>
              n === 0 ? (
                <li key={`gap-${i}`} aria-hidden className="px-1 text-sm text-[#a89a7c]">
                  …
                </li>
              ) : (
                <li key={n}>
                  <button
                    type="button"
                    onClick={() => onPage(n)}
                    aria-label={`Page ${n}`}
                    aria-current={n === page ? "page" : undefined}
                    className={`h-10 min-w-10 rounded-lg border px-2 text-sm font-semibold tabular-nums transition-colors ${
                      n === page
                        ? "border-[#2a1458] bg-[#2a1458] text-[#fbe7a1]"
                        : "border-[#e3d3a8] bg-white text-[#2a1458] hover:border-[#c9972f] hover:bg-[#fdf3d7]"
                    }`}
                  >
                    {n}
                  </button>
                </li>
              ),
            )}
          </ul>
          <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} className={stepButton}>
            <span className="hidden sm:inline">Next</span>
            <span className="sr-only sm:hidden">Next page</span> <ChevronRight size={16} />
          </button>
        </div>
      ) : null}
    </nav>
  )
}
