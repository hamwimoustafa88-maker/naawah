import { describe, expect, it } from "vitest"
import { SAMPLE_OBITUARY_DATA } from "@/lib/obituary/defaults"
import type { ObituaryData } from "@/lib/obituary/types"
import { obituariesToRestore, parseBackup, serializeBackup } from "./backup"

const named = (name: string): ObituaryData => ({ ...SAMPLE_OBITUARY_DATA, deceased: { ...SAMPLE_OBITUARY_DATA.deceased, name } })
const saved = (id: string, data: unknown) => ({ id, data: data as ObituaryData, lastUsedAt: 1000 })

describe("parseBackup", () => {
  it("يقرأ ما كتبه serializeBackup كما هو", () => {
    const items = [saved("a", named("سامي اختبار"))]
    expect(parseBackup(serializeBackup(items))).toEqual({ obituaries: JSON.parse(JSON.stringify(items)), skipped: 0 })
  })

  it("يرفض ملفاً آخر", () => {
    for (const text of ["مرحبا", "[]", "{}", '{"format":"naawah-backup"}']) expect(() => parseBackup(text)).toThrow()
  })

  it("يتخطى النعوات التالفة التي قد تُسقط المحرر", () => {
    const good = named("سامي اختبار")
    const broken = [
      null, {}, { ...good, relatives: [{ id: "x", categoryKey: "sons" }] }, { ...good, deceased: { ...good.deceased, gender: "x" } },
      { ...good, relatives: [{ id: "x", categoryKey: "غير معروفة", members: [{ id: "1", name: "خالد", gender: "male" }] }] },
      { ...good, funeral: { ...good.funeral, burialLocation: 5 } },
    ]
    const { obituaries, skipped } = parseBackup(serializeBackup([saved("a", good), ...broken.map((data, i) => saved(`b${i}`, data))]))
    expect(obituaries.map((item) => item.id)).toEqual(["a"])
    expect(skipped).toBe(broken.length)
  })

  it("يحذف صورة برابط خارجي ويُبقي النعوة", () => {
    const data = named("سامي اختبار")
    const { obituaries } = parseBackup(serializeBackup([saved("a", { ...data, deceased: { ...data.deceased, photoDataUrl: "https://example.com/x.png" } })]))
    expect(obituaries[0].data.deceased.photoDataUrl).toBeUndefined()
  })

  it("يحذف بطاقة صورة تالفة ويُبقي النعوة", () => {
    const data = named("سامي اختبار")
    const cards = [{ items: { name: { dx: "يمين" } } }, { photoDataUrl: "https://example.com/x.png" }, "نص"]
    const { obituaries } = parseBackup(serializeBackup(cards.map((photoCard, i) => saved(`c${i}`, { ...data, photoCard }))))
    expect(obituaries.map((item) => item.data.photoCard)).toEqual([undefined, undefined, undefined])
    const valid = { items: { name: { dx: 40, dy: -10 } } }
    expect(parseBackup(serializeBackup([saved("v", { ...data, photoCard: valid })])).obituaries[0].data.photoCard).toEqual(valid)
  })
})

describe("obituariesToRestore", () => {
  it("يترك المطابقة، ويضيف المختلفة بجانب الموجودة لا فوقها", () => {
    const existing = [saved("a", named("سامي اختبار")), saved("b", named("وليد اختبار"))]
    const restored = obituariesToRestore([saved("a", named("سامي اختبار")), saved("b", named("وليد المعدّل")), saved("c", named("خالد اختبار"))], existing)
    expect(restored.map((item) => item.data.deceased.name)).toEqual(["وليد المعدّل", "خالد اختبار"])
    expect(restored[0].id).not.toBe("b")
    expect(restored[1].id).toBe("c")
    expect(obituariesToRestore(restored, [...existing, ...restored])).toEqual([])
  })
})
