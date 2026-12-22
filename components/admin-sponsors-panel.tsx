"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowLeft, ArrowRight, Building2, Check, CheckCircle2, ExternalLink, ImagePlus, Loader2, Mail, Phone, Plus, Trash2, TriangleAlert, X } from "lucide-react"
import { LOGO_ACCEPT, LOGO_TYPES, MAX_LOGO_BYTES, SPONSOR_CATEGORIES, type Sponsor, type SponsorCategory } from "@/lib/sponsors"

// Admin, on the Sponsors tab: registers the developers shown on the public Sponsors page.
// Step 1 picks the category; step 2 takes the developer's name, logo and contact person.

/** The dashboard's request helper: null when the session ended, throws with the reason on failure. */
type Call = (url: string, init?: RequestInit) => Promise<Record<string, any> | null>

const inputClass =
  "h-12 w-full rounded-xl border border-[#e3d3a8] bg-white pl-11 pr-4 text-base text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] transition-all focus:border-[#c9972f] focus:shadow-[0_0_0_4px_rgba(212,164,55,0.18)]"
const labelClass = "mb-2 block text-sm font-semibold text-[#4a3413]"
const iconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b8862b]"
const goldButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] px-5 text-sm font-bold text-[#2a1408] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50"
const outlineButton =
  "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-5 text-sm font-semibold text-[#6b4a12] transition-colors hover:border-[#c9972f] hover:bg-[#fdf3d7] disabled:cursor-not-allowed disabled:opacity-50"
const cardClass = "rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8"

const emptyForm = { developer_name: "", contact_email: "", contact_number: "" }

export default function AdminSponsorsPanel({ call }: { call: Call }) {
  const [sponsors, setSponsors] = useState<Sponsor[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<1 | 2>(1)
  const [category, setCategory] = useState<SponsorCategory | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [logo, setLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    call("/api/admin/sponsors", { cache: "no-store" })
      .then((result) => result && setSponsors(result.sponsors as Sponsor[]))
      .catch((reason) => setLoadError(reason instanceof Error ? reason.message : "Could not load the sponsors."))
    // Loaded once, when the tab opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The picked logo's preview; its temporary link is released when it changes.
  useEffect(() => {
    if (!logo) return setPreview(null)
    const url = URL.createObjectURL(logo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  const taken = (id: SponsorCategory) => (sponsors ?? []).filter((sponsor) => sponsor.category === id).length
  const chosen = SPONSOR_CATEGORIES.find((item) => item.id === category)

  const reset = () => {
    setStep(1)
    setCategory(null)
    setForm(emptyForm)
    setLogo(null)
    setError(null)
  }

  const pickLogo = (file: File | undefined) => {
    setError(null)
    if (!file) return
    if (!LOGO_TYPES[file.type]) return setError("The logo must be a PNG, JPG or WEBP image.")
    if (file.size > MAX_LOGO_BYTES) return setError("The logo is larger than 3 MB. Please upload a smaller file.")
    setLogo(file)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!category || !chosen) return setStep(1)
    if (form.developer_name.trim().length < 2) return setError("Enter the developer's name.")
    if (!logo) return setError("Upload the developer's logo.")
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim())) return setError("Enter a valid email for the contact person.")
    if (!/^\+?[\d\s().-]{7,30}$/.test(form.contact_number.trim())) return setError("Enter a valid contact number.")

    const body = new FormData()
    body.set("category", category)
    body.set("developer_name", form.developer_name)
    body.set("contact_email", form.contact_email)
    body.set("contact_number", form.contact_number)
    body.set("logo", logo)

    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const result = await call("/api/admin/sponsors", { method: "POST", body })
      if (!result) return
      const sponsor = result.sponsor as Sponsor
      setSponsors((current) => [...(current ?? []), sponsor])
      setDone(`${sponsor.developer_name} is now on the Sponsors page as a ${chosen.label}.`)
      reset()
      setOpen(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save the sponsor.")
    } finally {
      setBusy(false)
    }
  }

  /** The payment was received (the logo goes on the public page), or that is undone. */
  const setPaid = async (sponsor: Sponsor, paid: boolean) => {
    setRemoving(sponsor.id)
    setLoadError(null)
    setDone(null)
    try {
      const result = await call("/api/admin/sponsors", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: sponsor.id, paid }) })
      if (!result) return
      const changed = result.sponsor as Sponsor
      setSponsors((current) => (current ?? []).map((item) => (item.id === changed.id ? changed : item)))
      setDone(paid ? `${changed.developer_name} is paid and now on the Sponsors page.` : `${changed.developer_name} is marked as not paid and is off the Sponsors page.`)
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : "Could not change the payment.")
    } finally {
      setRemoving(null)
    }
  }

  const remove = async (sponsor: Sponsor) => {
    setRemoving(sponsor.id)
    setLoadError(null)
    setDone(null)
    try {
      const result = await call(`/api/admin/sponsors?id=${sponsor.id}`, { method: "DELETE" })
      if (!result) return
      setSponsors((current) => (current ?? []).filter((item) => item.id !== sponsor.id))
      setDone(`${sponsor.developer_name} was removed from the Sponsors page.`)
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : "Could not remove the sponsor.")
    } finally {
      setRemoving(null)
      setConfirmRemove(null)
    }
  }

  const alert = (message: string) => (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
      <TriangleAlert size={18} className="mt-0.5 shrink-0" />
      {message}
    </p>
  )

  return (
    <div className="mt-6 space-y-6">
      {/* ------------------------------------------------------------------ */}
      {/* Register a sponsor                                                  */}
      {/* ------------------------------------------------------------------ */}
      <section className={cardClass}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Sponsors page</p>
            <h2 className="mt-2 text-2xl font-black text-[#2a1458]">Register a sponsor</h2>
            <p className="mt-2 leading-relaxed text-[#5c4a2a]">
              Every sponsor is a developer. Once registered, its logo appears on the public{" "}
              <a href="/sponsors" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#0078b6] hover:underline">
                Sponsors page <ExternalLink size={13} />
              </a>{" "}
              right away. The contact person&apos;s details stay here and are never shown to the public.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(!open)
              setDone(null)
              reset()
            }}
            className={open ? outlineButton : goldButton}
          >
            {open ? <X size={16} /> : <Plus size={16} />} {open ? "Close" : "Register a sponsor"}
          </button>
        </div>

        <dl className="mt-6 grid gap-3 sm:grid-cols-3">
          {SPONSOR_CATEGORIES.map((item) => (
            <div key={item.id} className="rounded-xl border border-[#e3d3a8] bg-[#fbf5e6] px-4 py-3">
              <dt className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8a6417]">{item.plural}</dt>
              <dd className="mt-1 text-2xl font-black tabular-nums text-[#2a1458]">
                {sponsors ? taken(item.id) : "–"} <span className="text-base font-semibold text-[#7a6a4a]">of {item.slots}</span>
              </dd>
            </div>
          ))}
        </dl>

        {done ? (
          <p role="status" className="mt-5 flex items-start gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
            {done}
          </p>
        ) : null}

        {open ? (
          <form onSubmit={submit} noValidate className="mt-8 border-t border-[#e3d3a8] pt-8">
            <ol className="mb-6 flex items-center gap-3 text-sm font-semibold">
              {["Category", "Developer details"].map((name, index) => {
                const current = step === index + 1
                const passed = step > index + 1
                return (
                  <li key={name} className="flex items-center gap-3">
                    {index ? <span aria-hidden className="h-px w-8 bg-[#d4a437]" /> : null}
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-full border text-xs font-bold ${
                        current || passed ? "border-[#8a6417] bg-[#2a1458] text-[#f3d27a]" : "border-[#e3d3a8] bg-white text-[#a89a7c]"
                      }`}
                    >
                      {passed ? <Check size={14} /> : index + 1}
                    </span>
                    <span className={current ? "text-[#2a1458]" : "text-[#7a6a4a]"}>{name}</span>
                  </li>
                )
              })}
            </ol>

            {step === 1 ? (
              <fieldset>
                <legend className={labelClass}>What kind of sponsor is this developer?</legend>
                <div className="grid gap-3 sm:grid-cols-3">
                  {SPONSOR_CATEGORIES.map((item) => {
                    const left = item.slots - taken(item.id)
                    const full = sponsors !== null && left <= 0
                    const selected = category === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={full}
                        aria-pressed={selected}
                        onClick={() => {
                          setCategory(item.id)
                          setError(null)
                        }}
                        className={`relative rounded-2xl border p-5 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
                          selected
                            ? "border-[#b8862b] bg-[#fdf3d7] shadow-[0_0_0_4px_rgba(212,164,55,0.18)]"
                            : "border-[#e3d3a8] bg-white hover:border-[#c9972f] hover:bg-[#fdf9ec]"
                        }`}
                      >
                        {selected ? (
                          <span className="absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full bg-[#2a1458] text-[#f3d27a]">
                            <Check size={14} />
                          </span>
                        ) : null}
                        <p className="pr-8 text-base font-black uppercase tracking-wide text-[#2a1458]">{item.label}</p>
                        <p className="mt-2 text-sm leading-relaxed text-[#5c4a2a]">{item.blurb}</p>
                        <p className={`mt-3 text-xs font-bold uppercase tracking-[0.18em] ${full ? "text-[#9a1c15]" : "text-[#8a6417]"}`}>
                          {full ? "All places taken" : `${left} of ${item.slots} places open`}
                        </p>
                      </button>
                    )
                  })}
                </div>
                {error ? <div className="mt-4">{alert(error)}</div> : null}
                <div className="mt-6">
                  <button
                    type="button"
                    className={goldButton}
                    onClick={() => (category ? (setError(null), setStep(2)) : setError("Choose a category to continue."))}
                  >
                    Continue <ArrowRight size={16} />
                  </button>
                </div>
              </fieldset>
            ) : (
              <div className="max-w-2xl space-y-5">
                <p className="rounded-xl border border-[#d4a437]/60 bg-[#fdf3d7] px-4 py-3 text-sm text-[#5c4a2a]">
                  Registering a <span className="font-bold text-[#2a1458]">{chosen?.label}</span>.
                </p>

                <div>
                  <label htmlFor="sponsor-developer" className={labelClass}>
                    Developer name
                  </label>
                  <div className="relative">
                    <Building2 size={18} className={iconClass} />
                    <input
                      id="sponsor-developer"
                      value={form.developer_name}
                      onChange={(event) => setForm({ ...form, developer_name: event.target.value })}
                      maxLength={120}
                      autoComplete="organization"
                      placeholder="e.g. Cebu Landmasters, Inc."
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <p className={labelClass}>Logo</p>
                  <input
                    ref={fileInput}
                    type="file"
                    accept={LOGO_ACCEPT}
                    className="sr-only"
                    aria-label="Upload the developer's logo"
                    onChange={(event) => {
                      pickLogo(event.target.files?.[0])
                      event.target.value = ""
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="grid h-28 w-44 place-items-center overflow-hidden rounded-xl border border-dashed border-[#c9972f] bg-white">
                      {preview ? (
                        <img src={preview} alt="Logo preview" className="h-full w-full object-contain p-3" />
                      ) : (
                        <ImagePlus size={28} className="text-[#c9972f]" />
                      )}
                    </div>
                    <div>
                      <button type="button" onClick={() => fileInput.current?.click()} className={outlineButton}>
                        <ImagePlus size={16} /> {logo ? "Change logo" : "Upload logo"}
                      </button>
                      <p className="mt-2 text-xs text-[#7a6a4a]">PNG, JPG or WEBP, up to 3 MB. A PNG with a clear background looks best.</p>
                    </div>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sponsor-email" className={labelClass}>
                      Contact person email
                    </label>
                    <div className="relative">
                      <Mail size={18} className={iconClass} />
                      <input
                        id="sponsor-email"
                        type="email"
                        value={form.contact_email}
                        onChange={(event) => setForm({ ...form, contact_email: event.target.value })}
                        maxLength={320}
                        autoComplete="email"
                        placeholder="name@developer.com"
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sponsor-number" className={labelClass}>
                      Contact person number
                    </label>
                    <div className="relative">
                      <Phone size={18} className={iconClass} />
                      <input
                        id="sponsor-number"
                        type="tel"
                        value={form.contact_number}
                        onChange={(event) => setForm({ ...form, contact_number: event.target.value })}
                        maxLength={30}
                        autoComplete="tel"
                        placeholder="+63 917 123 4567"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </div>

                {error ? alert(error) : null}

                <div className="flex flex-wrap gap-3 pt-1">
                  <button type="button" disabled={busy} onClick={() => (setError(null), setStep(1))} className={outlineButton}>
                    <ArrowLeft size={16} /> Back
                  </button>
                  <button type="submit" disabled={busy} className={goldButton}>
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {busy ? "Saving" : "Register sponsor"}
                  </button>
                </div>
              </div>
            )}
          </form>
        ) : null}
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Registered sponsors                                                 */}
      {/* ------------------------------------------------------------------ */}
      <section className={cardClass}>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Paid sponsors are on the page</p>
        <h2 className="mt-2 text-2xl font-black text-[#2a1458]">Registered sponsors</h2>

        {loadError ? <div className="mt-5">{alert(loadError)}</div> : null}

        {sponsors === null && !loadError ? (
          <p className="mt-6 flex items-center gap-2 text-sm text-[#7a6a4a]">
            <Loader2 size={16} className="animate-spin" /> Loading sponsors
          </p>
        ) : null}

        {sponsors
          ? SPONSOR_CATEGORIES.map((item) => {
              const list = sponsors.filter((sponsor) => sponsor.category === item.id)
              return (
                <div key={item.id} className="mt-8">
                  <h3 className="flex items-baseline gap-3 border-b border-[#e3d3a8] pb-2 text-sm font-black uppercase tracking-[0.2em] text-[#2a1458]">
                    {item.plural}
                    <span className="text-xs font-semibold tracking-normal text-[#7a6a4a]">
                      {list.length} of {item.slots}
                    </span>
                  </h3>
                  {list.length === 0 ? (
                    <p className="mt-3 text-sm text-[#7a6a4a]">None yet. All {item.slots} places show as reserved on the page.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-[#f0e6c8]">
                      {list.map((sponsor) => (
                        <li key={sponsor.id} className="flex flex-wrap items-center gap-4 py-3">
                          <span className="grid h-14 w-24 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#e3d3a8] bg-white">
                            <img src={sponsor.logo_url} alt="" className="h-full w-full object-contain p-1.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="break-words font-bold text-[#2a1458]">
                              {sponsor.developer_name}
                              {sponsor.payment_status === "unpaid" ? (
                                <span className="ml-2 inline-flex whitespace-nowrap rounded-full border border-[#d4a437]/60 bg-[#fdf3d7] px-2.5 py-0.5 align-middle text-xs font-bold text-[#6b4a12]">Waiting for payment · not on the page yet</span>
                              ) : null}
                            </p>
                            <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-[#5c4a2a]">
                              <a href={`mailto:${sponsor.contact_email}`} className="break-all text-[#0078b6] hover:underline">
                                {sponsor.contact_email}
                              </a>
                              <span className="tabular-nums">{sponsor.contact_number}</span>
                            </p>
                          </div>
                          {sponsor.payment_status === "unpaid" ? (
                            <button
                              type="button"
                              disabled={removing === sponsor.id}
                              onClick={() => setPaid(sponsor, true)}
                              className="inline-flex h-10 items-center gap-2 rounded-xl border border-green-700 bg-green-700 px-4 text-sm font-bold text-white hover:bg-green-800 disabled:opacity-50"
                            >
                              {removing === sponsor.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Payment received
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={removing === sponsor.id}
                              onClick={() => setPaid(sponsor, false)}
                              title="Marks the sponsor as not paid and takes their logo off the Sponsors page"
                              className="inline-flex h-10 items-center rounded-xl px-2 text-xs font-semibold text-[#7a6a4a] underline-offset-2 hover:underline disabled:opacity-50"
                            >
                              Undo payment
                            </button>
                          )}
                          {confirmRemove === sponsor.id ? (
                            <span className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={removing === sponsor.id}
                                onClick={() => remove(sponsor)}
                                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#b3261e] bg-[#b3261e] px-4 text-sm font-bold text-white hover:bg-[#9a1c15] disabled:opacity-50"
                              >
                                {removing === sponsor.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />} Remove
                              </button>
                              <button
                                type="button"
                                disabled={removing === sponsor.id}
                                onClick={() => setConfirmRemove(null)}
                                className="inline-flex h-10 items-center rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#6b4a12] hover:bg-[#fdf3d7]"
                              >
                                Keep
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemove(sponsor.id)}
                              aria-label={`Remove ${sponsor.developer_name}`}
                              className="grid h-10 w-10 place-items-center rounded-xl border border-[#e3d3a8] bg-white text-[#9a1c15] transition-colors hover:border-[#b3261e]/50 hover:bg-[#b3261e]/5"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })
          : null}
      </section>
    </div>
  )
}
