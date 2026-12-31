// طبقة التركيب — تبني جمل الصفحة الكاملة من البيانات + محرك القواعد + محرك التاريخ.

import {
  DECEASED_WORDS, MARHOOM_STYLE_WORDS, PARENT_LABELS, relativeCategoryLabel, renderRelativeList, renderRelativeParts,
  type RelativeTextPart,
} from "./grammar"
import { surnameFromWords } from "./familyNames"
import { addDaysISO, formatClock, formatDays, formatDualDate, formatWeekdayName } from "./hijri"
import {
  BASMALA, CATEGORY_REQUIRES_DECEASED_GENDER, DEFAULT_PRINT_FOOTER_TEXT, MOURNING_OPENINGS, QURAN_VERSES, SINGLE_HIDDEN_RELATIVE_CATEGORIES,
} from "./defaults"
import type { CondolenceDetails, DeceasedInfo, FormatPrefs, FuneralInfo, ObituaryData, Person, RelativeCategoryKey, RelativeGroup } from "./types"

// تُستعمل فقط حين يُستدعى identityLine بلا format صريح (توافقاً مع استدعاءات
// قديمة/اختبارات لا تمرّره — راجع تعليق identityLine أسفل). مطابقة لافتراضيات
// createEmptyData() في editorStore.ts حرفياً.
const DEFAULT_FORMAT_PREFS: FormatPrefs = { numerals: "arabic-indic", months: "levantine", dateOrder: "hijri-first" }

/** يُلحق لام الجر بكلمة تبدأ بـ"ال" التعريف: "الفقيد" → "للفقيد" */
function attachLam(word: string): string {
  return word.startsWith("ال") ? "لل" + word.slice(2) : "ل" + word
}

/** المكان كما يُطبع بعد حرف الجر: "في مسجد الشهداء" المكتوبة كاملة في الحقل لا تصير "في في مسجد الشهداء". */
function placeAfter(preposition: "في" | "من", place: string | undefined): string {
  const name = place?.trim().replace(new RegExp(`^${preposition}\\s+`), "")
  return name ? `${preposition} ${name}` : ""
}

export function defaultMourningSentence(): string {
  return MOURNING_OPENINGS[0]
}

export function defaultMaghfoorLine(gender: DeceasedInfo["gender"]): string {
  return `${DECEASED_WORDS[gender].maghfoor} بإذن الله`
}

/**
 * جملة النعي + سطر الترحّم ("المغفور له بإذن الله") مدمجان في سطر واحد — كانا
 * فقرتين منفصلتين (mourningSentence + maghfoorLine)، دُمجا بطلب صريح لتخفيف عدد
 * أسطر الصفحة. قابل للتخصيص ككل عبر data.customTexts.mourningLine (لا مفتاحين
 * منفصلين كما كان). **لا علاقة لهذا بـmarhoomWord** ("المرحوم" فوق اسم الفقيد
 * مباشرة، بخط عريض) — ذاك يبقى سطراً مستقلاً تماماً، غير مشمول بهذا الدمج.
 */
export function defaultMourningLine(gender: DeceasedInfo["gender"]): string {
  return `${defaultMourningSentence()} ${defaultMaghfoorLine(gender)}`
}

export function mourningLine(data: ObituaryData): string {
  return data.customTexts?.mourningLine ?? defaultMourningLine(data.deceased.gender)
}

/**
 * عبارة الترحّم فوق اسم الفقيد مباشرة — "المرحوم/ة" افتراضياً، أو "الشهيد/ة"،
 * أو نص حر (marhoomCustomText) عند اختيار "custom". قابلة للتحكم من (بيانات الفقيد).
 * "none" تُعيد نصاً فارغاً، فلا يُرسم السطر أصلاً في ObituaryBlocks.tsx.
 */
export function marhoomWord(deceased: DeceasedInfo): string {
  if (deceased.marhoomStyle === "none") return ""
  if (deceased.marhoomStyle === "custom") {
    return deceased.marhoomCustomText?.trim() || MARHOOM_STYLE_WORDS.marhoom[deceased.gender]
  }
  return MARHOOM_STYLE_WORDS[deceased.marhoomStyle === "shaheed" ? "shaheed" : "marhoom"][deceased.gender]
}

export function deceasedNameLine(deceased: DeceasedInfo): string {
  return [deceased.honorific, deceased.name].filter(Boolean).join(" ")
}

/**
 * سطر الهوية: زوجة/أرملة المرحوم فلان، ثم "المتوفى/المتوفاة [في {مكان}] [بتاريخ
 * {تاريخ}]" في السطر نفسه حين يُفعِّل المستخدم showDeathInfo صراحةً (بنفس نمط showBirthInfo:
 * تاريخ الوفاة ومكانه مخفيّان من الطباعة افتراضياً، ويظهران معاً حين التفعيل —
 * لا مكان الوفاة وحده بلا تحكّم كما كان). format بارامتر اختياري (لتنسيق
 * التاريخ) يحمل افتراضاً معقولاً لتوافق استدعاءات لا تمرّره (اختبارات لا تلمس
 * هذا الفرع تحديداً). null إن لم ينطبق شيء.
 */
export function identityLine(deceased: DeceasedInfo, format: FormatPrefs = DEFAULT_FORMAT_PREFS): string | null {
  const { spouse, deathInfo } = identityParts(deceased, format)
  return [spouse, deathInfo].filter(Boolean).join("، ") || null
}

/** جزآ سطر الهوية منفصلين — كل منهما يُعدَّل من قسم مختلف في المحرر. */
export function identityParts(deceased: DeceasedInfo, format: FormatPrefs) {
  return { spouse: spouseLine(deceased), deathInfo: deathInfoLine(deceased, format) }
}

function spouseLine(deceased: DeceasedInfo): string | null {
  // !isSingle: خيار "عازبة" يُخفي حقول الزوج بلا مسح قيمتها، فاسم مكتوب قبل تفعيله يبقى مخزَّناً ولا يجوز طبعه.
  if (deceased.gender === "female" && deceased.spouseName && !deceased.isSingle) {
    const style = deceased.widowStyle ?? "زوجة"
    // "حرم المغفور له" تحمل معنى الوفاة داخل العبارة نفسها — لا نُضيف "المرحوم" بعدها.
    // ولا نُضيفها أيضاً إن كتبها المستخدم بالفعل داخل حقل لقب الزوج الحر.
    const honorificAlreadyMarksDeath = deceased.spouseHonorific?.includes("مرحوم") ?? false
    const styleAlreadyMarksDeath = style === "حرم المغفور له"
    // "أرملة" (أرملة الزوج) تعني بالتعريف أن الزوج متوفٍّ — نفرض هذا في الناتج المطبوع
    // نفسه بصرف النظر عن قيمة spouseIsDeceased المخزَّنة (خانة "الزوج متوفٍّ" أصلاً
    // مخفيّة عن المستخدم لهذا الأسلوب تحديداً في Step1Deceased.tsx، فلا يُفترض الاعتماد
    // على قيمة قد لا تُحدَّث أبداً إن بُدِّل الأسلوب إلى "أرملة" من حالة سابقة).
    const spouseIsDeceasedEffective = style === "أرملة" ? true : deceased.spouseIsDeceased
    const marker = spouseIsDeceasedEffective && !honorificAlreadyMarksDeath && !styleAlreadyMarksDeath ? "المرحوم" : ""
    return [style, marker, deceased.spouseHonorific, deceased.spouseName].filter(Boolean).join(" ")
  }
  return null
}

function deathInfoLine(deceased: DeceasedInfo, format: FormatPrefs): string | null {
  const place = placeAfter("في", deceased.deathPlaceNote)
  if (deceased.showDeathInfo && (place || deceased.deathDateISO)) {
    const word = deceased.gender === "male" ? "المتوفى" : "المتوفاة"
    const dateStr = deceased.deathDateISO
      ? formatDualDate(deceased.deathDateISO, {
          hijriOffsetDays: deceased.hijriOffsetDays,
          order: format.dateOrder,
          numerals: format.numerals,
          months: format.months,
        })
      : ""
    const parts = [
      word,
      place,
      dateStr && `بتاريخ ${dateStr}`,
    ]
    return parts.filter(Boolean).join(" ")
  }
  return null
}

export interface RenderedRelativeGroup {
  id: string
  /** معرّف الفئة في data.relatives — يختلف عن id في الوالدين فقط (سطران من فئة واحدة). */
  groupId: string
  label: string
  text: string
  parts: RelativeTextPart[]
}

function renderedMembers(members: Person[]): Pick<RenderedRelativeGroup, "text" | "parts"> {
  return { text: renderRelativeList(members), parts: renderRelativeParts(members) }
}

/**
 * فئات القرابة الفعليّة الواجب عرضها/طباعتها — تستبعد الفئات المخفية بخيار "عازب/ة"
 * والفئات التي لا تنطبق على جنس الفقيد (بطاقة "أرملته" الجاهزة افتراضياً لا معنى لها
 * لفقيدة أنثى)، بلا حذف بياناتها من data.relatives نفسها (التراجع عن الخيار يُعيدها
 * فوراً). يستهلكها كل من relativesBlocks هنا (الطباعة) وStep3Relatives.tsx/
 * MobileEditorView.tsx (عرض المحرر) — فلترة واحدة مصدرها هنا.
 */
export function visibleRelativeGroups(data: ObituaryData): RelativeGroup[] {
  const { gender, isSingle } = data.deceased
  return data.relatives.filter((g) => {
    if (isSingle && SINGLE_HIDDEN_RELATIVE_CATEGORIES.includes(g.categoryKey)) return false
    const requiredGender = CATEGORY_REQUIRES_DECEASED_GENDER[g.categoryKey]
    return !requiredGender || requiredGender === gender
  })
}

export function relativesBlocks(data: ObituaryData): RenderedRelativeGroup[] {
  const blocks: RenderedRelativeGroup[] = []
  for (const g of visibleRelativeGroups(data)) {
    // أعضاء بلا اسم (فئة أُضيفت للتو ولم تُملأ بعد — بما فيها الفئات الست الجاهزة
    // افتراضياً في كل نعوة جديدة) لا يُطبعون كسطر فارغ.
    const namedMembers = g.members.filter((m) => m.name.trim() !== "")
    if (namedMembers.length === 0) continue

    if (g.categoryKey === "parents") {
      // فئة موحّدة في المحرر، لكنها تُطبع كسطرين منفصلين (كما في كل النعوات الحقيقية):
      // "والده: ..." ثم "والدته: ..." — الأب والأم يُميَّزان بجنس العضو نفسه.
      const father = namedMembers.find((m) => m.gender === "male")
      const mother = namedMembers.find((m) => m.gender === "female")
      if (father) {
        blocks.push({
          id: `${g.id}-father`,
          groupId: g.id,
          label: PARENT_LABELS.father[data.deceased.gender],
          ...renderedMembers([father]),
        })
      }
      if (mother) {
        blocks.push({
          id: `${g.id}-mother`,
          groupId: g.id,
          label: PARENT_LABELS.mother[data.deceased.gender],
          ...renderedMembers([mother]),
        })
      }
      continue
    }

    blocks.push({
      id: g.id,
      groupId: g.id,
      label: relativeCategoryLabel(g.categoryKey, data.deceased.gender, namedMembers, g.customLabel),
      ...renderedMembers(namedMembers),
    })
  }
  return blocks
}

/** "يوم الجمعة"، وفارغ بعد "بعد صلاة الجمعة" في يوم جمعة: الصلاة نفسها تذكر اليوم، فلا يتكرّر. */
export function prayerDayText(prayerTimeNote: string | undefined, isoDate: string): string {
  const weekday = formatWeekdayName(isoDate)
  if (!weekday || (weekday === "الجمعة" && /صلاة\s+الجمعة\s*$/.test(prayerTimeNote ?? ""))) return ""
  return `يوم ${weekday}`
}

export function funeralSentence(data: ObituaryData): string {
  const words = DECEASED_WORDS[data.deceased.gender]
  // تاريخ الصلاة/الدفن قد يختلف عن تاريخ الوفاة (الدفن غالباً بعد يوم أو أكثر) —
  // إن لم يُحدَّد صراحةً، نفترضه نفس تاريخ الوفاة.
  const burialDate = data.funeral.burialDateISO || data.deceased.deathDateISO
  const dateStr = formatDualDate(burialDate, {
    hijriOffsetDays: data.deceased.hijriOffsetDays,
    order: data.format.dateOrder,
    numerals: data.format.numerals,
    months: data.format.months,
  })
  const parts = [
    words.sayusalla,
    "على",
    words.jasad,
    words.tahir,
    data.funeral.prayerTimeNote,
    prayerDayText(data.funeral.prayerTimeNote, burialDate),
    dateStr ? `الواقع في ${dateStr}` : "",
    placeAfter("في", data.funeral.prayerLocation),
  ]
  const sentence = parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim()

  // "ويوارى الثرى في {مكان الدفن}" يُلحَق مباشرة بفاصلة — سطر مكمّل لا فقرة منفصلة،
  // بطلب صريح: كان يظهر كسطر مستقل تحت جملة الصلاة فلا يبدو استمراراً لها بصرياً.
  return [sentence, burialLine(data)].filter(Boolean).join("، ")
}

/**
 * جملة الصلاة بلا اسم المسجد ("في {مكان}") ولا "ويوارى الثرى..." — مطابقة لـ
 * funeralSentence حرفياً باستثناء هذين الجزأين. مُستعملة فقط حين يفصلهما القالب
 * لسطرين مستقلّين (طرابلس وشمال لبنان، template.emphasizePrayerLocation) عبر
 * prayerLocationLine/burialLine أدناه. funeralSentence نفسها تبقى بلا تغيير —
 * تستهلكها اختبارات نصية حرفية (grammar.test.ts).
 */
export function funeralSentenceCore(data: ObituaryData): string {
  const words = DECEASED_WORDS[data.deceased.gender]
  const burialDate = data.funeral.burialDateISO || data.deceased.deathDateISO
  const dateStr = formatDualDate(burialDate, {
    hijriOffsetDays: data.deceased.hijriOffsetDays,
    order: data.format.dateOrder,
    numerals: data.format.numerals,
    months: data.format.months,
  })
  const parts = [
    words.sayusalla,
    "على",
    words.jasad,
    words.tahir,
    data.funeral.prayerTimeNote,
    prayerDayText(data.funeral.prayerTimeNote, burialDate),
    dateStr ? `الواقع في ${dateStr}` : "",
  ]
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim()
}

/** سطر اسم المسجد وحده — "في {مكان الصلاة}" */
export function prayerLocationLine(data: ObituaryData): string | null {
  return placeAfter("في", data.funeral.prayerLocation) || null
}

/** سطر مكان الدفن وحده — "ويوارى الثرى في {مكان الدفن}" */
export function burialLine(data: ObituaryData): string | null {
  const place = placeAfter("في", data.funeral.burialLocation)
  return place ? `ويوارى الثرى ${place}` : null
}

/** يوما التعزية: ما حدّده المستخدم، وإلا اليومان التاليان للوفاة. */
export function condolenceDates(data: ObituaryData, details: CondolenceDetails): { first: string; second: string } {
  // تاريخ الوفاة يبدأ بتاريخ اليوم وقد لا يعدّله المستخدم، فدفنٌ أقدم منه يعني أنه لم يُحدَّث.
  const base = [data.deceased.deathDateISO, data.funeral.burialDateISO].filter((d): d is string => Boolean(d)).sort()[0] ?? ""
  return {
    first: details.firstDateISO ?? addDaysISO(base, 1),
    second: details.secondDateISO ?? addDaysISO(base, 2),
  }
}

function condolenceTime(details: CondolenceDetails, format: FormatPrefs): string {
  if (!details.byHours) return details.timeNote ?? ""
  return [
    details.timeFrom && `من الساعة ${formatClock(details.timeFrom, format.numerals)}`,
    details.timeTo && `حتى الساعة ${formatClock(details.timeTo, format.numerals)}`,
  ].filter(Boolean).join(" ")
}

/** الأيام مقترحة تلقائياً، فلا تُطبع وحدها قبل أن يُدخل المستخدم مكاناً أو وقتاً أو نصاً. */
function condolenceText(data: ObituaryData, details: CondolenceDetails | undefined, note: string | undefined): string {
  const noteText = note?.trim() ?? ""
  if (!details) return noteText
  const place = [details.hallName, details.venue].map((p) => p?.trim()).filter(Boolean).join("، ")
  const time = condolenceTime(details, data.format)
  if (!place && !time && !noteText) return ""
  const { first, second } = condolenceDates(data, details)
  const schedule = [formatDays([first, second], data.format), time, placeAfter("في", place)].filter(Boolean).join(" ")
  return [schedule, noteText].filter(Boolean).join("، ")
}

/** أسطر التعزية بترتيب طباعتها — يستهلكها الكانفاس وملخّص الأرشيف معاً. */
export function condolenceLines(data: ObituaryData): string[] {
  const { funeral } = data
  const men = condolenceText(data, funeral.condolencesMenDetails, funeral.condolencesMen)
  const women = condolenceText(data, funeral.condolencesWomenDetails, funeral.condolencesWomen)
  const shared = men || women
  const placed = funeral.condolencesShared
    ? [shared && `للرجال والنساء: ${shared}`]
    : [men && `للرجال: ${men}`, women && `للنساء: ${women}`]
  return [funeral.condolencesGeneral, ...placed].filter((line): line is string => Boolean(line?.trim()))
}

export function defaultClosingDua(gender: DeceasedInfo["gender"]): string {
  const words = DECEASED_WORDS[gender]
  return `${attachLam(words.faqeed)} ${words.rahmah} ولكم ${words.ajruh} والثواب`
}

export function closingDua(data: ObituaryData): string {
  return data.customTexts?.closingDua ?? defaultClosingDua(data.deceased.gender)
}

/**
 * اسم العائلة في اسم كامل: آخر كلمة، أو آخر كلمتين للعائلات المركّبة (راجع
 * familyNames.ts). أسماء من كلمة واحدة
 * (غالباً أبناء/إخوة يُذكرون بالاسم الأول فقط، يُفترض مشاركتهم لقب الفقيد نفسه)
 * تُستبعد عمداً — لا يوجد فيها ما يُميَّز كلقب عائلة فعلي، فتحويلها إلى "عائلة"
 * كان يُلوِّث القائمة بأسماء أولى ليست عائلات إطلاقاً.
 *
 * أي محتوى بين قوسين (كنية توضيحية مثل "نازك محي الدين قباني (أبو نادر)") يُستبعد
 * أولاً قبل استخراج آخر كلمة — بطلب صريح: الكنية داخل القوسين ليست اسم عائلة أبداً
 * ولا يجوز احتسابها كذلك، حتى لو كانت آخر ما في النص فعلياً. هذا لا يمسّ الاسم
 * المطبوع فعلياً في قائمة الأقارب (renderPersonCore في grammar.ts) — الكنية تبقى
 * ظاهرة هناك كما كتبها المستخدم، الاستبعاد هنا فقط.
 */
export function lastNameOf(fullName: string): string {
  const withoutParens = fullName.replace(/\([^)]*\)/g, " ")
  return surnameFromWords(withoutParens.trim().split(/\s+/).filter(Boolean))
}

export const FAMILIES_LINE_PREFIX = "الراضون بقضاء الله وقدره: "

export type FamiliesScope = "all" | "parents-only"

/**
 * أقارب يحملون لقب أب الفقيد بالضرورة، فآخر كلمة في اسمهم الثنائي غالباً اسم أبيهم
 * لا عائلة أخرى ("عمر خالد"). أبناء الفقيدة مستثنون: يحملون لقب زوجها لا لقبها.
 */
function sharesDeceasedSurname(categoryKey: RelativeCategoryKey, gender: DeceasedInfo["gender"]): boolean {
  if (categoryKey === "brothers" || categoryKey === "sisters") return true
  return gender === "male" && (categoryKey === "sons" || categoryKey === "daughters")
}

/**
 * تُشتق تلقائياً: عائلة الفقيد أولاً، ثم عائلات كل الأقارب المُدخَلين في (٣. الأقارب)
 * **وزوج/ة كل قريب أيضاً** (الأصهار جزء تقليدي أصيل من هذه العبارة — تحقّقتُ هذا من
 * نص SAMPLE_OBITUARY_DATA المحفوظ يدوياً أصلاً، يتضمّن عائلات أزواج البنات صراحة)،
 * بلا تكرار لنفس اسم العائلة، مسبوقة بـ"آل" مرة واحدة ومفصولة بفاصلة.
 */
export function defaultFamiliesLine(data: ObituaryData): string {
  return familiesLineFrom(allSurnames(data))
}

function familiesLineFrom(surnames: string[]): string {
  return surnames.length > 0 ? `${FAMILIES_LINE_PREFIX}آل ${surnames.join("، ")}` : ""
}

/** ألقاب العائلات التي يذكرها السطر التلقائي، بنطاق القالب المختار. */
export function familySurnames(data: ObituaryData, scope: FamiliesScope): string[] {
  return scope === "parents-only" ? parentSurnames(data) : allSurnames(data)
}

function allSurnames(data: ObituaryData): string[] {
  const surnames: string[] = []
  const addSurname = (name: string | undefined) => {
    const surname = name ? lastNameOf(name) : ""
    if (surname && !surnames.includes(surname)) surnames.push(surname)
  }
  addSurname(data.deceased.name)
  for (const group of visibleRelativeGroups(data)) {
    for (const member of group.members) {
      if (!sharesDeceasedSurname(group.categoryKey, data.deceased.gender)) addSurname(member.name)
      addSurname(member.spouseName)
    }
  }
  return surnames
}

/**
 * سطر العائلات المختصر: عائلة الأب وعائلة الأم فقط، لا كل عائلات الأقارب والأصهار
 * — طرابلس وشمال لبنان حصراً (template.familiesLineScope === "parents-only").
 * عائلة الأب = لقب الفقيد نفسه (نسب أبوي)؛ عائلة الأم = لقب عضو "الوالدين" الأنثى
 * إن وُجدت فئة الوالدين أصلاً. تكرار نفس اللقب (شائع حين لم يُدخَل اسم الأم بلقب
 * مختلف) يُوحَّد لمرة واحدة.
 */
export function parentFamiliesLine(data: ObituaryData): string {
  return familiesLineFrom(parentSurnames(data))
}

function parentSurnames(data: ObituaryData): string[] {
  const fatherSurname = lastNameOf(data.deceased.name)
  const parentsGroup = data.relatives.find((g) => g.categoryKey === "parents")
  const mother = parentsGroup?.members.find((m) => m.gender === "female")
  const motherSurname = mother ? lastNameOf(mother.name) : ""
  return [...new Set([fatherSurname, motherSurname].filter(Boolean))]
}

/** إضافات آخر السطر بترتيبها: "وعموم أهالي {المنطقة}" ثم "وأنسبائهم" ثم الكلمة الحرة وبعدها نقطة. */
function withFamiliesEnding(names: string, funeral: FuneralInfo): string {
  let line = names
  const area = funeral.includeAreaResidents ? funeral.areaResidentsName?.trim() : ""
  if (area) line = line ? `${line}، وعموم أهالي ${area}` : `${FAMILIES_LINE_PREFIX}عموم أهالي ${area}`
  if (line && funeral.includeInlaws) line += " وأنسبائهم"
  const closing = funeral.familiesClosing?.trim().replace(/[.\s]+$/, "")
  if (line && closing) line += `${/^[،,]/.test(closing) ? "" : " "}${closing}.`
  return line
}

/** سطر العائلات — مُشتق تلقائياً من الأقارب افتراضياً، قابل للتخصيص الحرّ عبر
 * customTexts.familiesLine. scope="parents-only" يستعمل parentFamiliesLine بدل
 * defaultFamiliesLine (طرابلس وشمال لبنان حصراً، عبر template.familiesLineScope). */
export function familiesLine(data: ObituaryData, scope: FamiliesScope = "all"): string {
  const line = data.customTexts?.familiesLine ?? familiesLineFrom(familySurnames(data, scope))
  return withFamiliesEnding(line, data.funeral)
}

/** بداية جاهزة لحقل "من أين سيُشيَّع الجثمان" يكمل المستخدم بعدها. */
export function defaultProcessionFrom(gender: DeceasedInfo["gender"]): string {
  return `${gender === "male" ? "منزله" : "منزلها"} الكائن في محلة `
}

/** البداية الجاهزة وحدها بلا تكملة جملة ناقصة، فلا تُطبع. */
export function isUnfinishedProcession(text: string): boolean {
  return [defaultProcessionFrom("male"), defaultProcessionFrom("female")].some((d) => d.trim() === text.trim())
}

export function defaultCondolencesGeneral(gender: DeceasedInfo["gender"]): string {
  return `تُقبل التعازي قبل الدفن وبعده في منزل ${DECEASED_WORDS[gender].faqeed}`
}

/** النصوص الجاهزة المكتوبة فعلياً في الحقول تتبع الجنس الجديد، وما كتبه المستخدم بنفسه يبقى كما هو. */
export function funeralForGender(funeral: FuneralInfo, gender: DeceasedInfo["gender"]): Partial<FuneralInfo> {
  const other = gender === "male" ? "female" : "male"
  const patch: Partial<FuneralInfo> = {}
  const oldStart = defaultProcessionFrom(other)
  if (funeral.processionFrom?.startsWith(oldStart)) {
    patch.processionFrom = defaultProcessionFrom(gender) + funeral.processionFrom.slice(oldStart.length)
  }
  if (funeral.condolencesGeneral === defaultCondolencesGeneral(other)) {
    patch.condolencesGeneral = defaultCondolencesGeneral(gender)
  }
  return patch
}

export function processionLine(data: ObituaryData): string | null {
  const from = data.funeral.processionFrom
  return from?.trim() && !isUnfinishedProcession(from) ? `سيُشيَّع الجثمان ${placeAfter("من", from)}` : null
}

/** سطر معلومات الميلاد — يظهر فقط إن فعّله المستخدم صراحةً. */
export function birthInfoLine(data: ObituaryData): string | null {
  const { deceased } = data
  if (!deceased.showBirthInfo) return null
  if (!deceased.birthDateISO && !deceased.birthCountry) return null

  const dateStr = deceased.birthDateISO
    ? formatDualDate(deceased.birthDateISO, {
        hijriOffsetDays: 0,
        order: data.format.dateOrder,
        numerals: data.format.numerals,
        months: data.format.months,
      })
    : ""
  const parts = [
    "من مواليد",
    deceased.birthCountry,
    dateStr && `بتاريخ ${dateStr}`,
  ].filter(Boolean)
  return parts.length > 1 ? parts.join(" ") : null
}

export function defaultPrintFooterText(): string {
  return DEFAULT_PRINT_FOOTER_TEXT
}

/** نص فوتر المطبعة — يظهر فقط إن فعّله المستخدم صراحةً أو اقترحه القالب افتراضياً. */
export function printFooterText(data: ObituaryData, templateSuggestsFooter: boolean): string | null {
  const enabled = data.funeral.printFooterEnabled ?? templateSuggestsFooter
  if (!enabled) return null
  return data.customTexts?.printFooterText ?? defaultPrintFooterText()
}

/**
 * نص رسالة المشاركة (واتساب وغيره) — تُلحَق بصورة النعوة عبر Web Share API
 * (`lib/export/actions.ts`، exportShare). مبنية من نفس محرك القواعد المستعمل في
 * النعوة نفسها (لا نص مكرَّر يدوياً هنا): سطر افتتاحي باسم الفقيد الكامل، ثم فقرة
 * التشييع والصلاة والدفن الكاملة (processionLine + funeralSentence معاً — نفس
 * الجملتين المتلاصقتين بصرياً في الكانفاس، راجع ObituaryBlocks.tsx)، ثم توقيع الموقع.
 */
export function shareMessage(data: ObituaryData): string {
  const name = deceasedNameLine(data.deceased)
  const verb = data.deceased.gender === "female" ? "انتقلت" : "انتقل"
  const openingLine = name ? `${verb} إلى رحمته تعالى ${name}` : `${verb} إلى رحمته تعالى`
  const funeralParagraph = [processionLine(data), funeralSentence(data)].filter(Boolean).join(". ")
  return [openingLine, funeralParagraph, DEFAULT_PRINT_FOOTER_TEXT].filter(Boolean).join("\n\n")
}

/** دعاء بطاقة صورة الفقيد (lib/photoCard). */
export function photoCardDua(gender: DeceasedInfo["gender"]): string {
  return gender === "female"
    ? "اللهم اغفر لها وارحمها، وأسكنها فسيح جناتك، وألهم أهلها وذويها الصبر والسلوان"
    : "اللهم اغفر له وارحمه، وأسكنه فسيح جناتك، وألهم أهله وذويه الصبر والسلوان"
}

/** النص أعلى النعوة: الآية المختارة أو النص المخصّص بدلاً منها. */
function topVerseText(deceased: DeceasedInfo): string {
  if (deceased.quranVerseId === "custom") return deceased.customTopText?.trim() ?? ""
  return QURAN_VERSES.find((v) => v.id === deceased.quranVerseId)?.lines.join(" ") ?? ""
}

/**
 * النعوة كاملة نصاً عادياً بترتيب طباعتها — لزر «نسخ النص» (رسالة واتساب أو منشور).
 * كل سطر من الدوال نفسها التي يطبعها الكانفاس، فلا يختلف النص المنسوخ عن الصورة.
 */
export function obituaryText(data: ObituaryData, template: { familiesLineScope?: FamiliesScope; showPrintFooter: boolean }): string {
  const { deceased, funeral } = data
  const paragraphs: (string | null | undefined)[][] = [
    [deceased.hasBasmala ? BASMALA : "", topVerseText(deceased)],
    [funeral.institutionHeader],
    [
      mourningLine(data),
      [marhoomWord(deceased), deceasedNameLine(deceased)].filter(Boolean).join(" "),
      deceased.nickname,
      identityLine(deceased, data.format),
      birthInfoLine(data),
    ],
    relativesBlocks(data).map((block) => `${block.label}: ${block.text}`),
    [processionLine(data), funeralSentence(data)],
    condolenceLines(data),
    [funeral.extraNotes],
    [
      closingDua(data),
      deceased.hasInnaLillah ? "إنّا لله وإنّا إليه راجعون" : "",
      familiesLine(data, template.familiesLineScope),
    ],
    [printFooterText(data, template.showPrintFooter)],
  ]
  return paragraphs
    .map((lines) => lines.map((line) => line?.trim()).filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n")
}
