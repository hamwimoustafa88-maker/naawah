// القيم الافتراضية والقوائم المرجعية — الألقاب، فئات القرابة، الآيات، وبيانات عرض أولية.

import type { Gender, ObituaryData, Person, RelativeCategoryKey, RelativeGroup } from "./types"

/** كل لقب بصيغتيه — يُختار منها حسب جنس الشخص، فلا يظهر لقب مؤنّث لذكر أو العكس. */
export const HONORIFIC_OPTIONS: { male: string; female: string }[] = [
  { male: "الحاج", female: "الحاجة" },
  { male: "المربي", female: "المربية" },
  { male: "المربي الفاضل", female: "المربية الفاضلة" },
  { male: "الداعية", female: "الداعية" },
  { male: "الطبيب", female: "الطبيبة" },
  { male: "الدكتور", female: "الدكتورة" },
  { male: "المحامي", female: "المحامية" },
  { male: "المهندس", female: "المهندسة" },
  { male: "المجاهد", female: "المجاهدة" },
  { male: "المحافظ", female: "المحافظة" },
  { male: "مدير إدارة", female: "مديرة إدارة" },
  { male: "الشهيد", female: "الشهيدة" },
  { male: "الأستاذ", female: "الأستاذة" },
  { male: "الشيخ", female: "الشيخة" },
  { male: "الشيخ العلامة الفقيه المحدث", female: "الشيخة العلامة" },
  { male: "العميد المتقاعد", female: "العميد المتقاعد" },
  { male: "اللواء المتقاعد", female: "اللواء المتقاعد" },
  { male: "الضابط المتقاعد", female: "الضابط المتقاعد" },
  { male: "سعادة الوزير السابق", female: "سعادة الوزيرة السابقة" },
]

/** قائمة الألقاب الظاهرة لجنس واحد فقط — تمنع ظهور "الحاجة" عند اختيار "ذكر" والعكس. */
export function honorificsFor(gender: Gender): string[] {
  return HONORIFIC_OPTIONS.map((h) => (gender === "male" ? h.male : h.female))
}

/** يحوّل لقباً من القائمة لصيغة الجنس المطلوب عند تبديل الجنس؛ اللقب المكتوب يدوياً يبقى كما هو. */
export function honorificForGender(honorific: string | undefined, gender: Gender): string | undefined {
  const match = HONORIFIC_OPTIONS.find((h) => h.male === honorific || h.female === honorific)
  if (!match) return honorific
  return gender === "male" ? match.male : match.female
}

/**
 * ترتيب هذه القائمة هو ترتيب الفئات في النعوة نفسها: الفئة المضافة تُدرَج في موضعها
 * هنا لا في آخر القائمة (راجع insertRelativeGroup)، و"custom" آخرها دائماً.
 */
export const RELATIVE_CATEGORY_OPTIONS: {
  key: RelativeCategoryKey
  labelMale: string
  labelFemale: string
}[] = [
    { key: "parents", labelMale: "الوالدين", labelFemale: "الوالدين" },
    { key: "wives", labelMale: "أرامله", labelFemale: "أرامله" },
    { key: "husband", labelMale: "زوجها", labelFemale: "زوجها" },
    { key: "sons", labelMale: "أولاده", labelFemale: "أولادها" },
    { key: "daughters", labelMale: "بناته", labelFemale: "بناتها" },
    { key: "brothers", labelMale: "أشقاؤه", labelFemale: "أشقاؤها" },
    { key: "sisters", labelMale: "شقيقاته", labelFemale: "شقيقاتها" },
    { key: "uncles_paternal", labelMale: "أعمامه", labelFemale: "أعمامها" },
    { key: "uncles_maternal", labelMale: "أخواله", labelFemale: "أخوالها" },
    { key: "aunts_paternal", labelMale: "عماته", labelFemale: "عماتها" },
    { key: "aunts_maternal", labelMale: "خالاته", labelFemale: "خالاتها" },
    { key: "grandchildren", labelMale: "أحفاده", labelFemale: "أحفادها" },
    { key: "cousins_paternal", labelMale: "أبناء أعمامه", labelFemale: "أبناء أعمامها" },
    { key: "cousins_maternal", labelMale: "أبناء أخواله", labelFemale: "أبناء أخوالها" },
    { key: "nephews_brothers", labelMale: "أبناء أشقائه", labelFemale: "أبناء أشقائها" },
    { key: "nephews_sisters", labelMale: "أبناء شقيقاته", labelFemale: "أبناء شقيقاتها" },
    { key: "inlaws_sons", labelMale: "أصهاره", labelFemale: "أصهارها" },
    { key: "inlaws_daughters", labelMale: "أصهاره لبناته", labelFemale: "أصهارها لبناتها" },
    { key: "co_inlaws", labelMale: "عدلاؤه", labelFemale: "عدلاؤها" },
    { key: "custom", labelMale: "فئة مخصّصة", labelFemale: "فئة مخصّصة" },
  ]

/**
 * الجنس الثابت لأعضاء فئة قرابة معيّنة — تمنع ظهور محدِّد الجنس في المحرر حين يكون
 * محسوماً بالفئة نفسها (مثال: عضو في "بناته" هو أنثى دائماً، فلا داعي لسؤال المستخدم).
 * الفئات غير المذكورة هنا (parents، grandchildren، cousins_*، nephews_*) مختلطة فعلياً
 * فتُبقي محدِّد الجنس ظاهراً.
 */
export const FIXED_GENDER_BY_CATEGORY: Partial<Record<RelativeCategoryKey, Gender>> = {
  wives: "female",
  husband: "male",
  sons: "male",
  daughters: "female",
  brothers: "male",
  sisters: "female",
  uncles_paternal: "male",
  uncles_maternal: "male",
  aunts_paternal: "female",
  aunts_maternal: "female",
  inlaws_sons: "male",
  inlaws_daughters: "male",
  inlaws_sisters: "male",
  co_inlaws: "male",
}

/**
 * بعض فئات القرابة صالحة لجنس فقيد واحد فقط — "wives" (أرامله) لا معنى لها إلا
 * لفقيد ذكر (تعدّد الزوجات)، و"زوجها" لا معنى له إلا لفقيدة أنثى. تُستبعد من قائمة "إضافة
 * فئة قرابة" حين لا تنطبق على جنس الفقيد الحالي (كان عطلاً حقيقياً: "زوجها" تظهر
 * كخيار متاح حتى لفقيد ذكر). لا علاقة لهذا بـ FIXED_GENDER_BY_CATEGORY أعلاه —
 * ذاك يخصّ جنس *أعضاء* الفئة، وهذا يخصّ جنس *الفقيد* نفسه.
 */
export const CATEGORY_REQUIRES_DECEASED_GENDER: Partial<Record<RelativeCategoryKey, Gender>> = {
  wives: "male",
  husband: "female",
}

export interface QuranVerse {
  id: string
  label: string
  lines: string[]
  /** نص قرآني حرفي (تُعرض تحته "صدق الله العظيم")، أو عبارة مأثورة غير قرآنية حرفياً. */
  isQuran: boolean
  /** اسم ملف SVG اليدوي المطابق داخل public/calligraphy/handmade/ (بلا الامتداد)، إن وُجد. */
  handmadeFile?: string
  /** عرض العرض المستهدف بالبكسل (عند 96dpi) — إن غاب يُستعمل CALLIGRAPHY_DEFAULT_WIDTH_PX. */
  targetWidthPx?: number
  /**
   * حجم خط النص الحيّ بوحدة em — لا يُستعمل إلا في حال غياب ملف SVG يدوي (نص حيّ
   * فقط). widthPx لا يتحكم بحجم النص الحيّ فعلياً (يقيّد عرض اللف فقط)، فهذا الحقل
   * ضروري لتكبير آية "نفس مطمئنة" (الوحيدة بلا مخطوطة يدوية) دون التأثير على غيرها.
   */
  liveTextFontSizeEm?: number
}

/** ١سم ≈ ٣٧.٨px عند 96dpi (٧٩٤px = ٢١سم عرض صفحة A4). */
const CM_TO_PX = 794 / 21

/** العرض الافتراضي لمعظم المخطوطات: ~١٥سم. */
export const CALLIGRAPHY_DEFAULT_WIDTH_PX = Math.round(15 * CM_TO_PX)
/** البسملة: ~٦سم (كانت ٧.٥سم، صُغِّرت ٢٠٪ بطلب صريح). */
export const BASMALA_WIDTH_PX = Math.round(6 * CM_TO_PX)
/** آية الفجر (٢٧-٣٠) عريضة/عرضية بطبيعتها — تبقى بحجمها الطبيعي الأكبر: ~١٨سم. */
const FAJR_WIDTH_PX = Math.round(18 * CM_TO_PX)
/**
 * علامة الختام الثابتة أسفل الصفحة («إنّا لله وإنّا إليه راجعون» عبر hasInnaLillah)
 * — أصغر بكثير من نفس الآية حين تُختار كمخطوطة رئيسية أعلى الصفحة (quranVerseId):
 * ~٤.٥سم (مُصغَّرة ٧٠٪ عن ١٥سم الافتراضي). عمداً ثابت منفصل عن targetWidthPx في
 * QURAN_VERSES — تغيير ذاك كان سيُصغّر نفس الآية أيضاً حين تُختار كمخطوطة رئيسية.
 */
export const INNA_LILLAH_FOOTER_WIDTH_PX = Math.round(4.5 * CM_TO_PX)
/** تضييق أفقي لعلامة الختام بلا تغيير ارتفاعها — بطلب صريح: الرسمة نفسها عريضة فتبدو ممطوطة. */
export const INNA_LILLAH_FOOTER_SCALE_X = 0.85
/**
 * المخطوطة القرآنية حين تُعرض مصغّرة في زاوية الصفحة العلوية بدل وسط الصفحة —
 * طرابلس وشمال لبنان حصراً (template.quranPlacement === "corner"): ~٤سم، بجانب
 * الجهة الناعية بدل أعلاها.
 */
export const QURAN_CORNER_WIDTH_PX = Math.round(4 * CM_TO_PX)

/** كل نص هنا موثوق حرفياً — يُعرض حيّاً بخط عربي حقيقي، لا يُولَّد بمسارات أو صور. */
export const QURAN_VERSES: QuranVerse[] = [
  {
    id: "inna-lillah",
    label: "إنّا لله وإنّا إليه راجعون",
    lines: ["إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ"],
    isQuran: true,
    handmadeFile: "1",
  },
  {
    id: "wa-bashir-sabireen-1",
    label: "وبشّر الصابرين (الرسم الأول)",
    lines: [
      "وَبَشِّرِ الصَّابِرِينَ ۝",
      "الَّذِينَ إِذَا أَصَابَتْهُمْ مُصِيبَةٌ قَالُوا إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ",
    ],
    isQuran: true,
    handmadeFile: "2",
  },
  {
    id: "fajr-27-30",
    label: "يا أيتها النفس المطمئنة (الفجر ٢٧-٣٠)",
    lines: [
      "يَا أَيَّتُهَا النَّفْسُ الْمُطْمَئِنَّةُ",
      "ارْجِعِي إِلَىٰ رَبِّكِ رَاضِيَةً مَّرْضِيَّةً",
      "فَادْخُلِي فِي عِبَادِي وَادْخُلِي جَنَّتِي",
    ],
    isQuran: true,
    handmadeFile: "3",
    targetWidthPx: FAJR_WIDTH_PX,
  },
  {
    id: "kullu-nafs",
    label: "كل نفس ذائقة الموت",
    lines: ["كُلُّ نَفْسٍ ذَائِقَةُ الْمَوْتِ"],
    isQuran: true,
    handmadeFile: "5",
  },
  {
    id: "wa-bashir-sabireen-2",
    label: "وبشّر الصابرين (الرسم الثاني)",
    lines: [
      "وَبَشِّرِ الصَّابِرِينَ ۝",
      "الَّذِينَ إِذَا أَصَابَتْهُمْ مُصِيبَةٌ قَالُوا إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ",
    ],
    isQuran: true,
    handmadeFile: "6",
  },
  {
    id: "nafs-mutmainna",
    label: "نفس مطمئنة إنتقلت إلى دار البقاء",
    lines: ["نَفْسٌ مُطْمَئِنَّةٌ", "إِنْتَقَلَتْ مِنْ دَارِ الْفَنَاءِ إِلَى دَارِ الْبَقَاءِ"],
    isQuran: false,
    // الوحيدة بلا مخطوطة يدوية (نص حيّ دائماً) — لذا تظهر بحجم النص العادي بلا هذا
    // الحقل؛ كُبِّرت ١٥٠٪ (١em ← ٢.٥em) بطلب صريح لتضاهي حضور المخطوطات المرسومة.
    liveTextFontSizeEm: 2.5,
  },
]

export const BASMALA = "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"

export const MOURNING_OPENINGS = [
  "بمزيد من الرضا والتسليم بقضاء الله وقدره ننعي إليكم وفاة",
  "بمزيد من الرضا والتسليم بمشيئة الله تعالى ننعي إليكم وفاة فقيدتنا الغالية",
  "بمزيد من الرضا والتسليم ننعي إليكم وفاة",
]

/** خيارات وقت التعزية الجاهزة في المحرر. */
export const CONDOLENCE_TIME_OPTIONS = [
  "بعد صلاة الظهر", "بعد صلاة العصر", "بعد صلاة المغرب", "بعد صلاة العشاء",
  "بين صلاتي العصر والمغرب", "بين صلاتي المغرب والعشاء",
]

export const DEFAULT_PRINT_FOOTER_TEXT =
  "النعوة الإلكترونية — مشروع خيري لجميع المسلمين — enaawah.scouthub.dev"

export const ARAB_COUNTRIES = [
  "لبنان", "سوريا", "الأردن", "فلسطين", "مصر", "العراق",
  "السعودية", "الإمارات", "الكويت", "قطر", "البحرين", "عمان",
  "اليمن", "المغرب", "الجزائر", "تونس", "ليبيا", "السودان",
]

/**
 * قائمة دول العالم لحقل "بلد الأصل" — الدول العربية أولاً (أولوية جمهور
 * التطبيق)، ثم بقية العالم. كل دولة غير موجودة هنا (كيانات صغيرة نادرة) تُدخَل
 * كنص حرّ عبر خيار "دولة أخرى" في CountryPicker.tsx، فلا حاجة لقائمة شاملة ١٠٠٪.
 */
export const WORLD_COUNTRIES: { code: string; name: string }[] = [
  // الدول العربية
  { code: "LB", name: "لبنان" }, { code: "SY", name: "سوريا" }, { code: "JO", name: "الأردن" },
  { code: "PS", name: "فلسطين" }, { code: "EG", name: "مصر" }, { code: "IQ", name: "العراق" },
  { code: "SA", name: "السعودية" }, { code: "AE", name: "الإمارات" }, { code: "KW", name: "الكويت" },
  { code: "QA", name: "قطر" }, { code: "BH", name: "البحرين" }, { code: "OM", name: "عمان" },
  { code: "YE", name: "اليمن" }, { code: "MA", name: "المغرب" }, { code: "DZ", name: "الجزائر" },
  { code: "TN", name: "تونس" }, { code: "LY", name: "ليبيا" }, { code: "SD", name: "السودان" },
  { code: "MR", name: "موريتانيا" }, { code: "SO", name: "الصومال" }, { code: "DJ", name: "جيبوتي" },
  { code: "KM", name: "جزر القمر" },
  // آسيا
  { code: "TR", name: "تركيا" }, { code: "IR", name: "إيران" }, { code: "AF", name: "أفغانستان" },
  { code: "PK", name: "باكستان" }, { code: "IN", name: "الهند" }, { code: "BD", name: "بنغلاديش" },
  { code: "LK", name: "سريلانكا" }, { code: "NP", name: "نيبال" }, { code: "BT", name: "بوتان" },
  { code: "MM", name: "ميانمار" }, { code: "TH", name: "تايلاند" }, { code: "VN", name: "فيتنام" },
  { code: "LA", name: "لاوس" }, { code: "KH", name: "كمبوديا" }, { code: "MY", name: "ماليزيا" },
  { code: "SG", name: "سنغافورة" }, { code: "ID", name: "إندونيسيا" }, { code: "PH", name: "الفلبين" },
  { code: "BN", name: "بروناي" }, { code: "TL", name: "تيمور الشرقية" }, { code: "CN", name: "الصين" },
  { code: "JP", name: "اليابان" }, { code: "KR", name: "كوريا الجنوبية" }, { code: "KP", name: "كوريا الشمالية" },
  { code: "MN", name: "منغوليا" }, { code: "TW", name: "تايوان" }, { code: "HK", name: "هونغ كونغ" },
  { code: "KZ", name: "كازاخستان" }, { code: "UZ", name: "أوزبكستان" }, { code: "TM", name: "تركمانستان" },
  { code: "TJ", name: "طاجيكستان" }, { code: "KG", name: "قيرغيزستان" },
  { code: "AM", name: "أرمينيا" }, { code: "AZ", name: "أذربيجان" }, { code: "GE", name: "جورجيا" },
  // أوروبا
  { code: "RU", name: "روسيا" }, { code: "UA", name: "أوكرانيا" }, { code: "BY", name: "بيلاروسيا" },
  { code: "PL", name: "بولندا" }, { code: "DE", name: "ألمانيا" }, { code: "FR", name: "فرنسا" },
  { code: "GB", name: "المملكة المتحدة" }, { code: "IE", name: "أيرلندا" }, { code: "NL", name: "هولندا" },
  { code: "BE", name: "بلجيكا" }, { code: "LU", name: "لوكسمبورغ" }, { code: "CH", name: "سويسرا" },
  { code: "AT", name: "النمسا" }, { code: "IT", name: "إيطاليا" }, { code: "ES", name: "إسبانيا" },
  { code: "PT", name: "البرتغال" }, { code: "GR", name: "اليونان" }, { code: "CY", name: "قبرص" },
  { code: "MT", name: "مالطا" }, { code: "DK", name: "الدنمارك" }, { code: "SE", name: "السويد" },
  { code: "NO", name: "النرويج" }, { code: "FI", name: "فنلندا" }, { code: "IS", name: "آيسلندا" },
  { code: "EE", name: "إستونيا" }, { code: "LV", name: "لاتفيا" }, { code: "LT", name: "ليتوانيا" },
  { code: "CZ", name: "التشيك" }, { code: "SK", name: "سلوفاكيا" }, { code: "HU", name: "المجر" },
  { code: "RO", name: "رومانيا" }, { code: "BG", name: "بلغاريا" }, { code: "RS", name: "صربيا" },
  { code: "HR", name: "كرواتيا" }, { code: "SI", name: "سلوفينيا" }, { code: "BA", name: "البوسنة والهرسك" },
  { code: "ME", name: "الجبل الأسود" }, { code: "MK", name: "مقدونيا الشمالية" }, { code: "AL", name: "ألبانيا" },
  { code: "XK", name: "كوسوفو" }, { code: "MD", name: "مولدوفا" }, { code: "AD", name: "أندورا" },
  { code: "MC", name: "موناكو" }, { code: "SM", name: "سان مارينو" }, { code: "LI", name: "ليختنشتاين" },
  { code: "VA", name: "الفاتيكان" },
  // أفريقيا
  { code: "NG", name: "نيجيريا" }, { code: "ET", name: "إثيوبيا" }, { code: "KE", name: "كينيا" },
  { code: "TZ", name: "تنزانيا" }, { code: "UG", name: "أوغندا" }, { code: "GH", name: "غانا" },
  { code: "CI", name: "ساحل العاج" }, { code: "SN", name: "السنغال" }, { code: "ML", name: "مالي" },
  { code: "NE", name: "النيجر" }, { code: "TD", name: "تشاد" }, { code: "BF", name: "بوركينا فاسو" },
  { code: "GN", name: "غينيا" }, { code: "SL", name: "سيراليون" }, { code: "LR", name: "ليبيريا" },
  { code: "CM", name: "الكاميرون" }, { code: "CF", name: "جمهورية إفريقيا الوسطى" }, { code: "GA", name: "الغابون" },
  { code: "CG", name: "الكونغو" }, { code: "CD", name: "الكونغو الديمقراطية" }, { code: "AO", name: "أنغولا" },
  { code: "ZM", name: "زامبيا" }, { code: "ZW", name: "زيمبابوي" }, { code: "MZ", name: "موزمبيق" },
  { code: "MW", name: "مالاوي" }, { code: "NA", name: "ناميبيا" }, { code: "BW", name: "بوتسوانا" },
  { code: "ZA", name: "جنوب أفريقيا" }, { code: "LS", name: "ليسوتو" }, { code: "SZ", name: "إسواتيني" },
  { code: "MG", name: "مدغشقر" }, { code: "RW", name: "رواندا" }, { code: "BI", name: "بوروندي" },
  { code: "SS", name: "جنوب السودان" }, { code: "ER", name: "إريتريا" }, { code: "GM", name: "غامبيا" },
  { code: "GW", name: "غينيا بيساو" }, { code: "TG", name: "توغو" }, { code: "BJ", name: "بنين" },
  { code: "GQ", name: "غينيا الاستوائية" }, { code: "CV", name: "الرأس الأخضر" }, { code: "ST", name: "سان تومي وبرينسيبي" },
  { code: "SC", name: "سيشل" }, { code: "MU", name: "موريشيوس" },
  // الأمريكتان
  { code: "US", name: "الولايات المتحدة الأمريكية" }, { code: "CA", name: "كندا" }, { code: "MX", name: "المكسيك" },
  { code: "BR", name: "البرازيل" }, { code: "AR", name: "الأرجنتين" }, { code: "CL", name: "تشيلي" },
  { code: "PE", name: "بيرو" }, { code: "CO", name: "كولومبيا" }, { code: "VE", name: "فنزويلا" },
  { code: "EC", name: "الإكوادور" }, { code: "BO", name: "بوليفيا" }, { code: "PY", name: "باراغواي" },
  { code: "UY", name: "الأوروغواي" }, { code: "GY", name: "غيانا" }, { code: "SR", name: "سورينام" },
  { code: "PA", name: "بنما" }, { code: "CR", name: "كوستاريكا" }, { code: "NI", name: "نيكاراغوا" },
  { code: "HN", name: "هندوراس" }, { code: "SV", name: "السلفادور" }, { code: "GT", name: "غواتيمالا" },
  { code: "BZ", name: "بليز" }, { code: "CU", name: "كوبا" }, { code: "JM", name: "جامايكا" },
  { code: "HT", name: "هايتي" }, { code: "DO", name: "جمهورية الدومينيكان" }, { code: "TT", name: "ترينيداد وتوباغو" },
  { code: "BS", name: "جزر البهاما" }, { code: "BB", name: "بربادوس" },
  // أوقيانوسيا
  { code: "AU", name: "أستراليا" }, { code: "NZ", name: "نيوزيلندا" }, { code: "PG", name: "بابوا غينيا الجديدة" },
  { code: "FJ", name: "فيجي" },
]

/** تاريخ اليوم بصيغة ISO (YYYY-MM-DD) محلياً — القيمة الافتراضية لتاريخ الوفاة/الدفن. من جهة العميل فقط (راجع withDefaultDates في editorStore.ts). */
export function todayISO(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

// id بارامتر اختياري — افتراضياً crypto.randomUUID() (سلوك addRelativeGroup الحالي،
// يعمل من جهة العميل فقط استجابة لنقرة مستخدم فعلية، فلا خطر SSR هناك). مرّر id
// ثابتاً صراحةً عند الإنشاء ضمن الحالة الابتدائية للمتجر (createEmptyData في
// editorStore.ts) — راجع تعليق createEmptyRelativeGroup أسفل لسبب ذلك تحديداً.
export function createEmptyPerson(gender: Gender = "male", id: string = crypto.randomUUID()): Person {
  return {
    id,
    name: "",
    isDeceased: false,
    gender,
  }
}

/**
 * id بارامتر اختياري (افتراضياً crypto.randomUUID()) — **مرّره صراحةً بقيمة ثابتة
 * عند استعمال هذه الدالة داخل الحالة الابتدائية لمتجر Zustand** (createEmptyData
 * في editorStore.ts)، لا عند إضافة فئة قرابة فعلية بنقرة مستخدم (addRelativeGroup،
 * يبقى عشوائياً بأمان — يعمل من جهة العميل فقط بعد التحميل).
 *
 * السبب: `data: createEmptyData()` في تعريف متجر Zustand يُنفَّذ عند تقييم الوحدة
 * (module) — تقييم يحدث مرتين مستقلّتين تماماً: مرة على الخادم أثناء SSR لهذه
 * الصفحة (Client Component تُرسَم على الخادم أيضاً لبناء الـHTML الأولي)، ومرة على
 * المتصفح عند الـhydration. لو استعملت crypto.randomUUID() هنا، تنتج قيمتين
 * مختلفتين للفئات الستّ المُفعَّلة سلفاً (وأعضائها) بين الخادم والعميل — عطل
 * hydration mismatch حقيقي واجهناه فعلاً (aria-describedby عناصر dnd-kit تختلف
 * بين ما رسمه الخادم وما يحسبه العميل، ولا يُصلَح تلقائياً: "This won't be patched
 * up"). معرّف ثابت مشتقّ من categoryKey نفسه بلا عشوائية يحلّ هذا جذرياً (نفس
 * القيمة حتماً في كل بيئة) بلا خطر تصادم — فئة واحدة فقط من كل نوع من هذه الستّ
 * موجودة عند التهيئة الابتدائية.
 */
export function createEmptyRelativeGroup(categoryKey: RelativeCategoryKey, id: string = crypto.randomUUID()): RelativeGroup {
  return {
    id,
    categoryKey,
    // فئة "الوالدين" حالة خاصة: تُنشأ بعضوين جاهزين (أب/أم) دائماً. بقية الفئات
    // تبدأ بعضو واحد جاهز للتعديل مباشرة (لا زر "إضافة اسم" فارغ) — بجنس محسوم من
    // FIXED_GENDER_BY_CATEGORY إن كانت الفئة ثابتة الجنس، وإلا "male" افتراضياً
    // (فئة مختلطة كـgrandchildren، يختار المستخدم جنس كل عضو بنفسه).
    // أعضاء هذه الفئة يرثون معرّفاً مشتقّاً من id الفئة نفسها (لا عشوائياً) عند
    // تمرير id ثابت أعلاه — لنفس سبب ثبات id الفئة تماماً.
    members:
      categoryKey === "parents"
        ? [createEmptyPerson("male", `${id}-father`), createEmptyPerson("female", `${id}-mother`)]
        : [createEmptyPerson(FIXED_GENDER_BY_CATEGORY[categoryKey] ?? "male", `${id}-member`)],
  }
}

/**
 * فئات قرابة لا معنى لها لفقيد/ة عازب/ة لم يتزوّج قط (بلا زوج/ة أو أبناء) — تُخفى
 * حين deceased.isSingle مفعّل، من قائمة "إضافة فئة قرابة" ومن العرض/الطباعة معاً.
 * "husband"/"wives" مُدرجتان معاً (لا واحدة فقط) لتغطية عزوبية كلا الجنسين — راجع
 * CATEGORY_REQUIRES_DECEASED_GENDER أعلاه لفلترة الجنس المطلوب أصلاً لكل منهما.
 */
export const SINGLE_HIDDEN_RELATIVE_CATEGORIES: RelativeCategoryKey[] = [
  "wives", "husband", "sons", "daughters", "grandchildren", "co_inlaws",
]

/** الفئة المهملة inlaws_sisters غائبة عن القائمة، فتأخذ موضع الفئة التي حلّت محلّها. */
const categoryRank = (key: RelativeCategoryKey) =>
  RELATIVE_CATEGORY_OPTIONS.findIndex((o) => o.key === (key === "inlaws_sisters" ? "co_inlaws" : key))

/**
 * يُدرج فئة جديدة بعد آخر فئة تسبقها أو تساويها في ترتيب RELATIVE_CATEGORY_OPTIONS،
 * فلا يتبع ترتيب النعوة ترتيب الإضافة. الفئات الموجودة لا تُعاد مرتّبة، فيبقى أي
 * ترتيب يدوي بالسحب كما هو.
 */
export function insertRelativeGroup(groups: RelativeGroup[], group: RelativeGroup): RelativeGroup[] {
  const rank = categoryRank(group.categoryKey)
  const index = groups.findLastIndex((g) => categoryRank(g.categoryKey) <= rank) + 1
  return [...groups.slice(0, index), group, ...groups.slice(index)]
}

/**
 * يعيد فئات النعوة إلى ترتيب RELATIVE_CATEGORY_OPTIONS ما لم يرتّبها المستخدم بالسحب.
 * يُطبَّق عند فتح نعوة محفوظة، فتأخذ النعوات المكتوبة قبل تغيير الترتيب الترتيبَ الحالي
 * بلا إعادة كتابتها. يعيد الكائن نفسه إن لم يتغيّر شيء.
 */
export function withAutoRelativesOrder(data: ObituaryData): ObituaryData {
  if (data.relativesOrderManual) return data
  const relatives = [...data.relatives].sort((a, b) => categoryRank(a.categoryKey) - categoryRank(b.categoryKey))
  return relatives.every((g, i) => g === data.relatives[i]) ? data : { ...data, relatives }
}

/** بيانات عرض أولية — إعادة بناء تقريبية لبنية المرفق الأول (الحاج محمود شهاب) لتغذية الكانفاس أثناء التطوير. */
export const SAMPLE_OBITUARY_DATA: ObituaryData = {
  deceased: {
    gender: "male",
    name: "محمود محمد شهاب",
    honorific: "الحاج",
    deathDateISO: "2026-03-24",
    hijriOffsetDays: 0,
    country: "لبنان",
    quranVerseId: "nafs-mutmainna",
    hasBasmala: false,
    hasInnaLillah: false,
  },
  funeral: {
    processionFrom: "منزله الكائن في محلة رأس بيروت، الروشة، شارع رفيق أرسلان، بناية شهاب، الطابق الأول",
    prayerLocation: "مسجد الشهداء",
    // "عصر" فقط — لا تُضِف اسم اليوم هنا: funeralSentence() في render.ts يحسب اسم
    // اليوم تلقائياً من deathDateISO/burialDateISO ويُلحقه بالجملة بنفسه؛ وضعه هنا
    // أيضاً ينتج تكراراً حرفياً ("عصر يوم الثلاثاء يوم الثلاثاء") — كان عطلاً حقيقياً
    // صادفناه في بيانات هذه العيّنة تحديداً (تاريخها يصادف يوم ثلاثاء أيضاً).
    prayerTimeNote: "عصر",
    burialLocation: "جبانة الثرى",
    condolencesGeneral: "تُقبل التعازي قبل الدفن وبعده في منزل الفقيد",
    condolencesMen: "في مسجد الحمراء، قاعة المرحوم الحاج عبد اللطيف عيتاني، بين صلاتي العصر والمغرب",
    condolencesWomen: "في مسجد الحمراء، قاعة المرحوم الحاج عبد اللطيف عيتاني، بين صلاتي العصر والمغرب",
  },
  relatives: [
    {
      id: "parents",
      categoryKey: "parents",
      members: [
        { id: "father", name: "محمد شهاب", honorific: "الحاج", isDeceased: true, gender: "male" },
        { id: "mother", name: "خديجة عيتاني", honorific: "الحاجة", isDeceased: true, gender: "female" },
      ],
    },
    {
      id: "wives",
      categoryKey: "wives",
      members: [
        { id: "w1", name: "سميرة زكريا نعوس", honorific: "الحاجة", isDeceased: true, gender: "female" },
        { id: "w2", name: "ناريمان دعبول", honorific: "الحاجة", isDeceased: false, gender: "female" },
      ],
    },
    {
      id: "sons",
      categoryKey: "sons",
      members: [
        { id: "s1", name: "كمال", isDeceased: false, gender: "male", spouseName: "رلى دوغان", spouseHonorific: "الحاجة" },
        { id: "s2", name: "محمد", isDeceased: false, gender: "male", spouseName: "حليمة الزعبي", spouseHonorific: "" },
      ],
    },
    {
      id: "daughters",
      categoryKey: "daughters",
      members: [
        { id: "d1", name: "هنا", isDeceased: false, gender: "female", spouseName: "توفيق شهاب", spouseHonorific: "الحاج" },
        { id: "d2", name: "ندى", isDeceased: false, gender: "female", spouseName: "فؤاد نجار", spouseHonorific: "الحاج" },
        { id: "d3", name: "نهاد", isDeceased: false, gender: "female", spouseName: "عبد الرحمن عيتاني", spouseHonorific: "الحاج" },
        { id: "d4", name: "رجاء", isDeceased: false, gender: "female", spouseName: "فوزي فاخوري", spouseHonorific: "الحاج" },
        { id: "d5", name: "زينه", isDeceased: false, gender: "female", spouseName: "سليم حمندي", spouseHonorific: "الحاج" },
        { id: "d6", name: "حورية", isDeceased: false, gender: "female", spouseName: "زياد عيتاني", spouseHonorific: "الحاج" },
      ],
    },
    {
      id: "brothers",
      categoryKey: "brothers",
      members: [
        { id: "b1", name: "ابراهيم", honorific: "الحاج", isDeceased: false, gender: "male" },
        { id: "b2", name: "أحمد", honorific: "الحاج", isDeceased: true, gender: "male" },
        { id: "b3", name: "عبدالله", honorific: "الحاج", isDeceased: true, gender: "male" },
      ],
    },
    {
      id: "sisters",
      categoryKey: "sisters",
      members: [
        { id: "si1", name: "يسر", honorific: "الحاجة", isDeceased: false, gender: "female" },
        { id: "si2", name: "سعاد", honorific: "الحاجة", isDeceased: true, gender: "female" },
        { id: "si3", name: "خانم", honorific: "الحاجة", isDeceased: true, gender: "female" },
        { id: "si4", name: "نجاح", honorific: "الحاجة", isDeceased: false, gender: "female" },
        { id: "si5", name: "هدى", honorific: "الحاجة", isDeceased: false, gender: "female" },
      ],
    },
  ],
  format: {
    numerals: "arabic-indic",
    months: "levantine",
    dateOrder: "hijri-first",
  },
  templateId: "royal-monogram",
  // مثبَّت يدوياً (لا مُشتَقاً تلقائياً من الأقارب أعلاه) للحفاظ على مطابقة هذه
  // البيانات التجريبية حرفياً للمرفق المرجعي الأصلي (بعض هذه العائلات — حكيم،
  // طبارة — لا تقابل قريباً بعينه في القائمة أعلاه، بل معارف/أصهار غير مُفصَّلين).
  customTexts: {
    familiesLine: "الراضون بقضاء الله وقدره: آل شهاب وحكيم ودعبول ونعوس وعيتاني ونجار وفاخوري وحمندي والزعبي وطبارة",
  },
}
