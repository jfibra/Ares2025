// Browser only. Cuts the person out of a photo: everything behind them becomes see-through.
// The work is done on the device by a small vision model (MediaPipe's selfie segmenter); the
// photo itself is never sent anywhere. The model and its engine are fetched once, the first
// time a background is removed, and the browser keeps them after that.

const ENGINE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm"
const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"

/** The longest side the photo is cut out at: plenty for a 2160 frame, light enough for a phone. */
const MAX_SIDE = 2000
/** The longest side handed to the model, which works at a small size whatever it is given. */
const MODEL_SIDE = 768

type Segmenter = { segment: (image: HTMLCanvasElement) => { confidenceMasks?: { width: number; height: number; getAsFloat32Array: () => Float32Array }[]; close: () => void } }
let loading: Promise<Segmenter> | null = null

function segmenter() {
  loading ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision")
    const engine = await FilesetResolver.forVisionTasks(ENGINE)
    const options = { runningMode: "IMAGE" as const, outputConfidenceMasks: true, outputCategoryMask: false }
    try {
      return (await ImageSegmenter.createFromOptions(engine, { ...options, baseOptions: { modelAssetPath: MODEL, delegate: "GPU" } })) as unknown as Segmenter
    } catch {
      // No graphics chip to use: slower, but it works everywhere.
      return (await ImageSegmenter.createFromOptions(engine, { ...options, baseOptions: { modelAssetPath: MODEL, delegate: "CPU" } })) as unknown as Segmenter
    }
  })().catch((error) => {
    loading = null
    throw error
  })
  return loading
}

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  return canvas
}

/**
 * Clears small stray patches the model took for a person (a dark spot on a wall, a corner of a
 * sign): any patch much smaller than the largest one, which is the person, is removed.
 */
function dropSpecks(solid: Float32Array, width: number, height: number) {
  const patchOf = new Int32Array(solid.length)
  const sizes: number[] = [0]
  const queue = new Int32Array(solid.length)
  for (let start = 0; start < solid.length; start++) {
    if (solid[start] < 0.5 || patchOf[start]) continue
    const patch = sizes.length
    let head = 0
    let tail = 0
    queue[tail++] = start
    patchOf[start] = patch
    while (head < tail) {
      const at = queue[head++]
      const x = at % width
      for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
        if (next < 0 || next >= solid.length || patchOf[next] || solid[next] < 0.5) continue
        patchOf[next] = patch
        queue[tail++] = next
      }
    }
    sizes.push(tail)
  }
  const largest = Math.max(...sizes)
  // A patch is kept when it is at least a fifth of the person: a second person in the photo stays.
  for (let i = 0; i < solid.length; i++) {
    if (solid[i] > 0 && (!patchOf[i] ? !touchesKept(i) : sizes[patchOf[i]] < largest * 0.2)) solid[i] = 0
  }
  /** The soft rim just outside a kept patch stays; a faint point on its own does not. */
  function touchesKept(at: number) {
    const x = at % width
    for (const next of [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width]) {
      if (next >= 0 && next < solid.length && patchOf[next] && sizes[patchOf[next]] >= largest * 0.2) return true
    }
    return false
  }
}

/**
 * The photo with its background removed. `found` is how much of the photo is a person (0 to 1):
 * close to 0 means there was nobody to cut out, and the photo is better left as it is.
 */
export async function removeBackground(photo: HTMLImageElement): Promise<{ cutout: HTMLCanvasElement; found: number }> {
  const model = await segmenter()
  const longest = Math.max(photo.naturalWidth, photo.naturalHeight)
  const small = sheet((photo.naturalWidth / longest) * Math.min(longest, MODEL_SIDE), (photo.naturalHeight / longest) * Math.min(longest, MODEL_SIDE))
  small.getContext("2d")?.drawImage(photo, 0, 0, small.width, small.height)

  const result = model.segment(small)
  const background = result.confidenceMasks?.[0]
  if (!background) {
    result.close()
    throw new Error("The photo could not be read.")
  }
  // The model's first answer is "how sure am I that this is background", for each point.
  const sure = background.getAsFloat32Array()
  const mask = sheet(background.width, background.height)
  const maskContext = mask.getContext("2d") as CanvasRenderingContext2D
  const pixels = maskContext.createImageData(mask.width, mask.height)
  const solid = new Float32Array(sure.length)
  for (let i = 0; i < sure.length; i++) {
    // A firm edge: mostly-person points become solid, mostly-background points disappear.
    const t = Math.min(1, Math.max(0, (1 - sure[i] - 0.3) / 0.4))
    solid[i] = t * t * (3 - 2 * t)
  }
  dropSpecks(solid, mask.width, mask.height)
  let person = 0
  for (let i = 0; i < solid.length; i++) {
    person += solid[i]
    pixels.data[i * 4 + 3] = Math.round(solid[i] * 255)
  }
  maskContext.putImageData(pixels, 0, 0)
  result.close()

  const scale = Math.min(1, MAX_SIDE / longest)
  const cutout = sheet(photo.naturalWidth * scale, photo.naturalHeight * scale)
  const context = cutout.getContext("2d") as CanvasRenderingContext2D
  context.imageSmoothingQuality = "high"
  context.drawImage(photo, 0, 0, cutout.width, cutout.height)
  // Keep the photo only where the mask is solid. The mask is small, so stretching it up
  // smooths its edge; a slight blur takes the steps out of it.
  context.globalCompositeOperation = "destination-in"
  if ("filter" in context) context.filter = `blur(${Math.max(1, Math.round(cutout.width / 700))}px)`
  context.drawImage(mask, 0, 0, cutout.width, cutout.height)
  return { cutout, found: person / sure.length }
}
