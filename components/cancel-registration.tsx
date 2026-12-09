"use client"

import { useEffect, useState } from "react"
import { Ban, Loader2, TriangleAlert } from "lucide-react"
import { MONEY_HOLDER, refundDue, type CancelWho, type Cancellation } from "@/lib/cancellations"
import { splitCouple, type Registration } from "@/lib/registrations"

// Admin, at the bottom of a registration's page: cancel it, or cancel one person of a couple
// who were both joining. Allowed at any payment stage; what was paid becomes a refund due.

type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>

const moneyFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" })

export default function CancelRegistration({
  row,
  call,
  onCancelled,
}: {
  row: Registration
  call: Call
  /** Called once it is cancelled. `registration` is the record as it is now, or null when the whole of it was cancelled. */
  onCancelled: (cancellation: Cancellation, registration: Registration | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [who, setWho] = useState<CancelWho>("all")
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A fresh form for each registration.
  useEffect(() => {
    setOpen(false)
    setWho("all")
    setReason("")
    setError(null)
  }, [row.id])

  const couple = row.attendee_count === 2 ? splitCouple(row.attendees ?? "") : null
  const refund = refundDue(row.payment_status, row.amount, who)
  const staying = couple && who !== "all" ? couple[who === "first" ? 1 : 0] : null

  const options: { id: CancelWho; label: string; note: string }[] = couple
    ? [
        { id: "all", label: "Both of them", note: "The whole registration is cancelled. Both slots open again." },
        { id: "first", label: `${couple[0]} only`, note: `${couple[1]} stays registered, as one person.` },
        { id: "second", label: `${couple[1]} only`, note: `${couple[0]} stays registered, as one person.` },
      ]
    : []

  const cancel = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await call(`/api/admin/registrations/${row.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ who, reason }),
      })
      if (result) onCancelled(result.cancellation as Cancellation, (result.registration as Registration | null) ?? null)
    } catch (reasonGiven) {
      setError(reasonGiven instanceof Error ? reasonGiven.message : "Could not cancel the registration.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/[0.03] px-4 py-4">
      <h3 className="text-xs font-semibold uppercase tracking-[0.25em] text-[#9a1c15]">Cancellation</h3>
      {!open ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-md text-sm text-[#5c4a2a]">
            {couple
              ? "If they can no longer attend, cancel the registration, or only one of the two people joining."
              : "If they can no longer attend, cancel the registration. Their slot opens again."}
          </p>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#b3261e]/50 bg-white px-4 text-sm font-bold text-[#9a1c15] transition-colors hover:bg-[#b3261e]/5"
          >
            <Ban size={15} /> Cancel registration
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          {couple ? (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-[#4a3413]">Who is cancelling?</legend>
              <div className="grid gap-2">
                {options.map((option) => (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition-colors ${
                      who === option.id ? "border-[#b3261e]/60 bg-white" : "border-[#e3d3a8] bg-white/60 hover:border-[#c9972f]"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`cancel-who-${row.id}`}
                      checked={who === option.id}
                      onChange={() => setWho(option.id)}
                      className="mt-1 accent-[#b3261e]"
                    />
                    <span>
                      <span className="block font-bold text-[#2a1458]">{option.label}</span>
                      <span className="block text-[#5c4a2a]">{option.note}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}

          <div>
            <label htmlFor={`cancel-reason-${row.id}`} className="mb-2 block text-sm font-semibold text-[#4a3413]">
              Reason <span className="font-normal text-[#7a6a4a]">(optional)</span>
            </label>
            <textarea
              id={`cancel-reason-${row.id}`}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              rows={2}
              placeholder="e.g. Cannot travel on the summit date"
              className="w-full rounded-xl border border-[#e3d3a8] bg-white px-4 py-3 text-sm text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] focus:border-[#c9972f] focus:shadow-[0_0_0_4px_rgba(212,164,55,0.18)]"
            />
          </div>

          <ul className="space-y-1 rounded-xl border border-[#e3d3a8] bg-white px-4 py-3 text-sm text-[#4a3413]">
            <li>
              {staying
                ? `${staying} stays registered as one person. One slot opens again.`
                : `The registration is removed${row.attendee_count === 2 ? " and both slots open" : " and the slot opens"} again. They may register again later.`}
            </li>
            <li>
              {refund > 0 ? (
                <>
                  <span className="font-bold text-[#9a1c15]">{moneyFormat.format(refund)} to refund.</span> {MONEY_HOLDER[row.payment_status]}. It
                  will be listed under Cancelled until you mark it refunded.
                </>
              ) : (
                "Nothing was paid, so there is nothing to refund."
              )}
            </li>
            <li>This cannot be undone.</li>
          </ul>

          {error ? (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
              <TriangleAlert size={18} className="mt-0.5 shrink-0" />
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={cancel}
              disabled={busy}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#b3261e] px-5 text-sm font-bold text-white transition-colors hover:bg-[#9a1c15] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Ban size={15} />}
              {staying ? "Cancel this person" : "Cancel the registration"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={busy}
              className="inline-flex h-11 items-center rounded-xl border border-[#e3d3a8] bg-white px-5 text-sm font-semibold text-[#6b4a12] hover:bg-[#fdf3d7] disabled:opacity-50"
            >
              Keep it
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
