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

/**
 * What the admin sees. A developer who registered through their letter's link is "unpaid", and
 * not on the public page, until the admin confirms their payment.
 */
export type Sponsor = PublicSponsor & { contact_email: string; contact_number: string; created_at: string; payment_status: "unpaid" | "paid" }

export const SPONSOR_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const SPONSOR_NUMBER = /^\+?[\d\s().-]{7,30}$/

/** The two packages a developer can choose when they register themselves, and what each includes. */
export type SponsorPackageId = "major" | "minor"
export const SPONSOR_PACKAGES: { id: SponsorPackageId; name: string; price: number; includes: { title: string; text: string }[] }[] = [
  {
    id: "major",
    name: "Major Developer Partner",
    price: 350_000,
    includes: [
      { title: "Premium Event Branding", text: "Your logo in prime locations: banners, digital promos, and stage backdrops." },
      { title: "Magazine Feature", text: "Full-page ad + feature article in our National Real Estate Magazine (102 branches, 11,000 agents, 100+ developer partners)." },
      { title: "Digital Visibility", text: "Prime logo placement on www.filipinohomes.com for six (6) months (worth Php 50,000)." },
      { title: "Special Recognition", text: "Acknowledgment during summit opening and closing." },
      { title: "VIP Networking", text: "Access to the Developers Get-Together Welcome Party for exclusive networking with real estate superstars." },
      { title: "Event Access", text: "Ten (10) complimentary seats (worth Php 7,500 each), including seminar sessions, lunch, snacks, and a dinner cruise." },
      { title: "Social Media Exposure", text: "Featured posts on Filipino Homes' Facebook page, reaching thousands nationwide." },
    ],
  },
  {
    id: "minor",
    name: "Minor Developer Partner",
    price: 100_000,
    includes: [
      { title: "Event Branding", text: "Prominent logo placement on event materials and digital campaigns." },
      { title: "Magazine Feature", text: "Half-page ad in National Real Estate Magazine (nationwide distribution)." },
      { title: "Digital Visibility", text: "Logo on www.filipinohomes.com for three (3) months (worth Php 25,000)." },
      { title: "Event Recognition", text: "Acknowledgment during summit proper." },
      { title: "Networking Opportunity", text: "Participation in the Developers Get-Together Welcome Party for key introductions." },
      { title: "Event Access", text: "Three (3) complimentary seats (worth Php 7,500 each)." },
      { title: "Social Media Feature", text: "Company mentions in national Facebook campaigns." },
    ],
  },
]
export const sponsorPackage = (id: string) => SPONSOR_PACKAGES.find((item) => item.id === id)
export const sponsorPrice = (amount: number) => `Php ${amount.toLocaleString("en-US")}`
