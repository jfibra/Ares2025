import { Coffee, Cookie, GraduationCap, Shirt, Utensils } from "lucide-react"

const INCLUSIONS = [
  { label: "Full Seminar Training", icon: GraduationCap },
  { label: "Morning Snacks", icon: Coffee },
  { label: "Buffet Lunch", icon: Utensils },
  { label: "Afternoon Snacks", icon: Cookie },
  { label: "Official ARES Souvenir Shirt", icon: Shirt },
] as const

/** What the registration fee covers. Shown before the first step on the agent and team leader registration pages. */
export function RegistrationIncludes({ className = "" }: { className?: string }) {
  return (
    <section
      aria-labelledby="registration-includes-title"
      className={`rounded-2xl border border-[#d4a437]/60 bg-gradient-to-b from-[#fffaf0] to-[#fdf3d7] p-5 text-left sm:p-6 ${className}`}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">ARES Bangkok 2026</p>
      <h2 id="registration-includes-title" className="mt-1 text-xl font-black text-[#2a1458]">
        Your Registration Includes:
      </h2>
      <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
        {INCLUSIONS.map(({ label, icon: Icon }) => (
          <li key={label} className="flex items-center gap-3 text-sm font-semibold text-[#4a3413]">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#d4a437]/60 bg-white text-[#b8862b]">
              <Icon size={17} />
            </span>
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-4 border-t border-[#e3d3a8] pt-3 text-sm leading-relaxed text-[#5c4a2a]">
        Learn, connect, and grow with real estate professionals in Bangkok.
      </p>
    </section>
  )
}
