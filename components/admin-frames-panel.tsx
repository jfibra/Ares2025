"use client"

import { useRef, useState } from "react"
import { ImageIcon, ImagePlus, Trash2 } from "lucide-react"
import FrameStudio from "@/components/frame-studio"

// Admin: the three "I'm a delegate" photo frames for ARES 2027. Put any photo in to see how each
// looks, move and zoom it, and download the result or the empty frame.

export default function AdminFramesPanel() {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)

  // The photo stays in this browser: it is never sent to the site.
  const choose = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith("image/")) return setError("Choose a photo (JPG, PNG or WEBP).")
    setError(null)
    setPhotoUrl((old) => {
      if (old) URL.revokeObjectURL(old)
      return URL.createObjectURL(file)
    })
    if (picker.current) picker.current.value = ""
  }
  const clear = () =>
    setPhotoUrl((old) => {
      if (old) URL.revokeObjectURL(old)
      return null
    })

  return (
    <section
      className="rounded-2xl border border-[#d4a437]/50 bg-white p-5 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault()
        choose(event.dataTransfer.files?.[0])
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Photo frames</p>
          <h2 className="mt-2 flex items-center gap-2 text-2xl font-black text-[#2a1458]">
            <ImageIcon size={22} className="text-[#b8862b]" /> &ldquo;I&apos;m a delegate&rdquo; frames
          </h2>
          <p className="mt-3 leading-relaxed text-[#5c4a2a]">
            The three frames delegates get on the public Photo Frame page, where each paid delegate sees them with their own
            registration photo. Here you can try them with any photo: its background is removed, and in each frame you can drag it
            anywhere and zoom it far in or out. The photo stays on this device.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={picker} id="frame-photo" type="file" accept="image/*" className="sr-only" onChange={(event) => choose(event.target.files?.[0])} />
          <label htmlFor="frame-photo" className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-[#2a1458] px-5 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78]">
            <ImagePlus size={16} /> {photoUrl ? "Change the photo" : "Add a photo"}
          </label>
          {photoUrl ? (
            <button type="button" onClick={clear} className="inline-flex h-11 items-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-4 text-sm font-semibold text-[#4a3413] hover:border-[#c9972f]">
              <Trash2 size={15} /> Remove
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-4 rounded-xl border border-[#b3261e]/25 bg-[#b3261e]/5 px-4 py-3 text-sm font-medium text-[#9a1c15]">
          {error}
        </p>
      ) : null}

      <FrameStudio photoUrl={photoUrl} emptyFrames />

      <p className="mt-5 text-sm leading-relaxed text-[#7a6a4a]">
        Each download is a square picture, 2160 by 2160, ready for Facebook and Instagram. The empty frame is a see-through PNG for
        anyone who wants to add the photo in their own app.
      </p>
    </section>
  )
}
