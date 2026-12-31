// بطاقة صورة الفقيد: صورة كبيرة ومعلومات بسيطة، بأشكال templates.ts، تُرسل مع النعوة أو بدلاً منها.
//
// كل نص يُشتق من بيانات النعوة نفسها ما لم يكتب المستخدم غيره في البطاقة. والأماكن إزاحات عن
// التصميم الأصلي لا إحداثيات ثابتة: الاسم الطويل يأخذ سطرين فينزل ما تحته بلا تداخل.

import { identityParts, marhoomWord, mourningLine, funeralSentence, photoCardDua } from "@/lib/obituary/render"
import { QURAN_VERSES } from "@/lib/obituary/defaults"
import { DEFAULT_PHOTO_CROP } from "@/lib/obituary/photoCrop"
import type { ObituaryData, PhotoCard, PhotoCardExtraId, PhotoCardGeometry, PhotoCardItem, PhotoCardItemId, PhotoCardTextId, PhotoCrop } from "@/lib/obituary/types"
import { getCardTemplate, type Box, type CardTemplate, type CardTemplateId } from "./templates"

export type { Box }

/** ٤:٥، أطول نسبة تعرضها واتساب وفيسبوك وإنستغرام بلا قص. */
export const CARD_WIDTH_PX = 1080
export const CARD_HEIGHT_PX = 1350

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

/** المكان الأول للنص الحرّ في فراغ الشكل، وكل نص جديد تحت سابقه. وبلا صورة: بين الاسم والدعاء. */
export function extraHome(id: PhotoCardExtraId, data: ObituaryData): CardTemplate["extra"] {
  const home = hasCardPhoto(data) ? resolveCardTemplate(data).extra : { centerX: CARD_WIDTH_PX / 2, top: 955, widthPx: BOTTOM_LINE_WIDTH_PX }
  return { ...home, top: home.top + ((extraNumber(id) - 1) % 3) * 54 }
}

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

/** عرض كل رسمة إلى ارتفاعها، من viewBox ملفها: تُحسب به مساحتها قبل تحميلها. */
export const VERSE_RATIOS: Record<string, number> = { "1": 4.23, "2": 1.92, "3": 7.58, "5": 3.35, "6": 2.27, basmala: 5.88 }

const VERSE_WIDTH_PX = 430
/** عرض الرسمة: في شريطها فوق الصورة لا تتجاوز ارتفاعه، وفي العمود لا تتجاوز عرضه. */
export function verseWidth(verse: CardVerse, data: ObituaryData): number {
  const base = verse.wide ? defaultLineWidth("verse", data) : Math.min(VERSE_WIDTH_PX, defaultLineWidth("verse", data))
  const band = hasCardPhoto(data) && resolveCardTemplate(data).verseBand
  return band ? Math.min(base, band.height * (VERSE_RATIOS[verse.file ?? ""] ?? 1)) : base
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

export const CARD_SCALE = { min: 0.3, max: 3, step: 0.1 }
export const CARD_LINE_WIDTH = { min: 240, max: 1000, step: 60 }

/** بلا صورة تتوسّط النصوص البطاقة كلها. */
const CENTERED_LINE_WIDTH_PX = 820
const BOTTOM_LINE_WIDTH_PX = 880

export const resolveCardTemplate = (data: ObituaryData): CardTemplate => getCardTemplate(data.photoCard?.templateId)

/** الصورة ظاهرة في البطاقة، فتتوزّع النصوص حولها. */
export const hasCardPhoto = (data: ObituaryData): boolean => resolveCardPhoto(data) !== null && !resolveCardItem("photo", data).hidden

export function defaultLineWidth(id: PhotoCardTextId | PhotoCardExtraId, data: ObituaryData): number {
  if (isExtraId(id)) return extraHome(id, data).widthPx
  if (BOTTOM_TEXT_IDS.includes(id)) return resolveCardTemplate(data).bottomWidthPx ?? BOTTOM_LINE_WIDTH_PX
  return hasCardPhoto(data) ? resolveCardTemplate(data).main.widthPx : CENTERED_LINE_WIDTH_PX
}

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

/** نص جانب الصورة محاذٍ إلى اليمين، فيكبر من يمينه كي تبقى أطراف النصوص على خط واحد. */
export const isCardItemRightAligned = (id: PhotoCardItemId, data: ObituaryData): boolean =>
  hasCardPhoto(data) && resolveCardTemplate(data).main.align === "right" && SIDE_TEXT_IDS.includes(id as PhotoCardTextId)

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
  if (id === "photo" || isExtraId(id)) return false
  return id === "funeral" || (id === "death" && !data.deceased.showDeathInfo) || (resolveCardTemplate(data).hiddenByDefault?.includes(id) ?? false)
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

const GEOMETRY_KEYS = ["dx", "dy", "scale", "width"] as const

/**
 * يبدّل شكل البطاقة: النصوص وما أُخفي منها تبقى، والأماكن والمقاسات خاصة بكل شكل، فتُحفظ للشكل
 * الحالي وتعود حين يعود المستخدم إليه.
 */
export function withCardTemplate(card: PhotoCard | undefined, templateId: CardTemplateId): PhotoCard {
  const currentId = getCardTemplate(card?.templateId).id
  if (currentId === templateId) return card ?? {}
  const layout: NonNullable<PhotoCard["layouts"]>[string] = {}
  const items: NonNullable<PhotoCard["items"]> = {}
  for (const [key, item] of Object.entries(card?.items ?? {})) {
    if (!item) continue
    const id = key as PhotoCardItemId
    const content: PhotoCardItem = { ...item }
    const geometry: PhotoCardGeometry = {}
    for (const name of GEOMETRY_KEYS) {
      if (item[name] !== undefined) geometry[name] = item[name]
      delete content[name]
    }
    if (Object.keys(geometry).length > 0) layout[id] = geometry
    if (Object.keys(content).length > 0 || isExtraId(id)) items[id] = content
  }
  for (const [key, geometry] of Object.entries(card?.layouts?.[templateId] ?? {})) {
    const id = key as PhotoCardItemId
    // نص حرّ حُذف في شكل آخر لا يعود.
    if (!isExtraId(id) || items[id]) items[id] = { ...items[id], ...geometry }
  }
  const layouts = { ...card?.layouts, [currentId]: layout }
  delete layouts[templateId]
  return { ...card, templateId, layouts, items: Object.keys(items).length > 0 ? items : undefined }
}

export function photoBox({ dx, dy, scale }: Pick<ResolvedCardItem, "dx" | "dy" | "scale">, { photo }: CardTemplate): Box {
  const width = photo.width * scale
  const height = photo.height * scale
  return { left: photo.left + (photo.width - width) / 2 + dx, top: photo.top + (photo.height - height) / 2 + dy, width, height }
}

/** المسافة بين حافة الصورة وحافة البطاقة التي يكتمل عندها التلاشي. */
const FULL_FADE_INSET_PX = 60

/** تلاشي كل حافة كنسبة من الصورة: الحافة الملاصقة لحافة البطاقة أو خارجها لا تتلاشى. */
export function photoFades(box: Box, { fade: max }: CardTemplate): { left: number; right: number; top: number; bottom: number } {
  const fade = (inset: number, most: number) => Math.min(Math.max(inset / FULL_FADE_INSET_PX, 0), 1) * most
  return {
    left: fade(box.left, max.x),
    right: fade(CARD_WIDTH_PX - box.left - box.width, max.x),
    top: fade(box.top, max.y),
    bottom: fade(CARD_HEIGHT_PX - box.top - box.height, max.y),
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

/** أكبر مقياس يبقى معه النص داخل البطاقة. والصورة قد تتجاوزها. */
export function fittedScale(id: PhotoCardItemId, box: Pick<Box, "width" | "height">, scale: number): number {
  if (id === "photo") return CARD_SCALE.max
  const room = Math.min((CARD_WIDTH_PX - 2 * TEXT_MARGIN_PX) / box.width, (CARD_HEIGHT_PX - 2 * TEXT_MARGIN_PX) / box.height)
  return Math.max(CARD_SCALE.min, Math.min(CARD_SCALE.max, Math.floor(scale * room * 1000) / 1000))
}

/** الزاوية المسحوبة: x يمين (١) أو يسار (-١)، وy أسفل (١) أو أعلى (-١). */
export interface CardCorner {
  x: 1 | -1
  y: 1 | -1
}

/**
 * المقياس والإزاحة بعد سحب زاوية بمقدار move: الأبعاد تكبر معاً، والزاوية المقابلة ثابتة ما دام
 * العنصر داخل البطاقة. originX هو موضع نقطة التكبير الأفقية في العنصر (٠ يساره و١ يمينه).
 */
export function resizedFromCorner(
  id: PhotoCardItemId, box: Box, from: { dx: number; dy: number; scale: number }, corner: CardCorner, move: { x: number; y: number }, originX = 0.5
): { dx: number; dy: number; scale: number } {
  const [diagonalX, diagonalY] = [corner.x * box.width, corner.y * box.height]
  const ratio = 1 + (move.x * diagonalX + move.y * diagonalY) / (diagonalX ** 2 + diagonalY ** 2)
  const scale = Math.round(Math.min(Math.max(from.scale * ratio, CARD_SCALE.min), fittedScale(id, box, from.scale)) * 1000) / 1000
  const [width, height] = [box.width * scale / from.scale, box.height * scale / from.scale]
  const next: Box = {
    left: corner.x === 1 ? box.left : box.left + box.width - width,
    top: corner.y === 1 ? box.top : box.top + box.height - height,
    width, height,
  }
  const offset = { dx: from.dx + next.left - box.left + originX * (width - box.width), dy: from.dy + next.top - box.top + (height - box.height) / 2 }
  return { ...boundedOffset(id, next, offset, offset), scale }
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
  const { items, photoDataUrl, photoCrop, colorPhoto, templateId, layouts } = value
  if (photoDataUrl !== undefined && !(typeof photoDataUrl === "string" && photoDataUrl.startsWith("data:image/"))) return false
  if (photoCrop !== undefined && !(isObject(photoCrop) && [photoCrop.zoom, photoCrop.offsetXFrac, photoCrop.offsetYFrac].every(Number.isFinite))) return false
  if (!isOptional(colorPhoto, "boolean") || !isOptional(templateId, "string")) return false
  const hasGeometry = (item: unknown): item is Record<string, unknown> => isObject(item) && GEOMETRY_KEYS.every((key) => isOptional(item[key], "number"))
  if (layouts !== undefined && !(isObject(layouts) && Object.values(layouts).every((layout) => isObject(layout) && Object.values(layout).every(hasGeometry)))) return false
  if (items === undefined) return true
  return isObject(items) && Object.values(items).every(
    (item) => hasGeometry(item) && isOptional(item.text, "string") && isOptional(item.verseId, "string") && isOptional(item.hidden, "boolean")
  )
}
