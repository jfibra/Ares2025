import type { Metadata } from "next"
import SponsorRegister from "@/components/sponsor-register"
import { resolveSponsorInvite } from "@/lib/sponsor-invites"
import { countSponsors } from "@/lib/sponsor-store"
import { SPONSOR_PACKAGES, sponsorCategory, sponsorPackage, type SponsorPackageId } from "@/lib/sponsors"
import { getTlPaymentDetails } from "@/lib/tl-payment"

export const metadata: Metadata = { title: "Sponsor registration - ARES 2027", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

/** The private link in a sponsorship letter: /sponsors/register/<token>. */
export default async function SponsorRegisterPage({ params }: { params: { token: string } }) {
  const token = decodeURIComponent(params.token).trim()
  const invite = await resolveSponsorInvite(token).catch((error) => {
    console.error("Could not check the sponsor link:", error)
    return null
  })
  if (!invite) return <SponsorRegister token={null} company="" placesLeft={{ major: 0, minor: 0 }} registered={null} payment={null} />

  // How many places each package still has.
  const left = await Promise.all(
    SPONSOR_PACKAGES.map(async (item) => [item.id, Math.max(0, (sponsorCategory(item.id)?.slots ?? 0) - (await countSponsors(item.id).catch(() => 0)))] as const),
  )
  const sponsor = invite.sponsor
  const chosen = sponsor ? sponsorPackage(sponsor.category) : undefined
  // Where to pay is shown only to a developer who has registered and not paid yet.
  const payment = sponsor && sponsor.payment_status === "unpaid" ? await getTlPaymentDetails("admin").catch(() => null) : null
  return (
    <SponsorRegister
      token={token}
      company={invite.company}
      placesLeft={Object.fromEntries(left) as Record<SponsorPackageId, number>}
      registered={sponsor && chosen ? { developer_name: sponsor.developer_name, logo_url: sponsor.logo_url, package: chosen.id, paid: sponsor.payment_status === "paid" } : null}
      payment={payment}
    />
  )
}
