"use client"

import { useEffect, useState } from "react"
import { CheckCircle2, Loader2 } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

// A payment is only confirmed with a receipt on file. When the agent has not uploaded one,
// whoever confirms the payment attaches it here.

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024

export default function PaymentReceiptDialog({
  person,
  own = false,
  onClose,
  onSubmit,
}: {
  /** The name of the person whose payment is being confirmed; null keeps the dialog closed. */
  person: string | null
  /** True when a team leader is recording their own payment. */
  own?: boolean
  onClose: () => void
  /** Confirms the payment with this receipt. Throws with a message to show when it fails. */
  onSubmit: (receipt: File) => Promise<void>
}) {
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (person !== null) {
      setFile(null)
      setError(null)
    }
  }, [person])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (sending) return
    if (!file) return setError("Attach a photo or screenshot of the receipt.")
    if (file.size > MAX_RECEIPT_BYTES) return setError("The receipt file is larger than 5 MB.")
    setSending(true)
    setError(null)
    try {
      await onSubmit(file)
      onClose()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not confirm the payment.")
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={person !== null} onOpenChange={(next) => (next || sending ? null : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border-[#d4a437]/60 bg-white font-sans text-[#2a1a3d] sm:rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-black text-[#2a1458]">Attach the receipt</DialogTitle>
          <DialogDescription className="text-[#5c4a2a]">
            {own
              ? "Upload the receipt of your own payment to record it as paid."
              : `${person ?? "This person"} has not uploaded a receipt. Upload the receipt of their payment to confirm it.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="confirm-receipt" className="mb-1.5 block text-sm font-semibold text-[#4a3413]">
              Receipt photo or screenshot <span className="text-[#b3261e]">*</span>
            </label>
            <input
              id="confirm-receipt"
              type="file"
              required
              accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null)
                setError(null)
              }}
              className="block w-full rounded-xl border border-[#e3d3a8] bg-white text-sm text-[#2a1a3d] file:mr-3 file:h-11 file:cursor-pointer file:border-0 file:bg-[#2a1458] file:px-4 file:text-sm file:font-semibold file:text-[#fbe7a1]"
            />
            <p className="mt-1.5 text-xs text-[#7a6a4a]">JPG, PNG, WEBP, HEIC or PDF, up to 5 MB.</p>
          </div>

          {error ? (
            <p role="alert" className="rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
              {error}
            </p>
          ) : null}

          <DialogFooter className="gap-2 sm:gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#6b4a12] transition-colors hover:border-[#c9972f] hover:bg-[#fdf3d7] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] px-4 text-sm font-bold text-[#2a1408] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} {sending ? "Saving…" : own ? "I have paid" : "Payment received"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
