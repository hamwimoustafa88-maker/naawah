// كتالوج الخطوط العربية القابلة للاختيار من "إعدادات النصوص" — يُستهلَك لكل من
// خط جميع النصوص (bodyFontFamily) وخط اسم الفقيد تحديداً (nameStyle.fontFamily)
// معاً. نوعان: خطوط مستضافة ذاتياً عبر next/font/google (layout.tsx)، وخطوط نظام
// (system) تُقرأ من جهاز المستخدم نفسه لأن تراخيصها تمنع استضافتها. كلها تُعرض
// بمحرك تشكيل المتصفح، والملف المصدَّر صورة فيبقى الشكل كما هو لدى أي مستلم.

export type DevicePlatform = "apple" | "android" | "other"

export interface TextFontOption {
  id: string
  label: string
  /** قيمة font-family كاملة — متغيّر next/font، أو قائمة خطوط لخطوط النظام. */
  cssVar: string
  /** لا يظهر في القائمة إلا على هذا النوع من الأجهزة. */
  platform?: DevicePlatform
  /** خط مكتبي غير موجود على أندرويد، فيُعرض هناك بالبديل المستضاف الذي يليه في cssVar. */
  substitutedOnAndroid?: boolean
  /** مُزال من القائمة لأنه مكرّر الشكل أو يُرسم بالأحمر؛ باقٍ للنعوات المحفوظة التي اختارته. */
  retired?: boolean
}

/** "other" على الخادم: القائمة مغلقة عند أول رسم، فلا فرق ظاهر قبل الترطيب. */
export function detectPlatform(userAgent: string): DevicePlatform {
  if (/Android/i.test(userAgent)) return "android"
  // iPadOS يعرّف نفسه بأنه Macintosh، وmacOS يحمل الخط العربي نفسه.
  if (/iPhone|iPad|iPod|Macintosh/i.test(userAgent)) return "apple"
  return "other"
}

export function visibleFontOptions(platform: DevicePlatform, selected: string): TextFontOption[] {
  return TEXT_FONT_OPTIONS.filter(
    (f) => f.cssVar === selected || (!f.retired && (!f.platform || f.platform === platform))
  )
}

// الأسماء بالإنجليزية عمداً (لا نظائرها العربية) — بطلب صريح: هي الأسماء الفعلية
// للخطوط كما تُعرف بها عالمياً (مطابقة لاسم كل خط في Google Fonts حرفياً)، فيسهل
// على المستخدم تمييزها والبحث عنها لاحقاً، بدل تسميات عربية مترجمة قد تختلف تفسيرها.
export const TEXT_FONT_OPTIONS: TextFontOption[] = [
  // system-ui هو SF Arabic على أجهزة آبل، وخط الجهاز نفسه على أندرويد.
  { id: "iphone", label: "iPhone (SF Arabic)", cssVar: "system-ui, -apple-system, sans-serif", platform: "apple" },
  { id: "android", label: "Android", cssVar: "system-ui, Roboto, sans-serif", platform: "android" },
  { id: "arial", label: "Arial", cssVar: "Arial, var(--font-noto-sans-arabic), sans-serif", substitutedOnAndroid: true },
  { id: "times", label: "Times New Roman", cssVar: "'Times New Roman', var(--font-scheherazade), serif", substitutedOnAndroid: true },
  { id: "amiri", label: "Amiri", cssVar: "var(--font-amiri)" },
  { id: "amiri-quran", label: "Amiri Quran", cssVar: "var(--font-amiri-quran)", retired: true },
  { id: "scheherazade", label: "Scheherazade New", cssVar: "var(--font-scheherazade)" },
  { id: "tajawal", label: "Tajawal", cssVar: "var(--font-tajawal)" },
  { id: "cairo", label: "Cairo", cssVar: "var(--font-cairo)" },
  { id: "almarai", label: "Almarai", cssVar: "var(--font-almarai)" },
  { id: "alexandria", label: "Alexandria", cssVar: "var(--font-alexandria)" },
  { id: "ibm-plex-arabic", label: "IBM Plex Sans Arabic", cssVar: "var(--font-ibm-plex-arabic)" },
  { id: "noto-naskh", label: "Noto Naskh Arabic", cssVar: "var(--font-noto-naskh)" },
  { id: "reem-kufi-plain", label: "Reem Kufi", cssVar: "var(--font-reem-kufi-plain)" },
  { id: "reem-kufi", label: "Reem Kufi Ink", cssVar: "var(--font-reem-kufi)", retired: true },
  { id: "aref-ruqaa-plain", label: "Aref Ruqaa", cssVar: "var(--font-aref-ruqaa-plain)" },
  { id: "aref-ruqaa", label: "Aref Ruqaa Ink", cssVar: "var(--font-aref-ruqaa)", retired: true },
  { id: "el-messiri", label: "El Messiri", cssVar: "var(--font-el-messiri)" },
  { id: "lalezar", label: "Lalezar", cssVar: "var(--font-lalezar)" },
  { id: "markazi", label: "Markazi Text", cssVar: "var(--font-markazi)" },
]
