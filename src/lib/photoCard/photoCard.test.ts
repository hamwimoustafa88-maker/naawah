import { describe, expect, it } from "vitest"
import { SAMPLE_OBITUARY_DATA } from "@/lib/obituary/defaults"
import type { ObituaryData, PhotoCard } from "@/lib/obituary/types"
import {
  CARD_HEIGHT_PX, CARD_VERSES, CARD_WIDTH_PX, boundedOffset, cardExtraIds, cardItemLabel, defaultCardText, isCardItemAbsent, isPhotoCard, nextExtraId, photoBox,
  photoFades, resolveCardItem, resolveCardPhoto, resolveCardVerse, snappedOffset,
} from "./photoCard"

const PHOTO = "data:image/png;base64,AAAA"
const withCard = (photoCard: PhotoCard, deceased: Partial<ObituaryData["deceased"]> = {}): ObituaryData => ({
  ...SAMPLE_OBITUARY_DATA,
  deceased: { ...SAMPLE_OBITUARY_DATA.deceased, ...deceased },
  photoCard,
})
const ORIGIN = { dx: 0, dy: 0 }

describe("نصوص البطاقة", () => {
  it("تُشتق من النعوة وتتبع جنس الفقيد", () => {
    const male = withCard({}, { gender: "male", name: "سامر اختبار", honorific: "الدكتور", marhoomStyle: undefined })
    expect(resolveCardItem("title", male).text).toBe("المرحوم الدكتور")
    expect(resolveCardItem("name", male).text).toBe("سامر اختبار")
    const female = withCard({}, { gender: "female" })
    expect(defaultCardText("dua", female)).toContain("اغفر لها")
    expect(defaultCardText("intro", withCard({}, { gender: "female" }))).not.toContain("المغفور له ")
  })

  it("نص المستخدم يعلو المشتق، والفارغ يبقى فارغاً", () => {
    expect(resolveCardItem("name", withCard({ items: { name: { text: "أبو سامر" } } })).text).toBe("أبو سامر")
    expect(resolveCardItem("name", withCard({ items: { name: { text: "" } } })).text).toBe("")
  })

  it("سطر الوفاة يتبع خيار النعوة، وجملة الصلاة مخفية حتى تُطلب", () => {
    expect(resolveCardItem("death", withCard({}, { showDeathInfo: false })).hidden).toBe(true)
    expect(resolveCardItem("death", withCard({}, { showDeathInfo: true })).hidden).toBe(false)
    expect(resolveCardItem("funeral", withCard({})).hidden).toBe(true)
    expect(resolveCardItem("funeral", withCard({ items: { funeral: { hidden: false } } })).hidden).toBe(false)
  })
})

describe("المخطوطة والنصوص الحرّة", () => {
  it("«إنّا لله» افتراضاً، ثم ما يختاره المستخدم أو يكتبه", () => {
    expect(resolveCardVerse(withCard({})).file).toBe("1")
    expect(resolveCardVerse(withCard({ items: { verse: { verseId: "kullu-nafs" } } })).file).toBe("5")
    expect(resolveCardVerse(withCard({ items: { verse: { verseId: "غير معروفة" } } })).file).toBe("1")
    expect(resolveCardVerse(withCard({ items: { verse: { verseId: "custom", text: "رحمك الله" } } }))).toEqual({ id: "custom", label: "كتابة حرّة", text: "رحمك الله" })
    for (const verse of CARD_VERSES) expect(verse.file ?? verse.text, verse.id).toBeTruthy()
  })

  it("كتابة حرّة فارغة لا تظهر في البطاقة", () => {
    expect(isCardItemAbsent("verse", withCard({ items: { verse: { verseId: "custom" } } }))).toBe(true)
    expect(isCardItemAbsent("verse", withCard({ items: { verse: { verseId: "nafs-mutmainna" } } }))).toBe(false)
  })

  it("النص الحرّ يأخذ رقماً جديداً، والفارغ يُستعمل ثانية", () => {
    expect(nextExtraId(withCard({}))).toBe("extra-1")
    const data = withCard({ items: { "extra-10": { text: "ب" }, "extra-2": { text: "أ" }, name: {} } })
    expect(cardExtraIds(data)).toEqual(["extra-2", "extra-10"])
    expect(nextExtraId(data)).toBe("extra-11")
    expect(nextExtraId(withCard({ items: { "extra-1": { text: "أ" }, "extra-2": {} } }))).toBe("extra-2")
    expect(cardItemLabel("extra-2", data)).toBe("أ")
    expect(cardItemLabel("extra-1", withCard({ items: { "extra-1": {} } }))).toBe("نص حر")
  })
})

describe("صورة البطاقة", () => {
  it("صورة البطاقة نفسها ثم صورة النعوة، باقتطاع كل منهما", () => {
    const crop = { zoom: 2, offsetXFrac: 0.1, offsetYFrac: 0 }
    expect(resolveCardPhoto(withCard({}, { photoDataUrl: undefined }))).toBeNull()
    expect(resolveCardPhoto(withCard({}, { photoDataUrl: PHOTO, photoCrop: crop }))).toEqual({ url: PHOTO, crop })
    // اقتطاع صورة النعوة لا ينطبق على صورة أخرى.
    expect(resolveCardPhoto(withCard({ photoDataUrl: `${PHOTO}B` }, { photoDataUrl: PHOTO, photoCrop: crop }))?.crop.zoom).toBe(1)
  })

  it("تتلاشى الحواف الداخلة في البطاقة وحدها", () => {
    const fades = photoFades(photoBox({ ...ORIGIN, scale: 1 }))
    expect(fades.right).toBe(0)
    expect(fades.top).toBe(0)
    expect(fades.left).toBeGreaterThan(0)
    expect(fades.bottom).toBeGreaterThan(0)
  })
})

describe("حدود التحريك", () => {
  const box = { left: 100, top: 200, width: 300, height: 100 }

  it("النص يبقى داخل البطاقة كاملاً", () => {
    const far = boundedOffset("name", box, ORIGIN, { dx: 5000, dy: 5000 })
    expect(box.left + far.dx + box.width).toBeLessThan(CARD_WIDTH_PX)
    expect(box.top + far.dy + box.height).toBeLessThan(CARD_HEIGHT_PX)
    expect(box.left + boundedOffset("name", box, ORIGIN, { dx: -5000, dy: 0 }).dx).toBeGreaterThan(0)
  })

  it("الصورة تخرج جزئياً ويبقى مركزها", () => {
    const { dx } = boundedOffset("photo", box, ORIGIN, { dx: 5000, dy: 0 })
    expect(box.left + dx + box.width / 2).toBe(CARD_WIDTH_PX)
  })

  it("الحساب من إزاحة سابقة لا من الصفر", () => {
    expect(boundedOffset("name", box, { dx: 50, dy: 0 }, { dx: 60, dy: 5 })).toEqual({ dx: 60, dy: 5 })
  })

  it("ينجذب إلى مكانه الأصلي وإلى وسط البطاقة", () => {
    expect(snappedOffset("name", box, ORIGIN, { dx: 8, dy: -9 })).toEqual(ORIGIN)
    expect(snappedOffset("name", box, ORIGIN, { dx: 295, dy: 40 })).toEqual({ dx: 290, dy: 40 })
  })

  it("الصورة تلتصق بحافة البطاقة القريبة، والنص لا يلتصق", () => {
    expect(snappedOffset("photo", box, ORIGIN, { dx: -95, dy: -208 })).toEqual({ dx: -100, dy: -200 })
    expect(snappedOffset("name", box, ORIGIN, { dx: -95, dy: -208 })).toEqual({ dx: -95, dy: -208 })
  })
})

describe("isPhotoCard", () => {
  it("يقبل السليم ويرفض الرابط الخارجي والقيم التالفة", () => {
    expect(isPhotoCard({ items: { name: { dx: 5, text: "أ" } }, photoDataUrl: PHOTO, colorPhoto: true })).toBe(true)
    expect(isPhotoCard({ photoDataUrl: "https://example.com/a.png" })).toBe(false)
    expect(isPhotoCard({ items: { name: { scale: "2" } } })).toBe(false)
    expect(isPhotoCard({ items: { name: null } })).toBe(false)
    expect(isPhotoCard({ items: { verse: { verseId: 5 } } })).toBe(false)
    expect(isPhotoCard({ photoCrop: {} })).toBe(false)
  })
})
