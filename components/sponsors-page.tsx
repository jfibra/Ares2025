"use client"

import Link from "next/link"
import { MotionConfig, motion } from "framer-motion"
import { ArrowRight } from "lucide-react"
import { Reveal } from "@/components/motion"
import { CornerFlourish, GoldRule, Lotus, PetalEdge, brownLattice, goldLattice, goldText } from "@/components/thai-ornaments"
import { SPONSOR_CATEGORIES, type PublicSponsor, type SponsorCategory } from "@/lib/sponsors"

// The public Sponsors page: 3 co-presentors, 15 major and 15 minor sponsors.
// A place nobody has taken yet is shown as an empty frame, so the page always has every box.

const EASE_OUT = [0.22, 1, 0.36, 1] as const
const NIGHT = "#0d0820"
const CREAM = "#f6efdf"

const slotsOf = (id: SponsorCategory) => SPONSOR_CATEGORIES.find((category) => category.id === id)!.slots

/** The sponsors of one category, then nulls for the places still open. */
const boxes = (sponsors: PublicSponsor[], category: SponsorCategory): (PublicSponsor | null)[] => {
  const taken = sponsors.filter((sponsor) => sponsor.category === category).slice(0, slotsOf(category))
  return [...taken, ...Array<null>(slotsOf(category) - taken.length).fill(null)]
}

/** One frame: a sponsor's logo, or an open place. */
function SponsorBox({ sponsor, index, tone, size }: { sponsor: PublicSponsor | null; index: number; tone: "night" | "cream"; size: "large" | "regular" }) {
  const large = size === "large"
  const frame = large ? "aspect-[16/9] rounded-[22px]" : "aspect-[5/3] rounded-2xl"
  return (
    <motion.li
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay: (index % 5) * 0.06, ease: EASE_OUT }}
      className="list-none"
    >
      {sponsor ? (
        <div
          className={`group relative grid place-items-center overflow-hidden border border-[#d4a437]/60 bg-white shadow-[0_18px_40px_-24px_rgba(42,20,88,0.55)] transition-all duration-500 hover:-translate-y-1 hover:border-[#d4a437] hover:shadow-[0_26px_50px_-22px_rgba(184,134,43,0.6)] ${frame}`}
        >
          {large ? (
            <>
              <CornerFlourish className="left-2 top-2" />
              <CornerFlourish className="right-2 top-2 rotate-90" />
              <CornerFlourish className="bottom-2 right-2 rotate-180" />
              <CornerFlourish className="bottom-2 left-2 -rotate-90" />
            </>
          ) : null}
          <img
            src={sponsor.logo_url}
            alt={sponsor.developer_name}
            loading="lazy"
            className={`h-full w-full object-contain transition-transform duration-500 group-hover:scale-[1.04] ${large ? "p-8 sm:p-10" : "p-4 sm:p-5"}`}
          />
        </div>
      ) : (
        <div
          aria-label="Open sponsor place"
          className={`relative grid place-items-center overflow-hidden border border-dashed ${frame} ${
            tone === "night" ? "border-[#d4a437]/45 bg-white/[0.03]" : "border-[#b8862b]/45 bg-white/50"
          }`}
        >
          <div aria-hidden className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: tone === "night" ? goldLattice : brownLattice }} />
          <div className="relative flex flex-col items-center px-2 text-center">
            <Lotus className={`${large ? "h-9 w-14" : "h-6 w-10"} ${tone === "night" ? "text-[#d4a437]/70" : "text-[#b8862b]/60"}`} />
            <p
              className={`mt-2 font-semibold uppercase ${large ? "text-xs tracking-[0.3em]" : "text-[10px] tracking-[0.22em]"} ${
                tone === "night" ? "text-[#f3d27a]/70" : "text-[#8a6417]/70"
              }`}
            >
              {large ? "Reserved for a co-presentor" : "Reserved"}
            </p>
          </div>
        </div>
      )}
    </motion.li>
  )
}

/** The black, gold-edged label sitting on a line, as on the sponsors poster. */
function RibbonHeading({ children }: { children: React.ReactNode }) {
  const hexagon = "polygon(18px 0, calc(100% - 18px) 0, 100% 50%, calc(100% - 18px) 100%, 18px 100%, 0 50%)"
  return (
    <Reveal className="flex items-center gap-0">
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-transparent via-[#2a1408]/50 to-[#2a1408]/70" />
      <span className="bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] p-[1.5px]" style={{ clipPath: hexagon }}>
        <span className="block bg-[#120a2e] px-8 py-3 sm:px-12" style={{ clipPath: hexagon }}>
          <h2 className={`text-sm font-black uppercase tracking-[0.34em] sm:text-base ${goldText}`}>{children}</h2>
        </span>
      </span>
      <span aria-hidden className="h-px flex-1 bg-gradient-to-l from-transparent via-[#2a1408]/50 to-[#2a1408]/70" />
    </Reveal>
  )
}

const gridClass = "mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5 lg:gap-5"

export default function SponsorsPage({ sponsors }: { sponsors: PublicSponsor[] }) {
  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen font-sans text-white" style={{ backgroundColor: NIGHT }}>
        {/* ---------------------------------------------------------------- */}
        {/* Co-presentors: the first thing on the page, right under the menu   */}
        {/* ---------------------------------------------------------------- */}
        <section className="relative overflow-hidden bg-[#120a2e] px-4 pb-20 pt-28 sm:px-6 md:pb-24 md:pt-32">
          <img src="/bangkok.png" alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#2a1458]/95 via-[#1a0d3d]/95 to-[#0d0820]" />
          <div aria-hidden className="absolute inset-0 opacity-[0.1]" style={{ backgroundImage: goldLattice }} />
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-10 h-64 w-[42rem] max-w-full -translate-x-1/2 rounded-full bg-[#d4a437]/15 blur-[130px]" />
          <div className="relative mx-auto max-w-6xl">
            <h1 className="sr-only">ARES 2027 Sponsors</h1>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE_OUT }}
              className="text-center"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#f3d27a]/80 sm:text-xs sm:tracking-[0.4em]">Presented together with</p>
              <h2 className={`mt-2 pb-1 text-xl font-black uppercase tracking-[0.28em] sm:text-3xl sm:tracking-[0.42em] ${goldText}`}>Co-Presentors</h2>
              <GoldRule className="mx-auto mt-4 max-w-[14rem]" />
            </motion.div>
            <ul className="mt-8 grid gap-5 sm:grid-cols-3 sm:gap-6">
              {boxes(sponsors, "co_presentor").map((sponsor, index) => (
                <SponsorBox key={sponsor?.id ?? `open-${index}`} sponsor={sponsor} index={index} tone="night" size="large" />
              ))}
            </ul>
          </div>
          <PetalEdge fill={NIGHT} className="absolute inset-x-0 bottom-0" />
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Major and minor sponsors, on the cream panel                       */}
        {/* ---------------------------------------------------------------- */}
        <section className="px-3 pb-20 pt-10 sm:px-6 md:pb-28 md:pt-12">
          <div
            className="relative mx-auto max-w-7xl overflow-hidden rounded-[28px] border border-[#d4a437]/60 px-4 py-12 shadow-[0_40px_120px_-40px_rgba(212,164,55,0.35)] sm:px-10 sm:py-16"
            style={{ backgroundColor: CREAM }}
          >
            <div aria-hidden className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: brownLattice }} />
            <CornerFlourish className="left-3 top-3 h-10 w-10" />
            <CornerFlourish className="right-3 top-3 h-10 w-10 rotate-90" />
            <CornerFlourish className="bottom-3 right-3 h-10 w-10 rotate-180" />
            <CornerFlourish className="bottom-3 left-3 h-10 w-10 -rotate-90" />

            <div className="relative">
              <RibbonHeading>Major Sponsors</RibbonHeading>
              <ul className={gridClass}>
                {boxes(sponsors, "major").map((sponsor, index) => (
                  <SponsorBox key={sponsor?.id ?? `open-${index}`} sponsor={sponsor} index={index} tone="cream" size="regular" />
                ))}
              </ul>

              <div className="mt-16">
                <RibbonHeading>Minor Sponsors</RibbonHeading>
              </div>
              <ul className={gridClass}>
                {boxes(sponsors, "minor").map((sponsor, index) => (
                  <SponsorBox key={sponsor?.id ?? `open-${index}`} sponsor={sponsor} index={index} tone="cream" size="regular" />
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------------- */}
        {/* Become a sponsor                                                   */}
        {/* ---------------------------------------------------------------- */}
        <section className="relative overflow-hidden bg-[#120a2e] px-4 py-20 text-center sm:px-6">
          <div aria-hidden className="absolute inset-0 opacity-[0.1]" style={{ backgroundImage: goldLattice }} />
          <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/2 h-80 w-[40rem] max-w-full -translate-x-1/2 rounded-full bg-[#d4a437]/20 blur-[120px]" />
          <Reveal className="relative mx-auto max-w-2xl">
            <Lotus className="mx-auto h-9 w-14 text-[#f0c24b]" />
            <h2 className={`mt-4 pb-1 text-3xl font-black uppercase tracking-tight md:text-4xl ${goldText}`}>Place your brand beside the best</h2>
            <p className="mt-4 text-lg leading-relaxed text-white/75">
              A few sponsor places are still open for ARES 2027. Talk to us about putting your developments in front of
              Asia&apos;s real estate leaders in Bangkok.
            </p>
            <Link
              href="/contact-us"
              className="shine group relative mt-8 inline-flex h-14 items-center gap-3 overflow-hidden rounded-xl border border-[#8a6417] bg-gradient-to-r from-[#b8862b] via-[#f3d27a] to-[#b8862b] px-8 text-base font-bold text-[#2a1408] shadow-[0_12px_30px_-10px_rgba(212,164,55,0.7)] transition-all hover:brightness-105"
            >
              Become a sponsor
              <ArrowRight size={18} className="transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          </Reveal>
        </section>
      </div>
    </MotionConfig>
  )
}
