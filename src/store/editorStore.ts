"use client"

import { create } from "zustand"
import { FIXED_GENDER_BY_CATEGORY, SAMPLE_OBITUARY_DATA, createEmptyPerson, createEmptyRelativeGroup, insertRelativeGroup, todayISO, withAutoRelativesOrder } from "@/lib/obituary/defaults"
import { customTextDefault, withCustomTextBases } from "@/lib/obituary/customTexts"
import type { BulkNameEntry } from "@/lib/obituary/bulkNames"
import type { FitStatus } from "@/lib/obituary/exportChecks"
import { withCardTemplate } from "@/lib/photoCard/photoCard"
import type { CardTemplateId } from "@/lib/photoCard/templates"
import type { CustomTextKey, DeceasedInfo, FormatPrefs, FuneralInfo, NameStyleOverride, ObituaryData, Person, PhotoCard, PhotoCardItem, PhotoCardItemId, RelativeCategoryKey, RelativeGroup, RelativeNameStyle } from "@/lib/obituary/types"

interface EditorState {
  data: ObituaryData

  /** سجل التراجع — لقطات من data تُدار بالتجميع الزمني في useObituaryHistory. */
  past: ObituaryData[]
  future: ObituaryData[]
  undo: () => void
  redo: () => void

  /** ملاءمة المحتوى لصفحة A4 — حالة واجهة يحدّثها ObituaryCanvas. */
  fitStatus: FitStatus
  /** النص لم يُكبَّر فوق حجمه العادي: الصفحة ممتلئة، أو الملء التلقائي معطّل. */
  fitAtBaseSize: boolean
  setFit: (status: FitStatus, atBaseSize: boolean) => void

  /**
   * معرّف النعوة الحالية — هو نفسه معرّفها في التخزين المحلي (lib/drafts) وأساس منع
   * التكرار عند أرشفة التصدير في Google Drive (راجع src/lib/export/archive.ts
   * وsrc/app/api/archive/route.ts): تصدير نفس النعوة، ولو بعد إعادة فتحها لاحقاً،
   * يُحدِّث ملف Drive نفسه بدل تكراره. **خارج ObituaryData عمداً** — ليس بياناً للنعوة.
   * قيمته الابتدائية هنا ثابتة (بلا crypto.randomUUID()) لنفس سبب معرّفات فئات
   * القرابة الثابتة في createEmptyData() أسفل — تقييم الوحدة يحدث في بيئتين
   * (SSR + hydration)، فمعرّف عشوائي هنا يُنتج قيمتين مختلفتين ويكسر hydration.
   * القيمة الحقيقية تُحسم بعد التركيب في useObituaryAutosave (معرّف آخر نعوة محفوظة،
   * أو startNewObituary() إن لم توجد) ثم تتجدّد مع كل نعوة جديدة (reset/loadData/loadSample).
   */
  archiveKey: string
  /**
   * يتغيّر مع كل نعوة تُفتح أو تبدأ، فيُعاد تركيب المحرر بها. منفصل عن archiveKey لأن
   * ذاك يتغيّر أيضاً أثناء الكتابة (فصل نعوة باسم جديد)، وإعادة التركيب حينها تُفقد
   * الحقل تركيزه وتعيد الجوال إلى القائمة.
   */
  mountKey: string
  /** أول فتح للمحرر بلا نعوة محفوظة: معرّف جديد وتواريخ اليوم، بلا مسح ما كُتب قبل اكتمال التحميل. */
  startNewObituary: () => void

  /** انتهت محاولة استعادة آخر نعوة محفوظة — TemplateFromQuery ينتظرها كي لا تُلغي الاستعادة قالب الرابط. */
  draftsReady: boolean
  /** فشل آخر حفظ في المتصفح (امتلاء المساحة أو تخزين معطّل) — يظهر تنبيه في CreateHeader. */
  draftSaveFailed: boolean
  /** معرّفات النعوات المحفوظة في هذا المتصفح. */
  savedIds: string[]
  /** نعوة بقيت محفوظة وحدها لأن اسم الفقيد استُبدل باسم شخص آخر (راجع useObituaryAutosave). */
  keptPrevious: { id: string; name: string } | null
  /** اسم النعوة التي نُسخت منها الحالية للتو، لرسالة KeptObituaryNotice. */
  copiedFrom: string | null
  /** يفتح نعوة محفوظة في المحرر — راجع useObituaryAutosave وSavedObituaries.tsx. */
  openObituary: (id: string, data: ObituaryData) => void
  /** يفتح نسخة مستقلة من نعوة، والأصل يبقى محفوظاً كما هو (للأربعين أو الذكرى السنوية). */
  openCopy: (data: ObituaryData, sourceName: string) => void

  /**
   * معاينة خط عابرة (hover) — منفصلة عمداً عن data.bodyFontFamily/nameStyle.fontFamily
   * الفعليَّين: تُطبَّق فوراً على الكانفاس بأولوية أعلى منهما (راجع ObituaryBlocks.tsx)
   * أثناء تمرير المؤشر فوق اسم خط في FontPicker.tsx فقط، بلا أي تعديل على البيانات
   * الفعلية. تُمسَح (undefined) عند مغادرة المؤشر أو عند اختيار خط فعلياً بالنقر —
   * "لا يعني شيئاً" ما لم يُنقَر عليه صراحةً، كما طُلب حرفياً. ليست جزءاً من
   * ObituaryData عمداً — لا تُصدَّر ولا تُستورَد ولا تُحفَظ، مجرّد حالة واجهة عابرة.
   */
  previewBodyFontFamily?: string
  previewNameFontFamily?: string
  setPreviewBodyFontFamily: (fontFamily: string | undefined) => void
  setPreviewNameFontFamily: (fontFamily: string | undefined) => void

  updateDeceased: (patch: Partial<DeceasedInfo>) => void
  updateFuneral: (patch: Partial<FuneralInfo>) => void
  updateFormat: (patch: Partial<FormatPrefs>) => void
  updateCustomText: (key: CustomTextKey, value: string | undefined) => void
  /** يعتمد نصاً مخصّصاً مع البيانات الحالية: محدَّثاً بـvalue، أو كما هو بلا تغيير. فيختفي تنبيه قِدمه. */
  settleCustomText: (key: CustomTextKey, value?: string) => void
  updateNameStyle: (patch: Partial<NameStyleOverride>) => void
  updateRelativeNameStyle: (patch: Partial<RelativeNameStyle>) => void
  setBodyFontFamily: (fontFamily: string | undefined) => void
  setTemplate: (templateId: string) => void

  updatePhotoCard: (patch: Partial<PhotoCard>) => void
  updatePhotoCardItem: (id: PhotoCardItemId, patch: Partial<PhotoCardItem>) => void
  removePhotoCardItem: (id: PhotoCardItemId) => void
  setPhotoCardTemplate: (templateId: CardTemplateId) => void

  /** يُعيد id الفئة المُنشأة — يُستهلَك في mobile/MobileEditorView.tsx للتنقّل
   * التلقائي إلى شاشة الفئة الجديدة فور إضافتها (راجع AddRelativeCategoryField). */
  addRelativeGroup: (categoryKey: RelativeCategoryKey) => string
  removeRelativeGroup: (groupId: string) => void
  updateRelativeGroup: (groupId: string, patch: Partial<RelativeGroup>) => void
  /** ترتيب المستخدم بالسحب — يوقف الترتيب التلقائي لهذه النعوة. */
  reorderRelativeGroups: (groups: RelativeGroup[]) => void
  restoreAutoRelativesOrder: () => void

  addPerson: (groupId: string) => void
  /** يملأ الصفوف الفارغة أولاً، ثم يضيف الباقي — لصق عدة أسماء دفعة واحدة. */
  addPersons: (groupId: string, entries: BulkNameEntry[]) => void
  updatePerson: (groupId: string, personId: string, patch: Partial<Person>) => void
  removePerson: (groupId: string, personId: string) => void
  reorderPersons: (groupId: string, members: Person[]) => void

  /** تعديل عدة حقول دفعة واحدة، فيلغيها زر التراجع كخطوة واحدة (لصق نص كامل). */
  applyToData: (update: (data: ObituaryData) => ObituaryData) => void

  loadSample: () => void
  reset: () => void
  /** يستبدل بيانات النعوة بالكامل — مؤقت، يخدم استيراد JSON للاختبار عبر
   * lib/export/tempDataIO.ts وCreateHeader.tsx. احذفه معها لاحقاً. */
  loadData: (data: ObituaryData) => void
}

/**
 * الحالة الافتراضية: بلا أي قيم مسبقة تُطبع في النعوة (كل نص في المحرر هو placeholder
 * فقط). **ست فئات قرابة شائعة مُفعَّلة سلفاً بطلب صريح** (الوالدين، زوجته، ولده،
 * ابنته، شقيقه، شقيقته) — عكس قرار سابق كان يبقيها فارغة تماماً؛ كل فئة تبدأ بعضو
 * واحد فارغ (بلا اسم) فلا تُطبع كسطر في النعوة قبل تعبئتها فعلاً (راجع الفلترة على
 * الاسم الفارغ في relativesBlocks بـrender.ts). ترتيبها هنا ثابت دائماً في مقدّمة
 * `relatives[]`؛ أي فئة أخرى يضيفها المستخدم لاحقاً عبر "إضافة فئة قرابة" تُدرَج
 * في موضعها من الترتيب الأساسي (insertRelativeGroup في defaults.ts).
 * التاريخان فارغان هنا عمداً رغم أن الافتراضي هو اليوم — راجع withDefaultDates أدناه.
 */
export function createEmptyData(): ObituaryData {
  return {
    deceased: {
      gender: "male",
      name: "",
      deathDateISO: "",
      hijriOffsetDays: 0,
      country: "لبنان",
      hasBasmala: false,
      hasInnaLillah: false,
    },
    funeral: {
      prayerLocation: "",
      burialDateISO: "",
      // مفعّل افتراضياً بطلب صريح — بلا اعتماد على اقتراح القالب (template.showPrintFooter)
      // كما كان سابقاً (راجع printFooterText في render.ts: printFooterEnabled ?? templateSuggestsFooter).
      printFooterEnabled: true,
      condolencesShared: true,
      condolencesMenDetails: {},
      condolencesWomenDetails: {},
    },
    // id ثابت صريح (لا crypto.randomUUID() الافتراضي) لكل فئة من الست — إلزامي هنا
    // تحديداً لأن createEmptyData() تُستدعى عند تقييم الوحدة (module) في تعريف متجر
    // Zustand أسفل، والذي يُنفَّذ مرتين مستقلّتين (خادم SSR + عميل hydration)؛ معرّف
    // عشوائي هنا يُنتج قيمتين مختلفتين بين البيئتين ويُسبّب عطل hydration mismatch
    // حقيقياً واجهناه فعلاً. راجع تعليق createEmptyRelativeGroup في defaults.ts.
    relatives: [
      createEmptyRelativeGroup("parents", "default-parents"),
      createEmptyRelativeGroup("wives", "default-wives"),
      createEmptyRelativeGroup("sons", "default-sons"),
      createEmptyRelativeGroup("daughters", "default-daughters"),
      createEmptyRelativeGroup("brothers", "default-brothers"),
      createEmptyRelativeGroup("sisters", "default-sisters"),
    ],
    format: {
      numerals: "arabic-indic",
      months: "levantine",
      dateOrder: "hijri-first",
    },
    templateId: "modern-minimal",
  }
}

/**
 * يملأ تاريخي الوفاة والدفن الفارغين بتاريخ اليوم. منفصلة عن createEmptyData() لأن
 * تلك تُنفَّذ على الخادم أيضاً: صفحة /create مبنية مسبقاً، فيُثبَّت فيها تاريخ البناء
 * ويختلف عن تاريخ المتصفح (hydration mismatch). تُستدعى من جهة العميل فقط.
 */
export function withDefaultDates(data: ObituaryData, dateISO: string = todayISO()): ObituaryData {
  return {
    ...data,
    deceased: { ...data.deceased, deathDateISO: data.deceased.deathDateISO || dateISO },
    funeral: { ...data.funeral, burialDateISO: data.funeral.burialDateISO || dateISO },
  }
}

/** هوية نعوة فُتحت أو بدأت للتو. */
const identity = (id: string = crypto.randomUUID()) => ({ archiveKey: id, mountKey: id, keptPrevious: null, copiedFrom: null })

export const useEditorStore = create<EditorState>((set) => ({
  data: createEmptyData(),

  past: [],
  future: [],
  undo: () =>
    set((s) => {
      const previous = s.past.at(-1)
      return previous ? { data: previous, past: s.past.slice(0, -1), future: [...s.future, s.data] } : s
    }),
  redo: () =>
    set((s) => {
      const next = s.future.at(-1)
      return next ? { data: next, future: s.future.slice(0, -1), past: [...s.past, s.data] } : s
    }),

  fitStatus: "ok",
  fitAtBaseSize: false,
  setFit: (fitStatus, fitAtBaseSize) =>
    set((s) => (s.fitStatus === fitStatus && s.fitAtBaseSize === fitAtBaseSize ? s : { fitStatus, fitAtBaseSize })),

  archiveKey: "",
  mountKey: "",
  startNewObituary: () => set((s) => ({ data: withDefaultDates(s.data), ...identity() })),

  draftsReady: false,
  draftSaveFailed: false,
  savedIds: [],
  keptPrevious: null,
  copiedFrom: null,
  openObituary: (id, data) => set({ data: withCustomTextBases(withAutoRelativesOrder(data)), ...identity(id) }),
  openCopy: (data, sourceName) => set({ data: withCustomTextBases(withAutoRelativesOrder({ ...data, isCopy: true })), ...identity(), copiedFrom: sourceName }),

  previewBodyFontFamily: undefined,
  previewNameFontFamily: undefined,
  setPreviewBodyFontFamily: (fontFamily) => set({ previewBodyFontFamily: fontFamily }),
  setPreviewNameFontFamily: (fontFamily) => set({ previewNameFontFamily: fontFamily }),

  updateDeceased: (patch) =>
    set((s) => {
      const data = { ...s.data, deceased: { ...s.data.deceased, ...patch } }
      // اقتطاع البطاقة ضُبط على صورة النعوة السابقة.
      if ("photoDataUrl" in patch && data.photoCard?.photoCrop && !data.photoCard.photoDataUrl) {
        data.photoCard = { ...data.photoCard, photoCrop: undefined }
      }
      return { data }
    }),

  updateFuneral: (patch) =>
    set((s) => ({ data: { ...s.data, funeral: { ...s.data.funeral, ...patch } } })),

  updateFormat: (patch) =>
    set((s) => ({ data: { ...s.data, format: { ...s.data.format, ...patch } } })),

  updateCustomText: (key, value) =>
    set((s) => {
      const customTexts = { ...s.data.customTexts }
      if (value === undefined) delete customTexts[key]
      else customTexts[key] = value
      const customTextBases = { ...s.data.customTextBases }
      // تعديل الجملة باليد مراجعة لصيغتها، أما سطر العائلات فقد يُعدَّل بلا إضافة العائلة الناقصة.
      if (key !== "familiesLine") delete customTextBases[key]
      return { data: withCustomTextBases({ ...s.data, customTexts, customTextBases }) }
    }),

  settleCustomText: (key, value) =>
    set((s) => ({
      data: {
        ...s.data,
        customTexts: value === undefined ? s.data.customTexts : { ...s.data.customTexts, [key]: value },
        customTextBases: { ...s.data.customTextBases, [key]: customTextDefault(s.data, key) },
      },
    })),

  updateNameStyle: (patch) =>
    set((s) => ({ data: { ...s.data, nameStyle: { ...s.data.nameStyle, ...patch } } })),

  updateRelativeNameStyle: (patch) =>
    set((s) => ({ data: { ...s.data, relativeNameStyle: { ...s.data.relativeNameStyle, ...patch } } })),

  setBodyFontFamily: (fontFamily) => set((s) => ({ data: { ...s.data, bodyFontFamily: fontFamily } })),

  setTemplate: (templateId) => set((s) => ({ data: { ...s.data, templateId } })),

  updatePhotoCard: (patch) => set((s) => ({ data: { ...s.data, photoCard: { ...s.data.photoCard, ...patch } } })),
  updatePhotoCardItem: (id, patch) =>
    set((s) => {
      const items = s.data.photoCard?.items
      return { data: { ...s.data, photoCard: { ...s.data.photoCard, items: { ...items, [id]: { ...items?.[id], ...patch } } } } }
    }),
  setPhotoCardTemplate: (templateId) => set((s) => ({ data: { ...s.data, photoCard: withCardTemplate(s.data.photoCard, templateId) } })),
  removePhotoCardItem: (id) =>
    set((s) => {
      const items = { ...s.data.photoCard?.items }
      delete items[id]
      return { data: { ...s.data, photoCard: { ...s.data.photoCard, items: Object.keys(items).length > 0 ? items : undefined } } }
    }),

  addRelativeGroup: (categoryKey) => {
    // كل فئة تُضاف تبدأ بعضو واحد جاهز للتعديل مباشرة (لا زر "إضافة اسم" فارغ) —
    // createEmptyRelativeGroup تتكفّل بهذا (بعضوين جاهزين لـ"الوالدين" تحديداً).
    const group = createEmptyRelativeGroup(categoryKey)
    set((s) => ({ data: { ...s.data, relatives: insertRelativeGroup(s.data.relatives, group) } }))
    return group.id
  },

  removeRelativeGroup: (groupId) =>
    set((s) => ({ data: { ...s.data, relatives: s.data.relatives.filter((g) => g.id !== groupId) } })),

  updateRelativeGroup: (groupId, patch) =>
    set((s) => ({
      data: { ...s.data, relatives: s.data.relatives.map((g) => (g.id === groupId ? { ...g, ...patch } : g)) },
    })),

  reorderRelativeGroups: (groups) => set((s) => ({ data: { ...s.data, relatives: groups, relativesOrderManual: true } })),
  restoreAutoRelativesOrder: () => set((s) => ({ data: withAutoRelativesOrder({ ...s.data, relativesOrderManual: undefined }) })),

  addPerson: (groupId) =>
    set((s) => ({
      data: {
        ...s.data,
        relatives: s.data.relatives.map((g) => {
          if (g.id !== groupId) return g
          // الوالدان أب وأم فقط: يُضاف الناقص منهما.
          const gender = g.categoryKey === "parents"
            ? (g.members.some((m) => m.gender === "male") ? "female" : "male")
            : FIXED_GENDER_BY_CATEGORY[g.categoryKey] ?? "male"
          return { ...g, members: [...g.members, createEmptyPerson(gender)] }
        }),
      },
    })),

  addPersons: (groupId, entries) =>
    set((s) => ({
      data: {
        ...s.data,
        relatives: s.data.relatives.map((g) => {
          if (g.id !== groupId) return g
          const queue = [...entries]
          const members = g.members.map((m) => (m.name.trim() === "" && queue.length > 0 ? { ...m, ...queue.shift() } : m))
          const gender = FIXED_GENDER_BY_CATEGORY[g.categoryKey] ?? "male"
          return { ...g, members: [...members, ...queue.map((entry) => ({ ...createEmptyPerson(gender), ...entry }))] }
        }),
      },
    })),

  updatePerson: (groupId, personId, patch) =>
    set((s) => ({
      data: {
        ...s.data,
        relatives: s.data.relatives.map((g) =>
          g.id === groupId
            ? { ...g, members: g.members.map((m) => (m.id === personId ? { ...m, ...patch } : m)) }
            : g
        ),
      },
    })),

  removePerson: (groupId, personId) =>
    set((s) => ({
      data: {
        ...s.data,
        relatives: s.data.relatives.map((g) =>
          g.id === groupId ? { ...g, members: g.members.filter((m) => m.id !== personId) } : g
        ),
      },
    })),

  reorderPersons: (groupId, members) =>
    set((s) => ({
      data: { ...s.data, relatives: s.data.relatives.map((g) => (g.id === groupId ? { ...g, members } : g)) },
    })),

  applyToData: (update) => set((s) => ({ data: withCustomTextBases(update(s.data)) })),

  // نعوة جديدة = ملف أرشيف جديد في Drive — تجديد archiveKey مع كل استبدال كامل للبيانات.
  loadSample: () => set({ data: SAMPLE_OBITUARY_DATA, ...identity() }),
  reset: () => set({ data: withDefaultDates(createEmptyData()), ...identity() }),
  loadData: (data) => set({ data: withCustomTextBases(withAutoRelativesOrder(data)), ...identity() }),
}))
