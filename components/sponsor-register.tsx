"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { BadgeCheck, Building2, Check, Clock, ImagePlus, Loader2, Mail, Phone, ShieldCheck, TriangleAlert } from "lucide-react"
import { PaymentCard } from "@/components/registration-page"
import { goldText } from "@/components/thai-ornaments"
import type { TlPaymentDetails } from "@/lib/registrations"
import { hasPaymentDetails } from "@/lib/registrations"
import { LOGO_ACCEPT, LOGO_TYPES, MAX_LOGO_BYTES, SPONSOR_EMAIL, SPONSOR_NUMBER, SPONSOR_PACKAGES, type SponsorPackageId, sponsorPackage, sponsorPrice } from "@/lib/sponsors"

// The page behind the private link in a sponsorship letter. The developer chooses Major or Minor
// (each shown with its price and what it includes), gives a contact person and uploads their logo.
// After that the page shows where to pay; the logo goes on the Sponsors page once the payment is confirmed.

const LOGO_URL = "https://filipinohomes123.s3.ap-southeast-1.amazonaws.com/ares/logo/ARES+Landscape+LOGO.png"

type Registered = { developer_name: string; logo_url: string; package: SponsorPackageId; paid: boolean }

const inputClass =
  "h-12 w-full rounded-xl border border-[#e3d3a8] bg-white pl-11 pr-4 text-base text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] transition-all focus:border-[#c9972f] focus:shadow-[0_0_0_4px_rgba(212,164,55,0.18)] disabled:opacity-60"
const labelClass = "mb-2 block text-sm font-semibold text-[#4a3413]"
const iconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b8862b]"

function Includes({ id }: { id: SponsorPackageId }) {
  const chosen = sponsorPackage(id)
  if (!chosen) return null
  return (
    <ul className="mt-3 space-y-2">
      {chosen.includes.map((item) => (
        <li key={item.title} className="flex gap-2.5 text-sm leading-relaxed text-[#4a3a2a]">
          <Check size={16} className="mt-0.5 shrink-0 text-[#b8862b]" />
          <span>
            <strong className="text-[#2a1458]">{item.title}:</strong> {item.text}
          </span>
        </li>
      ))}
    </ul>
  )
}

export default function SponsorRegister({
  token,
  company,
  placesLeft,
  registered: registeredAtStart,
  payment: paymentAtStart,
}: {
  /** Null when the link is not one of ours. */
  token: string | null
  company: string
  placesLeft: Record<SponsorPackageId, number>
  /** Set when this link was already used: the page then shows that registration. */
  registered: Registered | null
  /** Where to pay, for a developer who has registered and not paid yet. */
  payment: TlPaymentDetails | null
}) {
  const [registered, setRegistered] = useState(registeredAtStart)
  const [payment, setPayment] = useState(paymentAtStart)
  const [choice, setChoice] = useState<SponsorPackageId | null>(null)
  const [name, setName] = useState(company)
  const [email, setEmail] = useState("")
  const [number, setNumber] = useState("")
  const [logo, setLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!logo) return setPreview(null)
    const url = URL.createObjectURL(logo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [logo])

  const pickLogo = (file: File | undefined) => {
    setError(null)
    if (!file) return
    if (!LOGO_TYPES[file.type]) return setError("The logo must be a PNG, JPG or WEBP image.")
    if (file.size > MAX_LOGO_BYTES) return setError("The logo is larger than 3 MB. Please upload a smaller file.")
    setLogo(file)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!token) return
    if (!choice) return setError("Choose Major or Minor.")
    if (name.trim().length < 2) return setError("Enter your company's name.")
    if (!SPONSOR_EMAIL.test(email.trim())) return setError("Enter a valid email address.")
    if (!SPONSOR_NUMBER.test(number.trim())) return setError("Enter a valid contact number.")
    if (!logo) return setError("Upload your company's logo.")

    const body = new FormData()
    body.set("token", token)
    body.set("package", choice)
    body.set("developer_name", name)
    body.set("contact_email", email)
    body.set("contact_number", number)
    body.set("logo", logo)
    setBusy(true)
    setError(null)
    try {
      const response = await fetch("/api/sponsor/register", { method: "POST", body })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.success) return setError(result?.message ?? "Could not register right now. Please try again in a moment.")
      setRegistered(result.sponsor as Registered)
      setPayment(result.payment ?? null)
      window.scrollTo({ top: 0, behavior: "smooth" })
    } catch {
      setError("Could not reach the site. Please check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  const chosenPackage = registered ? sponsorPackage(registered.package) : undefined

  return (
    <main className="min-h-screen bg-[#fbf5e6] font-sans">
      <header className="bg-gradient-to-br from-[#2a1458] via-[#1a0d3d] to-[#3a0d2a] px-4 py-8 text-center text-white sm:py-10">
        <Link href="/" aria-label="ARES 2027 home" className="inline-flex items-center">
          <img src={LOGO_URL} alt="Asian Real Estate Summit" className="h-14 w-auto sm:h-16" />
          <span className="ml-4 border-l border-white/40 pl-4 text-4xl font-black leading-none tracking-tight">2027</span>
        </Link>
        <h1 className={`mt-6 pb-1 text-2xl font-black uppercase tracking-tight sm:text-4xl ${goldText}`}>Sponsor Registration</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
          {company ? `Thank you, ${company}, for partnering with the Asian Real Estate Summit 2027.` : "Asian Real Estate Summit 2027 · Bangkok, Thailand · July 13, 2027"}
        </p>
      </header>

      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
        {!token ? (
          <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-8 text-center shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)]">
            <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-[#b3261e]/10 text-[#9a1c15]">
              <TriangleAlert size={26} />
            </span>
            <h2 className="text-2xl font-black text-[#2a1458]">This link is not valid</h2>
            <p className="mx-auto mt-3 max-w-md text-[#5c4a2a]">Please open the link in your sponsorship letter again. If it still does not work, reply to that email and we will send you a new one.</p>
          </section>
        ) : registered && chosenPackage ? (
          <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
            <div className="flex flex-col items-center text-center">
              <span className={`mb-4 grid h-14 w-14 place-items-center rounded-full ${registered.paid ? "bg-green-100 text-green-700" : "bg-[#fdf3d7] text-[#8a6417]"}`}>
                {registered.paid ? <BadgeCheck size={28} /> : <Clock size={26} />}
              </span>
              <h2 className="text-2xl font-black text-[#2a1458]">{registered.paid ? "Your sponsorship is confirmed" : "You are registered"}</h2>
              <p className="mx-auto mt-3 max-w-lg leading-relaxed text-[#5c4a2a]">
                {registered.paid
                  ? `Thank you, ${registered.developer_name}. We have received your payment, and your logo is now on the ARES 2027 Sponsors page.`
                  : `Thank you, ${registered.developer_name}. To confirm your sponsorship, please send your payment using the details below. Your logo goes on the ARES 2027 Sponsors page once we have received it.`}
              </p>
              <div className="mt-6 grid h-28 w-48 place-items-center overflow-hidden rounded-xl border border-[#e3d3a8] bg-white">
                <img src={registered.logo_url} alt={`${registered.developer_name} logo`} className="h-full w-full object-contain p-2" />
              </div>
              <p className="mt-5 text-sm font-semibold uppercase tracking-[0.2em] text-[#b8862b]">Your package</p>
              <p className="mt-1 text-xl font-black text-[#2a1458]">{chosenPackage.name}</p>
              <p className="mt-1 text-lg font-bold tabular-nums text-[#6b4a12]">
                {registered.paid ? "Paid: " : "To pay: "}
                {sponsorPrice(chosenPackage.price)}
              </p>
              {registered.paid ? (
                <Link href="/sponsors" className="mt-6 inline-flex h-12 items-center rounded-xl border border-[#c9972f] bg-white px-6 text-base font-semibold text-[#6b4a12] hover:bg-[#fdf3d7]">
                  See the Sponsors page
                </Link>
              ) : hasPaymentDetails(payment) ? (
                <PaymentCard payment={payment} teamLeader="the ARES 2027 organizer" />
              ) : (
                <p className="mt-6 max-w-md rounded-2xl border border-[#e3d3a8] bg-[#fdf8ea] px-4 py-4 text-sm leading-relaxed text-[#4a3413]">
                  We will send you the payment details by email. You can also reply to your sponsorship letter to ask for them.
                </p>
              )}
            </div>
            <div className="mt-8 border-t border-[#e3d3a8] pt-6">
              <h3 className="text-sm font-black uppercase tracking-[0.2em] text-[#2a1458]">What your package includes</h3>
              <Includes id={registered.package} />
            </div>
          </section>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-6">
            <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Step 1</p>
              <h2 className="mt-2 text-2xl font-black text-[#2a1458]">Choose your package</h2>
              <fieldset disabled={busy} className="mt-5 grid gap-4">
                <legend className="sr-only">Sponsorship package</legend>
                {SPONSOR_PACKAGES.map((item) => {
                  const full = placesLeft[item.id] <= 0
                  const picked = choice === item.id
                  return (
                    <label
                      key={item.id}
                      className={`block rounded-2xl border-2 p-5 transition-colors ${full ? "cursor-not-allowed border-[#e3d3a8] bg-[#f7f1e1] opacity-70" : picked ? "cursor-pointer border-[#2a1458] bg-[#f3ecff]" : "cursor-pointer border-[#e3d3a8] bg-white hover:border-[#c9972f]"}`}
                    >
                      <span className="flex flex-wrap items-start justify-between gap-3">
                        <span className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="package"
                            value={item.id}
                            checked={picked}
                            disabled={full}
                            onChange={() => {
                              setChoice(item.id)
                              setError(null)
                            }}
                            className="mt-1 h-5 w-5 shrink-0 accent-[#2a1458]"
                          />
                          <span>
                            <span className="block text-lg font-black text-[#2a1458]">{item.name}</span>
                            <span className="block text-sm text-[#7a6a4a]">{full ? "All places have been taken" : `${placesLeft[item.id]} ${placesLeft[item.id] === 1 ? "place" : "places"} left`}</span>
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block text-xs font-semibold uppercase tracking-wide text-[#7a6a4a]">Investment</span>
                          <span className="block text-xl font-black tabular-nums text-[#6b4a12]">{sponsorPrice(item.price)}</span>
                        </span>
                      </span>
                      <span className="mt-4 block border-t border-[#e3d3a8] pt-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#6b4a12]">What is included</span>
                        <Includes id={item.id} />
                      </span>
                    </label>
                  )
                })}
              </fieldset>
            </section>

            <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Step 2</p>
              <h2 className="mt-2 text-2xl font-black text-[#2a1458]">Your company</h2>
              <div className="mt-5 grid gap-5">
                <div>
                  <label htmlFor="sponsor-name" className={labelClass}>
                    Company name, as it should appear on the Sponsors page
                  </label>
                  <div className="relative">
                    <Building2 size={18} className={iconClass} />
                    <input id="sponsor-name" type="text" value={name} maxLength={120} disabled={busy} onChange={(event) => setName(event.target.value)} className={inputClass} />
                  </div>
                </div>
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="sponsor-email" className={labelClass}>
                      Contact person&apos;s email
                    </label>
                    <div className="relative">
                      <Mail size={18} className={iconClass} />
                      <input id="sponsor-email" type="email" inputMode="email" autoComplete="email" value={email} maxLength={320} disabled={busy} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" className={inputClass} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sponsor-number" className={labelClass}>
                      Contact number
                    </label>
                    <div className="relative">
                      <Phone size={18} className={iconClass} />
                      <input id="sponsor-number" type="tel" inputMode="tel" autoComplete="tel" value={number} maxLength={30} disabled={busy} onChange={(event) => setNumber(event.target.value)} placeholder="0917 123 4567" className={inputClass} />
                    </div>
                  </div>
                </div>
                <div>
                  <p className={labelClass}>Company logo</p>
                  <input ref={fileInput} type="file" accept={LOGO_ACCEPT} className="sr-only" id="sponsor-logo" disabled={busy} onChange={(event) => pickLogo(event.target.files?.[0])} />
                  <label htmlFor="sponsor-logo" className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[#d4a437]/70 bg-[#fffdf6] px-4 py-6 text-center transition-colors hover:border-[#c9972f] ${busy ? "pointer-events-none opacity-60" : ""}`}>
                    {preview ? (
                      <>
                        <span className="grid h-28 w-48 place-items-center overflow-hidden rounded-xl border border-[#e3d3a8] bg-white">
                          <img src={preview} alt="Your logo" className="h-full w-full object-contain p-2" />
                        </span>
                        <span className="text-sm font-semibold text-[#6b4a12]">Choose a different logo</span>
                      </>
                    ) : (
                      <>
                        <ImagePlus size={28} className="text-[#b8862b]" />
                        <span className="text-sm text-[#5c4a2a]">
                          <strong className="text-[#2a1458]">Upload your logo</strong>
                          <span className="block text-xs text-[#7a6a4a]">PNG, JPG or WEBP, up to 3 MB. A logo on a clear or white background looks best.</span>
                        </span>
                      </>
                    )}
                  </label>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-6 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
              {error ? (
                <p role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
                  <TriangleAlert size={18} className="mt-0.5 shrink-0" /> {error}
                </p>
              ) : null}
              <p className="text-sm leading-relaxed text-[#5c4a2a]">
                After you register, this page shows where to send your payment{choice ? ` of ${sponsorPrice(sponsorPackage(choice)?.price ?? 0)}` : ""}. Your logo goes on the ARES 2027 Sponsors page once we have received it.
              </p>
              <button
                type="submit"
                disabled={busy}
                className="mt-5 inline-flex h-14 w-full items-center justify-center gap-2 rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] px-6 text-base font-bold text-[#2a1408] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />} {busy ? "Registering…" : "Register as a sponsor"}
              </button>
            </section>
          </form>
        )}
      </div>
    </main>
  )
}
