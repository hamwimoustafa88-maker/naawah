// أشكال بطاقة الصورة الستة. تختلف في مكان الصورة وشكلها وتوزيع النصوص والخط والإطار، لا في اللون
// وحده. الأبعاد ببكسل البطاقة (١٠٨٠×١٣٥٠)، والإطارات مرسومة في components/photo-card/cardFrames.tsx.

import type { PhotoCardTextId } from "@/lib/obituary/types"

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

export type CardTemplateId = "night" | "ivory" | "emerald" | "white" | "navy" | "portrait"

export interface CardTemplate {
  id: CardTemplateId
  label: string
  background: string
  /** لون إطار العنصر المختار، ظاهر على الخلفية. */
  outline: string
  colors: { text: string; name: string; accent: string }
  /** رسمات الخط سوداء أصلاً، وتُقلب بيضاء على الخلفية الداكنة. */
  invertVerse: boolean
  nameFont: string
  bodyFont: string
  nameSizePx: number
  photo: Box
  /** fade: تتلاشى حوافها في الخلفية. والبقية بحافة واضحة. */
  photoShape: "fade" | "circle" | "arch" | "framed"
  /** أقصى تلاشٍ كنسبة من عرض الصورة وارتفاعها، للشكل fade. */
  fade: { x: number; y: number }
  /** تعتيم من أسفل البطاقة تُقرأ فوقه النصوص، لصورة تملأ البطاقة: ارتفاعه. */
  shadeHeightPx?: number
  /** مكان النصوص حول الصورة، كمسافات من حواف البطاقة. */
  textArea: { top: number; bottom: number }
  /** عمود الاسم وما حوله: جانب الصورة، أو تحتها بعرض البطاقة. */
  main: { side: "left" | "right" | "center"; widthPx: number; align: "center" | "right"; fromTop?: boolean }
  /** عرض أسطر الدعاء وما معه أسفل البطاقة، إن ضاق الإطار عند الزوايا. */
  bottomWidthPx?: number
  /** المخطوطة فوق الصورة في شريط مستقل. غائب = أول عمود النصوص. */
  verseBand?: { top: number; height: number }
  ornament: "diamond" | "line" | "none"
  /** المكان الأول للنص الحرّ حيث لا نص ولا وجه. */
  extra: { centerX: number; top: number; widthPx: number }
  hiddenByDefault?: PhotoCardTextId[]
}

const GOLD = "#d9b365"
const IVORY = "#f3eee3"
const TAJAWAL = "var(--font-tajawal)"
const CAIRO = "var(--font-cairo)"

export const CARD_TEMPLATES: CardTemplate[] = [
  {
    id: "night", label: "الليلي الذهبي",
    background: "#0c0c0d", outline: "#f4d27a", colors: { text: IVORY, name: GOLD, accent: GOLD }, invertVerse: true,
    nameFont: CAIRO, bodyFont: TAJAWAL, nameSizePx: 78,
    // نسبة إطار الصورة في النعوة نفسها (٢٦٥×٣٧٨).
    photo: { left: 450, top: 0, width: 630, height: 899 }, photoShape: "fade", fade: { x: 0.36, y: 0.36 },
    textArea: { top: 92, bottom: 92 }, main: { side: "left", widthPx: 480, align: "center" },
    ornament: "diamond", extra: { centerX: 540, top: 955, widthPx: 880 },
  },
  {
    id: "ivory", label: "المحراب العاجي",
    background: "#f8f2e4", outline: "#7a4b12", colors: { text: "#3d3222", name: "#5b3a10", accent: "#a87f35" }, invertVerse: false,
    nameFont: "var(--font-amiri)", bodyFont: "var(--font-amiri)", nameSizePx: 86,
    photo: { left: 340, top: 220, width: 400, height: 500 }, photoShape: "arch", fade: { x: 0, y: 0 },
    textArea: { top: 750, bottom: 88 }, main: { side: "center", widthPx: 880, align: "center" },
    verseBand: { top: 78, height: 112 }, bottomWidthPx: 720, ornament: "diamond", extra: { centerX: 194, top: 420, widthPx: 240 },
  },
  {
    id: "emerald", label: "النجمة الزمردية",
    background: "#0f3329", outline: "#f4d27a", colors: { text: "#eef1e6", name: "#e6c87f", accent: "#c9a653" }, invertVerse: true,
    nameFont: "var(--font-scheherazade)", bodyFont: TAJAWAL, nameSizePx: 92,
    photo: { left: 362, top: 287, width: 356, height: 356 }, photoShape: "circle", fade: { x: 0, y: 0 },
    textArea: { top: 748, bottom: 88 }, main: { side: "center", widthPx: 880, align: "center" },
    verseBand: { top: 74, height: 112 }, ornament: "diamond", extra: { centerX: 176, top: 420, widthPx: 240 },
  },
  {
    id: "white", label: "الأبيض الهادئ",
    background: "#ffffff", outline: "#8a6d1f", colors: { text: "#3a3a3a", name: "#111111", accent: "#8c8c8c" }, invertVerse: false,
    nameFont: TAJAWAL, bodyFont: TAJAWAL, nameSizePx: 80,
    photo: { left: 190, top: 0, width: 700, height: 760 }, photoShape: "fade", fade: { x: 0.2, y: 0.28 },
    textArea: { top: 716, bottom: 74 }, main: { side: "center", widthPx: 880, align: "center" },
    ornament: "line", extra: { centerX: 162, top: 360, widthPx: 260 },
  },
  {
    id: "navy", label: "الكحلي الجانبي",
    background: "#101d33", outline: "#f4d27a", colors: { text: "#e9edf4", name: "#ffffff", accent: "#cda85a" }, invertVerse: true,
    nameFont: CAIRO, bodyFont: TAJAWAL, nameSizePx: 72,
    photo: { left: 84, top: 196, width: 450, height: 670 }, photoShape: "framed", fade: { x: 0, y: 0 },
    textArea: { top: 196, bottom: 112 }, main: { side: "right", widthPx: 410, align: "right", fromTop: true },
    ornament: "none", extra: { centerX: 309, top: 930, widthPx: 450 },
  },
  {
    id: "portrait", label: "الصورة الكاملة",
    background: "#0b0b0c", outline: "#ffffff", colors: { text: "#f4f4f2", name: "#ffffff", accent: "#e0c27a" }, invertVerse: true,
    nameFont: TAJAWAL, bodyFont: TAJAWAL, nameSizePx: 90,
    photo: { left: 0, top: 0, width: 1080, height: 1180 }, photoShape: "fade", fade: { x: 0.36, y: 0.36 }, shadeHeightPx: 800,
    textArea: { top: 800, bottom: 84 }, main: { side: "center", widthPx: 900, align: "center" },
    // النصوص فوق الصورة نفسها، فكلما قلّت بقي الوجه ظاهراً.
    ornament: "none", extra: { centerX: 540, top: 84, widthPx: 880 }, hiddenByDefault: ["intro"],
  },
]

/** شكل غير معروف (نسخة أحدث على جهاز آخر) يعود إلى الأول. */
export const getCardTemplate = (id: string | undefined): CardTemplate => CARD_TEMPLATES.find((template) => template.id === id) ?? CARD_TEMPLATES[0]
