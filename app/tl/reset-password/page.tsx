import type { Metadata } from "next"
import { NewPassword } from "@/components/password-reset"
import { checkResetToken } from "@/lib/password-reset"

// The link in the email holds a secret, so this page never passes its own address on to another site.
export const metadata: Metadata = { title: "Choose a new password", robots: { index: false, follow: false }, referrer: "no-referrer" }
export const dynamic = "force-dynamic"

export default async function ResetPasswordPage({ searchParams }: { searchParams: { token?: string | string[] } }) {
  const token = typeof searchParams.token === "string" ? searchParams.token : ""
  // Opening the page uses nothing up: the link is only spent when the new password is saved.
  const account = await checkResetToken(token).catch((error) => {
    console.error("Could not check the password reset link:", error)
    return null
  })
  return <NewPassword token={account ? token : null} email={account?.email ?? null} />
}
