// النسخة الاحتياطية: ملف واحد يضم النعوات المحفوظة في هذا المتصفح بصورها، يُفتح على جهاز آخر.
// يُكتب ويُقرأ في المتصفح وحده.

import { withCustomTextBases } from "@/lib/obituary/customTexts"
import { todayISO, withAutoRelativesOrder } from "@/lib/obituary/defaults"
import { obituaryText } from "@/lib/obituary/render"
import { isPhotoCard } from "@/lib/photoCard/photoCard"
import { getTemplate } from "@/lib/templates/registry"
import type { ObituaryData } from "@/lib/obituary/types"
import type { SavedObituary } from "./savedObituaries"

const BACKUP_FORMAT = "naawah-backup"

export function backupFileName(): string {
  return `نسخة احتياطية للنعوات - ${todayISO()}.json`
}

export function serializeBackup(obituaries: SavedObituary[]): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, obituaries })
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

/**
 * نعوة تالفة تُفتح في المحرر تُسقطه، وتعود معه عند كل فتح لأنها محفوظة. لذا تُجرَّب كتابتها
 * كاملة هنا أولاً، فهذا يمرّ على كل حقل يُطبع.
 */
export function readObituary(value: unknown): ObituaryData | null {
  if (!isObject(value) || !isObject(value.deceased) || !isObject(value.funeral) || !isObject(value.format) || !Array.isArray(value.relatives)) return null
  const data = value as unknown as ObituaryData
  const { gender, name, deathDateISO, photoDataUrl } = data.deceased
  if ((gender !== "male" && gender !== "female") || typeof name !== "string" || typeof deathDateISO !== "string") return null
  if (typeof data.funeral.prayerLocation !== "string" || typeof data.templateId !== "string") return null
  const validRelatives = data.relatives.every(
    (group) => isObject(group) && typeof group.id === "string" && Array.isArray(group.members) &&
      group.members.every((member) => isObject(member) && typeof member.id === "string" && typeof member.name === "string")
  )
  if (!validRelatives) return null
  try {
    obituaryText(data, getTemplate(data.templateId))
  } catch {
    return null
  }
  // صورة برابط خارجي تُفشل التصدير، وتكشف فتح النعوة لصاحب الرابط.
  const safePhoto = photoDataUrl === undefined || (typeof photoDataUrl === "string" && photoDataUrl.startsWith("data:image/"))
  const safeCard = data.photoCard === undefined || isPhotoCard(data.photoCard)
  if (safePhoto && safeCard) return data
  return {
    ...data,
    deceased: safePhoto ? data.deceased : { ...data.deceased, photoDataUrl: undefined },
    photoCard: safeCard ? data.photoCard : undefined,
  }
}

/** نعوات الملف الصالحة، و`skipped` عدد التالف منها. يرمي إن لم يكن الملف نسخة احتياطية. */
export function parseBackup(text: string): { obituaries: SavedObituary[]; skipped: number } {
  const parsed: unknown = JSON.parse(text)
  if (!isObject(parsed) || parsed.format !== BACKUP_FORMAT || !Array.isArray(parsed.obituaries)) throw new Error("الملف ليس نسخة احتياطية للنعوات")
  const obituaries: SavedObituary[] = []
  for (const item of parsed.obituaries as unknown[]) {
    const data = isObject(item) ? readObituary(item.data) : null
    if (!data || !isObject(item) || typeof item.id !== "string" || !item.id) continue
    const usedAt = typeof item.lastUsedAt === "number" && Number.isFinite(item.lastUsedAt) ? item.lastUsedAt : 0
    obituaries.push({ id: item.id, data, lastUsedAt: Math.min(usedAt, Date.now()) })
  }
  return { obituaries, skipped: parsed.obituaries.length - obituaries.length }
}

/** المحرر يضيف القواعد ويعيد ترتيب الفئات عند فتح النعوة، وهذا ليس تعديلاً من المستخدم. */
export const obituaryFingerprint = (data: ObituaryData) => JSON.stringify(withCustomTextBases(withAutoRelativesOrder(data)))

/**
 * ما يلزم حفظه من الملف. لا تُستبدل نعوة موجودة أبداً: المطابقة تُترك، والمختلفة عن نعوة
 * بالمعرّف نفسه تُضاف بمعرّف جديد بجانبها.
 */
export function obituariesToRestore(fromFile: SavedObituary[], existing: SavedObituary[]): SavedObituary[] {
  const knownData = new Set(existing.map((item) => obituaryFingerprint(item.data)))
  const knownIds = new Set(existing.map((item) => item.id))
  const restored: SavedObituary[] = []
  for (const item of fromFile) {
    const fingerprint = obituaryFingerprint(item.data)
    if (knownData.has(fingerprint)) continue
    const id = knownIds.has(item.id) ? crypto.randomUUID() : item.id
    knownData.add(fingerprint)
    knownIds.add(id)
    restored.push({ ...item, id })
  }
  return restored
}
