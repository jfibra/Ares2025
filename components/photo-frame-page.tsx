"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { ArrowRight, BadgeCheck, Clock, ImagePlus, Loader2, Mail, Phone, Search, TriangleAlert, UserRound } from "lucide-react"
import FrameStudio from "@/components/frame-studio"
import { CornerFlourish, GoldRule, brownLattice, goldLattice, goldText } from "@/components/thai-ornaments"
import type { LeaderContact } from "@/lib/tl-contact"

// The public Photo Frame page. A delegate enters the email they registered with. Once their
// team leader has confirmed their payment, they get the three "I'm a delegate" frames made
// with the photo they uploaded when they registered. No other photo can be put in.

type Access =
  | { status: "not_registered" }
  | { status: "not_confirmed"; team_leader: string | null; contact: LeaderContact | null }
  | { status: "ready"; name: string; photos: { url: string; of: string }[] }

const CREAM = "#f6efdf"

export default function PhotoFramePage() {
  const [email, setEmail] = useState("")
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [access, setAccess] = useState<Access | null>(null)
  const [checked, setChecked] = useState("")
  const [which, setWhich] = useState(0)
  // Only for someone who registered before photos were asked for: there is none on file to use.
  const [ownPhoto, setOwnPhoto] = useState<string | null>(null)
  const frames = useRef<HTMLDivElement>(null)

  const check = async (event: React.FormEvent) => {
    event.preventDefault()
    const typed = email.trim()
    if (!/^\S+@\S+\.\S+$/.test(typed)) return setError("Please enter the email address you registered with.")
    setError(null)
    setChecking(true)
    try {
      const response = await fetch("/api/photo-frame/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: typed }) })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result?.success) throw new Error(result?.message || "We could not check your registration. Please try again.")
      setAccess(result as Access)
      setChecked(typed)
      setWhich(0)
      setOwnPhoto(null)
      if (result.status === "ready") setTimeout(() => frames.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 150)
    } catch (problem) {
      setAccess(null)
      setError(problem instanceof Error ? problem.message : "We could not check your registration. Please try again.")
    } finally {
      setChecking(false)
    }
  }

  const ready = access?.status === "ready" ? access : null
  const photoUrl = ready ? (ready.photos[which]?.url ?? ownPhoto) : null

  return (
    <main className="bg-[#0d0820]">
      <section className="relative overflow-hidden bg-[#120a2e] px-4 pb-16 pt-28 sm:px-6 md:pb-20 md:pt-36">
        <img src="/bangkok.png" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#2a1458]/95 via-[#1a0d3d]/95 to-[#0d0820]" />
        <div aria-hidden className="absolute inset-0 opacity-[0.1]" style={{ backgroundImage: goldLattice }} />
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-10 h-64 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-[#d4a437]/15 blur-[130px]" />

        <div className="relative mx-auto max-w-5xl">
          <div className="text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#f3d27a]/80 sm:text-xs sm:tracking-[0.4em]">For confirmed delegates of ARES 2027</p>
            <h1 className={`mt-3 pb-1 text-3xl font-black uppercase tracking-[0.12em] sm:text-5xl ${goldText}`}>I&apos;m a Delegate</h1>
            <GoldRule className="mx-auto mt-4 max-w-[14rem]" />
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#e6dcf5] sm:text-lg">
              Get your ARES 2027 photo frame and share it. Enter the email you registered with and we will make it with the photo you
              uploaded when you registered.
            </p>
          </div>

          <div className="mx-auto mt-9 grid max-w-4xl items-center gap-6 md:grid-cols-[minmax(0,1fr)_15rem]">
            <form onSubmit={check} noValidate className="rounded-3xl border border-[#d4a437]/50 bg-white/[0.06] p-5 backdrop-blur sm:p-7">
              <label htmlFor="frame-email" className="block text-sm font-bold text-[#fbe7a1]">
                Your registered email
              </label>
              <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8a7a58]" />
                  <input
                    id="frame-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={checking}
                    placeholder="name@example.com"
                    className="h-12 w-full rounded-xl border border-[#e3d3a8] bg-white pl-11 pr-3 text-base text-[#2a1a3d] outline-none placeholder:text-[#a89a7c] focus:border-[#c9972f] focus:ring-2 focus:ring-[#f3d27a]/60 disabled:opacity-70"
                  />
                </div>
                <button
                  type="submit"
                  disabled={checking}
                  className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] px-6 text-base font-bold text-[#2a1408] transition-transform hover:scale-[1.02] disabled:opacity-70"
                >
                  {checking ? <Loader2 size={18} className="animate-spin" /> : <Search size={18} />} {checking ? "Checking…" : "Get my frame"}
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#c9bfe0]">For agents and team leaders whose payment has been confirmed.</p>

              {error ? (
                <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-[#ff9a8f]/40 bg-[#b3261e]/20 px-4 py-3 text-sm font-medium text-[#ffd9d4]">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}
                </p>
              ) : null}

              <div aria-live="polite">
                {access?.status === "not_registered" ? (
                  <div className="mt-4 rounded-2xl border border-[#f3d27a]/50 bg-[#fdf3d7] px-4 py-4 text-[#5c4a2a]">
                    <p className="flex items-start gap-2 font-bold text-[#2a1458]">
                      <UserRound size={18} className="mt-0.5 shrink-0 text-[#b8862b]" /> We could not find a registration for {checked}.
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed">Check the spelling, or use the email you registered with. Not registered yet?</p>
                    <Link href="/registration" className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl bg-[#2a1458] px-4 text-sm font-bold text-[#fbe7a1] hover:bg-[#3a1d78]">
                      Register for ARES 2027 <ArrowRight size={15} />
                    </Link>
                  </div>
                ) : null}

                {access?.status === "not_confirmed" ? (
                  <div className="mt-4 rounded-2xl border border-[#f3d27a]/50 bg-[#fdf3d7] px-4 py-4 text-[#5c4a2a]">
                    <p className="flex items-start gap-2 font-bold text-[#2a1458]">
                      <Clock size={18} className="mt-0.5 shrink-0 text-[#b8862b]" /> Your payment is not confirmed yet.
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed">
                      The photo frame opens once your payment is confirmed.{" "}
                      <strong className="text-[#2a1458]">
                        If you have already paid, please contact {access.team_leader ? `your team leader, ${access.team_leader},` : "the ARES admin"} to follow it up.
                      </strong>{" "}
                      Then come back here and enter your email again.
                    </p>
                    {access.contact?.contact_number || access.contact?.facebook_url ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {access.contact.contact_number ? (
                          <a href={`tel:${access.contact.contact_number.replace(/[^\d+]/g, "")}`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#c9972f] bg-white px-4 text-sm font-bold text-[#2a1458] hover:bg-[#fffdf6]">
                            <Phone size={15} /> {access.contact.contact_number}
                          </a>
                        ) : null}
                        {access.contact.facebook_url ? (
                          <a href={access.contact.facebook_url} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#2a1458] px-4 text-sm font-bold text-[#fbe7a1] hover:bg-[#3a1d78]">
                            Message on Facebook <ArrowRight size={15} />
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {ready ? (
                  <p className="mt-4 flex items-start gap-2 rounded-2xl border border-green-300/50 bg-green-50 px-4 py-3 text-sm font-medium text-green-900">
                    <BadgeCheck size={18} className="mt-0.5 shrink-0" />
                    <span>
                      <strong>You are confirmed, {ready.name}.</strong> Your frames are ready below.
                    </span>
                  </p>
                ) : null}
              </div>
            </form>

            <img
              src="/frames/delegate-frame-1.png"
              alt="The ARES 2027 I'm a delegate photo frame"
              className="mx-auto hidden w-60 -rotate-3 rounded-2xl border border-[#d4a437]/60 bg-gradient-to-b from-[#6a3fc0] to-[#2a1458] shadow-[0_30px_70px_-30px_rgba(0,0,0,0.9)] md:block"
            />
          </div>
        </div>
      </section>

      {ready ? (
        <section ref={frames} className="scroll-mt-24 px-3 pb-20 pt-2 sm:px-6 md:pb-28">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-[#d4a437]/60 px-4 py-10 shadow-[0_40px_120px_-40px_rgba(212,164,55,0.35)] sm:px-10 sm:py-12" style={{ backgroundColor: CREAM }}>
            <div aria-hidden className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: brownLattice }} />
            <CornerFlourish className="left-3 top-3 h-10 w-10" />
            <CornerFlourish className="right-3 top-3 h-10 w-10 rotate-90" />
            <CornerFlourish className="bottom-3 right-3 h-10 w-10 rotate-180" />
            <CornerFlourish className="bottom-3 left-3 h-10 w-10 -rotate-90" />

            <div className="relative">
              <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Your photo frames</p>
              <h2 className="mt-2 text-2xl font-black text-[#2a1458] sm:text-3xl">Choose a frame, {ready.name.split(" ")[0]}</h2>
              <p className="mt-2 max-w-3xl leading-relaxed text-[#5c4a2a]">
                {ready.photos.length
                  ? "This is the photo you uploaded when you registered. Drag it to move it, zoom it in or out, then download the frame you like and share it."
                  : "You registered before photos were asked for, so there is no photo of you on file. Add one here to make your frame. It stays on your device."}
              </p>

              {ready.photos.length > 1 ? (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-[#2a1458]">Whose photo:</span>
                  {ready.photos.map((photo, index) => (
                    <button
                      key={photo.url}
                      type="button"
                      onClick={() => setWhich(index)}
                      aria-pressed={which === index}
                      className={`h-10 rounded-xl px-4 text-sm font-bold transition-colors ${which === index ? "bg-[#2a1458] text-[#fbe7a1]" : "border border-[#e3d3a8] bg-white text-[#4a3413] hover:border-[#c9972f]"}`}
                    >
                      {photo.of}
                    </button>
                  ))}
                </div>
              ) : null}

              {ready.photos.length === 0 ? (
                <div className="mt-4">
                  <input
                    id="frame-own-photo"
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (!file || !file.type.startsWith("image/")) return
                      setOwnPhoto((old) => {
                        if (old) URL.revokeObjectURL(old)
                        return URL.createObjectURL(file)
                      })
                    }}
                  />
                  <label htmlFor="frame-own-photo" className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#2a1458] px-5 text-sm font-bold text-[#fbe7a1] hover:bg-[#3a1d78]">
                    <ImagePlus size={16} /> {ownPhoto ? "Change the photo" : "Add your photo"}
                  </label>
                </div>
              ) : null}

              <FrameStudio photoUrl={photoUrl} />

              <p className="mt-5 text-sm leading-relaxed text-[#7a6a4a]">Each download is a square picture, ready for Facebook and Instagram. Post it and tell everyone you are going to ARES 2027.</p>
            </div>
          </div>
        </section>
      ) : null}
    </main>
  )
}
