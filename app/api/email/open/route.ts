import { recordOpen } from "@/lib/email-log"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// A 1x1 transparent GIF.
const PIXEL = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64")

/** The invisible image inside each email. An email app loads it when the email is opened, which marks it as seen. */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("t") ?? ""
  try {
    await recordOpen(token)
  } catch (error) {
    console.error("Recording an email open failed:", error)
  }
  return new Response(PIXEL, {
    headers: { "Content-Type": "image/gif", "Content-Length": String(PIXEL.length), "Cache-Control": "no-store, no-cache, must-revalidate, private", Pragma: "no-cache" },
  })
}
