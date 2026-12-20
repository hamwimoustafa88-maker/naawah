// حساب مشترك لتكبير/تحريك صورة الفقيد داخل إطارها الثابت الطولي — يستهلكه كل من
// PhotoUpload.tsx (التعديل التفاعلي: سحب + شريط تكبير) وObituaryBlocks.tsx (العرض
// النهائي في الكانفاس). حساب واحد هنا يضمن مطابقة معاينة المحرّر للنتيجة المصدَّرة
// بالضبط — لا صيغتين منفصلتين قد تنحرفان عن بعضهما لاحقاً.
//
// الفكرة: <img> بحجم ١٠٠٪×١٠٠٪ من إطار overflow:hidden مع object-fit:cover يملأ
// الإطار تماماً بصرف النظر عن اتجاه الصورة الأصلية (عرضية/طولية) — هذا هو zoom=1
// بلا أي كود إضافي. transform: scale(zoom) فوق ذلك يكبّر من المركز، وtranslate
// يحرّك ضمن الهامش الناتج عن التكبير فقط (لا هامش عند zoom=1 أصلاً).

import type { PhotoCorners, PhotoCrop } from "./types"

/**
 * أبعاد إطار صورة الفقيد الثابتة: ٧×١٠سم عند 96dpi (١سم ≈ ٣٧.٨px) — طولية دائماً،
 * بصرف النظر عن اتجاه الصورة المرفوعة. مصدر وحيد يستهلكه كل من PhotoUpload.tsx
 * (معاينة المحرّر بمقاس ١:١ حقيقي) وObituaryBlocks.tsx (العرض النهائي، مضروباً
 * بـphotoScale عند كثافة النص العالية) — لا تُعرِّف نسخة مستقلة في أيّ منهما.
 */
export const PHOTO_FRAME_WIDTH_PX = 265
export const PHOTO_FRAME_HEIGHT_PX = 378

export const DEFAULT_PHOTO_CROP: PhotoCrop = { zoom: 1, offsetXFrac: 0, offsetYFrac: 0 }

export const PHOTO_CROP_MIN_ZOOM = 1
export const PHOTO_CROP_MAX_ZOOM = 3
export const PHOTO_CROP_ZOOM_STEP = 0.01

/**
 * مضاعف حجم إطار الصورة نفسه على الصفحة (تكبير/تصغير الصورة كاملة بخطوات ١٠٪) —
 * منفصل تماماً عن PHOTO_CROP_*_ZOOM أعلاه (ذاك يكبّر محتوى الصورة *داخل* إطار
 * ثابت الحجم عبر السحب/الشريط، هذا يغيّر حجم الإطار *نفسه* على الصفحة). حدّ أقصى
 * متحفّظ (١٥٠٪) لتفادي كسر تخطيط الصفحة — auto-fit يتكفّل بتصغير الخط أكثر إن
 * لزم بعد تكبير الصورة، فلا خطر فيض حتى عند الحد الأقصى.
 */
export const DEFAULT_PHOTO_SIZE_SCALE = 1
export const PHOTO_SIZE_SCALE_MIN = 0.5
export const PHOTO_SIZE_SCALE_MAX = 1.5
export const PHOTO_SIZE_SCALE_STEP = 0.1

/**
 * يقيّد كسر الإزاحة على محور واحد إلى الهامش المتاح فعلياً عند مقدار تكبير معيّن.
 * الهامش المتاح (بنصف عرض/طول الإطار) = (zoom-1)/2 — عند zoom=1 يساوي صفراً
 * (الصورة تملأ الإطار بالضبط بلا فائض للتحريك، تماماً كما يفعل object-fit:cover).
 */
export function clampPhotoCropOffset(offsetFrac: number, zoom: number): number {
  const max = Math.max(0, (zoom - 1) / 2)
  return Math.min(max, Math.max(-max, offsetFrac))
}

/** يعيد كائن crop جديد بعد تقييد إزاحتيه لمقدار zoom الحالي (يُستدعى بعد أي تغيير zoom). */
export function reclampPhotoCrop(crop: PhotoCrop): PhotoCrop {
  return {
    zoom: crop.zoom,
    offsetXFrac: clampPhotoCropOffset(crop.offsetXFrac, crop.zoom),
    offsetYFrac: clampPhotoCropOffset(crop.offsetYFrac, crop.zoom),
  }
}

/**
 * سلسلة CSS transform الكاملة لـ<img> بحجم ١٠٠٪×١٠٠٪ من الإطار. بالنسب المئوية لا
 * بالبكسل: حجم الإطار في النعوة يتبع متغيّر CSS ‏(--fit-photo) لا تعرفه هذه الدالة.
 */
export function photoCropTransform(crop: PhotoCrop): string {
  return `translate(${(crop.offsetXFrac - 0.5) * 100}%, ${(crop.offsetYFrac - 0.5) * 100}%) scale(${crop.zoom})`
}

/** نصف قطر الزاوية بالبكسل على الإطار بحجمه الكامل، ويصغر معه. */
const PHOTO_CORNER_RADIUS_PX: Record<Exclude<PhotoCorners, "oval">, number> = { soft: 18, round: 48 }

export const PHOTO_CORNER_OPTIONS: { corners: PhotoCorners | undefined; label: string }[] = [
  { corners: undefined, label: "مستقيمة" },
  { corners: "soft", label: "خفيفة" },
  { corners: "round", label: "دائرية" },
  { corners: "oval", label: "بيضاوية" },
]

/** قيمة border-radius لإطار الصورة؛ sized تحوّل البكسل إلى مقاس الإطار المعروض. */
export function photoCornerRadius(corners: PhotoCorners | undefined, sized: (px: number) => string): string | undefined {
  if (!corners) return undefined
  return corners === "oval" ? "50%" : sized(PHOTO_CORNER_RADIUS_PX[corners])
}
