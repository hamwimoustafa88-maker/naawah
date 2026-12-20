// كل الأسماء والأماكن هنا مختلقة.
import { describe, expect, it } from "vitest"
import { createEmptyData, withDefaultDates } from "@/store/editorStore"
import { applyParsedItems, parseObituaryText } from "./parseObituary"
import { missingEssentials, sectionStatus, suggestedAdditions } from "./progress"
import { condolenceLines, familiesLine, funeralSentence, identityLine, relativesBlocks } from "./render"

const TODAY = "2026-12-20"
const read = (text: string) => parseObituaryText(text, TODAY)
const values = (text: string) => Object.fromEntries(read(text).items.map((i) => [i.key, i.value]))
const fill = (text: string, data = withDefaultDates(createEmptyData(), TODAY)) => applyParsedItems(data, read(text).items)

const WHATSAPP = `[20/12/26, 10:15] خالد: *إنّا لله وإنّا إليه راجعون*
بمزيد من الرضا والتسليم بقضاء الله وقدره ننعى إليكم وفاة فقيدنا الغالي
*المرحوم الحاج سامر خالد النجار* (أبو خالد) 🌹
والده: المرحوم خالد النجار
والدته: المرحومة الحاجة فاطمة حمود
زوجته: هدى علي درويش
أولاده: المهندس خالد زوجته رنا قاسم، وليد ووسام
بناته: د. سعاد زوجة الحاج فادي منصور وليلى
سيصلى على جثمانه الطاهر بعد صلاة العصر يوم الاثنين ٢١/١٢/٢٠٢٦ في مسجد الرحمة ويوارى الثرى في جبانة الباشورة.
للرجال: يومي الثلاثاء 22 والأربعاء 23 كانون الأول 2026 في قاعة مسجد الرحمة بين صلاتي العصر والمغرب
للاستفسار: 70123456`

describe("parseObituaryText — رسالة واتساب", () => {
  it("توزّع الاسم والصلاة والدفن والتعزية على حقولها", () => {
    const data = fill(WHATSAPP)
    expect(data.deceased).toMatchObject({ gender: "male", honorific: "الحاج", hasInnaLillah: true })
    expect(data.deceased.name).toBe("سامر خالد النجار (أبو خالد)")
    expect(data.funeral).toMatchObject({ prayerLocation: "مسجد الرحمة", burialDateISO: "2026-12-21", burialLocation: "جبانة الباشورة" })
    expect(funeralSentence(data)).toContain("بعد صلاة العصر")
    expect(condolenceLines(data)).toEqual([
      "للرجال: يومي الثلاثاء ٢٢ والأربعاء ٢٣ كانون الأول ٢٠٢٦م بين صلاتي العصر والمغرب في قاعة مسجد الرحمة",
    ])
  })

  it("تقرأ الأقارب مع المتوفين والألقاب والأزواج", () => {
    expect(relativesBlocks(fill(WHATSAPP)).map((g) => `${g.label}: ${g.text}`)).toEqual([
      "والده: المرحوم خالد النجار",
      "والدته: المرحومة الحاجة فاطمة حمود",
      "أرملته: هدى علي درويش",
      "أولاده: المهندس خالد زوجته رنا قاسم ووليد ووسام",
      "بناته: الدكتورة سعاد زوجة الحاج فادي منصور وليلى",
    ])
  })

  it("تعرض ما لم تعرف مكانه بدل إسقاطه", () => {
    expect(read(WHATSAPP).unused).toEqual(["للاستفسار: 70123456"])
  })
})

describe("parseObituaryText — صيغ أخرى", () => {
  it("فقيدة بصيغة «أرملة» و«والدة كل من»", () => {
    const data = fill(`انتقلت إلى رحمة الله تعالى
الحاجة نجاح محمد عيتاني
أرملة المرحوم الحاج يحيى زكريا شهاب
والدة كل من: الحاج محمد، أحمد وهدى زوجة سليم طبارة
يصلى على جثمانها غداً الاثنين في جامع الفاروق`)
    expect(data.deceased).toMatchObject({ gender: "female", name: "نجاح محمد عيتاني" })
    expect(identityLine(data.deceased, data.format)).toContain("أرملة المرحوم الحاج يحيى زكريا شهاب")
    expect(data.funeral).toMatchObject({ burialDateISO: "2026-12-21", prayerLocation: "جامع الفاروق" })
    expect(relativesBlocks(data).map((g) => `${g.label}: ${g.text}`)).toEqual([
      "أولادها: الحاج محمد وأحمد", "ابنتها: هدى زوجة سليم طبارة",
    ])
  })

  it("فقرة واحدة بلا أسطر، مع «اليوم» و«غد»", () => {
    expect(values("توفي اليوم الأستاذ علي حسن بيضون والد كل من محمد وحسين وزينب. الصلاة على جثمانه في مسجد الهدى يوم غد. الدفن: مقبرة الروضة.")).toMatchObject({
      name: "الأستاذ علي حسن بيضون", deathDate: "الأحد ٢٠ كانون الأول ٢٠٢٦م", burialDate: "الاثنين ٢١ كانون الأول ٢٠٢٦م",
      prayer: "مسجد الهدى", burial: "مقبرة الروضة", "relative-sons": "محمد وحسين", "relative-daughters": "زينب",
    })
  })

  it("أسماء تحت العنوان سطراً سطراً", () => {
    expect(values("الشاب كريم محمود سلام في ذمة الله\nأولاد أعمامه:\nسمير\nنبيل وهشام")).toMatchObject({
      name: "الشاب كريم محمود سلام", "relative-cousins_paternal": "سمير ونبيل وهشام",
    })
  })

  it("نص لا علاقة له بنعوة، أو فارغ، لا يعطي شيئاً", () => {
    expect(read("مرحبا كيف الحال؟ نلتقي غداً في المقهى").items).toEqual([])
    expect(read("  \n ").items).toEqual([])
  })
})

describe("applyParsedItems — فوق نعوة فيها بيانات", () => {
  it("تضيف الأقارب بلا تكرار عند لصق النص مرتين، ولا تمسّ بقية الحقول", () => {
    const start = withDefaultDates(createEmptyData(), TODAY)
    const once = fill(WHATSAPP, { ...start, funeral: { ...start.funeral, extraNotes: "ملاحظة" } })
    const twice = fill(WHATSAPP, once)
    expect(relativesBlocks(twice).map((g) => g.text)).toEqual(relativesBlocks(once).map((g) => g.text))
    expect(twice.funeral.extraNotes).toBe("ملاحظة")
    expect(twice.templateId).toBe(start.templateId)
    expect(familiesLine(twice)).toBe(familiesLine(once))
  })
})

describe("progress — ما ينقص النعوة", () => {
  const empty = withDefaultDates(createEmptyData(), TODAY)

  it("نعوة جديدة ينقصها الاسم ومكان الصلاة", () => {
    expect(missingEssentials(empty).map((i) => i.label)).toEqual(["اسم الفقيد", "مكان الصلاة"])
    expect(suggestedAdditions(empty).map((i) => i.label)).toEqual(["الأقارب", "مكان الدفن", "التعزية"])
    expect(sectionStatus(empty, "static:identity")).toBe("missing")
    expect(sectionStatus(empty, "static:photo")).toBeUndefined()
    expect(sectionStatus(empty, `relative:${empty.relatives[0].id}`)).toBeUndefined()
  })

  it("بعد التعبئة لا ينقص شيء والأقسام مكتملة", () => {
    const data = fill(WHATSAPP)
    const sons = data.relatives.find((g) => g.categoryKey === "sons")!
    expect(missingEssentials(data)).toEqual([])
    expect(suggestedAdditions(data)).toEqual([])
    for (const navId of ["static:identity", "static:prayer-burial", "static:condolences", `relative:${sons.id}`]) {
      expect(sectionStatus(data, navId), navId).toBe("done")
    }
  })
})
