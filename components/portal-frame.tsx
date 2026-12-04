"use client"

import type React from "react"
import Link from "next/link"
import { MotionConfig, motion } from "framer-motion"
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { staggerContainer, staggerItem } from "@/components/motion"
import { CornerFlourish, GoldRule, Lotus, brownLattice, goldLattice, goldText } from "@/components/thai-ornaments"

// The frame every sign-in page shares: the purple brand panel beside a white card.
// Used by the sign-in form and by the two "forgot my password" pages.

const LOGO_URL = "https://filipinohomes123.s3.ap-southeast-1.amazonaws.com/ares/logo/ARES+Landscape+LOGO.png"

export const portalInputClass =
  "h-12 rounded-xl border-[#e3d3a8] bg-white pl-11 text-base text-[#2a1a3d] placeholder:text-[#a89a7c] transition-all duration-300 focus:border-[#c9972f] focus:shadow-[0_0_0_4px_rgba(212,164,55,0.18)] focus-visible:ring-0 focus-visible:ring-offset-0"
export const portalLabelClass = "mb-2 block text-sm font-semibold text-[#4a3413]"
export const portalFieldIconClass = "pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b8862b]"

/** The diamond icon, small gold line and heading at the top of the card. */
export function PortalCardHeading({ icon, title, hint }: { icon: React.ReactNode; title: string; hint: React.ReactNode }) {
  return (
    <div className="mb-8 text-center">
      <span className="mx-auto mb-4 grid h-14 w-14 rotate-45 place-items-center border border-[#d4a437] bg-[#2a1458] text-[#f3d27a] shadow-lg">
        <span className="-rotate-45">{icon}</span>
      </span>
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">ARES 2027</p>
      <h2 className="mt-2 text-3xl font-black text-[#2a1458]">{title}</h2>
      <p className="mt-2 text-sm text-[#7a6a4a]">{hint}</p>
    </div>
  )
}

/** The gold button at the bottom of a form. */
export function PortalSubmit({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: React.ReactNode }) {
  return (
    <motion.div whileHover={busy ? undefined : { scale: 1.015 }} whileTap={{ scale: 0.985 }}>
      <Button
        type="submit"
        disabled={busy}
        className="shine relative h-14 w-full overflow-hidden rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] text-lg font-bold text-[#2a1408] shadow-[0_12px_30px_-10px_rgba(184,134,43,0.8)] transition-all duration-300 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {busy ? (
          <span className="flex items-center justify-center gap-2">
            <Loader2 className="animate-spin" size={20} /> {busyLabel}
          </span>
        ) : (
          children
        )}
      </Button>
    </motion.div>
  )
}

export default function PortalFrame({
  title,
  blurb,
  footnote,
  shake = 0,
  back = { href: "/", label: "Back to the website" },
  below,
  children,
}: {
  /** The big gold words on the purple panel. */
  title: string
  blurb: string
  footnote: string
  /** Bump it on every failed attempt, so the card shakes again even for the same message. */
  shake?: number
  /** The link under the card. */
  back?: { href: string; label: string }
  /** A line between the card and that link. */
  below?: React.ReactNode
  /** What goes inside the white card. */
  children: React.ReactNode
}) {
  return (
    <MotionConfig reducedMotion="user">
      <main className="grid min-h-screen font-sans lg:grid-cols-2">
        {/* ---------------------------------------------------------------- */}
        {/* Brand panel                                                        */}
        {/* ---------------------------------------------------------------- */}
        <section className="relative flex flex-col overflow-hidden bg-[#120a2e] px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:py-10">
          <img src="/bangkok.png" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#2a1458]/95 via-[#1a0d3d]/85 to-[#3a0d2a]/90" />
          <div aria-hidden className="absolute inset-0 opacity-[0.14]" style={{ backgroundImage: goldLattice }} />
          <div
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full bg-[#d4a437]/20 blur-[120px]"
          />

          <div className="relative flex items-center justify-between">
            <Link href="/" aria-label="ARES 2027 home" className="flex items-center">
              <img src={LOGO_URL} alt="Asian Real Estate Summit" className="h-16 w-auto sm:h-20" />
              <span className="ml-4 border-l border-white/40 pl-4 text-4xl sm:text-5xl font-black leading-none tracking-tight">2027</span>
            </Link>
          </div>

          <motion.div
            variants={staggerContainer}
            initial="hidden"
            animate="show"
            className="relative mt-8 max-w-md lg:my-auto lg:pb-16"
          >
            <Lotus bloom className="h-10 w-16 text-[#f0c24b] lg:h-14 lg:w-24" />
            <motion.p variants={staggerItem} lang="th" className="mt-4 text-lg font-medium text-[#f3d27a]">
              ยินดีต้อนรับ
            </motion.p>
            <motion.h1
              variants={staggerItem}
              className={`pb-1 text-3xl font-black uppercase leading-tight tracking-tight sm:text-4xl lg:text-5xl ${goldText}`}
            >
              {title}
            </motion.h1>
            <motion.div variants={staggerItem} className="hidden lg:block">
              <GoldRule className="my-6 max-w-[14rem]" />
              <p className="text-lg leading-relaxed text-white/80">{blurb}</p>
            </motion.div>
          </motion.div>

          <p className="relative hidden items-center gap-2 text-sm text-white/60 lg:flex">
            <ShieldCheck size={16} className="text-[#f3d27a]" /> {footnote}
          </p>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Card panel                                                         */}
        {/* ---------------------------------------------------------------- */}
        <section className="relative flex items-center justify-center bg-[#fbf5e6] px-4 py-10 sm:px-8 lg:min-h-screen">
          <div aria-hidden className="absolute inset-0 opacity-[0.09]" style={{ backgroundImage: brownLattice }} />

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-md"
          >
            <motion.div
              key={shake}
              animate={shake ? { x: [0, -10, 10, -7, 7, -3, 0] } : undefined}
              transition={{ duration: 0.45 }}
              className="relative rounded-[28px] border border-[#d4a437]/60 bg-white p-7 shadow-[0_30px_80px_-30px_rgba(58,13,42,0.45)] sm:p-10"
            >
              <CornerFlourish className="left-2 top-2" />
              <CornerFlourish className="right-2 top-2 rotate-90" />
              {children}
            </motion.div>

            {below ? <div className="mt-6 text-center text-sm text-[#7a6a4a]">{below}</div> : null}

            <Link
              href={back.href}
              className="group mt-4 inline-flex w-full items-center justify-center gap-2 text-sm font-semibold text-[#6b4a12] hover:text-[#2a1458]"
            >
              <ArrowLeft size={16} className="transition-transform duration-300 group-hover:-translate-x-1" />
              {back.label}
            </Link>
          </motion.div>
        </section>
      </main>
    </MotionConfig>
  )
}
