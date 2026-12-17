"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Download, ImageIcon, ImagePlus, Loader2, Minus, Move, Plus, RotateCcw, Scissors, Trash2 } from "lucide-react"
import { removeBackground } from "@/lib/cutout"

// Admin: the three "I'm a delegate" photo frames for ARES 2027. Put a photo in to see how each
// looks, move and zoom it, and download the result or the empty frame.
// The frames themselves are drawn in scripts/photo-frames and kept in public/frames.

/** The frames are designed on a 1080 square; the files are twice that, for a sharp download. */
const SIZE = 1080
const EXPORT_SIZE = 2160

type Frame = {
  id: number
  name: string
  about: string
  src: string
  /** Where the photo shows through, on the 1080 square: its centre and the box it must fill. */
  window: { cx: number; cy: number; w: number; h: number }
}
const FRAMES: Frame[] = [
  { id: 1, name: "Royal circle", about: "The photo in a gold ring, with a ribbon across it.", src: "/frames/delegate-frame-1.png", window: { cx: 540, cy: 468, w: 640, h: 640 } },
  { id: 2, name: "Temple arch", about: "The photo under a pointed Thai arch.", src: "/frames/delegate-frame-2.png", window: { cx: 540, cy: 443, w: 744, h: 698 } },
  { id: 3, name: "Modern", about: "The photo fills the whole square.", src: "/frames/delegate-frame-3.png", window: { cx: 540, cy: 540, w: 1080, h: 1080 } },
]

/** What goes in the frame: the photo as it is, or the person cut out of it. */
type Picture = { source: CanvasImageSource; width: number; height: number; cutOut: boolean }

/** What stands behind a person whose background was removed. */
const BACKDROPS = [
  { id: "purple", name: "Royal purple", stops: ["#6a3fc0", "#2a1458", "#150a33"] },
  { id: "gold", name: "Thai gold", stops: ["#fff3c4", "#e2b84f", "#9a6f1c"] },
  { id: "white", name: "Clean white", stops: ["#ffffff", "#f3effa", "#d9cff0"] },
  { id: "maroon", name: "Deep maroon", stops: ["#8a2a5c", "#4a0f33", "#1f0718"] },
] as const
type BackdropId = (typeof BACKDROPS)[number]["id"]

type Placement = { x: number; y: number; zoom: number }
const CENTRED: Placement = { x: 0, y: 0, zoom: 1 }
// Zoom 1 is the photo just filling the window. It can go far smaller (the whole photo, with
// room around it) and far larger (a close-up of one face in a group).
const MIN_ZOOM = 0.2
const MAX_ZOOM = 6
const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
// The slider moves evenly between small and large: its middle is zoom 1.
const toSlider = (zoom: number) => (zoom < 1 ? Math.log(zoom) / -Math.log(MIN_ZOOM) : Math.log(zoom) / Math.log(MAX_ZOOM))
const fromSlider = (value: number) => (value < 0 ? Math.exp(value * -Math.log(MIN_ZOOM)) : Math.exp(value * Math.log(MAX_ZOOM)))

/**
 * How far the photo may be moved: anywhere, as long as a strip of it stays inside the window,
 * so it can never be lost out of sight.
 */
function limits(frame: Frame, photo: Picture, zoom: number) {
  const scale = Math.max(frame.window.w / photo.width, frame.window.h / photo.height) * zoom
  const keep = 60
  return { scale, x: Math.max(0, (photo.width * scale + frame.window.w) / 2 - keep), y: Math.max(0, (photo.height * scale + frame.window.h) / 2 - keep) }
}
const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))

/** A tiny copy of the photo. Stretched back up it is a soft blur, used behind a photo that does not fill the window. */
function blurOf(photo: HTMLImageElement) {
  const small = document.createElement("canvas")
  const longest = Math.max(photo.naturalWidth, photo.naturalHeight)
  small.width = Math.max(1, Math.round((photo.naturalWidth / longest) * 28))
  small.height = Math.max(1, Math.round((photo.naturalHeight / longest) * 28))
  small.getContext("2d")?.drawImage(photo, 0, 0, small.width, small.height)
  return small
}

/** Draws the photo (or a stand-in for one) and the frame over it, on a square of `size`. */
function draw(canvas: HTMLCanvasElement, size: number, frame: Frame, overlay: HTMLImageElement | null, photo: Picture | null, blur: HTMLCanvasElement | null, backdrop: BackdropId, placement: Placement) {
  const context = canvas.getContext("2d")
  if (!context) return
  if (canvas.width !== size) canvas.width = canvas.height = size
  const unit = size / SIZE
  context.setTransform(unit, 0, 0, unit, 0, 0)
  context.clearRect(0, 0, SIZE, SIZE)
  const { cx, cy, w, h } = frame.window
  if (photo) {
    const { scale, x, y } = limits(frame, photo, placement.zoom)
    const width = photo.width * scale
    const height = photo.height * scale
    context.imageSmoothingQuality = "high"
    if (photo.cutOut) {
      // Behind a cut-out person: a soft glow in the chosen colour, brightest behind their head.
      const stops = (BACKDROPS.find((item) => item.id === backdrop) ?? BACKDROPS[0]).stops
      const glow = context.createRadialGradient(cx, cy - h * 0.12, 0, cx, cy, Math.hypot(w, h) * 0.62)
      glow.addColorStop(0, stops[0])
      glow.addColorStop(0.55, stops[1])
      glow.addColorStop(1, stops[2])
      context.fillStyle = glow
      context.fillRect(cx - w / 2, cy - h / 2, w, h)
    } else if (blur) {
      // Behind the photo: the same photo, blurred and darkened, filling the window. It only shows
      // where the photo has been made smaller or moved aside.
      const cover = Math.max(w / blur.width, h / blur.height) * 1.15
      context.save()
      context.beginPath()
      context.rect(cx - w / 2, cy - h / 2, w, h)
      context.clip()
      context.drawImage(blur, cx - (blur.width * cover) / 2, cy - (blur.height * cover) / 2, blur.width * cover, blur.height * cover)
      context.fillStyle = "rgba(26, 13, 61, 0.5)"
      context.fillRect(cx - w / 2, cy - h / 2, w, h)
      context.restore()
    }
    context.drawImage(photo.source, cx + clamp(placement.x, x) - width / 2, cy + clamp(placement.y, y) - height / 2, width, height)
  } else {
    // No photo yet: a soft backdrop and the outline of a person, so the frame can be judged.
    const backdrop = context.createLinearGradient(0, cy - h / 2, 0, cy + h / 2)
    backdrop.addColorStop(0, "#efe6fb")
    backdrop.addColorStop(1, "#c9b6ea")
    context.fillStyle = backdrop
    context.fillRect(cx - w / 2, cy - h / 2, w, h)
    context.fillStyle = "#a48fd0"
    context.beginPath()
    context.arc(cx, cy - h * 0.1, h * 0.15, 0, Math.PI * 2)
    context.fill()
    context.beginPath()
    context.ellipse(cx, cy + h * 0.44, h * 0.3, h * 0.3, 0, Math.PI, 0)
    context.fill()
  }
  if (overlay) context.drawImage(overlay, 0, 0, SIZE, SIZE)
}

function useImage(src: string | null) {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    setImage(null)
    if (!src) return
    const loading = new Image()
    loading.onload = () => setImage(loading)
    loading.src = src
    return () => {
      loading.onload = null
    }
  }, [src])
  return image
}

function FrameCard({ frame, photo, photoKey, blur, backdrop }: { frame: Frame; photo: Picture | null; /** Changes only when a different photo is chosen. */ photoKey: string | null; blur: HTMLCanvasElement | null; backdrop: BackdropId }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const overlay = useImage(frame.src)
  const [placement, setPlacement] = useState<Placement>(CENTRED)
  const [saving, setSaving] = useState(false)
  // The fingers (or the mouse) on the photo now, and where the photo was when the last one landed.
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ x: number; y: number; spread: number; from: Placement } | null>(null)
  const current = useRef(placement)
  current.current = placement

  // A new photo starts centred. Removing its background keeps it where it was put.
  useEffect(() => setPlacement(CENTRED), [photoKey])
  useEffect(() => {
    if (canvas.current) draw(canvas.current, SIZE, frame, overlay, photo, blur, backdrop, placement)
  }, [frame, overlay, photo, blur, backdrop, placement])

  const moveTo = useCallback(
    (next: Placement) => {
      if (!photo) return
      const zoom = clampZoom(next.zoom)
      const limit = limits(frame, photo, zoom)
      setPlacement({ zoom, x: clamp(next.x, limit.x), y: clamp(next.y, limit.y) })
    },
    [frame, photo],
  )
  /** Zooms about the middle of the window: what is in the middle stays in the middle. */
  const zoomTo = useCallback(
    (zoom: number) => {
      const from = current.current
      const to = clampZoom(zoom)
      moveTo({ zoom: to, x: (from.x * to) / from.zoom, y: (from.y * to) / from.zoom })
    },
    [moveTo],
  )

  /** Where the fingers are, taken together: their middle, and how far apart two of them are. */
  const touch = () => {
    const points = [...pointers.current.values()]
    const x = points.reduce((sum, point) => sum + point.x, 0) / points.length
    const y = points.reduce((sum, point) => sum + point.y, 0) / points.length
    const spread = points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0
    return { x, y, spread }
  }
  const restart = () => {
    gesture.current = pointers.current.size ? { ...touch(), from: current.current } : null
  }

  // Pinching on a trackpad, or the wheel with Ctrl or Cmd held, zooms. A plain wheel still scrolls the page.
  useEffect(() => {
    const element = canvas.current
    if (!element || !photo) return
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      zoomTo(current.current.zoom * Math.exp(-event.deltaY * 0.01))
    }
    element.addEventListener("wheel", onWheel, { passive: false })
    return () => element.removeEventListener("wheel", onWheel)
  }, [photo, zoomTo])

  const download = async () => {
    if (!photo || !overlay) return
    setSaving(true)
    try {
      const sheet = document.createElement("canvas")
      draw(sheet, EXPORT_SIZE, frame, overlay, photo, blur, backdrop, placement)
      const blob = await new Promise<Blob | null>((resolve) => sheet.toBlob(resolve, "image/jpeg", 0.93))
      if (!blob) return
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = `ares-2027-delegate-${frame.id}.jpg`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 4000)
    } finally {
      setSaving(false)
    }
  }

  const moved = placement.x !== 0 || placement.y !== 0 || placement.zoom !== 1
  const tool = "shrink-0 rounded-lg border border-[#e3d3a8] bg-white p-2 text-[#4a3413] hover:border-[#c9972f] disabled:opacity-40"
  const plain = "inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[#e3d3a8] bg-white px-3 text-sm font-semibold text-[#4a3413] transition-colors hover:border-[#c9972f] disabled:opacity-50"

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-[#e3d3a8] bg-[#fdf8ea] shadow-[0_18px_44px_-30px_rgba(58,13,42,0.55)]">
      <div className="relative bg-[#1a0d3d]">
        <canvas
          ref={canvas}
          width={SIZE}
          height={SIZE}
          role="img"
          aria-label={`${frame.name} frame${photo ? " with your photo" : ""}`}
          className={`block aspect-square w-full touch-none select-none ${photo ? "cursor-grab active:cursor-grabbing" : ""}`}
          onPointerDown={(event) => {
            if (!photo) return
            event.currentTarget.setPointerCapture(event.pointerId)
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
            restart()
          }}
          onPointerMove={(event) => {
            const start = gesture.current
            if (!start || !pointers.current.has(event.pointerId)) return
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
            const now = touch()
            // The picture is shown smaller than it is drawn, so a finger's move is scaled up.
            const unit = SIZE / event.currentTarget.getBoundingClientRect().width
            // Two fingers moving apart or together zoom; the photo also follows their middle.
            const zoom = start.spread > 0 && now.spread > 0 ? clampZoom((start.from.zoom * now.spread) / start.spread) : start.from.zoom
            const grown = zoom / start.from.zoom
            moveTo({ zoom, x: start.from.x * grown + (now.x - start.x) * unit, y: start.from.y * grown + (now.y - start.y) * unit })
          }}
          onPointerUp={(event) => {
            pointers.current.delete(event.pointerId)
            restart()
          }}
          onPointerCancel={(event) => {
            pointers.current.delete(event.pointerId)
            restart()
          }}
        />
        {!overlay ? <p className="absolute inset-0 flex items-center justify-center text-sm text-[#c9bfe0]">Loading the frame…</p> : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="text-lg font-black text-[#2a1458]">
            {frame.id}. {frame.name}
          </h3>
          <p className="text-sm text-[#5c4a2a]">{frame.about}</p>
        </div>

        {photo ? (
          <div>
            <div className="flex items-center justify-between gap-2 text-xs text-[#7a6a4a]">
              <label htmlFor={`zoom-${frame.id}`} className="font-bold text-[#2a1458]">
                Zoom
              </label>
              <span className="inline-flex items-center gap-1">
                <Move size={12} /> Drag to move, pinch to zoom
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <button type="button" onClick={() => zoomTo(placement.zoom / 1.15)} disabled={placement.zoom <= MIN_ZOOM} aria-label="Make the photo smaller" title="Smaller" className={tool}>
                <Minus size={14} />
              </button>
              <input
                id={`zoom-${frame.id}`}
                type="range"
                min={-1}
                max={1}
                step={0.005}
                value={toSlider(placement.zoom)}
                onChange={(event) => zoomTo(fromSlider(Number(event.target.value)))}
                aria-valuetext={`${Math.round(placement.zoom * 100)}%`}
                className="h-2 min-w-0 flex-1 cursor-pointer accent-[#2a1458]"
              />
              <button type="button" onClick={() => zoomTo(placement.zoom * 1.15)} disabled={placement.zoom >= MAX_ZOOM} aria-label="Make the photo larger" title="Larger" className={tool}>
                <Plus size={14} />
              </button>
              <span className="w-11 text-right text-xs tabular-nums text-[#5c4a2a]">{Math.round(placement.zoom * 100)}%</span>
              <button type="button" onClick={() => setPlacement(CENTRED)} disabled={!moved} aria-label="Put the photo back as it was" title="Back to how it started" className={tool}>
                <RotateCcw size={14} />
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-auto grid gap-2">
          <button
            type="button"
            onClick={download}
            disabled={!photo || !overlay || saving}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#2a1458] px-4 text-sm font-bold text-[#fbe7a1] transition-colors hover:bg-[#3a1d78] disabled:opacity-50"
          >
            <Download size={16} /> {saving ? "Preparing…" : photo ? "Download with the photo" : "Add a photo to download"}
          </button>
          <a href={frame.src} download={`ares-2027-delegate-frame-${frame.id}.png`} className={plain}>
            <ImageIcon size={15} /> Download the empty frame
          </a>
        </div>
      </div>
    </article>
  )
}

export default function AdminFramesPanel() {
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const photo = useImage(photoUrl)
  const blur = useMemo(() => (photo ? blurOf(photo) : null), [photo])
  // The background is removed by itself as soon as a photo is added; the switch puts it back.
  const [cutout, setCutout] = useState<HTMLCanvasElement | null>(null)
  const [cutting, setCutting] = useState<"working" | "done" | "nobody" | "failed" | null>(null)
  const [removeBg, setRemoveBg] = useState(true)
  const [backdrop, setBackdrop] = useState<BackdropId>("purple")

  useEffect(() => {
    setCutout(null)
    setCutting(null)
    if (!photo) return
    let current = true
    setCutting("working")
    removeBackground(photo)
      .then(({ cutout: made, found }) => {
        if (!current) return
        // Almost nothing was a person (a logo, a building, an empty room): leave the photo alone.
        if (found < 0.02) return setCutting("nobody")
        setCutout(made)
        setCutting("done")
      })
      .catch((problem) => {
        console.error("The background could not be removed:", problem)
        if (current) setCutting("failed")
      })
    return () => {
      current = false
    }
  }, [photo])

  const picture: Picture | null = !photo
    ? null
    : removeBg && cutout
      ? { source: cutout, width: cutout.width, height: cutout.height, cutOut: true }
      : { source: photo, width: photo.naturalWidth, height: photo.naturalHeight, cutOut: false }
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
    <section className="rounded-2xl border border-[#d4a437]/50 bg-white p-5 shadow-[0_24px_60px_-34px_rgba(58,13,42,0.5)] sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#b8862b]">Photo frames</p>
          <h2 className="mt-2 flex items-center gap-2 text-2xl font-black text-[#2a1458]">
            <ImageIcon size={22} className="text-[#b8862b]" /> &ldquo;I&apos;m a delegate&rdquo; frames
          </h2>
          <p className="mt-3 leading-relaxed text-[#5c4a2a]">
            Three frames for ARES 2027 that a delegate can put their photo in and share. Add a photo to try them: it is shown in all
            three with its background removed, and in each you can drag it anywhere and zoom it far in or out. Only the admin sees this page for now. The photo stays on this device.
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

      {photo ? (
        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-[#e3d3a8] bg-[#fdf8ea] px-4 py-3">
          <label className={`inline-flex items-center gap-2.5 text-sm font-bold text-[#2a1458] ${cutout ? "cursor-pointer" : "opacity-60"}`}>
            <input type="checkbox" checked={removeBg && Boolean(cutout)} disabled={!cutout} onChange={(event) => setRemoveBg(event.target.checked)} className="h-5 w-5 cursor-pointer accent-[#2a1458] disabled:cursor-default" />
            <Scissors size={16} className="text-[#b8862b]" /> Remove the background
          </label>
          <p role="status" className="inline-flex items-center gap-2 text-sm text-[#5c4a2a]">
            {cutting === "working" ? (
              <>
                <Loader2 size={15} className="animate-spin text-[#b8862b]" /> Removing the background… The first time takes a little longer.
              </>
            ) : cutting === "nobody" ? (
              "No person was found in this photo, so it is shown as it is."
            ) : cutting === "failed" ? (
              "The background could not be removed on this device. The photo is shown as it is."
            ) : cutting === "done" && !removeBg ? (
              "The photo is shown with its own background."
            ) : null}
          </p>
          {cutout && removeBg ? (
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <span className="text-xs font-bold uppercase tracking-wider text-[#7a6a4a]">Behind the person</span>
              {BACKDROPS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setBackdrop(item.id)}
                  aria-pressed={backdrop === item.id}
                  aria-label={item.name}
                  title={item.name}
                  style={{ backgroundImage: `radial-gradient(circle at 50% 35%, ${item.stops[0]}, ${item.stops[1]} 60%, ${item.stops[2]})` }}
                  className={`h-8 w-8 rounded-full border-2 transition-transform hover:scale-110 ${backdrop === item.id ? "border-[#2a1458] ring-2 ring-[#f3d27a]" : "border-white shadow"}`}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          choose(event.dataTransfer.files?.[0])
        }}
      >
        {FRAMES.map((frame) => (
          <FrameCard key={frame.id} frame={frame} photo={picture} photoKey={photoUrl} blur={blur} backdrop={backdrop} />
        ))}
      </div>

      <p className="mt-5 text-sm leading-relaxed text-[#7a6a4a]">
        Each download is a square picture, 2160 by 2160, ready for Facebook and Instagram. The empty frame is a see-through PNG for
        anyone who wants to add the photo in their own app.
      </p>
    </section>
  )
}
