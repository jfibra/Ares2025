import { NextResponse } from "next/server"
import { framePhoto } from "@/lib/frame-access"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Photo Frame page: a delegate's own registration photo, for the pass their email check gave them. */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const number = params.get("n") === "2" ? 2 : 1
  try {
    const photo = await framePhoto(params.get("p") ?? "", number)
    if (!photo) return new NextResponse("Not found", { status: 404 })
    return new NextResponse(photo.bytes, { headers: { "Content-Type": photo.type, "Cache-Control": "private, max-age=600", "X-Robots-Tag": "noindex" } })
  } catch (error) {
    console.error("Photo frame photo failed:", error)
    return new NextResponse("Could not open the photo", { status: 500 })
  }
}
