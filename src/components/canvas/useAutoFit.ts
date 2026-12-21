"use client"

// يُبقي المحتوى داخل صفحة A4 واحدة بأكبر خط مقروء، لتفاوت كثافة النعوات (من ~١٢ اسماً إلى ~٣٠).
//
// أولاً يُختار توزيع فئات القرابة على الأسطر: أوسع توزيع يتّسع بالخط العادي (١٦px)،
// وإلا الأكثف. كان التوزيع يُشتقّ من حجم الخط الناتج، فيدور كل منهما حول الآخر
// ويستقر أحياناً على أسطر واسعة بخط صغير رغم أن توزيعاً أكثف يسمح بخط أكبر.
//
// ثم الحجم. إن اتّسع بالخط العادي (grow): يُكبَّر الخط حتى MAX_GROW_SCALE، وما يتبقّى
// من فراغ يُوزَّع على المسافات بين الأقسام عبر --fit-spread. وإن فاض، فثلاث مراحل
// كل واحدة أشد ضرراً بصرياً من سابقتها:
// ١) تصغير الخط حتى الحد المفضّل (١٢px).
// ٢) تضييق تباعد الأسطر والفقرات (--fit-tightness) والخط ثابت على ١٢px.
// ٣) ملاذ أخير: تصغير الخط حتى ١٠px، فهو أفضل من صفحة مقصوصة الأسفل.
//
// وأخيراً نص مربع الجنازة والتعزية (--fit-box): تكبير الصفحة يكسر جمله إلى أسطر أكثر،
// فيُصغَّر وحده بالقدر الذي ينقص أسطره، ولا يُمسّ إن كان التصغير لا يوفّر سطراً.

import { useLayoutEffect, useRef, useState } from "react"

/** توزيع فئات القرابة على الأسطر، من الأوسع إلى الأكثف (راجع RELATIVES_ROW_LIMITS في ObituaryBlocks.tsx). */
export type RelativesDensity = "stacked" | "paired" | "flowing"
const DENSITIES: RelativesDensity[] = ["stacked", "paired", "flowing"]
const DENSEST: RelativesDensity = "flowing"

const BASE_FONT_PX = 16
const MAX_SCALE = 1
const SOFT_MIN_SCALE = 12 / BASE_FONT_PX
const HARD_MIN_SCALE = 10 / BASE_FONT_PX

const MAX_TIGHTNESS = 1
const MIN_TIGHTNESS = 0.7

const MAX_GROW_SCALE = 1.5 // ٢٤px — أكبر خط مقبول للنعوة القصيرة
const BASE_SPREAD = 1
const MAX_SPREAD = 3

/** أصغر حجم لنص المربع نسبةً لبقية النص، وبلا نزول تحت الحد المفضّل (١٢px). */
const MIN_BOX_SCALE = 0.8

/** الصورة تصغر مع النص حتى ٦٠٪ من حجمها، ولا تكبر معه: حجمها يتحكّم به المستخدم. */
const MIN_PHOTO_SCALE = 0.6

// ٨ تكرارات تعطي دقة أدق من أي فرق مرئي.
const ITERATIONS = 8

export interface FitResult {
  scale: number
  /** المحتوى أطول من الصفحة حتى بأصغر خط مقبول. */
  overflow: boolean
}

export const isBelowPreferredFont = (scale: number) => scale < SOFT_MIN_SCALE

export function useAutoFit(deps: unknown[], grow: boolean) {
  const containerRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [density, setDensity] = useState<RelativesDensity>("stacked")
  /** null في نسخة الكانفاس المخفية (سطح المكتب/الجوال): لا أبعاد لها، فلا معنى لقياسها. */
  const [result, setResult] = useState<FitResult | null>(null)
  const [remeasureCount, setRemeasureCount] = useState(0)
  // التوزيعات التي فاضت بالخط العادي لهذه البيانات. يزيد ولا ينقص بين تصفيرين، فعدد
  // الجولات محدود بعدد التوزيعات ولا تذبذب ممكن.
  const rejectedRef = useRef(new Set<RelativesDensity>())

  // نسختا سطح المكتب والجوال مُركَّبتان معاً، والظاهرة منهما تتبدّل بعرض الشاشة (تدوير الآيباد،
  // توسيع النافذة) بلا تغيّر في البيانات. التي تظهر قِيست وهي مخفية، فتبقى بلا ضبط وتُصدَّر
  // مقصوصة حتى أول تعديل، ما لم يُعَد قياسها عند ظهورها.
  useLayoutEffect(() => {
    const container = containerRef.current
    if (!container || typeof ResizeObserver === "undefined") return
    let visible = container.clientHeight > 0
    const observer = new ResizeObserver(() => {
      const nowVisible = container.clientHeight > 0
      if (nowVisible === visible) return
      visible = nowVisible
      setRemeasureCount((n) => n + 1)
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  // قبل تأثير القياس أدناه: React يُشغّل تأثيرات المكوّن بترتيب تعريفها.
  useLayoutEffect(() => {
    rejectedRef.current.clear()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, remeasureCount])

  useLayoutEffect(() => {
    const container = containerRef.current
    const content = contentRef.current
    if (!container || !content) return

    // كل ما يتبع المقياس يمرّ عبر متغيّرات CSS، فلا يغيّر القياس بنية الصفحة التي يقيسها.
    const fits = (fontScale: number, tightness: number, spread: number = BASE_SPREAD) => {
      content.style.fontSize = `${BASE_FONT_PX * fontScale}px`
      content.style.setProperty("--fit-tightness", String(tightness))
      content.style.setProperty("--fit-spread", String(spread))
      content.style.setProperty("--fit-photo", String(Math.min(Math.max(fontScale, MIN_PHOTO_SCALE), 1)))
      return content.scrollHeight <= container.clientHeight
    }

    /** أكبر قيمة في [low, high] يبقى عندها المحتوى داخل الصفحة، أو low إن لم تتّسع أي قيمة. */
    const largestFitting = (low: number, high: number, fitsAt: (value: number) => boolean) => {
      if (fitsAt(high)) return high
      let lo = low
      let hi = high
      for (let i = 0; i < ITERATIONS; i++) {
        const mid = (lo + hi) / 2
        if (fitsAt(mid)) lo = mid
        else hi = mid
      }
      return lo
    }

    const setBoxScale = (scale: number) => content.style.setProperty("--fit-box", String(scale))

    /** يصغّر نص المربع إلى أكبر حجم يعطي أقل عدد أسطر ممكن، ويعيد true إن صغّره. */
    const condenseBox = (fontScale: number): boolean => {
      const paragraphs = Array.from(content.querySelectorAll<HTMLElement>("[data-fit-box] p"))
      const lineCountAt = (scale: number) => {
        setBoxScale(scale)
        return paragraphs.reduce((sum, p) => sum + Math.round(p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight)), 0)
      }
      const minScale = Math.min(Math.max(MIN_BOX_SCALE, SOFT_MIN_SCALE / fontScale), 1)
      const fewest = lineCountAt(minScale)
      if (lineCountAt(1) <= fewest) return false
      setBoxScale(largestFitting(minScale, 1, (scale) => lineCountAt(scale) <= fewest))
      return true
    }

    const measure = (fitsAtBase: boolean): [fontScale: number, tightness: number, spread: number] => {
      if (fitsAtBase) {
        if (!grow) return [MAX_SCALE, MAX_TIGHTNESS, BASE_SPREAD]
        const fontScale = largestFitting(MAX_SCALE, MAX_GROW_SCALE, (s) => fits(s, MAX_TIGHTNESS))
        return [fontScale, MAX_TIGHTNESS, largestFitting(BASE_SPREAD, MAX_SPREAD, (s) => fits(fontScale, MAX_TIGHTNESS, s))]
      }
      if (fits(SOFT_MIN_SCALE, MAX_TIGHTNESS)) {
        return [largestFitting(SOFT_MIN_SCALE, MAX_SCALE, (s) => fits(s, MAX_TIGHTNESS)), MAX_TIGHTNESS, BASE_SPREAD]
      }
      if (fits(SOFT_MIN_SCALE, MIN_TIGHTNESS)) {
        return [SOFT_MIN_SCALE, largestFitting(MIN_TIGHTNESS, MAX_TIGHTNESS, (t) => fits(SOFT_MIN_SCALE, t)), BASE_SPREAD]
      }
      return [largestFitting(HARD_MIN_SCALE, SOFT_MIN_SCALE, (s) => fits(s, MIN_TIGHTNESS)), MIN_TIGHTNESS, BASE_SPREAD]
    }

    const fit = () => {
      setBoxScale(1)
      // النسخة المخفية: كل قيمة "تناسب" فيها خطأً، فتبقى على الحجم العادي.
      if (container.clientHeight === 0) {
        fits(MAX_SCALE, MAX_TIGHTNESS)
        setResult(null)
        return
      }
      const candidate = DENSITIES.find((d) => !rejectedRef.current.has(d)) ?? DENSEST
      if (candidate !== density) {
        setDensity(candidate)
        return
      }
      const fitsAtBase = fits(MAX_SCALE, MAX_TIGHTNESS)
      if (!fitsAtBase && density !== DENSEST) {
        rejectedRef.current.add(density)
        setDensity(DENSITIES[DENSITIES.indexOf(density) + 1])
        return
      }
      const best = measure(fitsAtBase)
      fits(...best)
      if (condenseBox(best[0]) && grow) best[2] = largestFitting(best[2], MAX_SPREAD, (s) => fits(best[0], best[1], s))
      // آخر تكرار في البحث قد يكون اختبر قيمة لا تناسب، فتُثبَّت النتيجة نفسها في الصفحة.
      const overflow = !fits(...best)
      setResult((r) => (r && r.scale === best[0] && r.overflow === overflow ? r : { scale: best[0], overflow }))
    }
    fit()

    // الخطوط العربية وملفات SVG اليدوية (height: auto) تكتمل بعد أول قياس بمقاييس مختلفة،
    // فيُعاد القياس من أوله عند اكتمالها.
    let cancelled = false
    const remeasure = () => {
      if (!cancelled) setRemeasureCount((n) => n + 1)
    }
    // شرط status إلزامي: ready وعدٌ محسوم بعد التحميل الأول، فبلا الشرط يعيد كل تأثير
    // تشغيل نفسه بلا نهاية وتتجمّد الصفحة (عطل حقيقي سابق).
    if (document.fonts && document.fonts.status !== "loaded") void document.fonts.ready.then(remeasure)
    const pendingImages = Array.from(content.querySelectorAll("img")).filter((img) => !img.complete)
    for (const img of pendingImages) {
      img.addEventListener("load", remeasure)
      img.addEventListener("error", remeasure)
    }

    return () => {
      cancelled = true
      for (const img of pendingImages) {
        img.removeEventListener("load", remeasure)
        img.removeEventListener("error", remeasure)
      }
    }
    // grow يأتي من البيانات نفسها ضمن deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, density, remeasureCount])

  return { containerRef, contentRef, density, result }
}
