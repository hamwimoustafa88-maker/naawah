import { describe, expect, it } from "vitest"
import { obituaryText } from "./render"
import { reviewSections } from "./review"
import type { ObituaryData } from "./types"

const TEMPLATE = { showPrintFooter: false }
const person = (id: string, name: string, extra: object = {}) => ({ id, name, isDeceased: false, gender: "male" as const, ...extra })

const data: ObituaryData = {
  deceased: {
    gender: "male", name: "محمود اختبار شهاب", honorific: "الحاج", nickname: "أبو سامي", deathDateISO: "2026-03-05", hijriOffsetDays: 0,
    country: "لبنان", hasBasmala: true, hasInnaLillah: true, showDeathInfo: true, deathPlaceNote: "بيروت",
  },
  funeral: {
    institutionHeader: "جمعية الاختبار", prayerLocation: "مسجد الاختبار", prayerTimeNote: "بعد صلاة الظهر", burialDateISO: "2026-03-05",
    burialLocation: "جبانة الاختبار", condolencesGeneral: "تُقبل التعازي في منزل الفقيد", extraNotes: "لا تُقبل الأكاليل", printFooterEnabled: false,
  },
  relatives: [
    { id: "s", categoryKey: "sons", members: [person("1", "سامي"), person("2", "وليد", { isDeceased: true })] },
    { id: "d", categoryKey: "daughters", members: [person("3", "", { gender: "female" })] },
  ],
  format: { numerals: "western", months: "levantine", dateOrder: "gregorian-first" },
  templateId: "modern-minimal",
}

describe("obituaryText — النعوة كاملة نصاً للنسخ", () => {
  const text = obituaryText(data, TEMPLATE)

  it("تضم كل ما يُطبع بترتيبه", () => {
    const inOrder = [
      "بِسْمِ اللَّهِ", "جمعية الاختبار", "المرحوم الحاج محمود اختبار شهاب", "أبو سامي", "المتوفى في بيروت بتاريخ", "أولاده: سامي والمرحوم وليد",
      "في مسجد الاختبار، ويوارى الثرى في جبانة الاختبار", "تُقبل التعازي في منزل الفقيد", "لا تُقبل الأكاليل", "للفقيد الرحمة",
      "إنّا لله وإنّا إليه راجعون", "الراضون بقضاء الله وقدره: آل شهاب",
    ].map((part) => text.indexOf(part))
    expect(inOrder).not.toContain(-1)
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b))
  })

  it("بلا فئات فارغة ولا أسطر فارغة متتالية ولا فوتر معطَّل", () => {
    expect(text).not.toContain("ابنته")
    expect(text).not.toMatch(/\n{3}|undefined|null/)
    expect(text).not.toContain("http")
    expect(obituaryText({ ...data, funeral: { ...data.funeral, printFooterEnabled: true } }, TEMPLATE).length).toBeGreaterThan(text.length)
  })
})

describe("reviewSections — قائمة المراجعة", () => {
  const rows = (d: ObituaryData) => reviewSections(d).flatMap((section) => section.rows)
  const find = (d: ObituaryData, label: string) => rows(d).find((row) => row.label === label)

  it("كل معلومة بقيمتها المطبوعة وقسمها", () => {
    expect(find(data, "الاسم")).toMatchObject({ value: "المرحوم الحاج محمود اختبار شهاب", navId: "static:identity", field: "name" })
    expect(find(data, "الصلاة والدفن")?.value).toContain("الخميس")
    expect(find(data, "أولاده")).toMatchObject({ value: "سامي والمرحوم وليد", navId: "relative:s" })
    expect(find(data, "العائلات")?.value).toBe("آل شهاب")
    expect(find(data, "الميلاد")).toBeUndefined()
  })

  it("الناقص الأساسي يظهر فارغاً، وتاريخ وفاة لا يُطبع يُذكر ذلك معه", () => {
    const incomplete = { ...data, deceased: { ...data.deceased, name: " ", showDeathInfo: false }, funeral: { ...data.funeral, prayerLocation: "" } }
    expect(find(incomplete, "الاسم")?.value).toBe("")
    expect(find(incomplete, "مكان الصلاة")?.value).toBe("")
    expect(find(incomplete, "تاريخ الوفاة")?.note).toContain("لا يُطبع")
    expect(find(incomplete, "مكان الوفاة")).toBeUndefined()
  })
})
