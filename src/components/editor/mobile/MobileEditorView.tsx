"use client"

// تجربة الجوال الكاملة لصفحة /create: معاينة حية تملأ الشاشة دائماً (بلا تبويب
// "تعديل/معاينة" يُخفي أحدهما) + زر عائم يفتح بوب-أب (بوتوم-شيت) فوق المعاينة نفسها
// يحوي شبكة أقسام صغيرة سريعة. أي تعديل داخل القسم المفتوح ينعكس فوراً على المعاينة
// لأن كليهما يقرآن من نفس متجر Zustand (useEditorStore) — لا حاجة لأي مزامنة يدوية.
//
// لا يُعاد أي منطق حقول هنا: كل قسم يستدعي مباشرة نفس المكوّن المُصدَّر من ملفات
// الخطوات (Step1Deceased.tsx وغيره) عبر sectionRegistry.tsx — مصدر واحد للحقول
// يخدم سطح المكتب والجوال معاً.
//
// ملاحظة أداء مهمة: كل فرع أدناه يستدعي مكوّن القسم مباشرة كـ JSX (مثال: <C />
// حيث C مرجع مستورد ثابت، أو <GroupCard groupId={id} />) — وليس عبر تغليفه بدالة
// سهمية جديدة تُنشأ كل تصيير (render). إنشاء نوع مكوّن جديد كل تصيير يجعل React
// يُفكِّك (unmount) الشجرة الفرعية ويعيد تركيبها من الصفر في كل ضغطة مفتاح، فيفقد
// حقل الإدخال تركيزه (focus) فوراً بعد أول حرف — عطل تجربة مستخدم خطير وصامت.

import Link from "next/link"
import { useEffect, useState, type ComponentType, type ReactNode } from "react"
import { ArrowUpDown, Check, ClipboardPaste, Pencil, SlidersHorizontal, UserPlus, ZoomIn } from "lucide-react"
import type { LucideProps } from "lucide-react"
import { EditableCanvas } from "@/components/canvas/EditableCanvas"
import { ObituaryCanvas } from "@/components/canvas/ObituaryCanvas"
import { ResponsiveCanvasFrame } from "@/components/canvas/ResponsiveCanvasFrame"
import { isBlankObituary } from "@/lib/drafts/useObituaryAutosave"
import { useEditorStore } from "@/store/editorStore"
import { relativeCategoryLabel } from "@/lib/obituary/grammar"
import { missingEssentials, sectionStatus } from "@/lib/obituary/progress"
import { visibleRelativeGroups } from "@/lib/obituary/render"
import { cn } from "@/lib/utils/cn"
import { Button } from "@/components/ui/Button"
import { ExportActions, STACKED_BUTTON_CLASS } from "@/components/editor/ExportBar"
import { ExtraExportActions } from "@/components/editor/ExtraExportActions"
import { FitWarning } from "@/components/editor/FitWarning"
import { PasteAppliedNotice, PasteObituaryFields } from "@/components/editor/PasteObituary"
import { ProgressSummary } from "@/components/editor/ProgressSummary"
import { revealSection, type EditTarget } from "@/components/editor/revealSection"
import { AddRelativeCategoryField, GroupCard, RelativeGroupsOrder } from "@/components/editor/steps/Step3Relatives"
import { PhotoCardButton } from "@/components/photo-card/PhotoCardButton"
import { BottomSheet } from "@/components/editor/mobile/BottomSheet"
import { PreviewZoom } from "@/components/editor/mobile/PreviewZoom"
import { SECTION_GROUPS, STATIC_SECTIONS, type SectionGroupId } from "@/components/editor/mobile/sectionRegistry"

const CHIP_CLASS =
  "relative flex flex-col items-center gap-1.5 rounded-xl bg-black/5 p-3 text-center text-[11px] font-medium leading-tight text-foreground transition-colors hover:bg-accent/10 active:bg-accent/15"

/** أول قسم يُنصَح المستخدم بالبدء منه — يُميَّز بصرياً في شبكة القائمة (راجع طلب
 * "علامة على الزر الأول" صراحة). ليس له أي أثر وظيفي، مجرّد إرشاد بصري. */
const FIRST_STEP_NAV_ID = "static:identity"

// شاشات خارج تسلسل التالي/السابق، لأنها أدوات أو قوائم فرعية لا أقسام من النعوة.
const PASTE_SCREEN_ID = "paste"
const ORDER_SCREEN_ID = "order-relatives"
const EXTRA_SCREEN_ID = "extra-settings"
const isToolScreen = (id: string | null) => id === PASTE_SCREEN_ID || id === ORDER_SCREEN_ID || id === EXTRA_SCREEN_ID

/** تبقى النعوة ظاهرة فوق اللوحة في هذا القسم: كل ما فيه يُختار بالنظر إلى أثره. */
const PEEK_NAV_ID = "static:text-settings"

/** أقسام نادرة الاستعمال تُجمع في القائمة تحت «إعدادات إضافية» كي تقصر شبكة القائمة. */
const EXTRA_SECTION_IDS = new Set(["fill-gap", "custom-texts", "date-format"])

export function MobileEditorView() {
  const data = useEditorStore((s) => s.data)
  // فئات مخفيّة بخيار "عازب/ة" (deceased.isSingle) تُستبعد من القائمة/التنقّل هنا
  // أيضاً — بلا حذف بياناتها من data.relatives نفسها (راجع visibleRelativeGroups).
  const relatives = visibleRelativeGroups(data)
  const deceasedGender = data.deceased.gender
  const isSingle = data.deceased.isSingle ?? false

  // اللائحة تُفتح تلقائياً فور دخول الصفحة على الجوال (بلا حاجة لضغط الزر العائم
  // أولاً) — طُلب صراحة أن تظهر "وكأنها مفتوحة" من البداية، لا مطفأة.
  const [sheetOpen, setSheetOpen] = useState(true)
  // النعوة الفارغة تبدأ من حقل الاسم مباشرة بدل شبكة الأقسام كلها. تُقرأ draftsReady هنا لأن
  // المحرر يُركَّب أولاً قبل الاستعادة بنعوة فارغة مؤقتاً، ثم يُعاد تركيبه بالنعوة المستعادة.
  // على الجوال فقط: هذا العرض مخفي على سطح المكتب، وحقوله المفتوحة فيه كانت تكرّر حقول النموذج.
  const [requestedId, setActiveId] = useState<string | null>(() => {
    const { draftsReady, data: initial } = useEditorStore.getState()
    const isMobile = typeof window !== "undefined" && !window.matchMedia("(min-width: 1024px)").matches
    return isMobile && draftsReady && isBlankObituary(initial) ? FIRST_STEP_NAV_ID : null
  })
  // آخر قسم فتحه المستخدم فعلياً — يبقى محفوظاً حتى بعد الرجوع للقائمة أو إغلاق
  // اللائحة بالكامل وإعادة فتحها، ليُعرَض عليه "أنت هنا" بدل "ابدأ هنا" فور العودة
  // (طُلب صراحة: يعرف المستخدم أين توقّف، لا يُعاد توجيهه لبداية القائمة في كل مرة).
  const [lastVisitedId, setLastVisitedId] = useState<string | null>(null)

  const [pasteApplied, setPasteApplied] = useState<false | "new" | "filled">(false)
  const [zoomed, setZoomed] = useState(false)
  // كائن جديد مع كل طلب، فيعمل الوميض أيضاً عند النقر على السطر نفسه مرتين.
  const [revealTarget, setRevealTarget] = useState<EditTarget | null>(null)
  const missingCount = missingEssentials(data).length
  const peeking = sheetOpen && requestedId === PEEK_NAV_ID
  useEffect(() => {
    if (peeking) window.scrollTo({ top: 0, behavior: "smooth" })
  }, [peeking])

  const openMenu = () => {
    setActiveId(null)
    setPasteApplied(false)
    setSheetOpen(true)
  }
  const closeSheet = () => setSheetOpen(false)
  const backToMenu = () => setActiveId(null)
  const goTo = (id: string) => {
    setActiveId(id)
    setLastVisitedId(id)
    setPasteApplied(false)
  }

  /** يفتح قسماً عند حقل بعينه: من النقر على المعاينة أو من ملخّص ما ينقص. */
  const openTarget = ({ navId, field }: EditTarget) => {
    const id = navId === "relatives" ? (relatives[0] ? `relative:${relatives[0].id}` : "add-relative") : navId
    goTo(id)
    setSheetOpen(true)
    setRevealTarget({ navId: id, field })
  }

  // بعد التركيب لا داخل openTarget: القسم المطلوب لا يوجد في الصفحة قبل فتح اللوحة.
  useEffect(() => {
    if (revealTarget) revealSection(revealTarget, { focus: false })
  }, [revealTarget])

  const staticFor = (groupId: SectionGroupId) =>
    STATIC_SECTIONS.filter(
      (s) =>
        s.group === groupId &&
        (!s.requiresFemale || deceasedGender === "female") &&
        (!s.hiddenWhenSingle || !isSingle)
    )

  // قائمة مُسطَّحة بترتيب كل الأقسام القابلة للتنقّل — تُبنى فرقة بفرقة بنفس ترتيب
  // SECTION_GROUPS (بيانات الفقيد ثم الجنازة والتعزية، فالأقارب، فالقالب) لضمان
  // تطابقها تماماً مع الترتيب المعروض فعلياً في شبكة القائمة — لا تُبنَ من مصفوفة
  // STATIC_SECTIONS الخام مباشرة (ترتيبها الداخلي لا يعكس التجميع البصري بالضرورة).
  //
  // استثناء متعمَّد: "ملء الفراغ"/"نصوص مخصّصة"/"تنسيق التاريخ" (آخر ثلاثة أقسام في
  // فرقة "funeral") تُنقَل هنا إلى ما *بعد* فرقة الأقارب (بطلب صريح) رغم بقائها
  // مُصنَّفة بصرياً تحت "الجنازة والتعزية" في شبكة القائمة نفسها (renderMenu أدناه) —
  // الفصل هنا بين *ترتيب التنقّل التالي/السابق* و*التجميع البصري في القائمة* مقصود.
  const funeralSections = staticFor("funeral")
  const funeralBeforeRelatives = funeralSections.filter((s) => !EXTRA_SECTION_IDS.has(s.id))
  const funeralAfterRelatives = funeralSections.filter((s) => EXTRA_SECTION_IDS.has(s.id))

  const orderedIds: string[] = [
    ...staticFor("deceased").map((s) => `static:${s.id}`),
    ...funeralBeforeRelatives.map((s) => `static:${s.id}`),
    ...relatives.map((g) => `relative:${g.id}`),
    "add-relative",
    // "العائلات" ثابتة مباشرة بعد "إضافة فئة قرابة" بطلب صريح — مُشتقّة تلقائياً من
    // أسماء الأقارب أعلاه (راجع FamiliesField/defaultFamiliesLine)، فمكانها الطبيعي
    // بعد فرقة الأقارب بأكملها لا قبلها.
    ...staticFor("relatives").map((s) => `static:${s.id}`),
    ...funeralAfterRelatives.map((s) => `static:${s.id}`),
    ...staticFor("template").map((s) => `static:${s.id}`),
  ]
  // القسم المفتوح قد يختفي: حُذفت فئته، أو ألغاها التراجع أو تغيّر جنس الفقيد. عندها تظهر القائمة.
  const activeId = isToolScreen(requestedId) || (requestedId && orderedIds.includes(requestedId)) ? requestedId : null
  const activeIndex = activeId ? orderedIds.indexOf(activeId) : -1
  const prevId = activeIndex > 0 ? orderedIds[activeIndex - 1] : null
  const nextId = activeIndex >= 0 && activeIndex < orderedIds.length - 1 ? orderedIds[activeIndex + 1] : null

  // "ابدأ هنا" تظهر فقط قبل أول زيارة لأي قسم (وما لم يملأه اللصق)؛ بعدها "أنت هنا" تحل محلها
  // على القسم الذي توقّف عنده المستخدم فعلياً (وليس بالضرورة أول قسم في القائمة).
  const badgeFor = (navId: string): "start" | "current" | undefined => {
    if (lastVisitedId) return navId === lastVisitedId ? "current" : undefined
    return navId === FIRST_STEP_NAV_ID && sectionStatus(data, navId) === "missing" ? "start" : undefined
  }

  const renderChip = (navId: string, Icon: ComponentType<LucideProps>, label: string) => {
    const badge = badgeFor(navId)
    const status = sectionStatus(data, navId)
    return (
      <button key={navId} type="button" className={cn(CHIP_CLASS, badge && "border-2 border-accent bg-accent/10")} onClick={() => goTo(navId)}>
        {badge && (
          <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-accent px-2 py-0.5 text-[9px] font-bold text-white">
            {badge === "start" ? "ابدأ هنا" : "أنت هنا"}
          </span>
        )}
        {status && (
          <span
            className={cn(
              "absolute end-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full text-[11px] font-bold leading-none text-white",
              status === "done" ? "bg-green-700" : "bg-amber-700"
            )}
          >
            <span aria-hidden="true">{status === "done" ? <Check size={11} strokeWidth={3.5} /> : "!"}</span>
          </span>
        )}
        <Icon size={18} className="text-accent" />
        <span className="line-clamp-2">{label}</span>
        {status && <span className="sr-only">{status === "done" ? "(مكتمل)" : "(ناقص)"}</span>}
      </button>
    )
  }

  const renderMenu = (): ReactNode => (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        {pasteApplied && <PasteAppliedNotice asNew={pasteApplied === "new"} />}
        <ProgressSummary onSelect={openTarget} />
        <button
          type="button"
          onClick={() => setActiveId(PASTE_SCREEN_ID)}
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-accent/40 bg-accent/5 px-3 text-sm font-bold text-foreground active:bg-accent/15"
        >
          <ClipboardPaste size={17} className="text-accent" />
          لصق نص نعوة كامل
          <span className="font-normal text-black/65">(من واتساب مثلاً)</span>
        </button>
      </div>
      {SECTION_GROUPS.map((group) => {
        if (group.id === "relatives") {
          return (
            <div key={group.id}>
              <p className="mb-2 text-xs font-bold text-black/70">{group.label}</p>
              <div className="grid grid-cols-4 gap-2.5">
                {relatives.map((g) =>
                  renderChip(
                    `relative:${g.id}`,
                    UserPlus,
                    relativeCategoryLabel(g.categoryKey, deceasedGender, g.members, g.customLabel)
                  )
                )}
                {renderChip("add-relative", UserPlus, "إضافة فئة")}
                {/* "العائلات" — قسم ثابت (لا فئة قرابة قابلة للحذف) يظهر دائماً هنا. */}
                {staticFor("relatives").map((s) => renderChip(`static:${s.id}`, s.icon, s.title))}
              </div>
              {relatives.length > 1 && (
                <button
                  type="button"
                  onClick={() => setActiveId(ORDER_SCREEN_ID)}
                  className="mt-2.5 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-black/20 px-3 text-sm font-medium active:bg-black/5"
                >
                  <ArrowUpDown size={16} className="text-accent" />
                  ترتيب الفئات
                </button>
              )}
            </div>
          )
        }
        const sections = staticFor(group.id).filter((s) => !EXTRA_SECTION_IDS.has(s.id))
        if (sections.length === 0) return null
        return (
          <div key={group.id}>
            <p className="mb-2 text-xs font-bold text-black/70">{group.label}</p>
            <div className="grid grid-cols-4 gap-2.5">
              {sections.map((s) => renderChip(`static:${s.id}`, s.icon, s.title))}
              {group.id === "funeral" && funeralAfterRelatives.length > 0 && (
                <button type="button" className={CHIP_CLASS} onClick={() => setActiveId(EXTRA_SCREEN_ID)}>
                  <SlidersHorizontal size={18} className="text-accent" />
                  <span className="line-clamp-2">إعدادات إضافية</span>
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )

  let sheetTitle = "تعديل البيانات"
  let sheetBody: ReactNode = renderMenu()
  let onBack: (() => void) | undefined

  if (activeId === PASTE_SCREEN_ID) {
    sheetTitle = "لصق نص نعوة كامل"
    sheetBody = (
      <PasteObituaryFields
        onApplied={(asNew) => {
          setActiveId(null)
          setPasteApplied(asNew ? "new" : "filled")
        }}
      />
    )
    onBack = backToMenu
  } else if (activeId === EXTRA_SCREEN_ID) {
    sheetTitle = "إعدادات إضافية"
    sheetBody = (
      <div className="grid grid-cols-4 gap-2.5">
        {funeralAfterRelatives.map((s) => renderChip(`static:${s.id}`, s.icon, s.title))}
      </div>
    )
    onBack = backToMenu
  } else if (activeId === ORDER_SCREEN_ID) {
    sheetTitle = "ترتيب الفئات"
    sheetBody = <RelativeGroupsOrder />
    onBack = backToMenu
  } else if (activeId === "add-relative") {
    sheetTitle = "إضافة فئة قرابة"
    // onAdded ينقل مباشرة لشاشة الفئة الجديدة فور اختيارها — بدل البقاء على شاشة
    // "إضافة فئة قرابة" فارغة (عطل حقيقي: لم يكن يظهر أي أثر إلا بالنقر يدوياً على
    // "السابق"، لأن الفئة الجديدة تُدرَج في orderedIds قبل "add-relative" مباشرة).
    sheetBody = <AddRelativeCategoryField onAdded={(groupId) => goTo(`relative:${groupId}`)} />
    onBack = backToMenu
  } else if (activeId?.startsWith("static:")) {
    const id = activeId.slice("static:".length)
    const section = STATIC_SECTIONS.find((s) => s.id === id)
    if (section) {
      const Content = section.Content
      sheetTitle = section.title
      sheetBody = <Content />
      onBack = EXTRA_SECTION_IDS.has(id) ? () => setActiveId(EXTRA_SCREEN_ID) : backToMenu
    }
  } else if (activeId?.startsWith("relative:")) {
    const groupId = activeId.slice("relative:".length)
    const group = relatives.find((g) => g.id === groupId)
    if (group) {
      sheetTitle = relativeCategoryLabel(group.categoryKey, deceasedGender, group.members, group.customLabel)
      sheetBody = <GroupCard groupId={groupId} />
      onBack = backToMenu
    }
  }

  // زرا السابق/التالي يظهران فقط داخل قسم مفتوح فعلياً (لا في شاشة القائمة نفسها)
  // — يسمحان بالتنقّل المباشر بين الأقسام المتتالية بلا رجوع للقائمة في كل مرة.
  // آخر قسم في orderedIds بأكمله (nextId غائب) هو "إعدادات النصوص" — بلا قسم
  // تالٍ ليس هناك داعٍ لزر "التالي" المعطَّل دائماً؛ نستبدله بزر "إنهاء البناء"
  // يُغلق البوتوم-شيت مباشرة ليكشف المعاينة النهائية الكاملة، بطلب صريح.
  const sheetFooter =
    activeId !== null && !isToolScreen(activeId) ? (
      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={!prevId}
          onClick={() => prevId && goTo(prevId)}
          className="-my-2 py-2.5 pe-4 text-sm font-medium text-black/70 disabled:opacity-30"
        >
          → السابق
        </button>
        {nextId ? (
          <button
            type="button"
            onClick={() => goTo(nextId)}
            className="-my-2 py-2.5 ps-4 text-sm font-medium text-accent"
          >
            التالي ←
          </button>
        ) : (
          <button
            type="button"
            onClick={closeSheet}
            className="flex items-center gap-1.5 rounded-full bg-accent px-4 py-1.5 text-sm font-bold text-white"
          >
            <Check size={15} />
            إنهاء البناء
          </button>
        )}
      </div>
    ) : undefined

  return (
    <div className={cn("flex flex-col gap-4 px-4 py-6", peeking ? "pb-[46dvh]" : "pb-28")}>
      <div className="w-full overflow-x-hidden overflow-y-auto rounded-lg">
        <EditableCanvas onEdit={openTarget}>
          <ResponsiveCanvasFrame>
            {/* id مستقل عن نسخة سطح المكتب (EditorShell.tsx) عمداً — كلا الفرعين
                مُركَّبان معاً دائماً في DOM (التبديل بينهما بـCSS فقط: lg:hidden/hidden
                lg:grid)، فمعرّف id="obituary-canvas" مكرر كان يجعل
                document.getElementById في lib/export/actions.ts يُصادف دائماً نسخة
                الجوال المخفية (٠×٠px) أولاً على شاشات سطح المكتب — عطل حقيقي صادفناه:
                تصدير PNG يفشل بـ"فشل تحويل الكانفاس إلى صورة" وتصدير PDF ينتج صفحة
                فارغة فعلياً (صورة JPEG مُضمَّنة بأبعاد 0×0). راجع getCanvasNode(). */}
            <ObituaryCanvas data={data} id="obituary-canvas-mobile" reportFit />
          </ResponsiveCanvasFrame>
        </EditableCanvas>
      </div>
      <div className="-mt-1 flex items-center justify-between gap-2">
        <p className="text-xs text-black/65">اضغط على أي سطر في المعاينة لتعديله</p>
        <Button variant="outline" size="sm" onClick={() => setZoomed(true)} className="h-10 shrink-0 gap-1.5 px-3 text-xs">
          <ZoomIn size={16} />
          تكبير المعاينة
        </Button>
      </div>
      {zoomed && <PreviewZoom onEdit={openTarget} onClose={() => setZoomed(false)} />}

      <FitWarning />
      <ExportActions
        stacked
        settingsButton={
          <Button
            variant="outline"
            size="sm"
            className={STACKED_BUTTON_CLASS}
            onClick={() => {
              goTo("static:text-settings")
              setSheetOpen(true)
            }}
          >
            <SlidersHorizontal size={18} />
            إعدادات النصوص
          </Button>
        }
      />
      <PhotoCardButton />
      <ExtraExportActions onEdit={openTarget} />
      <p className="text-xs leading-relaxed text-black/65">
        عند التصدير تُحفظ نسخة من النعوة في أرشيف الموقع (<Link href="/privacy" prefetch={false} className="underline">التفاصيل</Link>).
      </p>

      <button
        type="button"
        onClick={openMenu}
        className="fixed inset-x-0 z-40 mx-auto flex w-fit items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-bold text-white shadow-lg shadow-black/20 active:opacity-90"
        style={{ bottom: "calc(1rem + env(safe-area-inset-bottom))" }}
      >
        <Pencil size={16} />
        تعديل البيانات
        {missingCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs text-amber-800">
            <span className="sr-only">الناقص: </span>
            {missingCount.toLocaleString("ar-EG")}
          </span>
        )}
      </button>

      <BottomSheet open={sheetOpen} onClose={closeSheet} title={sheetTitle} screenId={activeId} peek={peeking} onBack={onBack} footer={sheetFooter}>
        {sheetBody}
      </BottomSheet>
    </div>
  )
}
