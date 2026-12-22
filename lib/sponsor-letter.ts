import { EMAIL_FONT, aresEmail, emailButton, emailHeading, emailParagraph, escapeHtml } from "@/lib/email-layout"

// The sponsorship letter: the invitation Anthony Gerard O. Leuterio sends a developer to sponsor
// ARES 2027, with the packages under it and two QR codes (the website and the teaser video).
// The admin fills in who it is for and may change any of the wording. Safe to import in the
// browser, where the same builder draws the preview, so the preview is exactly what is sent.

const SITE = (process.env.NEXT_PUBLIC_BASE_URL || "https://asianrealestatesummit.com").replace(/\/$/, "")
/** Where the two QR codes lead. The pictures in /public/email hold these same addresses. */
export const SPONSOR_LETTER_LINKS = { website: SITE, teaser: `${SITE}/teaser.mp4` }

export type SponsorLetter = {
  /** The date at the top, as written: "January 5, 2027". */
  date: string
  /** Who the letter is addressed to. */
  name: string
  title: string
  company: string
  /** Their address, one line under another. */
  address: string
  greeting: string
  subject: string
  /** The letter itself. See `LETTER_MARKS` for what the marks in it do. */
  body: string
  /** The lines under "Warm regards": the name first, then each title. */
  signature: string
  /** The second part: the sponsorship packages. */
  packages: string
}

export const LETTER_LIMITS = { date: 60, name: 120, title: 120, company: 120, address: 400, greeting: 120, subject: 200, body: 6000, signature: 400, packages: 6000 } as const
export const LETTER_MAX_RECIPIENTS = 5
/**
 * The two long texts are kept as plain text with a few marks: an empty line between paragraphs,
 * **two stars** around bold words, "- " before a bullet and "# " before a heading. The admin never
 * sees the marks: the dashboard shows the text formatted, with buttons for bold, heading and bullets.
 */

const DEFAULT_BODY = `I hope you're doing well. I'm excited to personally invite **{company}** to join us **as a developer partner in the Asian Real Estate Summit 2027 (ARES 2027)**, happening on **July 13, 2027**, in **Bangkok, Thailand.**

ARES 2027 will be the **Biggest Overseas Gathering** of **Filipino Homes Superstars**, **Top Philippine real estate developer CEOs**, renowned industry influencers, and leading media journalists from **Luzon, Visayas, and Mindanao.** The agents attending this event collectively sell **₱50 billion worth of real estate annually**, representing the most dynamic force in the Philippine real estate sector.

Following the massive success of ARES 2025 in Bangkok, which brought together hundreds of industry leaders and professionals, **ARES 2027 is designed to raise the bar even higher.** This summit will be the **ultimate platform for Philippine developers to showcase projects, forge influential connections, and strengthen their market footprint.**

# Why Sponsor ARES 2027?

- **Premium Brand Exposure:** Position your brand at the forefront among top brokers, agents, and industry influencers.
- **Influential Networking Opportunities:** Build strategic partnerships with decision-makers and top-performing agents.
- **Reinforce Industry Leadership:** Demonstrate your commitment to shaping the future of Philippine real estate.

Your sponsorship represents more than just visibility: **it's a declaration of leadership, collaboration, and innovation.**

Below is a detailed outline of **ARES 2027 sponsorship packages and benefits** for your review.

Let's make **ARES 2027** a **sustainable venue for sharing best practices, innovative ideas, and transformative insights.** This is how **Filipino Homes** helps the industry become **more productive, connected, and exciting.**

**Looking forward to collaborating with {company} for this milestone event.**`

const DEFAULT_PACKAGES = `# ARES 2027 Sponsorship Packages and Benefits

**Filipino Homes: The World's #1 Sociable Real Estate Brand**

We invite you to be part of **ARES 2027**, the most prestigious gathering of the Philippines' top real estate developers, brokers, influencers, and journalists from Luzon, Visayas, and Mindanao. This summit promises unparalleled branding and networking opportunities to elevate your brand among industry leaders and key decision-makers.

# Major Developer Partners
**Investment:** Php 350,000

- **Premium Event Branding:** Your logo in prime locations: banners, digital promos, and stage backdrops.
- **Magazine Feature:** Full-page ad + feature article in our National Real Estate Magazine (102 branches, 11,000 agents, 100+ developer partners).
- **Digital Visibility:** Prime logo placement on **www.filipinohomes.com** for six (6) months (worth Php 50,000).
- **Special Recognition:** Acknowledgment during summit opening and closing.
- **VIP Networking:** Access to the **Developers Get-Together Welcome Party** for exclusive networking with real estate superstars.
- **Event Access:** Ten (10) complimentary seats (worth Php 7,500 each), including seminar sessions, lunch, snacks, and a dinner cruise.
- **Social Media Exposure:** Featured posts on Filipino Homes' Facebook page, reaching thousands nationwide.

# Minor Developer Partners
**Investment:** Php 100,000

- **Event Branding:** Prominent logo placement on event materials and digital campaigns.
- **Magazine Feature:** Half-page ad in National Real Estate Magazine (nationwide distribution).
- **Digital Visibility:** Logo on **www.filipinohomes.com** for three (3) months (worth Php 25,000).
- **Event Recognition:** Acknowledgment during summit proper.
- **Networking Opportunity:** Participation in the **Developers Get-Together Welcome Party** for key introductions.
- **Event Access:** Three (3) complimentary seats (worth Php 7,500 each).
- **Social Media Feature:** Company mentions in national Facebook campaigns.

# Why Sponsor ARES 2027?
By partnering with **ARES 2027**, you'll:

- Gain **unmatched exposure** among the Philippines' top-selling real estate professionals.
- **Network with decision-makers**, developers, and influencers shaping the industry.
- Align your brand with **Filipino Homes**, the **World's #1 Sociable Real Estate Brand**, trusted by thousands of buyers and sellers worldwide.

Let's make **ARES 2027** a milestone event for Philippine real estate.`

/** The letter as it starts: the wording is ready, and who it is for is still empty. */
export const defaultSponsorLetter = (date: string): SponsorLetter => ({
  date,
  name: "",
  title: "",
  company: "",
  address: "",
  greeting: "Good Morning Boss,",
  subject: "Invitation to sponsor the Asian Real Estate Summit 2027 (ARES 2027)",
  body: DEFAULT_BODY,
  signature: "Anthony Gerard O. Leuterio\nFounder & President, Filipino Homes\n2024 International Realtor of the Year\nOrganizer, Asian Real Estate Summit (ARES)",
  packages: DEFAULT_PACKAGES,
})

/** Reads a letter out of what the browser sent: every part a trimmed string. */
export function readSponsorLetter(value: unknown): SponsorLetter | null {
  if (!value || typeof value !== "object") return null
  const source = value as Record<string, unknown>
  const letter = {} as SponsorLetter
  for (const key of Object.keys(LETTER_LIMITS) as (keyof SponsorLetter)[]) {
    if (typeof source[key] !== "string") return null
    letter[key] = (source[key] as string).replace(/\r\n/g, "\n").trim()
  }
  return letter
}

const LABELS: Record<keyof SponsorLetter, string> = {
  date: "date",
  name: "name of the person",
  title: "position",
  company: "company name",
  address: "address",
  greeting: "greeting",
  subject: "subject",
  body: "letter",
  signature: "signature",
  packages: "sponsorship packages",
}

/** What is wrong with the letter, in words for the admin; null when it can be sent. */
export function sponsorLetterProblem(letter: SponsorLetter) {
  for (const key of ["company", "name", "date", "greeting", "subject", "body", "signature"] as const) {
    if (!letter[key]) return `Enter the ${LABELS[key]}.`
  }
  for (const key of Object.keys(LETTER_LIMITS) as (keyof SponsorLetter)[]) {
    if (letter[key].length > LETTER_LIMITS[key]) return `The ${LABELS[key]} is longer than ${LETTER_LIMITS[key].toLocaleString()} characters.`
  }
  return null
}

const fill = (text: string, letter: SponsorLetter) => text.replace(/\{company\}/gi, letter.company || "your company")
/** Escapes what was typed, then turns **words** into bold. */
const inline = (text: string) => escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong style="color:#2a1458;">$1</strong>')
const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^# /gm, "").replace(/^- /gm, "• ")

const bullets = (items: string[]) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px;">
  ${items
    .map(
      (item) => `<tr>
    <td width="24" valign="top" style="padding:0 0 8px;font-family:${EMAIL_FONT};font-size:16px;line-height:1.6;color:#b8862b;">&#10022;</td>
    <td valign="top" style="padding:0 0 8px;font-family:${EMAIL_FONT};font-size:15px;line-height:1.6;color:#4a3a2a;">${inline(item)}</td>
  </tr>`,
    )
    .join("")}
</table>`

/** One of the long texts as email markup: paragraphs, headings and bullets. */
function rich(text: string) {
  const out: string[] = []
  for (const block of text.split(/\n{2,}/)) {
    let lines: string[] = []
    let items: string[] = []
    const flush = () => {
      if (lines.length) out.push(emailParagraph(lines.map(inline).join("<br>")))
      if (items.length) out.push(bullets(items))
      lines = []
      items = []
    }
    for (const raw of block.split("\n")) {
      const line = raw.trim()
      if (!line) continue
      const bullet = /^[-•]\s+(.*)$/.exec(line)
      if (line.startsWith("# ")) {
        flush()
        out.push(emailHeading(line.slice(2).trim()))
      } else if (bullet) {
        if (lines.length) flush()
        items.push(bullet[1])
      } else {
        if (items.length) flush()
        lines.push(line)
      }
    }
    flush()
  }
  return out.join("")
}

const rule = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:30px 0 26px;"><tr><td height="1" style="height:1px;font-size:0;line-height:0;background-color:#e3d3a8;">&nbsp;</td></tr></table>`

/** One QR code with its name under it; the picture and the name both open the address. */
const qr = (image: string, label: string, url: string) => `
    <td align="center" valign="top" width="50%" style="padding:0 8px;">
      <a href="${url}" style="text-decoration:none;"><img src="${image}" alt="QR code: ${label}" width="150" height="150" style="display:block;width:150px;height:150px;border:3px solid #c9972f;border-radius:10px;"></a>
      <p style="margin:10px 0 0;font-family:${EMAIL_FONT};font-size:13px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;"><a href="${url}" style="color:#2a1458;text-decoration:none;">${label}</a></p>
    </td>`

/** The page a developer registers on, behind the private link made for their letter. */
export const sponsorRegisterUrl = (token: string) => `${SITE}/sponsors/register/${token}`

/**
 * Builds the email. `registerUrl` is the developer's own private link to register as a sponsor,
 * made when the letter is sent. `assets` is where the QR pictures are read from: the live site
 * for an email that is sent, and nothing (this same site) for the preview in the dashboard.
 */
export function sponsorLetterEmail(letter: SponsorLetter, registerUrl: string, assets: string = SITE) {
  const body = fill(letter.body, letter)
  const packages = fill(letter.packages, letter)
  const lines = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean)
  const signature = lines(letter.signature)
  const addressBlock = [letter.title, letter.company, ...lines(letter.address)].filter(Boolean)

  const html = aresEmail({
    thai: "",
    title: "Sponsorship invitation",
    preview: plain(body).replace(/\s+/g, " ").slice(0, 140),
    signOff: false,
    footerNote: "An invitation from Filipino Homes, organizer of the Asian Real Estate Summit.",
    body: [
      emailParagraph(`<strong style="color:#2a1458;">${escapeHtml(letter.date)}</strong>`),
      emailParagraph(`<strong style="color:#2a1458;">${escapeHtml(letter.name || "Name of the person")}</strong>${addressBlock.map((line) => `<br>${escapeHtml(line)}`).join("")}`),
      emailParagraph(`<strong style="color:#2a1458;">${escapeHtml(letter.greeting)}</strong>`),
      rich(body),
      emailParagraph(
        `<strong style="color:#2a1458;">Warm regards,</strong><br><br><strong style="color:#2a1458;">${escapeHtml(signature[0] ?? "")}</strong>${signature
          .slice(1)
          .map((line) => `<br>${escapeHtml(line)}`)
          .join("")}`,
      ),
      packages ? rule + rich(packages) : "",
      rule,
      emailHeading("Ready to partner with us?"),
      emailParagraph(
        `Register <strong style="color:#2a1458;">${escapeHtml(letter.company || "your company")}</strong> as a sponsor online: choose Major or Minor, upload your logo for the ARES 2027 Sponsors page, and see where to send your payment.`,
      ),
      emailButton("Register as a sponsor", registerUrl),
      `<p style="margin:-10px 0 26px;font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:#7a6a4a;text-align:center;">This link is private to ${escapeHtml(letter.company || "your company")}. Please do not share it.</p>`,
      `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 6px;"><tr>${qr(`${assets}/email/qr-ares-website.png`, "ARES Website", SPONSOR_LETTER_LINKS.website)}${qr(`${assets}/email/qr-ares-teaser.png`, "ARES Video", SPONSOR_LETTER_LINKS.teaser)}</tr></table>`,
      `<p style="margin:14px 0 0;font-family:${EMAIL_FONT};font-size:13px;line-height:1.5;color:#7a6a4a;text-align:center;">Scan a code with your phone, or press it to open.</p>`,
    ].join(""),
  })

  const text = [
    letter.date,
    [letter.name, ...addressBlock].filter(Boolean).join("\n"),
    letter.greeting,
    plain(body),
    `Warm regards,\n\n${signature.join("\n")}`,
    plain(packages),
    `Register ${letter.company || "your company"} as a sponsor (this link is private to you):\n${registerUrl}`,
    `ARES website: ${SPONSOR_LETTER_LINKS.website}\nARES video: ${SPONSOR_LETTER_LINKS.teaser}`,
  ]
    .filter(Boolean)
    .join("\n\n")
  return { subject: letter.subject, text, html }
}
