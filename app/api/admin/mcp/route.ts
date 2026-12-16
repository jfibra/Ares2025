import { NextResponse } from "next/server"
import { getAdmin } from "@/lib/auth"
import { createMcpAccess, getMcpAccess, removeMcpAccess } from "@/lib/mcp-access"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const signedOut = () => NextResponse.json({ success: false, message: "Not signed in." }, { status: 401 })
const failed = (what: string, error: unknown) => {
  console.error(what, error)
  return NextResponse.json({ success: false, message: "Something went wrong. Please try again." }, { status: 500 })
}

/** Admin: the link that connects Claude to the site, if there is one. */
export async function GET() {
  if (!(await getAdmin())) return signedOut()
  try {
    return NextResponse.json({ success: true, ...(await getMcpAccess()) })
  } catch (error) {
    return failed("Claude link could not be loaded:", error)
  }
}

/** Admin: makes the link, or a new one in its place (the old link stops working). */
export async function POST() {
  if (!(await getAdmin())) return signedOut()
  try {
    return NextResponse.json({ success: true, ...(await createMcpAccess()) })
  } catch (error) {
    return failed("Claude link could not be made:", error)
  }
}

/** Admin: turns the connection off. */
export async function DELETE() {
  if (!(await getAdmin())) return signedOut()
  try {
    await removeMcpAccess()
    return NextResponse.json({ success: true, url: null, createdAt: null, lastUsedAt: null })
  } catch (error) {
    return failed("Claude link could not be turned off:", error)
  }
}
