import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ForgotPassword } from "@/components/password-reset"
import { HOME_OF, getSignedInRole } from "@/lib/auth"
import { RESET_LASTS } from "@/lib/password-reset"

export const metadata: Metadata = { title: "Forgot your password", robots: { index: false, follow: false } }
export const dynamic = "force-dynamic"

export default async function ForgotPasswordPage() {
  const role = await getSignedInRole()
  if (role) redirect(HOME_OF[role])
  return <ForgotPassword lasts={RESET_LASTS} />
}
