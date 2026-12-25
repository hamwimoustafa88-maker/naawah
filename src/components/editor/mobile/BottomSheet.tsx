"use client"

// بوتوم-شيت عام قابل لإعادة الاستعمال — خلفية شفافة داكنة (تُبقي المعاينة الحية
// ظاهرة خلفها جزئياً) + لوحة تنزلق من الأسفل. لا اعتماد على مكتبة خارجية (لا Radix/Headless
// مثبَّتة في المشروع) — نفس أسلوب TextSettingsPanel.tsx (إغلاق بالنقر خارجاً + Esc) لكن
// بتصميم بوتوم-شيت كامل الشاشة بدل بوب-أوفر صغير، ومع حركة انزلاق دخول/خروج بسيطة.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { ChevronRight, X } from "lucide-react"
import { cn } from "@/lib/utils/cn"

/** يبقى جزء من الخلفية ظاهراً فوق اللوحة حين تملأ المنطقة المرئية. */
const SHEET_TOP_GAP_PX = 8

export function BottomSheet({
  open,
  onClose,
  title,
  onBack,
  screenId,
  peek = false,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  /** إن مُرِّرت، يظهر سهم رجوع بدل ترك اللوحة على القائمة الرئيسية فقط. */
  onBack?: () => void
  /** معرّف الشاشة المعروضة — تغيّره يعيد التمرير إلى أعلاها، وإلا ورثت الشاشة الجديدة
   * موضع السابقة وبدأت من منتصفها. */
  screenId: string | null
  /** لوحة قصيرة بلا تعتيم ولا قفل تمرير: المعاينة خلفها ظاهرة وتُمرَّر أثناء التعديل. */
  peek?: boolean
  children: ReactNode
  /** شريط سفلي ثابت (لا يتمرّر مع المحتوى) — يُستعمل لأزرار "السابق/التالي"
   * للتنقّل المباشر بين الأقسام بلا رجوع للقائمة الرئيسية في كل مرة. */
  footer?: ReactNode
}) {
  // mounted: يُبقي العنصر في الـDOM أثناء حركة الخروج فقط. الظهور نفسه مشتق من open: حين كان
  // معتمداً على mounted وحدها، بقيت اللوحة أحياناً مخفية وهي مفتوحة وتمرير الصفحة مقفل خلفها.
  // entered: الحالة البصرية "مفتوح تماماً" (translate-y-0) — تُفعَّل بعد إطار واحد من التركيب.
  const [mounted, setMounted] = useState(open)
  const [entered, setEntered] = useState(false)
  const [prevOpen, setPrevOpen] = useState(open)

  // ضبط الحالة أثناء التصيير نفسه (بلا useEffect وبلا ref) عند تغيّر open — النمط
  // الموصى به من مستندات React لتفادي setState متزامن داخل effect (يمنع تصييرات
  // متتالية غير ضرورية). الإزالة الفعلية من الـDOM بعد الإغلاق تُترك لحدث onTransitionEnd أدناه.
  if (prevOpen !== open) {
    setPrevOpen(open)
    setMounted(true)
    if (!open) setEntered(false)
  }

  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(raf)
  }, [open])

  // شبكة أمان للإزالة من الـDOM بعد الإغلاق: onTransitionEnd أدناه هو المسار
  // المعتاد، لكنه *لا* يُضمَن إطلاقه فعلياً على كل جهاز/متصفح (مثال حقيقي: إعداد
  // "تقليل الحركة" على النظام قد يُلغي مدة الانتقال CSS بالكامل فيُسقِط الحدث نهائياً) —
  // بلا هذه الشبكة، يبقى العنصر مُركَّباً للأبد. المهلة هنا أطول قليلاً من مدة
  // الانتقال (٢٠٠مل ث) لتفادي التعارض مع onTransitionEnd في المسار الطبيعي.
  useEffect(() => {
    if (open) return
    const timeout = setTimeout(() => setMounted(false), 300)
    return () => clearTimeout(timeout)
  }, [open])

  // المنطقة المرئية فوق الكيبورد، وundefined حين لا كيبورد. مقصور على هذا المكوّن
  // عمداً (لا حلّ عام عبر meta interactiveWidget): جُرِّب ذاك وتسبّب بتعليق حقيقي على
  // الجهاز، لأن Chrome يعيد تخطيط الصفحة كاملة (بما فيها معاينة الكانفاس الثقيلة).
  //
  // اللوحة تُحصر بالكامل داخل هذه المنطقة: كانت تُرفع فوق الكيبورد مع بقاء ارتفاعها
  // 86vh، فيخرج أعلاها من الشاشة ومعه الحقل الذي يُكتب فيه عند كثرة الأسماء.
  //
  // offsetTop (زحلقة المتصفح للمنطقة المرئية) آمن هنا بسبب هذا الحصر تحديداً: موضع
  // الحقل داخل المنطقة المرئية لا يتغيّر بالزحلقة، فلا يحتاج المتصفح لزحلقة ثانية.
  // استعماله بلا حصر الارتفاع كان يفتح حلقة لا نهائية بين اللوحة والمتصفح.
  const [visibleArea, setVisibleArea] = useState<{ top: number; height: number; keyboard: number }>()

  useEffect(() => {
    if (!open) return
    const vv = window.visualViewport
    if (!vv) return
    let raf = 0
    const update = () => {
      raf = 0
      const keyboard = Math.round(window.innerHeight - vv.height)
      // التكبير بالقرص يصغّر المنطقة المرئية أيضاً بلا كيبورد.
      if (keyboard <= 0 || vv.scale > 1.01) {
        setVisibleArea(undefined)
        return
      }
      const next = { top: Math.round(vv.offsetTop), height: Math.round(vv.height), keyboard }
      setVisibleArea((prev) => (prev && prev.top === next.top && prev.height === next.height ? prev : next))
    }
    // أحداث scroll تنهمر أثناء الزحلقة، فتُجمع في إطار واحد.
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    update()
    vv.addEventListener("resize", schedule)
    vv.addEventListener("scroll", schedule)
    return () => {
      cancelAnimationFrame(raf)
      vv.removeEventListener("resize", schedule)
      vv.removeEventListener("scroll", schedule)
      setVisibleArea(undefined)
    }
  }, [open])

  // المساحة فوق لوحة المفاتيح للحقل وحده، فتُخفى رسالة الترويسة أثناء الكتابة (KeptObituaryNotice.tsx).
  const keyboardOpen = visibleArea !== undefined
  useEffect(() => {
    document.documentElement.toggleAttribute("data-keyboard-open", keyboardOpen)
    return () => document.documentElement.removeAttribute("data-keyboard-open")
  }, [keyboardOpen])

  const bodyRef = useRef<HTMLDivElement>(null)
  const visibleHeight = visibleArea?.height

  useLayoutEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0
  }, [screenId])

  /** يضع الحقل المركَّز وسط منطقة التمرير داخل اللوحة. */
  const centerFocusedField = () => {
    const body = bodyRef.current
    const field = document.activeElement
    if (!body || !field || !body.contains(field) || !field.matches("input, textarea, select")) return
    const bodyRect = body.getBoundingClientRect()
    const fieldRect = field.getBoundingClientRect()
    body.scrollTop += fieldRect.top + fieldRect.height / 2 - (bodyRect.top + bodyRect.height / 2)
  }

  useLayoutEffect(() => {
    if (visibleHeight !== undefined) centerFocusedField()
  }, [visibleHeight])

  // onClose يصل كدالة سهمية جديدة في كل تصيير للأب (MobileEditorView.tsx يعرّف
  // closeSheet داخل جسم المكوّن) — فلو بقي ضمن deps الـeffect أدناه، لأُعيد تشغيل
  // ذلك الـeffect مع **كل ضغطة مفتاح**: فكّ مستمعات وإعادة تركيبها، واستدعاء
  // matchMedia من جديد، والأهمّ الكتابة على document.body.style.overflow مرتين
  // (تنظيف ثم ضبط) — وكل كتابة على نمط <body> تُبطِل حساب الأنماط للمستند بأكمله.
  // مرجع ثابت يُبقي الـeffect معتمداً على `open` وحدها، بلا تغيير أي سلوك.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current()
    }
    document.addEventListener("keydown", onKeyDown)

    // قفل تمرير الصفحة خلف اللوحة — لكن فقط طالما اللوحة ظاهرة فعلياً (الجذر
    // أدناه lg:hidden). MobileEditorView يبقى مُركَّباً دائماً حتى على سطح
    // المكتب (تخفيه lg:hidden عبر CSS فقط، لا يُلغي تركيبه)، وsheetOpen يبدأ
    // true دائماً — فبلا هذا الشرط كان تمرير صفحة /create كاملة على سطح
    // المكتب يُقفَل بصمت من أول تحميل (عطل حقيقي صادفناه: "يختفي scroll أحياناً"،
    // يظهر فقط حين يطول محتوى النموذج عن ارتفاع الشاشة فيحاول المستخدم التمرير).
    // مستمع resize (لا فحص مرة واحدة فقط) لتغطية عبور حافة ١٠٢٤px حيّاً واللوحة
    // ما زالت مفتوحة (تكبير/تصغير نافذة المتصفح بلا إعادة تحميل).
    const desktopQuery = window.matchMedia("(min-width: 1024px)")
    const prevOverflow = document.body.style.overflow
    const syncOverflow = () => {
      document.body.style.overflow = desktopQuery.matches || peek ? prevOverflow : "hidden"
    }
    syncOverflow()
    desktopQuery.addEventListener("change", syncOverflow)

    return () => {
      document.removeEventListener("keydown", onKeyDown)
      desktopQuery.removeEventListener("change", syncOverflow)
      document.body.style.overflow = prevOverflow
    }
  }, [open, peek])

  if (!open && !mounted) return null

  return (
    <div
      className={cn("fixed inset-0 z-50 lg:hidden", entered && !peek ? "pointer-events-auto" : "pointer-events-none")}
      role="dialog"
      aria-modal={!peek}
      aria-label={title}
    >
      <div
        className={cn("absolute inset-0 bg-black/50 transition-opacity duration-200", entered && !peek ? "opacity-100" : "opacity-0")}
        onClick={onClose}
      />
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex flex-col rounded-t-2xl bg-white shadow-2xl transition-transform duration-200 ease-out",
          peek ? "max-h-[42dvh] border-t border-black/15" : "max-h-[min(86vh,calc(100dvh-var(--create-header-height,0px)-8px))]",
          entered ? "pointer-events-auto" : "pointer-events-none"
        )}
        style={{
          paddingBottom: visibleArea ? 0 : "env(safe-area-inset-bottom)",
          maxHeight: visibleArea ? visibleArea.height - SHEET_TOP_GAP_PX : undefined,
          // فتح/إغلاق اللوحة ورفعها فوق الكيبورد بترجمة واحدة، كي لا يتعارض تحريكان
          // مستقلان على transform نفسها.
          transform: entered ? `translateY(${visibleArea ? visibleArea.top - visibleArea.keyboard : 0}px)` : "translateY(100%)",
          // تتبّع الكيبورد فوري؛ الحركة للفتح والإغلاق فقط.
          transitionDuration: entered && visibleArea ? "0ms" : undefined,
        }}
        onTransitionEnd={(e) => {
          // نزيل اللوحة من الـDOM فقط بعد اكتمال حركة الانزلاق للخارج فعلياً
          // (لا فور تغيّر open) — بلا هذا الشرط تُقطع حركة الإغلاق منتصفها.
          if (e.propertyName === "transform" && !open) setMounted(false)
        }}
      >
        <div className="flex shrink-0 items-center justify-center pt-2.5">
          <div className="h-1.5 w-10 rounded-full bg-black/15" />
        </div>
        <div className="flex shrink-0 items-center justify-between border-b border-black/20 px-4 py-3">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label="رجوع" className="-m-3 p-3 text-black/70 hover:text-black/80">
              <ChevronRight size={20} />
            </button>
          ) : (
            <span className="w-5" />
          )}
          <p className="text-sm font-bold text-foreground">{title}</p>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="-m-3 p-3 text-black/70 hover:text-black/80">
            <X size={20} />
          </button>
        </div>
        <div
          ref={bodyRef}
          data-sheet-body
          onFocus={() => {
            if (visibleArea) requestAnimationFrame(centerFocusedField)
          }}
          className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-4"
        >
          {children}
        </div>
        {footer && <div className="shrink-0 border-t border-black/20 px-4 py-3">{footer}</div>}
      </div>
    </div>
  )
}
