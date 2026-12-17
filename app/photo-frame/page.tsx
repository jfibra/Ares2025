import type { Metadata } from "next"
import Navbar from "@/components/navbar"
import Footer from "@/components/footer"
import PhotoFramePage from "@/components/photo-frame-page"

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://asianrealestatesummit.com"

export const metadata: Metadata = {
  title: "I'm a Delegate Photo Frame - ARES 2027 | Bangkok, Thailand",
  description: "Confirmed delegates of ARES 2027: get your \"I'm a delegate\" photo frame and share it. Enter the email you registered with.",
  alternates: { canonical: `${baseUrl}/photo-frame` },
  openGraph: {
    title: "I'm a Delegate Photo Frame - ARES 2027",
    description: "Confirmed delegates of ARES 2027: get your \"I'm a delegate\" photo frame and share it.",
    url: `${baseUrl}/photo-frame`,
    siteName: "ARES 2027 - Asian Real Estate Summit",
    images: [{ url: `${baseUrl}/og-image.jpg`, width: 1200, height: 630, alt: "ARES 2027" }],
    type: "website",
  },
}

export default function Page() {
  return (
    <>
      <Navbar />
      <PhotoFramePage />
      <Footer />
    </>
  )
}
