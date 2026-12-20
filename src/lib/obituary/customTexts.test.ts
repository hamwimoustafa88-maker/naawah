import { describe, expect, it } from "vitest"
import { customTextDefault, staleCustomTexts, withCustomTextBases } from "./customTexts"
import { exportIssues } from "./exportChecks"
import type { ObituaryData, RelativeGroup } from "./types"

const base: ObituaryData = {
  deceased: { gender: "male", name: "محمود اختبار شهاب", deathDateISO: "2026-03-05", hijriOffsetDays: 0, country: "لبنان", hasBasmala: false, hasInnaLillah: false },
  funeral: { prayerLocation: "مسجد الاختبار" },
  relatives: [],
  format: { numerals: "western", months: "levantine", dateOrder: "hijri-first" },
  templateId: "modern-minimal",
}
const uncle = (name: string): RelativeGroup => ({
  id: "u", categoryKey: "uncles_maternal", members: [{ id: "1", name, isDeceased: false, gender: "male" }],
})
/** يخصّص السطر بنص معيّن والبيانات كما هي الآن. */
const customize = (data: ObituaryData, text?: string) =>
  withCustomTextBases({ ...data, customTexts: { familiesLine: text ?? customTextDefault(data, "familiesLine") } })

describe("سطر العائلات المخصّص بعد تغيّر الأقارب", () => {
  it("لا تنبيه ما دامت البيانات كما كانت وقت التخصيص", () => {
    expect(staleCustomTexts(customize(base))).toEqual([])
    expect(staleCustomTexts(customize({ ...base, relatives: [uncle("غازي كرم")] }, "آل شهاب"))).toEqual([])
  })

  it("نص لم يُعدَّل يُستبدل بالتلقائي الجديد", () => {
    const [stale] = staleCustomTexts({ ...customize(base), relatives: [uncle("غازي كرم")] })
    expect(stale.message).toContain("لا يذكر: كرم")
    expect(stale.updated).toBe("الراضون بقضاء الله وقدره: آل شهاب، كرم")
  })

  it("نص عدّله المستخدم تُضاف إليه العائلة الناقصة فقط", () => {
    const [stale] = staleCustomTexts({ ...customize(base, "الراضون بقضاء الله: آل شهاب وطبارة."), relatives: [uncle("غازي كرم")] })
    expect(stale.updated).toBe("الراضون بقضاء الله: آل شهاب وطبارة، كرم")
  })

  it("عائلة مذكورة بالواو أو برسم آخر لا تُعدّ ناقصة", () => {
    expect(staleCustomTexts({ ...customize(base, "آل شهاب وطعمه"), relatives: [uncle("غازي طعمة")] })).toEqual([])
  })

  it("عائلة لم تعد بين الأسماء تُذكر بلا مسح نص المستخدم", () => {
    const data = customize({ ...base, relatives: [uncle("غازي كرم")] }, "آل شهاب وكرم وأصدقاؤهم")
    const [stale] = staleCustomTexts({ ...data, relatives: [] })
    expect(stale.message).toContain("لم يعد بين الأسماء: كرم")
    expect(stale.updated).toBeUndefined()
  })

  it("تبديل القالب إلى «عائلتا الأب والأم» ليس تغيّراً في الأقارب", () => {
    const data = customize({ ...base, relatives: [uncle("غازي كرم")] })
    expect(staleCustomTexts({ ...data, templateId: "tripoli-north" })).toEqual([])
  })

  it("نص ممسوح عمداً لا يُنبَّه إليه", () => {
    expect(staleCustomTexts({ ...customize(base, ""), relatives: [uncle("غازي كرم")] })).toEqual([])
  })

  it("يظهر في تنبيهات التصدير", () => {
    expect(exportIssues({ ...customize(base), relatives: [uncle("غازي كرم")] }, "ok").join()).toContain("كرم")
  })
})

describe("الجمل المخصّصة بعد تبديل جنس الفقيد", () => {
  const female = (data: ObituaryData): ObituaryData => ({ ...data, deceased: { ...data.deceased, gender: "female" } })

  it("نص لم يُعدَّل يتحوّل إلى صيغة الجنس الجديد، والمعدَّل يُنبَّه إليه فقط", () => {
    const untouched = withCustomTextBases({ ...base, customTexts: { closingDua: customTextDefault(base, "closingDua") } })
    expect(staleCustomTexts(female(untouched))[0].updated).toBe("للفقيدة الرحمة ولكم الأجر والثواب")
    const edited = withCustomTextBases({ ...base, customTexts: { closingDua: "رحم الله فقيدنا" } })
    expect(staleCustomTexts(female(edited))[0]).toMatchObject({ key: "closingDua", updated: undefined })
  })
})

describe("withCustomTextBases", () => {
  it("تعيد الكائن نفسه بلا تخصيص، وتحذف قاعدة نص أُلغي تخصيصه", () => {
    expect(withCustomTextBases(base)).toBe(base)
    const data = customize(base)
    expect(withCustomTextBases(data)).toBe(data)
    expect(withCustomTextBases({ ...data, customTexts: {} }).customTextBases).toEqual({})
  })
})
