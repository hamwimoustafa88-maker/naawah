// أنواع بيانات النعوة — النموذج المصدري الوحيد الذي يشتق منه كل نص في الصفحة.

export type Gender = "male" | "female"

export type NumeralSystem = "arabic-indic" | "western"
export type MonthStyle = "levantine" | "egyptian"
export type DateOrder = "hijri-first" | "gregorian-first"

/**
 * موضع/تكبير صورة داخل إطار ثابت الأبعاد (object-fit: cover كأساس، ثم تكبير/تحريك
 * إضافيان فوقه). offsetXFrac/offsetYFrac كسور من عرض/طول الإطار نفسه (لا بكسل
 * مطلق) — محايدة تماماً تجاه الحجم الفعلي للإطار وقت العرض. راجع lib/obituary/photoCrop.ts.
 */
export interface PhotoCrop {
  /** ١ = الحد الأدنى (الصورة تملأ الإطار تماماً بلا هامش تحريك) — لا حدّ تحريك عنده. */
  zoom: number
  offsetXFrac: number
  offsetYFrac: number
}

/** شخص واحد — الفقيد نفسه، أو أحد أقاربه. */
export interface Person {
  id: string
  name: string
  /** الحاج، الدكتور، المهندس، الشيخ العلامة، العميد المتقاعد… */
  honorific?: string
  isDeceased: boolean
  gender: Gender
  spouseName?: string
  spouseHonorific?: string
  /** الزوج/ة متوفى/ة أيضاً (يُذكر كـ"المرحوم/ة") */
  spouseIsDeceased?: boolean
  /** لقريبة توفي زوجها فقط: "زوجة المرحوم" (الافتراضي) أو "أرملة المرحوم". */
  widowStyle?: "زوجة" | "أرملة"
}

/**
 * مفاتيح فئات القرابة الثابتة — النص المعروض يُشتق من هذه عبر grammar.ts.
 * "parents" فئة واحدة تضمّ الأب والأم معاً (بدل فئتين منفصلتين) — كل منهما عضو
 * بجنسه الخاص داخل نفس المجموعة، ويُفصلان مجدداً إلى سطرين عند الطباعة
 * (راجع relativesBlocks في render.ts).
 */
export type RelativeCategoryKey =
  | "parents"
  | "wives"
  | "husband"
  | "sons"
  | "daughters"
  | "brothers"
  | "sisters"
  | "grandchildren"
  | "uncles_paternal"
  | "uncles_maternal"
  | "aunts_paternal"
  | "aunts_maternal"
  | "cousins_paternal"
  | "cousins_maternal"
  | "nephews_brothers"
  | "nephews_sisters"
  | "inlaws_sons"
  | "inlaws_daughters"
  /** مهملة: لم تعد تُعرض في قائمة الإضافة (حلّت محلّها co_inlaws)، وتبقى لطباعة النعوات المحفوظة قبلها. */
  | "inlaws_sisters"
  /** عدلاؤه/عدلاؤها */
  | "co_inlaws"
  | "custom"

export interface RelativeGroup {
  id: string
  categoryKey: RelativeCategoryKey
  /** يُستعمل فقط حين categoryKey === "custom" */
  customLabel?: string
  members: Person[]
}

export type PhotoCorners = "soft" | "round" | "oval"

export interface DeceasedInfo {
  gender: Gender
  name: string
  honorific?: string
  /** لقب أو كنية تُطبع تحت الاسم بخط أصغر ("أبو محمد") — غير honorific الذي يسبق الاسم ("الحاج"). */
  nickname?: string
  /**
   * عازب/عازبة — لم يتزوّج قط. تُخفي فئات القرابة التي لا معنى لها بلا زواج/أبناء
   * (الزوجات/الزوج، الأبناء، البنات، الأحفاد) من قائمة "إضافة فئة قرابة" ومن العرض
   * والطباعة أيضاً — بلا حذف بياناتها إن كانت مُدخَلة سلفاً (إلغاء التفعيل يُعيدها
   * كما كانت). راجع SINGLE_HIDDEN_RELATIVE_CATEGORIES في defaults.ts وvisibleRelativeGroups
   * في render.ts.
   */
  isSingle?: boolean
  /** إن كانت الفقيدة أنثى وزوجها متوفى: "حرم المرحوم …" */
  spouseName?: string
  spouseHonorific?: string
  spouseIsDeceased?: boolean
  /**
   * صيغة سطر الهوية لفقيدة زوجها متوفٍّ. "زوجة"/"أرملة" كلاهما مستعمل فعلياً في
   * نعوات حقيقية. "حرم المغفور له" صيغة تقليدية تُغني عن ذكر "المرحوم" لاحقاً —
   * العبارة نفسها تحمل معنى الوفاة، فلا تُكرَّر (راجع identityLine في render.ts).
   */
  widowStyle?: "زوجة" | "أرملة" | "حرم المغفور له"
  /**
   * إظهار تاريخ ومكان الوفاة معاً كسطر في النعوة (بنفس نمط showBirthInfo أسفل) —
   * إن أُلغي، الحقلان أدناه مخفيّان من واجهة التحرير ومحفوظان لكن غير مطبوعين.
   * قبل هذا الحقل، كان مكان الوفاة يُطبع دائماً بلا أي تحكّم (وتاريخ الوفاة لا
   * يُطبع إطلاقاً) — عطل حقيقي واجهناه (راجع identityLine في render.ts).
   */
  showDeathInfo?: boolean
  /** مكان الوفاة إن اختلف عن مكان الإقامة، مثل: "كاليفورنيا" → "المتوفى/المتوفاة في كاليفورنيا" */
  deathPlaceNote?: string
  deathDateISO: string
  /** إزاحة يدوية بالأيام للتحويل الهجري (±) */
  hijriOffsetDays: number
  /** إظهار معلومات الميلاد (بلد الأصل + التاريخ) كسطر في النعوة — إن أُلغي، الحقلان أدناه محفوظان لكن غير مطبوعين. */
  showBirthInfo?: boolean
  birthDateISO?: string
  /** بلد المولد الأصلي — يظهر فقط إن showBirthInfo مفعّل، ومنفصل عن بلد الوفاة (للإحصاءات). */
  birthCountry?: string
  country: string
  quranVerseId?: string
  /** مضاعف حجم المخطوطة القرآنية الرئيسية — تكبير/تصغير يدوي بخطوات ١٠٪ (افتراضياً ١). */
  quranVerseScale?: number
  /**
   * نص حر يستبدل الآية القرآنية أعلى النعوة — يُستعمل فقط حين quranVerseId === "custom".
   * يُعرض كنص حيّ (لا صورة) بخط فني قابل للاختيار عبر customTopTextFontFamily، مستقل
   * تماماً عن bodyFontFamily ونمط الاسم. راجع Calligraphy.tsx (customText prop).
   */
  customTopText?: string
  /** خط النص المخصص أعلاه — cssVar من نفس كتالوج TEXT_FONT_OPTIONS (lib/textFonts.ts)
   * المستعمل في "إعدادات النصوص". فارغ/غائب يعني استعمال خط المخطوطة الافتراضي للقالب. */
  customTopTextFontFamily?: string
  hasBasmala: boolean
  /** مضاعف حجم البسملة (٠.٨-١.٢، افتراضياً ١) — نفس نمط quranVerseScale. */
  basmalaScale?: number
  hasInnaLillah: boolean
  /** مضاعف حجم علامة "إنّا لله وإنّا إليه راجعون" الختامية (٠.٨-١.٢، افتراضياً ١). */
  innaLillahScale?: number
  /**
   * عبارة الترحّم الظاهرة مباشرة فوق اسم الفقيد — "المرحوم/ة" (افتراضي) أو
   * "الشهيد/ة" أو نص حر (`marhoomCustomText`) عند "custom"، أو بلا عبارة إطلاقاً عند
   * "none". راجع marhoomWord في render.ts.
   */
  marhoomStyle?: "marhoom" | "shaheed" | "custom" | "none"
  marhoomCustomText?: string
  /**
   * تكبير عبارة الترحّم ("المرحوم" مثلاً) لتصبح بنفس حجم اسم الفقيد — افتراضياً
   * أصغر بكثير (١.١٥em ثابت). زر تبديل واحد في (١. بيانات الفقيد)، لا حقل مقاس
   * حرّ — إمّا الحجم الصغير المعتاد أو مطابقة حجم الاسم بالضبط. راجع nameSizeEm
   * في ObituaryBlocks.tsx (المستعمل هنا أيضاً حين مفعّل).
   */
  marhoomEnlarged?: boolean
  /**
   * صورة الفقيد كـ data URL (base64). تُعرض دائماً داخل إطار ثابت طولي ٧×١٠سم
   * (object-fit: cover — لا contain) بصرف النظر عن اتجاه الصورة الأصلية (عرضية
   * أو طولية)، مع تحكّم المستخدم بالتكبير/التحريك داخل الإطار عبر photoCrop.
   * راجع PhotoUpload.tsx (التعديل التفاعلي) وObituaryBlocks.tsx (العرض النهائي)
   * وlib/obituary/photoCrop.ts (الحساب المشترك).
   *
   * ⚠️ **لم تعد هذه الصورة محصورة بالمتصفح** منذ إضافة أرشفة Google Drive: عند كل
   * تصدير فعلي (PNG/PDF/مشاركة)، تُرسَل صورة النعوة الكاملة (وهذه الصورة مدموجة
   * فيها) إلى /api/archive ثم إلى Drive — راجع lib/export/archive.ts. لا تُعِد
   * كتابة هذا التعليق إلى "لا تُرسل لأي خادم" بلا إزالة تلك الأرشفة فعلياً أولاً.
   */
  photoDataUrl?: string
  /**
   * موضع/تكبير صورة الفقيد داخل الإطار الثابت — يُنشأ افتراضياً (DEFAULT_PHOTO_CROP)
   * عند أول رفع، ويُحدَّث من سحب/تصغير المستخدم في PhotoUpload.tsx. الإزاحة كسور
   * من أبعاد الإطار (لا بكسل مطلق) لتبقى صحيحة بصرياً بصرف النظر عن حجم الإطار
   * الفعلي وقت العرض (معاينة المحرّر مقابل الكانفاس المصغَّر بـauto-fit).
   */
  photoCrop?: PhotoCrop
  /**
   * مضاعف حجم إطار الصورة على الصفحة (زر +/- بخطوات ١٠٪ في PhotoUpload.tsx) —
   * منفصل تماماً عن PhotoCrop.zoom (ذاك يكبّر محتوى الصورة داخل إطار ثابت، هذا
   * يكبّر الإطار نفسه). راجع PHOTO_SIZE_SCALE_* في lib/obituary/photoCrop.ts.
   */
  photoSizeScale?: number
  /** شكل حواف إطار الصورة — غائب = حواف مستقيمة. راجع PHOTO_CORNERS في lib/obituary/photoCrop.ts. */
  photoCorners?: PhotoCorners
  /**
   * تخطيط الصورة: **معطَّل افتراضياً** (undefined يُعامل كـfalse — طُلب صراحةً أن
   * تكون الصورة متوسِّطة فوق الاسم افتراضياً، لا جانب النص) — الصورة جهة اليسار
   * والنص (جملة النعي + سطر الترحّم + المرحوم + الاسم) جهة اليمين في صفّ واحد،
   * بدل الاستهلاك الرأسي للمساحة الذي يُفعِّل تصغير auto-fit بسرعة أكبر. تفعيله
   * يستبدل التخطيط المتوسِّط/المكدَّس الرأسي الافتراضي. راجع ObituaryBlocks.tsx.
   */
  photoSideBySide?: boolean
}

/** موعد ومكان التعزية — نصّه المطبوع يُركَّب في condolenceLines (render.ts). */
export interface CondolenceDetails {
  /** غائب = اليوم التالي للوفاة، "" = حذفه المستخدم. */
  firstDateISO?: string
  /** غائب = ثاني يوم بعد الوفاة، "" = حذفه المستخدم (تعزية يوم واحد). */
  secondDateISO?: string
  hallName?: string
  venue?: string
  timeNote?: string
  /** ساعات محددة (timeFrom/timeTo بصيغة HH:MM) بدل timeNote. */
  byHours?: boolean
  timeFrom?: string
  timeTo?: string
}

export interface FuneralInfo {
  institutionHeader?: string
  /** خط عريض للجهة الناعية — افتراضياً مفعّل (undefined يُعامل كـ true)، قابل للإلغاء. */
  institutionHeaderBold?: boolean
  processionFrom?: string
  prayerLocation: string
  prayerTimeNote?: string
  /** تاريخ الدفن/الصلاة — قد يختلف عن تاريخ الوفاة. افتراضياً تاريخ اليوم. */
  burialDateISO?: string
  burialLocation?: string
  condolencesGeneral?: string
  /** التعزية بمكان واحد للرجال والنساء معاً — إن مفعّل، حقول الرجال وحدها تُستعمل بعنوان "للرجال والنساء". */
  condolencesShared?: boolean
  /** نص حر يلي الموعد والمكان — كان الحقل الوحيد قبل condolencesMenDetails. */
  condolencesMen?: string
  condolencesWomen?: string
  /** غائبة في النعوات المحفوظة قبل إضافتها: يُطبع نصّها الحر وحده بلا أيام مقترحة. */
  condolencesMenDetails?: CondolenceDetails
  condolencesWomenDetails?: CondolenceDetails
  /**
   * إطار (stroke) مربع حول قسم "التشييع والصلاة والدفن والتعزية" بالكامل (من
   * جملة التشييع حتى نهاية التعزية، بلا "ملاحظات إضافية")، لتركيز الانتباه على
   * المعلومات المهمة. مفعّل افتراضياً (undefined يُعامل كـ true) — راجع
   * ObituaryBlocks.tsx للتطبيق الفعلي.
   */
  emphasizeFuneralBox?: boolean
  /** خط عريض لكامل نص التشييع والصلاة والدفن والتعزية (محتوى المربع). */
  funeralBoxBold?: boolean
  extraNotes?: string
  /** بلا هذا الحقل: يُستعمل اقتراح القالب الافتراضي (template.showPrintFooter). */
  printFooterEnabled?: boolean
  /** تكبير النص وتوزيع المسافات تلقائياً لملء الصفحة في النعوة القصيرة (undefined يُعامل كـ true) — راجع useAutoFit.ts. */
  autoFillPage?: boolean
  /** خط فاصل زخرفي إضافي فوق الفقرات الثلاث الأخيرة الثابتة أسفل الصفحة. */
  extraDividerLine?: boolean
  /** إلحاق "وعموم أهالي {areaResidentsName}" بآخر سطر العائلات. */
  includeAreaResidents?: boolean
  areaResidentsName?: string
  /** إلحاق "وأنسبائهم" بعد العائلات. */
  includeInlaws?: boolean
  /** كلمة حرة تختم سطر العائلات، تُطبع بعدها نقطة. */
  familiesClosing?: string
}

/**
 * مفاتيح النصوص الثابتة القابلة للتخصيص — كل مفتاح يقابل جملة واحدة مبنية على
 * جنس الفقيد افتراضياً، ويمكن للمستخدم استبدالها بنص حرّ من "نصوص مخصّصة".
 * إضافة سطر قابل للتخصيص جديد = مفتاح واحد هنا + دالة تقرأه في render.ts.
 */
export type CustomTextKey = "mourningLine" | "closingDua" | "printFooterText" | "familiesLine"

export interface FormatPrefs {
  numerals: NumeralSystem
  months: MonthStyle
  dateOrder: DateOrder
}

/** تخصيص خط ووزن اسم الفقيد تحديداً — يتجاوز خط/حجم القالب الافتراضي إن حُدِّد. */
export interface NameStyleOverride {
  fontFamily?: string
  /** مضاعف حجم بالنسبة لحجم الاسم الافتراضي في القالب (1 = بلا تغيير). */
  sizeMultiplier?: number
  bold?: boolean
}

export interface RelativeNameStyle {
  bold?: boolean
  underline?: boolean
}

export type PhotoCardTextId = "verse" | "intro" | "title" | "name" | "about" | "death" | "funeral" | "dua"
/** نص حرّ أضافه المستخدم. رقمه ثابت، ومنه مكانه الأول في البطاقة. */
export type PhotoCardExtraId = `extra-${number}`
export type PhotoCardItemId = "photo" | PhotoCardTextId | PhotoCardExtraId

/** تعديل المستخدم لعنصر واحد في البطاقة، وكل حقل غائب يعني التصميم الأصلي. */
export interface PhotoCardItem {
  /** إزاحة عن مكانه الأصلي ببكسل البطاقة (راجع CARD_WIDTH_PX). */
  dx?: number
  dy?: number
  scale?: number
  /** أقصى عرض للسطر ببكسل البطاقة. للنصوص فقط. */
  width?: number
  text?: string
  hidden?: boolean
  /** للمخطوطة وحدها: "basmala" أو معرّف من QURAN_VERSES، أو "custom" لكتابة حرّة في text. غائب = «إنّا لله». */
  verseId?: string
}

export type PhotoCardGeometry = Pick<PhotoCardItem, "dx" | "dy" | "scale" | "width">

/** بطاقة صورة الفقيد: تصميم مستقل يُرسل مع النعوة (راجع lib/photoCard). لا يُطبع في النعوة. */
export interface PhotoCard {
  items?: Partial<Record<PhotoCardItemId, PhotoCardItem>>
  /** شكل البطاقة (راجع lib/photoCard/templates.ts). غائب = الأول. */
  templateId?: string
  /** أماكن العناصر ومقاساتها في الأشكال الأخرى، تعود حين يعود المستخدم إلى شكلها. */
  layouts?: Record<string, Partial<Record<PhotoCardItemId, PhotoCardGeometry>>>
  /** صورة للبطاقة وحدها. غائبة = صورة الفقيد في النعوة. */
  photoDataUrl?: string
  photoCrop?: PhotoCrop
  /** غائب = أبيض وأسود. */
  colorPhoto?: boolean
}

export interface ObituaryData {
  deceased: DeceasedInfo
  funeral: FuneralInfo
  relatives: RelativeGroup[]
  /** رتّب المستخدم الفئات بنفسه بالسحب، فلا يُعاد ترتيبها تلقائياً (راجع withAutoRelativesOrder). */
  relativesOrderManual?: boolean
  format: FormatPrefs
  /** نسخة من نعوة محفوظة — يميّزها في «النعوات السابقة» عن الأصل بالاسم نفسه. لا يُطبع. */
  isCopy?: boolean
  templateId: string
  /** تخصيص حرّ لأي من CustomTextKey — إن غاب المفتاح يُستعمل النص المحسوب افتراضياً. */
  customTexts?: Partial<Record<CustomTextKey, string>>
  /** النص التلقائي وقت تخصيص كل نص، لكشف ما تغيّر بعده (راجع customTexts.ts). لا يُطبع. */
  customTextBases?: Partial<Record<CustomTextKey, string>>
  /** خط جميع نصوص النعوة (عدا اسم الفقيد الذي له تحكّمه الخاص عبر nameStyle) —
   * إن غاب يُستعمل tokens.bodyFont الخاص بالقالب المختار. */
  bodyFontFamily?: string
  nameStyle?: NameStyleOverride
  /** تنسيق أسماء الأقارب وأزواجهم في النعوة — لا يشمل اسم الفقيد ولا الصفات والروابط. */
  relativeNameStyle?: RelativeNameStyle
  photoCard?: PhotoCard
}
