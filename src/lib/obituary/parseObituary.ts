// يوزّع نص نعوة ملصوقاً (من واتساب أو نعوة قديمة) على حقول المحرر، محلياً في المتصفح
// وبقواعد ثابتة. النتيجة اقتراحات يراجعها المستخدم، وما لم يُعرف مكانه يعود في unused.

import {
  CONDOLENCE_TIME_OPTIONS, createEmptyPerson, createEmptyRelativeGroup, FIXED_GENDER_BY_CATEGORY, HONORIFIC_OPTIONS,
  honorificForGender, insertRelativeGroup, todayISO,
} from "./defaults"
import { allRelativeLabels, PARENT_LABELS, relativeCategoryLabel, renderRelativeList } from "./grammar"
import { addDaysISO, EGYPTIAN_MONTHS, formatDualDate, formatWeekdayName, LEVANTINE_MONTHS, parseISODateUTC } from "./hijri"
import { condolenceLines, FAMILIES_LINE_PREFIX, funeralForGender } from "./render"
import type { CondolenceDetails, DeceasedInfo, FuneralInfo, Gender, ObituaryData, Person, RelativeCategoryKey } from "./types"

export interface ParsedItem {
  key: string
  label: string
  /** ما سيُكتب في الحقل، للمراجعة قبل التطبيق. */
  value: string
  apply: (data: ObituaryData) => ObituaryData
}

export interface ParsedObituary {
  items: ParsedItem[]
  /** أسطر لم يُعرف مكانها. */
  unused: string[]
}

// ---------- تنظيف النص وتوحيد الكتابة ----------

// لا يُسبق الاختصار برقم: "٢٠٢٦ م. يصلى" سنة ميلادية لا مهندس.
const abbreviation = (letters: string) => new RegExp(`(?<=^|[\\s،,(])(?<!\\p{N}\\s*)(و?)${letters}\\s*[./]\\s*(?=\\p{L})`, "gmu")
const ABBREVIATIONS: [RegExp, string][] = [
  [abbreviation("أ\\s*\\.\\s*د"), "$1الأستاذ الدكتور "],
  [abbreviation("د"), "$1الدكتور "],
  [abbreviation("م"), "$1المهندس "],
  [abbreviation("أ"), "$1الأستاذ "],
]

function clean(text: string): string {
  let result = text
    .normalize("NFKC")
    // محارف الاتجاه والتطويل والتشكيل.
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\u0640\u064b-\u065f\u0670]/g, "")
    .replace(/\r\n?/g, "\n")
    // ترويسة رسالة واتساب المنسوخة: [12/3/26, 10:15] فلان:
    .replace(/^\s*\[[^\]\n]*\d:\d\d[^\]\n]*\][^:\n]*:/gm, "")
    .replace(/[*_~"«»✦✧❖۞۩\ufe0f]|\p{Extended_Pictographic}|\p{Emoji_Modifier}/gu, " ")
  for (const [pattern, replacement] of ABBREVIATIONS) result = result.replace(pattern, replacement)
  return result
    // "المرحوم / محمود"
    .replace(/(\p{L})\s*\/\s*(?=\p{L})/gu, "$1 ")
    .replace(/[^\S\n]+/g, " ")
    .replace(/^ +| +$/gm, "")
}

const FOLD: Record<string, string> = { أ: "ا", إ: "ا", آ: "ا", ٱ: "ا", ى: "ي", ئ: "ي", ؤ: "و", ة: "ه" }

/** يوحّد اختلافات الإملاء والأرقام مع الحفاظ على الطول نفسه، فموضع المطابقة فيه هو موضعها في الأصل. */
function fold(text: string): string {
  return text.replace(/[أإآٱىئؤة٠-٩۰-۹]/g, (ch) => {
    if (FOLD[ch]) return FOLD[ch]
    const code = ch.charCodeAt(0)
    return String(code - (code >= 0x6f0 ? 0x6f0 : 0x660))
  })
}

/** نمط يُكتب بالعربية المعتادة ويُطابَق على النص الموحّد. */
const rx = (source: string, flags = "u") => new RegExp(fold(source), flags)
// ‏\b لا تعمل مع الحروف العربية.
const START = "(?<=^|[\\s،,:()])"
const END = "(?=$|[\\s،,.:؛()])"

const trimPunctuation = (text: string) => text.replace(/^[\s،,.:؛\-–—]+|[\s،,.:؛\-–—]+$/g, "")

// ---------- التواريخ ----------

const MONTHS = new Map<string, number>()
for (const names of [LEVANTINE_MONTHS, EGYPTIAN_MONTHS]) names.forEach((name, i) => MONTHS.set(fold(name), i + 1))
for (const [name, month] of [
  ["كانون ثاني", 1], ["كانون أول", 12], ["تشرين أول", 10], ["تشرين ثاني", 11], ["إبريل", 4], ["يونيه", 6], ["يوليه", 7],
] as const) MONTHS.set(fold(name), month)
const MONTH_PATTERN = [...MONTHS.keys()].sort((a, b) => b.length - a.length).join("|")

const WEEKDAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"].map(fold)
const WEEKDAY_RE = rx(`(?<!صلاة\\s)(${WEEKDAYS.join("|")})${END}`)

const NAMED_DATE = new RegExp(
  `(?<!\\d)(\\d{1,2})\\s+(?:من\\s+)?(?:شهر\\s+)?(${MONTH_PATTERN})(?:\\s+(?:${MONTH_PATTERN}))?(?:\\s+(?:عام\\s+|سنه\\s+)?(\\d{4}))?(?!\\d)`
)
const NUMERIC_DATE =
  /(?<![\d/.-])(?:(\d{4})[-/](\d{1,2})[-/](\d{1,2})|(\d{1,2})\s?[-/.]\s?(\d{1,2})\s?[-/.]\s?(\d{4}|\d{2})|(\d{1,2})\/(\d{1,2}))(?![\d/])/g

function validISO(year: number, month: number, day: number): string | undefined {
  // السنوات الهجرية (١٤٤٧) تُستبعد، والهجري يُشتق تلقائياً من الميلادي.
  if (year < 1880 || year > 2100) return undefined
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  const date = parseISODateUTC(iso)
  return date.getUTCMonth() + 1 === month && date.getUTCDate() === day ? iso : undefined
}

/** تاريخ بلا سنة: السنة التي تجعله الأقرب لليوم. */
function nearestYear(month: number, day: number, today: string): string | undefined {
  const year = Number(today.slice(0, 4))
  const distance = (iso: string) => Math.abs(parseISODateUTC(iso).getTime() - parseISODateUTC(today).getTime())
  return [year - 1, year, year + 1].flatMap((y) => validISO(y, month, day) ?? []).sort((a, b) => distance(a) - distance(b))[0]
}

/** today غائب = لا يُقبل تاريخ بلا سنة (تاريخ الميلاد). */
function findDate(folded: string, today?: string): string | undefined {
  const resolve = (year: string | undefined, month: number, day: string) => {
    if (!year) return today && nearestYear(month, Number(day), today)
    return validISO(Number(year) + (year.length === 2 ? 2000 : 0), month, Number(day))
  }
  const named = NAMED_DATE.exec(folded)
  if (named) return resolve(named[3], MONTHS.get(named[2])!, named[1])
  for (const [, isoYear, isoMonth, isoDay, day, month, year, shortDay, shortMonth] of folded.matchAll(NUMERIC_DATE)) {
    const iso = resolve(isoYear ?? year, Number(isoMonth ?? month ?? shortMonth), isoDay ?? day ?? shortDay)
    if (iso) return iso
  }
  return undefined
}

/** يوم بالاسم أو "غداً" بلا تاريخ: أقرب يوم مقبل للجنازة والتعزية، وأقرب يوم مضى للوفاة. */
function relativeDay(folded: string, today: string, direction: 1 | -1): string | undefined {
  const weekday = WEEKDAY_RE.exec(folded)
  if (weekday) {
    const difference = WEEKDAYS.indexOf(weekday[1]) - parseISODateUTC(today).getUTCDay()
    return addDaysISO(today, direction * ((((direction * difference) % 7) + 7) % 7))
  }
  if (rx(`${START}(?:أمس|البارحة)${END}`).test(folded)) return direction === -1 ? addDaysISO(today, -1) : undefined
  if (direction === 1 && rx(`${START}بعد\\s+غد`).test(folded)) return addDaysISO(today, 2)
  if (direction === 1 && rx(`${START}(?:غدا|غد)${END}`).test(folded)) return addDaysISO(today, 1)
  return rx(`${START}اليوم${END}`).test(folded) ? today : undefined
}

// ---------- الأسماء ----------

const HONORIFICS = [
  ...new Set([...HONORIFIC_OPTIONS.flatMap((h) => [h.male, h.female]), "السيد", "السيدة", "الشاب", "الشابة", "الآنسة", "الطفل", "الطفلة"]),
].sort((a, b) => b.length - a.length)
const HONORIFIC_RE = rx(`^(${HONORIFICS.join("|")})\\s+(?=\\S)`)

/** يفصل الألقاب المتتالية عن أول الاسم: "الحاج المهندس محمود" ← لقب "الحاج المهندس". */
function splitHonorific(text: string): { honorific?: string; name: string } {
  let name = text.trim()
  const found: string[] = []
  for (let match = HONORIFIC_RE.exec(fold(name)); match; match = HONORIFIC_RE.exec(fold(name))) {
    const title = match[1]
    found.push(HONORIFICS.find((h) => fold(h) === title)!)
    name = name.slice(match[0].length)
  }
  return { honorific: found.join(" ") || undefined, name }
}

// أسماء تبدأ بالواو أصلاً، فالواو فيها ليست حرف عطف.
const WAW_NAMES = new Set(
  ("وليد وسام وسيم وائل وفاء وداد وفيق وفيقة وفية وجيه وجيهة وحيد وحيدة ولاء وصال وصفي وصفية وديع وديعة ولي وهيب وهيبة وهبة وهبه " +
    "وهبي وهاب وضاح وجدان وجدي ورد وردة ورود وعد وسن وليم والي وزان ونوس وزني واكيم وئام واصف واثق وهج").split(" ").map(fold)
)
const SPOUSE_WORD = rx("^(?:زوجته|زوجها|زوجة|حرمه|عقيلته)$")

/** يفصل الأسماء بالفواصل والأسطر وبواو العطف، الملتصقة ("خالد ووليد") أو المنفصلة. */
function splitNames(text: string): string[] {
  return text.split(/[\n،,؛;]+|\s+و\s+|\s+[-–]\s+/).flatMap((part) => {
    const names: string[] = []
    let current: string[] = []
    for (const word of part.trim().split(/\s+/).filter(Boolean)) {
      const joined = word.length > 2 && word.startsWith("و") && !WAW_NAMES.has(fold(word))
      const bare = joined ? word.slice(1) : word
      // "خالد وزوجته سميرة": الزوجة تتبع خالد ولا تبدأ اسماً جديداً.
      if (joined && current.length > 0 && !SPOUSE_WORD.test(fold(bare))) {
        names.push(current.join(" "))
        current = []
      }
      current.push(bare)
    }
    if (current.length > 0) names.push(current.join(" "))
    return names
  })
}

const NOT_A_NAME = rx(`^(?:عموم|جميع|كافة|سائر|باقي|آل|أقارب|أنسباء|أهالي|كل)${END}`)
const LIST_MARKER = /^(?:\d+\s*[-.)]\s*|[-•]\s*)/
const DECEASED_PREFIX = rx(`^(?:المرحومة|المرحوم|المغفور\\s+لها|المغفور\\s+له)\\s+(?:بإذن\\s+الله\\s+)?`)
const PLURAL_DECEASED_PREFIX = rx(`^(?:المرحومين|المرحومون|المرحومان|المرحومتين|المرحومتان|المرحومات)\\s*:?\\s*`)
const DECEASED_SUFFIX = rx(`\\s*\\(?\\s*رحم(?:ه|ها)\\s+الله\\s*\\)?\\s*$`)
const SPOUSE = rx(`^(.+?)\\s*\\(?\\s*(زوجته|زوجها|زوجة|أرملة|حرمه|حرم|عقيلته|عقيلة)\\s+(.+?)\\s*\\)?$`)
const PERSON_NAME = /^[\p{L}\s()'.-]+$/u

interface ParsedName {
  honorific?: string
  name: string
  isDeceased: boolean
}

/** "المرحوم الحاج محمد شهاب" أو "الحاج المرحوم محمد" أو "محمد رحمه الله". */
function parseName(text: string): ParsedName {
  let name = text.trim()
  let isDeceased = false
  let honorific: string | undefined
  const suffix = DECEASED_SUFFIX.exec(fold(name))
  if (suffix) {
    name = name.slice(0, suffix.index)
    isDeceased = true
  }
  for (let pass = 0; pass < 2; pass++) {
    const prefix = DECEASED_PREFIX.exec(fold(name))
    if (prefix) {
      name = name.slice(prefix[0].length)
      isDeceased = true
    }
    const split = splitHonorific(name)
    name = split.name
    honorific = [honorific, split.honorific].filter(Boolean).join(" ") || undefined
  }
  return { honorific, name, isDeceased }
}

// الجنس لا يُستنتج بيقين من الاسم وحده، والمستخدم يراجع النتيجة.
const MALE_TAA_NAMES = new Set("حمزة أسامة طلحة عبيدة معاوية حذيفة قتادة عكرمة سلامة عطية خليفة جمعة عبدة".split(" ").map(fold))
const FEMALE_NAMES = new Set(
  ("هدى سعاد زينب مريم هند ليلى سلمى منى ندى رجاء نجاح نهاد يسر خانم رلى رولا هنا هناء ناريمان سوسن سحر سهام إلهام ابتسام أحلام أسماء " +
    "إيمان آلاء إسراء دعاء وفاء ولاء وداد وصال شيماء زهراء حنان جنان حنين رنا رانيا ريما ريم رشا رباب سمر سهى سناء ضحى عبير علا غادة غنى " +
    "فرح كوثر لمى لينا لين مها ميسون مي نوال نور نورا هالة هيام يسرا يارا دانا دينا دلال جمانة أمل أماني بتول بلقيس ختام صباح عفاف انتصار سارة")
    .split(" ").map(fold)
)

function honorificGender(honorific: string | undefined): Gender | undefined {
  const words = ` ${honorific ?? ""} `
  const matches = (gender: Gender) =>
    HONORIFIC_OPTIONS.some((h) => h.male !== h.female && words.includes(` ${h[gender]} `)) ||
    words.includes(gender === "male" ? " الشاب " : " الشابة ") || words.includes(gender === "male" ? " السيد " : " السيدة ")
  return matches("female") ? "female" : matches("male") ? "male" : undefined
}

function nameGender(name: string): Gender | undefined {
  const first = fold(name.split(" ")[0])
  if (FEMALE_NAMES.has(first)) return "female"
  return name.split(" ")[0].endsWith("ة") && !MALE_TAA_NAMES.has(first) ? "female" : undefined
}

/** category غائبة = الجنس مستنتج من الاسم ("والد كل من خالد وهدى"). */
function parsePeople(text: string, category?: RelativeCategoryKey): Person[] {
  const people: Person[] = []
  let groupDeceased = false
  for (const raw of splitNames(text.replace(rx(`^(?:كل\\s+من|كلا\\s+من|السادة|السيدات|هم|هن)${END}\\s*:?\\s*`), ""))) {
    let entry = trimPunctuation(raw.replace(LIST_MARKER, ""))
    const plural = PLURAL_DECEASED_PREFIX.exec(fold(entry))
    if (plural) {
      // "المرحومين خالد وعمر": الصيغة التقليدية تشمل كل من يليها حتى آخر السطر.
      groupDeceased = true
      entry = entry.slice(plural[0].length)
    }
    const folded = fold(entry)
    if (!entry || NOT_A_NAME.test(folded) || entry.split(" ").length > 12 || !PERSON_NAME.test(entry)) continue

    const spouseMatch = SPOUSE.exec(folded)
    const own = parseName(spouseMatch ? entry.slice(0, spouseMatch[1].length) : entry)
    if (!own.name) continue
    const isWifeOf = spouseMatch !== null && rx("^(?:زوجها|زوجة|أرملة|حرم|عقيلة)$").test(spouseMatch[2])
    const gender: Gender =
      (category && FIXED_GENDER_BY_CATEGORY[category]) ??
      (isWifeOf || /^المرحومه\s/.test(folded) ? "female" : honorificGender(own.honorific) ?? nameGender(own.name) ?? "male")
    const person: Person = {
      ...createEmptyPerson(gender), name: own.name, honorific: honorificForGender(own.honorific, gender), isDeceased: own.isDeceased || groupDeceased,
    }
    if (spouseMatch) {
      const start = folded.lastIndexOf(spouseMatch[3])
      const spouse = parseName(entry.slice(start, start + spouseMatch[3].length))
      const isWidow = spouseMatch[2] === fold("أرملة")
      person.spouseName = spouse.name
      person.spouseHonorific = honorificForGender(spouse.honorific, gender === "male" ? "female" : "male")
      person.spouseIsDeceased = spouse.isDeceased || isWidow
      if (isWidow) person.widowStyle = "أرملة"
    }
    people.push(person)
  }
  return people
}

// ---------- تسميات القرابة ----------

interface RelativeLabel {
  key: RelativeCategoryKey
  /** للوالدين فقط: أيّهما. */
  parent?: Gender
}

const LABELS = new Map<string, RelativeLabel>()
const addLabels = (target: RelativeLabel, labels: string[]) => labels.forEach((label) => LABELS.set(fold(label), target))
for (const { key, label } of allRelativeLabels()) addLabels({ key }, [label])
addLabels({ key: "parents", parent: "male" }, [...Object.values(PARENT_LABELS.father), "الوالد", "أبوه", "أبوها"])
addLabels({ key: "parents", parent: "female" }, [...Object.values(PARENT_LABELS.mother), "الوالدة", "أمه", "أمها"])
/** مرادفات شائعة لا يطبعها الموقع نفسه. */
const LABEL_SYNONYMS: Partial<Record<RelativeCategoryKey, string[]>> = {
  wives: ["زوجته", "زوجاته", "زوجتاه", "أرملتاه", "حرمه", "عقيلته"],
  sons: ["أبناؤه", "أبناؤها", "أبنائه", "أبنائها", "ابناه", "ابناها", "ابنه", "ابنها", "ولداه", "ولداها", "أنجاله", "أنجالها", "نجله", "نجلها", "نجلاه", "أولاد الفقيد", "أولاد الفقيدة", "الأبناء", "الأولاد"],
  daughters: ["ابنتاه", "ابنتاها", "كريمته", "كريمتها", "كريماته", "كريماتها", "بنته", "بنتها", "البنات"],
  brothers: ["إخوته", "إخوتها", "إخوانه", "إخوانها", "أخوه", "أخوها", "شقيقاه", "شقيقاها", "أشقائه", "أشقائها", "الأشقاء", "الإخوة"],
  sisters: ["أخواته", "أخواتها", "أخته", "أختها", "شقيقتاه", "شقيقتاها", "الشقيقات", "الأخوات"],
  grandchildren: ["حفيداه", "حفيداها", "الأحفاد"],
  inlaws_sons: ["أصهرته", "أصهرتها", "صهراه", "صهراها", "الأصهار", "الأصهرة"],
  cousins_paternal: ["أولاد عمه", "أولاد عمها", "أبناء عمه", "أبناء عمها", "أولاد أعمامه", "أولاد أعمامها", "أبناء عمومته", "أبناء عمومتها"],
  cousins_maternal: ["أولاد خاله", "أولاد خالها", "أبناء خاله", "أبناء خالها", "أولاد أخواله", "أولاد أخوالها"],
  nephews_brothers: ["أبناء أخيه", "أبناء أخيها", "أولاد أخيه", "أولاد أخيها", "أبناء إخوته", "أبناء إخوتها", "أولاد أشقائه", "أولاد أشقائها"],
  nephews_sisters: ["أبناء أخته", "أبناء أختها", "أولاد أخته", "أولاد أختها", "أبناء أخواته", "أبناء أخواتها", "أولاد شقيقاته", "أولاد شقيقاتها"],
}
for (const [key, labels] of Object.entries(LABEL_SYNONYMS)) addLabels({ key: key as RelativeCategoryKey }, labels)

const LABEL_PATTERN = [...LABELS.keys()].sort((a, b) => b.length - a.length).join("|")
const LABEL_RE = new RegExp(`^و?(${LABEL_PATTERN})(?:(\\s*[:\\-–]\\s*)|\\s+(?=\\S)|$)`, "u")
/** بداية قائمة جديدة داخل السطر نفسه، بلا فصل "عمه:" عن "أبناء عمه:". */
const INLINE_LIST = rx(
  `(?<!(?:^|\\s)و?(?:أبناء|أولاد|ابن|ابنة|بنات|أزواج|زوج))\\s(?=و?(?:${LABEL_PATTERN})\\s*:|و?(?:والدة|والد|شقيقة|شقيق|زوج|جدة|جد)\\s+كل\\s+من\\s)`
)
/** "والد كل من…": تعرّف الفقيد بأقاربه بدل عنوان القائمة، وتخلط الذكور بالإناث. */
const RELATION_PHRASES: [RegExp, Record<Gender, RelativeCategoryKey>][] = [
  [rx("^و?(?:والدة|والد)\\s+(?=[^:\\s])"), { male: "sons", female: "daughters" }],
  [rx("^و?(?:شقيقة|شقيق|أخت|أخ)\\s+(?=[^:\\s])"), { male: "brothers", female: "sisters" }],
  [rx("^و?(?:جدة|جد)\\s+(?=[^:\\s])"), { male: "grandchildren", female: "grandchildren" }],
  [rx("^و?زوج\\s+(?=[^:\\s])"), { male: "wives", female: "wives" }],
]

function splitInlineLists(text: string): string[] {
  const match = INLINE_LIST.exec(fold(text))
  return match ? [text.slice(0, match.index), ...splitInlineLists(text.slice(match.index + 1))] : [text]
}

// ---------- أجزاء الوفاة والجنازة والتعزية ----------

type SegmentKind = "both" | "men" | "women" | "general" | "procession" | "prayer" | "burial" | "death" | "birth"

/** الترتيب أولوية المطابقة حين تبدأ كلمتان من الموضع نفسه. */
const KEYWORDS: Record<SegmentKind, string> = {
  both: "للرجال\\s+(?:و\\s?)(?:لل|ال)(?:نساء|سيدات)|للجنسين",
  men: "للرجال",
  women: "للنساء|للسيدات",
  general: "[ستين]{0,2}تقبل(?:ون)?\\s+(?:التعازي|العزاء)|تقام\\s+التعزية|التعازي|العزاء|التعزية",
  procession: "س?(?:يشيع|تشيع|ينطلق)|(?:ال)?تشييع",
  prayer: "س?يصلى|س?تقام\\s+(?:الصلاة|صلاة)|صلاة\\s+الجنازة|الصلاة\\s+(?:على|عليها|عليه)|الصلاة(?=\\s*:)",
  burial: "س?(?:يوارى|توارى|يدفن|تدفن)|(?<!قبل\\s)(?<!بعد\\s)الدفن(?!\\s+وبعد)|مواراته|مواراتها",
  death: "توفيت|توفي|المتوفاة|المتوفى|انتقلت|انتقل|وافته|وافتها|تاريخ\\s+الوفاة",
  birth: "(?:من\\s+)?مواليد|تاريخ\\s+(?:الميلاد|الولادة)",
}
const KEYWORD_PATTERN = Object.entries(KEYWORDS).map(([kind, source]) => `(?<${kind}>${START}و?(?:${source}))`).join("|")
const KEYWORD_RE = rx(KEYWORD_PATTERN, "gu")
const HAS_KEYWORD = rx(KEYWORD_PATTERN)
/** سطر يكمل الجزء السابق. */
const CONTINUATION = rx(
  `^و?(?:في|من|إلى|يوم|يومي|بعد|قبل|عقب|عند|بين|حيث|ذلك|الساعة|بتاريخ|الموافق|الواقع|ابتداء|غدا|اليوم|قاعة|مسجد|جامع|جبانة|مقبرة|بمسجد|بقاعة)${END}`
)

interface Segment {
  kind: SegmentKind
  text: string
  lines: Set<number>
}

const PLACE_STOP = rx(
  `\\s*[،,]?\\s+(?:و?ذلك|بعد|قبل|عقب|إثر|يوم|يومي|الساعة|عند|ثم|و?من\\s+ثم|من\\s+الساعة|حيث|إلى|غدا|اليوم|بين\\s+صلاتي|بتاريخ|الموافق|الواقع|تمام|على\\s+أن|إن\\s+شاء|بإذن|ولكم|و?إنا)${END}|[.؛\\n]|$`
)

function placeAt(text: string, start: number): string | undefined {
  const rest = text.slice(start)
  return trimPunctuation(rest.slice(0, PLACE_STOP.exec(fold(rest))?.index)) || undefined
}

const PLACE_START = rx(
  `${START}(?:في\\s+(?!\\d|تمام|يوم|الساعة|تاريخ|ذلك|حضور)(?=\\S)|ب(?=(?:مسجد|جامع|جبانة|مقبرة|مدافن|مدفن)\\s))`, "gu"
)

/** المكان بعد "في"، مع تفضيل ما يبدأ بكلمة متوقّعة (مسجد، جبانة…). */
function findPlace(text: string, expected: string): string | undefined {
  const folded = fold(text)
  const starts = [...folded.matchAll(PLACE_START)].map((m) => m.index + m[0].length)
  const start = starts.find((i) => rx(`^(?:ال)?(?:${expected})`).test(folded.slice(i))) ?? starts[0]
  if (start !== undefined) return placeAt(text, start)
  // "الدفن: جبانة الثرى"
  const colon = /^[^:\n]{0,25}:\s*(?=\p{L})/u.exec(text)
  return colon ? placeAt(text, colon[0].length) : undefined
}

const MOSQUE = "مسجد|جامع|مصلى"
const CEMETERY = "جبانة|مقبرة|مدافن|مدفن|روضة|تربة"

function findPrayerTime(folded: string): string | undefined {
  const match =
    rx(`${START}(?:بعد|عقب|إثر)\\s+(?:أداء\\s+)?(?:صلاة\\s+)?(?:ال)?(فجر|ظهر|عصر|مغرب|عشاء|جمعة)${END}`).exec(folded) ??
    rx(`${START}(فجر|ظهر|عصر)\\s+(?:يوم|غد|اليوم)`).exec(folded)
  return match ? `بعد صلاة ال${match[1] === fold("جمعة") ? "جمعة" : match[1]}` : undefined
}

// ---------- التعزية ----------

const PERIOD = "(صباحا|ظهرا|عصرا|مساء)"
const HOURS_RE = rx(
  `${START}(?:وذلك\\s+)?من\\s+(?:الساعة\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*${PERIOD}?\\s+(?:حتى|إلى|لغاية)\\s+(?:الساعة\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*${PERIOD}`
)

function clockTo24(hour: string, minute: string | undefined, period: string): string | undefined {
  const h = Number(hour)
  if (h < 1 || h > 12 || (h === 12 && period !== fold("ظهرا"))) return undefined
  return `${String((h % 12) + (period === fold("صباحا") ? 0 : 12)).padStart(2, "0")}:${minute ?? "00"}`
}

/** "الأحد ٢٠ والاثنين ٢١ كانون الأول ٢٠٢٦" ← تاريخان، أو undefined إن لم تُفهم كلها. */
function parseCondolenceDays(phrase: string, today: string): string[] | undefined {
  const parts = phrase.split(/\s*[،,]?\s+و\s*(?=ال)/).map((p) => p.trim()).filter(Boolean)
  if (parts.length === 0 || parts.length > 2) return undefined
  // الشهر يُذكر مرة واحدة بعد آخر يوم.
  const sharedMonth = new RegExp(`(?:${MONTH_PATTERN})(?:\\s+\\d{4})?`).exec(parts.at(-1)!)?.[0]
  const dates = parts.map((part) => {
    const own = findDate(part, today)
    if (own) return own
    const day = /\d+/.exec(part)?.[0]
    if (day) return sharedMonth && findDate(`${day} ${sharedMonth}`, today)
    return relativeDay(part, today, 1)
  })
  return dates.every((d): d is string => Boolean(d)) ? dates : undefined
}

/** يوزّع نص التعزية على حقولها. إن بقي منه شيء لم يُفهم يُحفظ كله كما كُتب في الحقل الحر. */
function parseCondolence(text: string, today: string): { details: CondolenceDetails; note?: string } {
  // "" = بلا أيام مقترحة: لا تُطبع أيام لم تذكرها العائلة.
  const asWritten = { details: { firstDateISO: "", secondDateISO: "" }, note: text }
  const details: CondolenceDetails = { firstDateISO: "", secondDateISO: "" }
  let rest = ` ${fold(text)} `
  const blank = (start: number, end: number) => {
    // مسافات بالطول نفسه، فتبقى المواضع مطابقة للنص الأصلي.
    rest = rest.slice(0, start) + " ".repeat(end - start) + rest.slice(end)
  }
  const take = (pattern: RegExp) => {
    const match = pattern.exec(rest)
    if (match) blank(match.index, match.index + match[0].length)
    return match
  }

  const hours = take(HOURS_RE)
  if (hours) {
    const timeFrom = clockTo24(hours[1], hours[2], hours[3] ?? hours[6])
    const timeTo = clockTo24(hours[4], hours[5], hours[6])
    if (!timeFrom || !timeTo || timeFrom >= timeTo) return asWritten
    Object.assign(details, { byHours: true, timeFrom, timeTo })
  } else {
    details.timeNote = CONDOLENCE_TIME_OPTIONS.find((option) =>
      take(rx(`${START}${option.replace("صلاتي ", "(?:صلاتي\\s+|صلاة\\s+)?").replace("بعد صلاة ", "بعد\\s+(?:صلاة\\s+)?")}${END}`))
    )
  }

  const days = take(rx(`${START}(?:وذلك\\s+)?(?:أيام|يومي|يوم)\\s+(.+?)م?(?=\\s{2,}|\\s+(?:في|من|ابتداء)\\s|\\s*[،,]\\s|\\s*$)`))
  if (days) {
    const dates = parseCondolenceDays(days[1].trim(), today)
    if (!dates) return asWritten
    details.firstDateISO = dates[0]
    details.secondDateISO = dates[1] ?? ""
  }

  const place = rx(`${START}(?:في\\s+(?=\\S)|ب(?=(?:مسجد|جامع|قاعة)\\s))`).exec(rest)
  if (place) {
    const start = place.index + place[0].length
    const end = start + rest.slice(start).search(/\s{2,}|\s*$/)
    const venue = trimPunctuation(text.slice(start - 1, end - 1))
    const hall = rx("^(قاعة\\s[^،,]+)[،,]").exec(fold(venue))
    details.hallName = hall ? venue.slice(0, hall[1].length) : undefined
    details.venue = hall ? trimPunctuation(venue.slice(hall[1].length)) : venue
    blank(place.index, end)
  }

  return rest.replace(rx("[\\s،,.:؛]|وذلك", "gu"), "") ? asWritten : { details }
}

// ---------- اسم الفقيد ----------

const MERCY = "رحم(?:ة\\s+الله|ته|ة\\s+رب(?:ها|ه))"
const KIN_OF_WRITER = "(?:والد|والدت|شقيق|شقيقت|ابن|ابنت|جد|جدت|ولد)(?:نا|هم|كم)"
const FAQEED = "(?:الفقيدة|الفقيد|فقيد(?:تنا|تهم|نا|هم))"
const MARHOOM = "(?:المغفور\\s+لها|المغفور\\s+له|المرحومة|المرحوم|الشهيدة|الشهيد)"
const NAME_TRIGGER = rx(
  `${START}(?:${MARHOOM}|فقيد(?:تنا|تهم|نا|هم)|وفاة|(?:إلى|الى)\\s+(?:جوار\\s+|واسع\\s+)?${MERCY}|[نتي]نع(?:ى|ون)\\s+(?:إليكم|لكم)|توفيت?(?:\\s+(?:اليوم|أمس|صباح\\s+اليوم|مساء\\s+أمس))?(?=\\s+(?:${HONORIFICS.join("|")})\\s))${END}`,
  "gu"
)
const NAME_FILLER = rx(
  `^(?:[\\s:،,.\\-–—|]+|(?:${MARHOOM}|${FAQEED}|${KIN_OF_WRITER}|المأسوف\\s+(?:على|عليها|عليه)(?:\\s+شباب(?:ها|ه))?|الغالية|الغالي|الكبيرة|الكبير|وفاة|بإذن\\s+الله|بإذنه|تعالى|إن\\s+شاء\\s+الله)${END})`
)
// "على" غائبة عمداً: تتطابق مع الاسم "علي" بعد التوحيد.
const NAME_STOP = rx(
  `[،,.:؛\\n]|\\((?!\\s*(?:أبو|أم)\\s)|\\s[-–]\\s|\\s(?=(?:زوجة|زوج|أرملة|حرم|عقيلة|والدة|والد|شقيقة|شقيق|المتوفاة|المتوفى|عن|الذي|التي|رحمه|رحمها|وذلك|يوم|إثر|بعد|في|وافته|وافتها|توفي|توفيت|و?س?يصلى|و?س?يشيع|إلى|من|عميد|رئيس|مدير|حيث|أسكنه|أسكنها)${END})|$`
)
/** "الحاج محمود شهاب في ذمة الله" */
const NAME_BEFORE = rx(`(?:^|\\n)([^\\n]{3,80}?)\\s+(?:في\\s+(?:ذمة|رحاب)\\s+الله|(?:إلى|الى)\\s+${MERCY})${END}`)
const WIFE_OF = rx("^(زوجة|أرملة|حرم\\s+المغفور\\s+له|حرم|عقيلة)\\s+(?=\\S)")

interface NameMatch extends ParsedName {
  /** الكلمات التي سبقت الاسم مباشرة، وهي أقوى دليل على الجنس. */
  lead: string
  index: number
  end: number
}

const isFullName = (name: string) => name.length >= 2 && name.split(" ").length <= 9 && PERSON_NAME.test(name)

function findName(text: string): NameMatch | undefined {
  const folded = fold(text)
  for (const trigger of folded.matchAll(NAME_TRIGGER)) {
    let start = trigger.index + trigger[0].length
    for (let filler = NAME_FILLER.exec(folded.slice(start)); filler; filler = NAME_FILLER.exec(folded.slice(start))) {
      start += filler[0].length
    }
    const end = start + (NAME_STOP.exec(folded.slice(start))?.index ?? 0)
    const parsed = parseName(text.slice(start, end))
    if (isFullName(parsed.name)) return { ...parsed, lead: folded.slice(trigger.index, start), index: trigger.index, end }
  }
  const before = NAME_BEFORE.exec(folded)
  if (!before) return undefined
  const index = before.index + before[0].indexOf(before[1])
  const parsed = parseName(text.slice(index, index + before[1].length))
  return isFullName(parsed.name) ? { ...parsed, lead: "", index, end: index + before[1].length } : undefined
}

function genderFromLead(lead: string): Gender | undefined {
  if (rx("المغفور\\s+لها|المرحومة|الشهيدة|فقيدت|الفقيدة|ربها|والدتنا|شقيقتنا|ابنتنا|جدتنا").test(lead)) return "female"
  return rx(`(?:المغفور\\s+له|المرحوم|الشهيد|ربه|الفقيد|فقيدنا|والدنا|شقيقنا|ابننا|جدنا)${END}`).test(lead) ? "male" : undefined
}

/** ضمائر النص كله: "جثمانها" و"أولادها" مقابل "جثمانه" و"أولاده". */
function genderFromPronouns(folded: string): Gender | undefined {
  const count = (words: string) => [...folded.matchAll(rx(`${START}و?(?:${words})${END}`, "gu"))].length
  const female = count("جثمانها|الفقيدة|للفقيدة|وفاتها|انتقلت|توفيت|والدها|والدتها|أولادها|أبناؤها|بناتها|ولدها|ابنتها|أشقاؤها|شقيقاتها|زوجها")
  const male = count("جثمانه|الفقيد|للفقيد|وفاته|انتقل|توفي|والده|والدته|أولاده|أبناؤه|بناته|ولده|ابنته|أشقاؤه|شقيقاته|زوجته|أرملته")
  return female === male ? undefined : female > male ? "female" : "male"
}

// ---------- التركيب ----------

const FAMILIES_LINE = rx("^(?:الراضون|الراضين|الآسفون|المؤمنون|الصابرون|آل)\\s")
/** عبارات ثابتة يولّدها الموقع نفسه، فلا تُعرض كنص لم يُستعمل. */
const BOILERPLATE = rx(
  "بسم\\s+الله|إنا\\s+لله|إليه\\s+راجعون|يا\\s+أيتها|ارجعي|فادخلي|وادخلي|بمزيد|بقلوب|ببالغ|للفقيد|الأجر|صدق\\s+الله|كل\\s+نفس|وبشر\\s+الصابرين|لا\\s+حول|البقاء\\s+لله|النعوة\\s+الإلكترونية|رحمه\\s+الله|رحمها\\s+الله|أسكنه|ينعون|ننعى|السلام\\s+عليكم|الفاتحة"
)

/** يفصل قوائم الأقارب وسطر العائلات عن بقية النص، فلا تختلط أسماؤهم باسم الفقيد ولا بالجنازة. */
function extractRelatives(lines: string[], used: Set<number>) {
  const relatives = new Map<RelativeCategoryKey, Person[]>()
  let familiesLine: string | undefined
  /** قائمة عنوانها في سطر وأسماؤها في الأسطر التالية. */
  let openLabel: RelativeLabel | undefined
  const addPeople = (key: RelativeCategoryKey, people: Person[]) => {
    if (people.length > 0) relatives.set(key, [...(relatives.get(key) ?? []), ...people])
  }

  const readList = (part: string): boolean => {
    const folded = fold(part)
    const label = LABEL_RE.exec(folded)
    // بلا نقطتين: "الوالد" كلمة عامة، و"والدة فلان" إضافة لا عنوان (تتطابق مع "والده" بعد التوحيد).
    const isConstruct = label !== null && (/ة\s*$/.test(part.slice(0, label[0].length)) || /^كل\s+من\s/.test(folded.slice(label[0].length)))
    if (label && (label[2] || label[0] === folded || !(label[1].startsWith("ال") || isConstruct))) {
      const target = LABELS.get(label[1])!
      const names = part.slice(label[0].length)
      let people = parsePeople(names, target.key)
      if (target.parent && people[0]) {
        const gender = target.parent
        people = [{ ...people[0], gender, honorific: honorificForGender(people[0].honorific, gender) }]
      }
      addPeople(target.key, people)
      openLabel = !names.trim() || (!target.parent && /[،,]$/.test(part)) ? target : undefined
      return people.length > 0 || !names.trim()
    }
    for (const [pattern, keys] of RELATION_PHRASES) {
      const phrase = pattern.exec(folded)
      if (!phrase) continue
      const people = parsePeople(part.slice(phrase[0].length))
      addPeople(keys.male, people.filter((p) => p.gender === "male" || keys.male === keys.female).map((p) => ({
        ...p, gender: FIXED_GENDER_BY_CATEGORY[keys.male] ?? p.gender,
      })))
      if (keys.male !== keys.female) addPeople(keys.female, people.filter((p) => p.gender === "female"))
      return people.length > 0
    }
    if (!openLabel || HAS_KEYWORD.test(folded) || BOILERPLATE.test(folded)) return false
    const people = parsePeople(part, openLabel.key)
    if (openLabel.parent && people[0]) people.splice(0, people.length, { ...people[0], gender: openLabel.parent })
    addPeople(openLabel.key, people)
    if (openLabel.parent) openLabel = undefined
    return people.length > 0
  }

  const remaining = lines.map((line, i) => {
    if (!line || used.has(i)) {
      openLabel = undefined
      return ""
    }
    if (FAMILIES_LINE.test(fold(line)) && !rx("نعى|نعون").test(fold(line))) {
      openLabel = undefined
      // العائلات قد تبدأ في السطر التالي: "الراضون بقضاء الله وقدره:"
      const next = /[:،,]$/.test(line) || !rx(`${START}(?:آل|عائل)`).test(fold(line)) ? lines[i + 1] : undefined
      const full = trimPunctuation([line, next].filter(Boolean).join(" "))
      familiesLine = rx("^آل\\s").test(fold(full)) ? FAMILIES_LINE_PREFIX + full : full
      used.add(i)
      if (next) used.add(i + 1)
      return ""
    }
    const kept: string[] = []
    for (const chunk of line.split(/•|؛|\.(?=\s|$)/).flatMap(splitInlineLists)) {
      const part = chunk.replace(/^[\s\-–—]+/, "").trim()
      if (!part) continue
      if (readList(part)) used.add(i)
      else {
        openLabel = undefined
        kept.push(part)
      }
    }
    return kept.join(". ")
  })
  return { relatives, familiesLine, remaining }
}

/** يقطّع النص عند كلمات الوفاة والجنازة والتعزية. */
function splitSegments(lines: string[]): Segment[] {
  const segments: Segment[] = []
  let current: Segment | undefined
  lines.forEach((line, i) => {
    const folded = fold(line)
    const marks = [...folded.matchAll(KEYWORD_RE)].map((m) => ({
      index: m.index,
      kind: Object.keys(m.groups!).find((kind) => m.groups![kind] !== undefined) as SegmentKind,
    }))
    const lead = line.slice(0, marks[0]?.index ?? line.length).trim()
    if (current && lead && (CONTINUATION.test(fold(lead)) || /[،,:]$/.test(current.text.trim())) && !BOILERPLATE.test(fold(lead))) {
      current.text += `\n${lead}`
      current.lines.add(i)
    } else if (marks.length === 0) current = undefined
    marks.forEach((mark, n) => {
      const part = line.slice(mark.index, marks[n + 1]?.index)
      if (current?.kind === mark.kind) {
        current.text += ` ${part}`
        current.lines.add(i)
      } else {
        current = { kind: mark.kind, text: part, lines: new Set([i]) }
        segments.push(current)
      }
    })
  })
  return segments
}

export function parseObituaryText(input: string, today: string = todayISO()): ParsedObituary {
  const lines = clean(input).split("\n")
  const foldedText = fold(lines.join("\n"))
  const used = new Set<number>()
  const items: ParsedItem[] = []
  const addDeceased = (key: string, label: string, value: string | undefined, patch: Partial<DeceasedInfo>) => {
    if (value) items.push({ key, label, value, apply: (data) => ({ ...data, deceased: { ...data.deceased, ...patch } }) })
  }
  const addFuneral = (key: string, label: string, value: string | undefined, patch: Partial<FuneralInfo>) => {
    if (value) items.push({ key, label, value, apply: (data) => ({ ...data, funeral: { ...data.funeral, ...patch } }) })
  }

  const { relatives, familiesLine, remaining } = extractRelatives(lines, used)
  const body = remaining.join("\n")
  const lineAt = (index: number) => body.slice(0, index).split("\n").length - 1

  // ١) اسم الفقيد وجنسه، وزوج الفقيدة المذكور بعد اسمها مباشرة.
  const found = findName(body)
  const afterName = found ? body.slice(found.end) : ""
  const wifeStart = /^[\s،,.(]*/.exec(afterName)![0].length
  const wife = WIFE_OF.exec(fold(afterName.slice(wifeStart)))
  const gender =
    genderFromLead(found?.lead ?? "") ?? (wife ? "female" : undefined) ?? honorificGender(found?.honorific) ??
    genderFromPronouns(foldedText) ?? (found && nameGender(found.name))
  if (gender) {
    items.push({
      key: "gender", label: "الجنس", value: gender === "male" ? "ذكر" : "أنثى",
      apply: (data) => ({
        ...data,
        deceased: { ...data.deceased, gender, honorific: honorificForGender(data.deceased.honorific, gender) },
        funeral: { ...data.funeral, ...funeralForGender(data.funeral, gender) },
      }),
    })
  }
  if (found) {
    const honorific = gender ? honorificForGender(found.honorific, gender) : found.honorific
    addDeceased("name", "اسم الفقيد", [honorific, found.name].filter(Boolean).join(" "), {
      name: found.name, honorific, ...(rx("الشهيد").test(found.lead) ? { marhoomStyle: "shaheed" as const } : {}),
    })
    for (let i = lineAt(found.index); i <= lineAt(found.end); i++) used.add(i)
  }
  if (found && wife && gender === "female") {
    const start = wifeStart + wife[0].length
    const spouseText = afterName.slice(start)
    const spouse = parseName(spouseText.slice(0, NAME_STOP.exec(fold(spouseText))?.index))
    const widowStyle = wife[1] === fold("أرملة") ? "أرملة" : wife[1].startsWith(fold("حرم المغفور")) ? "حرم المغفور له" : "زوجة"
    const spouseIsDeceased = spouse.isDeceased || widowStyle !== "زوجة"
    if (isFullName(spouse.name)) {
      const marker = spouseIsDeceased && widowStyle !== "حرم المغفور له" ? "المرحوم" : ""
      addDeceased("spouse", "الزوج", [widowStyle, marker, spouse.honorific, spouse.name].filter(Boolean).join(" "), {
        spouseName: spouse.name, spouseHonorific: spouse.honorific, spouseIsDeceased, widowStyle, isSingle: false,
      })
      used.add(lineAt(found.end + start))
    }
  }

  // ٢) الوفاة والميلاد والجهة الناعية.
  const segments = splitSegments(remaining)
  /** أول نتيجة من الأجزاء المطلوبة بترتيب الأولوية، مع تعليم أسطرها كمستعملة. */
  const extract = <T,>(kinds: SegmentKind[], read: (text: string, folded: string) => T | undefined): T | undefined => {
    for (const kind of kinds) {
      for (const segment of segments.filter((s) => s.kind === kind)) {
        const value = read(segment.text, fold(segment.text))
        if (value === undefined) continue
        segment.lines.forEach((line) => used.add(line))
        return value
      }
    }
    return undefined
  }
  const showDate = (iso: string) => {
    const dual = formatDualDate(iso, { hijriOffsetDays: 0, order: "gregorian-first", numerals: "arabic-indic", months: "levantine" })
    return `${formatWeekdayName(iso)} ${dual.split("، الموافق")[0]}`
  }

  const deathDate = extract(["death"], (_, f) => findDate(f, today)) ?? extract(["death"], (_, f) => relativeDay(f, today, -1))
  if (deathDate) addDeceased("deathDate", "تاريخ الوفاة", showDate(deathDate), { deathDateISO: deathDate })
  const deathPlace = extract(["death"], (t, f) => {
    const start = rx("^و?(?:توفيت|توفي|المتوفاة|المتوفى)\\s+في\\s+(?!\\d|يوم|تاريخ)(?=\\S)").exec(f)
    return start ? placeAt(t, start[0].length) : undefined
  })
  addDeceased("deathPlace", "مكان الوفاة", deathPlace, { deathPlaceNote: deathPlace, showDeathInfo: true })
  const birthDate = extract(["birth"], (_, f) => findDate(f))
  if (birthDate) addDeceased("birthDate", "تاريخ الميلاد", showDate(birthDate), { birthDateISO: birthDate, showBirthInfo: true })
  const birthCountry = extract(["birth"], (t, f) => {
    const place = rx(`مواليد\\s+(?!بتاريخ|عام|سنة|في|يوم|شهر)([^\\d\\s،,.][^\\d،,.\\n]*?)(?=\\s+(?:بتاريخ|عام|سنة|في|يوم)${END}|\\s*[\\d،,.\\n]|\\s*$)`).exec(f)
    return place ? t.slice(place.index + place[0].length - place[1].length, place.index + place[0].length) : undefined
  })
  addDeceased("birthCountry", "بلد الأصل", birthCountry, { birthCountry, showBirthInfo: true })

  const institution = rx("(?:^|\\n)([تي]نعى\\s+(?!إليكم|لكم|المرحوم|المغفور|فقيد|الفقيد)[^\\n]+)").exec(fold(body))
  if (institution) {
    const start = institution.index + institution[0].length - institution[1].length
    const raw = body.slice(start, start + institution[1].length)
    const cut = rx("\\s(?:ب(?:مزيد|بالغ|قلوب|كل)|المرحوم|المغفور|فقيد|وفاة|إليكم|الحاج|الأستاذ|الدكتور)").exec(fold(raw))
    const header = trimPunctuation(raw.slice(0, cut?.index))
    addFuneral("institution", "الجهة الناعية", header, { institutionHeader: header })
    used.add(lineAt(start))
  }

  // ٣) التشييع والصلاة والدفن.
  const procession = extract(["procession"], (t, f) => {
    const from = rx(`${START}من\\s+(?!الساعة|ثم)(?=\\S)`).exec(f)
    return from ? placeAt(t, from.index + from[0].length) : undefined
  })
  addFuneral("procession", "مكان التشييع", procession, { processionFrom: procession })
  const prayerPlace =
    extract(["prayer"], (t) => findPlace(t, MOSQUE)) ??
    extract(["procession"], (t, f) => {
      const to = rx(`${START}إلى\\s+(?=(?:ال)?(?:${MOSQUE}))`).exec(f)
      return to ? placeAt(t, to.index + to[0].length) : undefined
    })
  addFuneral("prayer", "مكان الصلاة", prayerPlace, { prayerLocation: prayerPlace })
  const funeralKinds: SegmentKind[] = ["prayer", "burial", "procession"]
  const prayerTime = extract(funeralKinds, (_, f) => findPrayerTime(f))
  addFuneral("prayerTime", "وقت الصلاة", prayerTime, { prayerTimeNote: prayerTime })
  const burialDate = extract(funeralKinds, (_, f) => findDate(f, today)) ?? extract(funeralKinds, (_, f) => relativeDay(f, today, 1))
  if (burialDate) addFuneral("burialDate", "تاريخ الصلاة والدفن", showDate(burialDate), { burialDateISO: burialDate })
  const burialPlace = extract(["burial"], (t) => findPlace(t, CEMETERY)?.replace(/^ثرى\s+/, ""))
  addFuneral("burial", "مكان الدفن", burialPlace, { burialLocation: burialPlace })
  // معلومات بلا حقل مقابل (ساعة الجنازة، سنة الميلاد وحدها) تُذكر للمستخدم بدل أن تضيع بصمت.
  const unread = segments.flatMap((s) => {
    if (s.kind === "birth") return birthDate || !/\d/.test(fold(s.text)) ? [] : trimPunctuation(s.text)
    if (!funeralKinds.includes(s.kind)) return []
    const hour = rx("الساعة\\s+\\S+(?:\\s+(?:والنصف|والربع|إلا\\s+\\S+|صباحا|ظهرا|عصرا|مساء|من\\s+بعد\\s+الظهر))*").exec(fold(s.text))
    return hour ? trimPunctuation(s.text.slice(hour.index, hour.index + hour[0].length)) : []
  })

  // ٤) التعزية.
  const general = extract(["general"], (t, f) => {
    const isBare = rx("^و?(?:[ستين]{0,2}تقبل(?:ون)?\\s+)?(?:التعازي|العزاء|تقام\\s+التعزية|التعزية)(?:\\s+بالفقيدة?)?[\\s:،,.]*$").test(f)
    return isBare ? undefined : trimPunctuation(t.replace(/\n/g, " ")).replace(/^و(?=\p{L}{0,2}تقبل|تقام)/u, "").replace(/^تقبل/, "تُقبل")
  })
  addFuneral("condolencesGeneral", "التعزية العامة", general, { condolencesGeneral: general })
  const audiences = (["both", "men", "women"] as const).flatMap((kind) => {
    const text = extract([kind], (t, f) => {
      const start = rx(`^و?(?:${KEYWORDS[kind]})`).exec(f)
      return trimPunctuation(t.slice(start?.[0].length ?? 0).replace(/\n/g, " ")) || undefined
    })
    return text ? [{ kind, ...parseCondolence(text, today) }] : []
  })
  for (const { kind, details, note } of audiences) {
    const suffix = kind === "women" ? "Women" : "Men"
    const patch: Partial<FuneralInfo> = {
      [`condolences${suffix}Details`]: details, [`condolences${suffix}`]: note, condolencesShared: kind === "both",
    }
    const [preview] = condolenceLines({
      deceased: {} as DeceasedInfo, funeral: { prayerLocation: "", ...patch }, relatives: [], templateId: "",
      format: { numerals: "arabic-indic", months: "levantine", dateOrder: "hijri-first" },
    })
    const label = { both: "التعزية للرجال والنساء", men: "تعزية الرجال", women: "تعزية النساء" }[kind]
    addFuneral(`condolences-${kind}`, label, preview?.replace(/^[^:]+:\s*/, ""), patch)
  }

  // ٥) الأقارب والعائلات والبسملة.
  for (const [key, people] of relatives) {
    items.push({
      key: `relative-${key}`,
      label: key === "parents" && people.length === 1
        ? PARENT_LABELS[people[0].gender === "male" ? "father" : "mother"][gender ?? "male"]
        : relativeCategoryLabel(key, gender ?? "male", people),
      value: renderRelativeList(people),
      apply: (data) => applyRelatives(data, key, people),
    })
  }
  if (familiesLine) {
    items.push({
      key: "families", label: "سطر العائلات", value: familiesLine,
      apply: (data) => ({ ...data, customTexts: { ...data.customTexts, familiesLine } }),
    })
  }
  if (rx("بسم\\s+الله\\s+الرحمن").test(foldedText)) addDeceased("basmala", "البسملة", "إظهارها أعلى النعوة", { hasBasmala: true })
  if (rx("إنا\\s+لله").test(foldedText)) addDeceased("innaLillah", "إنّا لله وإنّا إليه راجعون", "إظهارها أسفل النعوة", { hasInnaLillah: true })

  const unusedLines = lines.filter((line, i) => !used.has(i) && /\p{L}{2}/u.test(line) && !BOILERPLATE.test(fold(line)))
  return { items, unused: items.length > 0 ? [...new Set([...unusedLines, ...unread])] : [] }
}

/** يملأ الفئة الفارغة أو يضيف إليها ما ليس فيها، ولا يحذف اسماً أدخله المستخدم. */
function applyRelatives(data: ObituaryData, key: RelativeCategoryKey, people: Person[]): ObituaryData {
  const existing = data.relatives.find((g) => g.categoryKey === key)
  const group = existing ?? createEmptyRelativeGroup(key)
  let members: Person[]
  if (key === "parents") {
    const parent = (gender: Gender) => people.find((p) => p.gender === gender) ?? group.members.find((m) => m.gender === gender)
    members = [parent("male"), parent("female")].filter((p): p is Person => Boolean(p))
  } else {
    const named = group.members.filter((m) => m.name.trim())
    const names = new Set(named.map((m) => m.name.trim()))
    members = [...named, ...people.filter((p) => !names.has(p.name))]
  }
  const updated = { ...group, members }
  return {
    ...data,
    relatives: existing ? data.relatives.map((g) => (g === existing ? updated : g)) : insertRelativeGroup(data.relatives, updated),
  }
}

export function applyParsedItems(data: ObituaryData, items: ParsedItem[]): ObituaryData {
  return items.reduce((result, item) => item.apply(result), data)
}
