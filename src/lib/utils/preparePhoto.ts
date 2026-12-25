// يجهّز صورة الفقيد من أي ملف يختاره المستخدم: يفتحها بما يقدر عليه المتصفح، ويحوّل HEIC (صور
// iPhone وSamsung) التي لا يعرضها أندرويد ولا ويندوز، ويصغّر الكبيرة. الناتج دائماً JPEG أو PNG أو
// WebP: صيغة لا يعرضها كل جهاز تُفشل التصدير حين تُفتح النعوة على جهاز آخر.

import { blobToDataUrl } from "./blobDataUrl"

/** أطول ضلع يكفي الطباعة، وصور الهاتف الأكبر تثقل الحفظ والمعاينة والتصدير بلا فائدة. */
const MAX_PHOTO_SIDE_PX = 2400
/** ملف أصغر من هذا بصيغة يعرضها كل متصفح يبقى كما هو بلا إعادة ضغط. */
const KEEP_AS_IS_BYTES = 6_000_000

/** unreadable: الملف نفسه لم يصل (صورة في السحابة لم تُنزَّل). unsupported: وصل ولا يمكن فتحه. */
export class PhotoError extends Error {
  constructor(readonly reason: "unreadable" | "unsupported") {
    super(reason)
  }
}

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))

/** الصيغة من محتوى الملف: اسمه ونوعه غائبان أو خاطئان في ملفات واتساب وبعض معارض الصور. */
export function sniffImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | "image/heic" | undefined {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg"
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG") return "image/png"
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp"
  if (ascii(bytes, 4, 8) === "ftyp" && /^(?:hei[cxms]|hev[cxms]|mif1|msf1)$/.test(ascii(bytes, 8, 12))) return "image/heic"
  return undefined
}

/** حدث load لا decode(): الأخيرة ترفض صوراً كبيرة يعرضها المتصفح نفسه بلا مشكلة. */
function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob)
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => (img.naturalWidth > 0 ? resolve(img) : reject(new PhotoError("unsupported")))
    img.onerror = () => reject(new PhotoError("unsupported"))
    img.src = url
  }).finally(() => {
    // بعد الرسم لا فور التحميل: Safari يفكّ الصورة عند أول رسم.
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
  })
}

async function openPhoto(blob: Blob, type: ReturnType<typeof sniffImageType>): Promise<CanvasImageSource & { width: number; height: number }> {
  try {
    return await loadImage(blob)
  } catch (error) {
    if (type !== "image/heic") return createImageBitmap(blob).catch(() => Promise.reject(error))
    // نحو ٣ ميجابايت، فتُحمَّل عند أول صورة HEIC لا يعرضها المتصفح فقط.
    const { heicTo } = await import("heic-to/csp")
    return heicTo({ blob, type: "bitmap" })
  }
}

function drawScaled(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) throw new PhotoError("unsupported")
  context.imageSmoothingQuality = "high"
  context.drawImage(source, 0, 0, width, height)
  return canvas
}

/** JPEG يجعل الشفاف أسود. تكفي نسخة مصغّرة للفحص بدل قراءة ملايين النقاط. */
function hasTransparency(source: CanvasImageSource): boolean {
  const { data } = drawScaled(source, 64, 64).getContext("2d")!.getImageData(0, 0, 64, 64)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true
  return false
}

export async function preparePhoto(file: Blob): Promise<string> {
  // نسخة في الذاكرة: أندرويد قد يسحب إذن قراءة ملف المعرض بعد اختياره بقليل.
  const buffer = await file.arrayBuffer().catch(() => null)
  if (!buffer?.byteLength) throw new PhotoError("unreadable")
  const type = sniffImageType(new Uint8Array(buffer, 0, Math.min(16, buffer.byteLength)))
  const blob = new Blob([buffer], { type: type ?? file.type })
  try {
    const source = await openPhoto(blob, type)
    const [width, height] =
      source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height]
    const ratio = Math.min(1, MAX_PHOTO_SIDE_PX / Math.max(width, height))
    if (ratio === 1 && type && type !== "image/heic" && blob.size <= KEEP_AS_IS_BYTES) return await blobToDataUrl(blob)
    const canvas = drawScaled(source, Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)))
    const dataUrl = hasTransparency(canvas) ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.92)
    // متصفح نفدت ذاكرته يعيد "data:," بدل رمي خطأ.
    if (dataUrl.length < 100) throw new PhotoError("unsupported")
    return dataUrl
  } catch (error) {
    throw error instanceof PhotoError ? error : new PhotoError("unsupported")
  }
}
