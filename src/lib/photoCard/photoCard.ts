// بطاقة صورة الفقيد: تصميم واحد بصورة كبيرة ومعلومات بسيطة، يُرسل مع النعوة أو بدلاً منها.
//
// كل نص يُشتق من بيانات النعوة نفسها ما لم يكتب المستخدم غيره في البطاقة. والأماكن إزاحات عن
// التصميم الأصلي لا إحداثيات ثابتة: الاسم الطويل يأخذ سطرين فينزل ما تحته بلا تداخل.

import { identityParts, marhoomWord, mourningLine, funeralSentence, photoCardDua } from "@/lib/obituary/render"
import { QURAN_VERSES } from "@/lib/obituary/defaults"
import { DEFAULT_PHOTO_CROP } from "@/lib/obituary/photoCrop"
import type { ObituaryData, PhotoCard, PhotoCardExtraId, PhotoCardItem, PhotoCardItemId, PhotoCardTextId, PhotoCrop } from "@/lib/obituary/types"

/** ٤:٥، أطول نسبة تعرضها واتساب وفيسبوك وإنستغرام بلا قص. */
export const CARD_WIDTH_PX = 1080
export const CARD_HEIGHT_PX = 1350
export const CARD_BACKGROUND = "#0c0c0d"

export const SIDE_TEXT_IDS: PhotoCardTextId[] = ["verse", "intro", "title", "name", "about"]
export const BOTTOM_TEXT_IDS: PhotoCardTextId[] = ["death", "funeral", "dua"]
const CARD_ITEM_IDS: Exclude<PhotoCardItemId, PhotoCardExtraId>[] = ["photo", ...SIDE_TEXT_IDS, ...BOTTOM_TEXT_IDS]

const CARD_ITEM_LABELS: Record<Exclude<PhotoCardItemId, PhotoCardExtraId>, string> = {
  photo: "الصورة",
  verse: "المخطوطة",
  intro: "جملة النعي",
  title: "اللقب",
  name: "الاسم",
  about: "نبذة",
  death: "الوفاة",
  funeral: "الصلاة والدفن",
  dua: "الدعاء",
}

const extraNumber = (id: string) => Number(/^extra-(\d{1,4})$/.exec(id)?.[1] ?? 0)
export const isExtraId = (id: string): id is PhotoCardExtraId => extraNumber(id) > 0

export const cardExtraIds = (data: ObituaryData): PhotoCardExtraId[] =>
  Object.keys(data.photoCard?.items ?? {}).filter(isExtraId).sort((a, b) => extraNumber(a) - extraNumber(b))

export const cardItemIds = (data: ObituaryData): PhotoCardItemId[] => [...CARD_ITEM_IDS, ...cardExtraIds(data)]

/** معرّف النص الحرّ التالي. النص الفارغ يُعاد استعماله بدل تكديس نصوص بلا محتوى. */
export function nextExtraId(data: ObituaryData): PhotoCardExtraId {
  const ids = cardExtraIds(data)
  const empty = ids.find((id) => !resolveCardItem(id, data).text.trim())
  return empty ?? `extra-${Math.max(0, ...ids.map(extraNumber)) + 1}`
}

const EXTRA_LABEL_CHARS = 14
export function cardItemLabel(id: PhotoCardItemId, data: ObituaryData): string {
  if (!isExtraId(id)) return CARD_ITEM_LABELS[id]
  const text = resolveCardItem(id, data).text.trim().replace(/\s+/g, " ")
  if (!text) return "نص حر"
  return text.length > EXTRA_LABEL_CHARS ? `${text.slice(0, EXTRA_LABEL_CHARS).trim()}…` : text
}

/** المكان الأول للنص الحرّ: وسط الفراغ بين الاسم والدعاء، وكل نص جديد تحت سابقه. */
export const extraTop = (id: PhotoCardExtraId) => 955 + ((extraNumber(id) - 1) % 3) * 54

export const CUSTOM_VERSE_ID = "custom"
const DEFAULT_VERSE_ID = "inna-lillah"

/** رسمة جاهزة (file) أو نص يُكتب بخط عربي (text). */
export interface CardVerse {
  id: string
  label: string
  file?: string
  text: string
  /** رسمة أفقية طويلة تحتاج عرض العمود كله كي تُقرأ. */
  wide?: boolean
}

export const CARD_VERSES: CardVerse[] = [
  ...QURAN_VERSES.map(({ id, label, handmadeFile, lines, targetWidthPx }) => ({
    id, label, file: handmadeFile, text: lines.join("\n"), wide: targetWidthPx !== undefined,
  })),
  { id: "basmala", label: "البسملة", file: "basmala", text: "", wide: true },
]

export function resolveCardVerse(data: ObituaryData): CardVerse {
  const item = data.photoCard?.items?.verse
  if (item?.verseId === CUSTOM_VERSE_ID) return { id: CUSTOM_VERSE_ID, label: "كتابة حرّة", text: item.text ?? "" }
  const find = (id: string | undefined) => CARD_VERSES.find((verse) => verse.id === id)
  return find(item?.verseId) ?? find(DEFAULT_VERSE_ID)!
}

/** عنصر لا يظهر في البطاقة الآن: مخفي، أو بلا نص أو صورة. */
export function isCardItemAbsent(id: PhotoCardItemId, data: ObituaryData): boolean {
  const item = resolveCardItem(id, data)
  if (item.hidden) return true
  if (id === "photo") return !resolveCardPhoto(data)
  if (id === "verse") {
    const verse = resolveCardVerse(data)
    return !verse.file && !verse.text.trim()
  }
  return !item.text.trim()
}

export const CARD_SCALE = { min: 0.5, max: 2, step: 0.1 }
export const CARD_LINE_WIDTH = { min: 240, max: 1000, step: 60 }

const SIDE_LINE_WIDTH_PX = 480
/** بلا صورة تتوسّط النصوص البطاقة كلها. */
const CENTERED_LINE_WIDTH_PX = 820
const BOTTOM_LINE_WIDTH_PX = 880

export const defaultLineWidth = (id: PhotoCardTextId | PhotoCardExtraId, hasPhoto: boolean) =>
  isExtraId(id) || BOTTOM_TEXT_IDS.includes(id) ? BOTTOM_LINE_WIDTH_PX : hasPhoto ? SIDE_LINE_WIDTH_PX : CENTERED_LINE_WIDTH_PX

/** النص المشتق من بيانات النعوة. المخطوطة لها resolveCardVerse، والنص الحرّ يبدأ فارغاً. */
export function defaultCardText(id: PhotoCardItemId, data: ObituaryData): string {
  if (isExtraId(id)) return ""
  const { deceased, format } = data
  switch (id) {
    case "photo":
    case "verse":
      return ""
    case "intro":
      return mourningLine(data)
    case "title":
      return [marhoomWord(deceased), deceased.honorific].filter(Boolean).join(" ")
    case "name":
      return deceased.name.trim()
    case "about":
      return [deceased.nickname, identityParts(deceased, format).spouse].filter(Boolean).join("\n")
    case "death":
      return identityParts({ ...deceased, showDeathInfo: true }, format).deathInfo ?? ""
    case "funeral":
      return funeralSentence(data)
    case "dua":
      return photoCardDua(deceased.gender)
  }
}

export interface ResolvedCardItem {
  dx: number
  dy: number
  scale: number
  width?: number
  text: string
  hidden: boolean
}

/** سطر الوفاة يتبع خيار النعوة، وجملة الصلاة طويلة على بطاقة بسيطة فتُضاف بطلب المستخدم. */
function hiddenByDefault(id: PhotoCardItemId, data: ObituaryData): boolean {
  return id === "funeral" || (id === "death" && !data.deceased.showDeathInfo)
}

export function resolveCardItem(id: PhotoCardItemId, data: ObituaryData): ResolvedCardItem {
  const item: PhotoCardItem = data.photoCard?.items?.[id] ?? {}
  return {
    dx: item.dx ?? 0,
    dy: item.dy ?? 0,
    scale: item.scale ?? 1,
    width: item.width,
    text: item.text ?? defaultCardText(id, data),
    hidden: item.hidden ?? hiddenByDefault(id, data),
  }
}

export function resolveCardPhoto(data: ObituaryData): { url: string; crop: PhotoCrop } | null {
  const card = data.photoCard
  if (card?.photoDataUrl) return { url: card.photoDataUrl, crop: card.photoCrop ?? DEFAULT_PHOTO_CROP }
  const { photoDataUrl, photoCrop } = data.deceased
  return photoDataUrl ? { url: photoDataUrl, crop: card?.photoCrop ?? photoCrop ?? DEFAULT_PHOTO_CROP } : null
}

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** نسبة إطار الصورة في النعوة نفسها (٢٦٥×٣٧٨)، فاقتطاعها يصلح هنا كما هو. */
const PHOTO_BASE: Box = { left: 450, top: 0, width: 630, height: 899 }

export function photoBox({ dx, dy, scale }: Pick<ResolvedCardItem, "dx" | "dy" | "scale">): Box {
  const width = PHOTO_BASE.width * scale
  const height = PHOTO_BASE.height * scale
  return {
    left: PHOTO_BASE.left + (PHOTO_BASE.width - width) / 2 + dx,
    top: PHOTO_BASE.top + (PHOTO_BASE.height - height) / 2 + dy,
    width,
    height,
  }
}

const MAX_FADE = 0.36
/** المسافة بين حافة الصورة وحافة البطاقة التي يكتمل عندها التلاشي. */
const FULL_FADE_INSET_PX = 60

/** تلاشي كل حافة كنسبة من الصورة: الحافة الملاصقة لحافة البطاقة أو خارجها لا تتلاشى. */
export function photoFades(box: Box): { left: number; right: number; top: number; bottom: number } {
  const fade = (inset: number) => Math.min(Math.max(inset / FULL_FADE_INSET_PX, 0), 1) * MAX_FADE
  return {
    left: fade(box.left),
    right: fade(CARD_WIDTH_PX - box.left - box.width),
    top: fade(box.top),
    bottom: fade(CARD_HEIGHT_PX - box.top - box.height),
  }
}

const clamp = (value: number, a: number, b: number) => Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b))

/** هامش يبقى بين النص وحافة البطاقة. */
const TEXT_MARGIN_PX = 24
const SNAP_PX = 12

/**
 * الإزاحة المسموحة لعنصر كان في box حين كانت إزاحته from: النص يبقى كله داخل البطاقة، والصورة قد
 * يُقص منها ما دام مركزها داخلها.
 */
export function boundedOffset(id: PhotoCardItemId, box: Box, from: { dx: number; dy: number }, to: { dx: number; dy: number }) {
  const margins = id === "photo" ? { x: -box.width / 2, y: -box.height / 2 } : { x: TEXT_MARGIN_PX, y: TEXT_MARGIN_PX }
  return {
    dx: Math.round(clamp(to.dx, from.dx + margins.x - box.left, from.dx + CARD_WIDTH_PX - margins.x - box.left - box.width)),
    dy: Math.round(clamp(to.dy, from.dy + margins.y - box.top, from.dy + CARD_HEIGHT_PX - margins.y - box.top - box.height)),
  }
}

/**
 * يقرّب السحب من المكان الأصلي على كل محور، ومن وسط البطاقة أفقياً. والصورة تلتصق أيضاً بحواف
 * البطاقة، وإلا بقي بينهما شريط أسود رفيع.
 */
export function snappedOffset(id: PhotoCardItemId, box: Box, from: { dx: number; dy: number }, to: { dx: number; dy: number }) {
  const near = (value: number, targets: number[]) => targets.find((target) => Math.abs(value - target) <= SNAP_PX) ?? value
  const [left, top] = [from.dx - box.left, from.dy - box.top]
  const [right, bottom] = [left + CARD_WIDTH_PX - box.width, top + CARD_HEIGHT_PX - box.height]
  const isPhoto = id === "photo"
  return {
    dx: near(to.dx, [0, (left + right) / 2, ...(isPhoto ? [left, right] : [])]),
    dy: near(to.dy, [0, ...(isPhoto ? [top, bottom] : [])]),
  }
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const isOptional = (value: unknown, type: "string" | "boolean" | "number") =>
  value === undefined || (typeof value === type && (type !== "number" || Number.isFinite(value)))

/** بطاقة من ملف أو رابط قد تكون تالفة، أو تحمل صورة برابط خارجي تكشف من يفتحها. */
export function isPhotoCard(value: unknown): value is PhotoCard {
  if (!isObject(value)) return false
  const { items, photoDataUrl, photoCrop, colorPhoto } = value
  if (photoDataUrl !== undefined && !(typeof photoDataUrl === "string" && photoDataUrl.startsWith("data:image/"))) return false
  if (photoCrop !== undefined && !(isObject(photoCrop) && [photoCrop.zoom, photoCrop.offsetXFrac, photoCrop.offsetYFrac].every(Number.isFinite))) return false
  if (!isOptional(colorPhoto, "boolean")) return false
  if (items === undefined) return true
  return isObject(items) && Object.values(items).every(
    (item) => isObject(item) && [item.dx, item.dy, item.scale, item.width].every((n) => isOptional(n, "number")) &&
      isOptional(item.text, "string") && isOptional(item.verseId, "string") && isOptional(item.hidden, "boolean")
  )
}
