// ما يُرسل داخل رابط التعديل وما يُقبل منه.

import { obituaryFingerprint, readObituary } from "@/lib/drafts/backup"
import type { ObituaryData } from "@/lib/obituary/types"
import { digestOf } from "./draftCrypto"

const PAYLOAD_VERSION = 1
/** أكبر من هذا (بحروف JSON) تُصغَّر الصورتان معاً (النعوة وبطاقة الصورة): يبقى هامش تحت MAX_DRAFT_BYTES لبقية النعوة. */
const MAX_PHOTOS_CHARS = 1_400_000
/** إطار الصورة ٧×١٠سم، فهذا يكفي الطباعة بدقة عالية. */
const PHOTO_SIDES_PX = [1600, 1100]
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface DraftPayload {
  /** معرّف النعوة نفسه على كل الأجهزة، فيبقى أرشيفها ورابطها العام واحداً. */
  archiveKey: string
  data: ObituaryData
}

async function shrinkPhoto(dataUrl: string, maxSide: number): Promise<string> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(img.naturalWidth * ratio)
  canvas.height = Math.round(img.naturalHeight * ratio)
  const context = canvas.getContext("2d")
  if (!context) return dataUrl
  // JPEG بلا شفافية، والخلفية الشفافة تصير سوداء بلا هذا.
  context.fillStyle = "#fff"
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL("image/jpeg", 0.88)
}

async function shrinkToFit(dataUrl: string, maxChars: number): Promise<string> {
  let result = dataUrl
  for (const side of PHOTO_SIDES_PX) {
    if (result.length <= maxChars) break
    result = await shrinkPhoto(result, side)
  }
  return result
}

/** النعوة كما تُرسل: بصورتها الأصلية، أو مصغّرة إن كانت أكبر مما يقبله الخادم. */
export async function withSendablePhoto(data: ObituaryData): Promise<ObituaryData> {
  const photo = data.deceased.photoDataUrl
  const cardPhoto = data.photoCard?.photoDataUrl
  if ((photo?.length ?? 0) + (cardPhoto?.length ?? 0) <= MAX_PHOTOS_CHARS) return data
  const maxChars = photo && cardPhoto ? MAX_PHOTOS_CHARS / 2 : MAX_PHOTOS_CHARS
  const photoDataUrl = photo && (await shrinkToFit(photo, maxChars))
  const cardPhotoDataUrl = cardPhoto && (await shrinkToFit(cardPhoto, maxChars))
  return {
    ...data,
    deceased: { ...data.deceased, photoDataUrl },
    ...(data.photoCard && { photoCard: { ...data.photoCard, photoDataUrl: cardPhotoDataUrl } }),
  }
}

export const serializePayload = (payload: DraftPayload) => JSON.stringify({ version: PAYLOAD_VERSION, ...payload })

/** يرمي إن لم يكن المحتوى نعوة صالحة: رابط من شخص آخر قد يحمل ما يُسقط المحرر. */
export function parsePayload(text: string): DraftPayload {
  const parsed = JSON.parse(text) as { archiveKey?: unknown; data?: unknown }
  const data = readObituary(parsed.data)
  if (!data || typeof parsed.archiveKey !== "string" || !ID_PATTERN.test(parsed.archiveKey)) throw new Error("محتوى رابط التعديل غير صالح")
  return { archiveKey: parsed.archiveKey, data }
}

/** بصمة المحتوى: تساويها يعني أن لا تعديل يستحق الإرسال. */
export const obituaryDigest = (data: ObituaryData) => digestOf(obituaryFingerprint(data))
