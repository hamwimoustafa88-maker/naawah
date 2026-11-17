// مصدر وحيد فعلي لهوية الموقع في كل روابط/بيانات السيو (metadataBase، sitemap.ts،
// robots.ts، JSON-LD، صفحات المحتوى الجديدة). عدّل هنا فقط إن تغيّر النطاق أو الاسم
// أو الكلمات المفتاحية مستقبلاً — لا تُكرِّر هذه القيم حرفياً في ملف آخر.
//
// (كان `SITE_URL` مكرَّراً حرفياً في ٤ ملفات رغم تعليق قديم في layout.tsx يدّعي أنه
// "مصدر وحيد" — هذا الملف يجعل الادّعاء صحيحاً فعلاً.)

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://enaawah.scouthub.dev"

export const SITE_NAME = "النعوة الإلكترونية"

export const SITE_DESCRIPTION =
  "أنشئ نعوة إلكترونية عربية إسلامية وقورة خلال دقائق: ٧ قوالب احترافية، وصياغة تلقائية للأقارب، وتصدير PNG وPDF جاهز للطباعة. مجاناً وبلا تسجيل."

export const SITE_TITLE_DEFAULT = `${SITE_NAME} | مولّد نعوات إسلامية احترافية مجاناً`

export const GITHUB_URL = "https://github.com/hamwimoustafa88-maker/naawah"

export const SCOUTHUB_URL = "https://scouthub.dev/"

/** صفحة هذا المشروع على موقع المختبر: رابط إليها من كل صفحة يساعد Google على ربط الموقعين وفهرستها. */
export const SCOUTHUB_PROJECT_URL = "https://scouthub.dev/projects/enaawah/"

export const LICENSE_URL = "https://www.gnu.org/licenses/gpl-3.0.html"

/** حسابات ScoutHub الرسمية على الشبكات الاجتماعية. */
export const SOCIAL_URLS = {
  linkedin: "https://www.linkedin.com/company/scouthub-lab/",
  youtube: "https://www.youtube.com/@ScoutHubLab",
  facebook: "https://www.facebook.com/profile.php?id=61595883873134",
  instagram: "https://www.instagram.com/scouthub.lab/",
  telegram: "https://t.me/scouthublab",
  threads: "https://www.threads.com/@scouthub.lab",
}

/** كلمات مفتاحية عامة للموقع ككل (تُستعمل في layout.tsx). لكل صفحة محتوى جديدة
 * (قالب/دليل/آية) كلماتها الخاصة الأضيق عبر `generateMetadata` الخاص بها. */
export const SITE_KEYWORDS = [
  "نعوة إلكترونية", "نعي إلكتروني", "تصميم نعوة", "مولد نعوات",
  "نعوة إسلامية", "إنشاء نعوة أونلاين", "نعوة PDF", "نعي عربي",
  "قوالب نعوة", "نعوة مجانية",
  "نعوة مفتوحة المصدر", "برنامج نعوة مجاني", "صدقة جارية",
]

/** رابط مطلق من مسار نسبي — يُبنى على SITE_URL دائماً (بلا شرطة مائلة زائدة). */
export function absoluteUrl(path: string): string {
  return new URL(path, SITE_URL).toString()
}
