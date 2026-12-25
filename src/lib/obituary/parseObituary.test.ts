// كل الأسماء والأماكن هنا مختلقة.
import { describe, expect, it } from "vitest"
import { createEmptyData, withDefaultDates } from "@/store/editorStore"
import { applyParsedItems, linkLine, parseObituaryText } from "./parseObituary"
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

/** نص منسوخ من أداة ذكاء اصطناعي: "\" آخر السطر، وأسطر فارغة، وقوائم بشرطات. */
const MARKDOWN = `## نعوة
انتقلت إلى رحمة الله تعالى المرحومة **الحاجة سميرة وديع الكردي**\\
**والدها:** المرحوم الحاج وديع نايف الكردي.\\
**والدتها:** المرحومة ليلى سعيد الكردي

**أشقاؤها:**

- المرحوم المهندس نايف وديع الكردي، زوجته سناء عويني.
- هاني، زوجته سارية الخولي.

- سعد، زوجته رانيا قصار.

**شقيقاتها:** الحاجة بشرى والحاجة إيمان
**أعمامها:**\\
- المرحوم الحاج رفيق نايف الكردي.
- المرحوم عصمت نايف الكردي.

**أخوالها:**\\
المرحوم الحاج محمد توفيق الكردي، المرحوم الحاج ناظم سعيد الكردي
**خالاتها:** المرحومة الحاجة نعيمة سعيد الكردي،
الحاجة فهيمة سعيد الكردي.

**للتعازي:**\\
هاني: +1 (263) 555-0101\\
سعد: +1 (514) 555-0102
**الآسفون:**

آل الكردي، آل رحال

يرجى مراجعة الأسماء التي لم تكن واضحة تماماً في الخط.`

const lists = (data: ReturnType<typeof fill>) => relativesBlocks(data).map((g) => `${g.label}: ${g.text}`)

describe("parseObituaryText — نص منسّق بأسطر فارغة وقوائم", () => {
  it("يوزّع كل الأقارب ويُبقي أزواجهم معهم", () => {
    const data = fill(MARKDOWN)
    expect(data.deceased).toMatchObject({ gender: "female", honorific: "الحاجة", name: "سميرة وديع الكردي" })
    expect(lists(data)).toEqual([
      "والدها: المرحوم الحاج وديع نايف الكردي",
      "والدتها: المرحومة ليلى سعيد الكردي",
      "أشقاؤها: المرحوم المهندس نايف وديع الكردي زوجته سناء عويني وهاني زوجته سارية الخولي وسعد زوجته رانيا قصار",
      "شقيقاتها: الحاجة بشرى والحاجة إيمان",
      "أعمامها: المرحوم الحاج رفيق نايف الكردي والمرحوم عصمت نايف الكردي",
      "أخوالها: المرحوم الحاج محمد توفيق الكردي والمرحوم الحاج ناظم سعيد الكردي",
      "خالاتها: المرحومة الحاجة نعيمة سعيد الكردي والحاجة فهيمة سعيد الكردي",
    ])
    expect(familiesLine(data)).toBe("الآسفون: آل الكردي، آل رحال")
  })

  it("يجمع أرقام التعزية في سطر واحد ولا يعدّ الملاحظة اسماً", () => {
    expect(read(MARKDOWN).unused.map((l) => l.replace(/[\u2066\u2069]/g, ""))).toEqual([
      "للتعازي: هاني: +1 (263) 555-0101، سعد: +1 (514) 555-0102",
      "يرجى مراجعة الأسماء التي لم تكن واضحة تماما في الخط",
    ])
  })

  it("اسم «توفيق» لا يُقرأ فعل وفاة", () => {
    expect(values("المرحوم محمد توفيق النجار\nأولاده: توفيق وعمر")).toEqual({ gender: "ذكر", name: "محمد توفيق النجار", "relative-sons": "توفيق وعمر" })
  })

  it("الأسماء تحت أول اسم تتبع العنوان نفسه", () => {
    expect(values("المرحوم سامر خالد النجار\nأشقاؤه: عمر\nمحمود النجار\nالحاج خالد زوجته هدى\nيصلى على جثمانه في مسجد الرحمة")).toMatchObject({
      "relative-brothers": "عمر ومحمود النجار والحاج خالد زوجته هدى", prayer: "مسجد الرحمة",
    })
  })
})

describe("parseObituaryText — عناوين القرابة", () => {
  const name = "المرحوم سامر خالد النجار\n"
  it.each([
    ["والد الفقيد: خالد النجار", "relative-parents", "خالد النجار"],
    ["والداه: خالد النجار وفاطمة حمود", "relative-parents", "خالد النجار وفاطمة حمود"],
    ["أشقاء الفقيد: عمر وبلال", "relative-brothers", "عمر وبلال"],
    ["أبناء المرحوم: عمر وبلال", "relative-sons", "عمر وبلال"],
    ["أولاده وبناته: عمر وبلال وهدى", "relative-daughters", "هدى"],
    ["أبناء أعمام الفقيد: عمر وبلال", "relative-cousins_paternal", "عمر وبلال"],
    ["حماه: الحاج عمر قاسم", "relative-custom-حماه", "الحاج عمر قاسم"],
    ["١- أولاده: عمر، بلال", "relative-sons", "عمر وبلال"],
  ])("%s", (line, key, value) => {
    expect(values(name + line)).toMatchObject({ [key]: value })
  })

  it("فئتان مخصّصتان بتسميتين مختلفتين لا تختلطان", () => {
    expect(lists(fill(`${name}حماه: عمر قاسم\nجده: نايف النجار`))).toEqual(["حماه: عمر قاسم", "جده: نايف النجار"])
  })

  it("اسم الفقيد بعد قائمة تبدأ بـ«والد» لا يضيع", () => {
    expect(values("ننعى إليكم وفاة\nالحاج سامر خالد النجار\nأولاده: عمر\n\nعائلة النجار")).toMatchObject({ name: "الحاج سامر خالد النجار", "relative-sons": "عمر" })
  })
})

describe("بعد صلاة الجمعة", () => {
  it("بلا تاريخ تعني الجمعة المقبلة، ولا يتكرر اليوم في الجملة", () => {
    const data = fill("المرحوم سامر خالد النجار\nيصلى على جثمانه بعد صلاة الجمعة في مسجد الرحمة")
    expect(data.funeral.burialDateISO).toBe("2026-12-25")
    expect(funeralSentence(data)).toContain("بعد صلاة الجمعة الواقع في")
  })

  it("يوم آخر يبقى مذكوراً", () => {
    const data = fill("المرحوم سامر خالد النجار\nيصلى على جثمانه بعد صلاة العصر يوم الجمعة في مسجد الرحمة")
    expect(funeralSentence(data)).toContain("بعد صلاة العصر يوم الجمعة الواقع في")
  })
})

describe("linkLine — ربط سطر لم يُعرف", () => {
  const start = fill("المرحوم سامر خالد النجار\nأشقاؤه: عمر")
  const link = (line: string, target: Parameters<typeof linkLine>[1]) => applyParsedItems(start, [linkLine(line, target, "male")])

  it("يضيف الأسماء إلى فئة موجودة أو جديدة", () => {
    expect(lists(link("المرحوم محمود، زوجته هدى قاسم", "relative:brothers"))).toEqual(["أشقاؤه: عمر والمرحوم محمود زوجته هدى قاسم"])
    expect(lists(link("الأعزاء: وليد وبلال", "relative:sons"))).toEqual(["أولاده: وليد وبلال", "شقيقه: عمر"])
    expect(lists(link("خالد النجار", "father"))).toEqual(["والده: خالد النجار", "شقيقه: عمر"])
  })

  it("يملأ حقول الجنازة والملاحظات بلا محو ما فيها", () => {
    expect(link("المكان: مسجد النور", "prayer").funeral.prayerLocation).toBe("مسجد النور")
    const twice = applyParsedItems(start, ["للتواصل: 70123456", "لا تُقبل الأكاليل"].map((l) => linkLine(l, "notes", "male")))
    expect(twice.funeral.extraNotes).toBe("للتواصل: 70123456، لا تُقبل الأكاليل")
  })
})
