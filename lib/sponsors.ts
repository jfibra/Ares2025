// The developers sponsoring ARES 2027. Shared by the Sponsors page, the admin panel (browser)
// and the API (server).

export type SponsorCategory = "co_presentor" | "major" | "minor"

export const SPONSOR_CATEGORIES: { id: SponsorCategory; label: string; plural: string; slots: number; blurb: string }[] = [
  { id: "co_presentor", label: "Co-Presentor", plural: "Co-Presentors", slots: 3, blurb: "Presents the summit with us. The largest logos, at the top of the page." },
  { id: "major", label: "Major Sponsor", plural: "Major Sponsors", slots: 15, blurb: "Shown in the first group under the co-presentors." },
  { id: "minor", label: "Minor Sponsor", plural: "Minor Sponsors", slots: 15, blurb: "Shown in the second group of sponsors." },
]

export const sponsorCategory = (id: string) => SPONSOR_CATEGORIES.find((category) => category.id === id)

export const SPONSOR_LOGO_BUCKET = "sponsor-logos"
export const MAX_LOGO_BYTES = 3 * 1024 * 1024
export const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }
export const LOGO_ACCEPT = Object.keys(LOGO_TYPES).join(",")

/** What the public page shows: no contact details. */
export type PublicSponsor = { id: string; category: SponsorCategory; developer_name: string; logo_url: string }

/** What the admin sees. */
export type Sponsor = PublicSponsor & { contact_email: string; contact_number: string; created_at: string }
