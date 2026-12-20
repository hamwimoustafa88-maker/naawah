// الكتل الدلالية المشتركة بين كل القوالب — القالب يبدّل الطبقة البصرية فقط
// (توكنات + إطار)، بينما يبقى ترتيب المحتوى ومصدره واحداً هنا.
// data-edit/data-edit-field تربط كل سطر بقسمه وحقله في المحرر (راجع EditableCanvas.tsx)، وهي خاملة خارجه.

import { Fragment, type CSSProperties } from "react"
import { Calligraphy } from "@/components/canvas/Calligraphy"
import { FitOneLine } from "@/components/canvas/blocks/FitOneLine"
import {
  BASMALA_WIDTH_PX, CALLIGRAPHY_DEFAULT_WIDTH_PX, INNA_LILLAH_FOOTER_SCALE_X, INNA_LILLAH_FOOTER_WIDTH_PX, QURAN_CORNER_WIDTH_PX,
  QURAN_VERSES,
} from "@/lib/obituary/defaults"
import { A4_HEIGHT_PX } from "@/lib/obituary/pageSize"
import { DEFAULT_PHOTO_CROP, PHOTO_FRAME_HEIGHT_PX, PHOTO_FRAME_WIDTH_PX, photoCornerRadius, photoCropTransform } from "@/lib/obituary/photoCrop"
import {
  birthInfoLine, burialLine, closingDua, condolenceLines, deceasedNameLine, familiesLine, funeralSentence, funeralSentenceCore,
  identityParts, marhoomWord, mourningLine,
  prayerLocationLine, printFooterText, processionLine, relativesBlocks, type RenderedRelativeGroup,
} from "@/lib/obituary/render"
import type { RelativesDensity } from "@/components/canvas/useAutoFit"
import { useEditorStore } from "@/store/editorStore"
import type { RelativeTextPart } from "@/lib/obituary/grammar"
import type { ObituaryData, PhotoCorners, PhotoCrop } from "@/lib/obituary/types"
import type { TemplateDefinition } from "@/lib/templates/types"

/** هوامش الصفحة تتبع الخط عند التصغير، لكن لا تكبر معه — وإلا ضاعت مساحة التوسيع التلقائي. */
const PAGE_PADDING = "min(3.5em, 56px)"
/** أقل من بقية الهوامش بطلب صريح، وبقيمة ثابتة: أعلى زخرفة سفلية في إطارات القوالب على بعد ٤٧px من الحافة (نجمة «الصحيفة»). */
const PAGE_PADDING_BOTTOM = "50px"

const FUNERAL_BOX_BORDER = "#4b5563"
const FUNERAL_BOX_RADIUS_PX = 18
/** نص المربع يصغر وحده ليأخذ أسطراً أقل (راجع useAutoFit.ts). */
const funeralBoxFontSize = (em: number) => `calc(${em}em * var(--fit-box, 1))`
const FUNERAL_BOX_LINE_HEIGHT = "calc(1.6 * var(--fit-tightness, 1))"
/** تساوي #FAFAFA على الورق الأبيض، وشفافيتها تُبقيها خفيفة على القوالب العاجية. */
const FUNERAL_BOX_BACKGROUND = "rgb(0 0 0 / 0.02)"

/** حرف التطويل العربي — يُدرج داخل تسمية الفئة (لا في النص المُخزَّن) لمحاكاة
 * تنضيد الصحف الورقية (طرابلس وشمال لبنان حصراً، عبر relativesLayout). */
const TATWEEL = "ـ"
/** هامش إضافي فوق أطول تسمية فعلية — حتى الفئة الأطول تُطال قليلاً بدل البقاء
 * بلا تمديد إطلاقاً (طُلب صراحةً "ممطوط بشكل كامل" — تمديد واضح على كل الأسطر). */
const RELATIVE_LABEL_EXTRA_PAD = 6
const RELATIVE_LABEL_MIN_TARGET_LEN = 12

/** يُطيل تسمية فئة القرابة بحرف التطويل حتى تبلغ الطول الهدف المُمرَّر — يُدرَج قبل
 * آخر حرفين لتفادي كسر لاحقة الضمير ("ـه"/"ـها"/"ـهم") عن بقية الكلمة. */
function stretchRelativeLabel(label: string, targetLen: number): string {
  const raw = label.trim()
  if (raw.length >= targetLen) return raw
  const pad = TATWEEL.repeat(targetLen - raw.length)
  const cut = Math.max(raw.length - 2, 1)
  return raw.slice(0, cut) + pad + raw.slice(cut)
}

/** طول الهدف المشترك لكل تسميات الأقارب في نعوة واحدة — أطول تسمية فعلية + هامش،
 * حتى تُطال كل الفئات تمديداً واضحاً ومتّسقاً بصرياً بدل تمديد التسميات القصيرة
 * فقط (راجع stretchRelativeLabel). */
function relativeLabelTargetLen(labels: string[]): number {
  const longest = labels.reduce((max, l) => Math.max(max, l.trim().length), 0)
  return Math.max(RELATIVE_LABEL_MIN_TARGET_LEN, longest + RELATIVE_LABEL_EXTRA_PAD)
}

/** حجم اللقب نسبة إلى اسم الفقيد. */
const NICKNAME_SCALE = 0.55

/** أقصى عدد فئات وحروف في السطر الواحد لكل كثافة. flowing بلا حد: عرض الصفحة وحده يوزّع الفئات. */
const RELATIVES_ROW_LIMITS: Record<RelativesDensity, { groups: number; chars: number }> = {
  stacked: { groups: 1, chars: 0 },
  paired: { groups: 2, chars: 90 },
  flowing: { groups: Infinity, chars: Infinity },
}

/**
 * يوزّع الفئات على صفوف بترتيبها. عدد الحروف تقدير فقط؛ ما يمنع فئة من أن تبدأ في آخر سطر
 * وتكتمل في التالي هو RELATIVE_GROUP_STYLE.
 */
function packRelativeRows(groups: RenderedRelativeGroup[], limits: { groups: number; chars: number }): RenderedRelativeGroup[][] {
  const rows: RenderedRelativeGroup[][] = []
  let rowChars = 0
  for (const group of groups) {
    const chars = group.label.length + group.text.length
    const row = rows.at(-1)
    if (row && row.length < limits.groups && rowChars + chars <= limits.chars) {
      row.push(group)
      rowChars += chars
    } else {
      rows.push([group])
      rowChars = chars
    }
  }
  return rows
}

/**
 * كل فئة وحدة لا تنكسر بين سطرين مع غيرها: إن لم تتّسع كاملةً في ما بقي من السطر نزلت كلها إلى
 * سطر جديد، والأطول من سطر كامل تأخذ أسطرها وحدها. المتصفح يحسم ذلك بعرض الخط الفعلي، فيبقى
 * صحيحاً مع كل حجم يختاره useAutoFit.
 */
const RELATIVE_GROUP_STYLE: CSSProperties = { display: "inline-block", maxWidth: "100%", verticalAlign: "top" }

/**
 * النقطة الفاصلة بين فئتين خلفيةٌ لمسافة لا حرف: المتصفح يلغي عرض المسافة في آخر السطر، فتختفي
 * النقطة معها حين تنزل الفئة التالية إلى سطر جديد بدل أن تبقى معلّقة.
 */
const GROUP_SEPARATOR_STYLE: CSSProperties = {
  wordSpacing: "1em",
  background: "radial-gradient(circle closest-side, currentColor 90%, transparent) center 60% / 0.32em 0.32em no-repeat",
}

/** Chrome يوقف balance بعد ستة أسطر؛ pretty يمنع الكلمة اليتيمة في القوائم الأطول. */
const BALANCE_MAX_CHARS = 450

/**
 * ‎unicode-bidi: isolate إلزامي: واو العطف خارج عنصر الاسم وملاصقة له، وSafari لا يرسم كلمة
 * مقسومة بين عنصرين بالخط نفسه فيترك مكان «وماريا» فارغاً. العزل يرسم كل جزء وحده بلا أثر على التخطيط.
 */
function RelativeNames({ parts, nameStyle }: { parts: RelativeTextPart[]; nameStyle: CSSProperties }) {
  return <>{parts.map((part, i) => (part.isName ? <span key={i} style={{ unicodeBidi: "isolate", ...nameStyle }}>{part.text}</span> : part.text))}</>
}

/**
 * صورة الفقيد داخل إطار ثابت طولي — object-fit:cover كأساس (يملأ الإطار بصرف
 * النظر عن اتجاه الصورة الأصلية)، ثم تحويل photoCropTransform فوقه لتطبيق
 * تكبير/تحريك المستخدم المحفوظَين في deceased.photoCrop. نفس حساب PhotoUpload.tsx
 * بالضبط (عبر lib/obituary/photoCrop.ts المشترك) فتطابق المعاينة النتيجة النهائية.
 */
function DeceasedPhoto({
  photoDataUrl, crop, corners, sizeScale, style,
}: {
  photoDataUrl: string
  corners?: PhotoCorners
  crop: PhotoCrop
  sizeScale: number
  style?: CSSProperties
}) {
  // ‎--fit-photo من useAutoFit: الصورة تصغر مع النص عند الكثافة، حتى ٦٠٪ من حجمها.
  const sized = (px: number) => `calc(${px * sizeScale}px * var(--fit-photo, 1))`
  return (
    <div data-edit="static:photo" style={{ position: "relative", overflow: "hidden", width: sized(PHOTO_FRAME_WIDTH_PX), height: sized(PHOTO_FRAME_HEIGHT_PX), borderRadius: photoCornerRadius(corners, sized), ...style }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- صورة بيانات المستخدم (data URL) محلياً فقط */}
      <img
        src={photoDataUrl}
        alt=""
        style={{
          position: "absolute",
          top: "50%",
          left: "50%",
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: photoCropTransform(crop),
        }}
      />
    </div>
  )
}

export function ObituaryContent({
  data, template, density, nameHeadingLevel = "h1", ignoreFontPreview = false,
}: {
  data: ObituaryData
  template: TemplateDefinition
  /** توزيع فئات القرابة على الأسطر، يختاره useAutoFit بحسب امتلاء الصفحة. */
  density: RelativesDensity
  /**
   * وسم اسم الفقيد الدلالي — "h1" افتراضياً (صحيح داخل /create حيث اسم الفقيد
   * هو فعلاً العنوان الرئيسي الوحيد لتلك الصفحة). مرِّر "div" حين يُستهلَك هذا
   * المكوّن نفسه ضمن سياق له h1 خاص به فعلاً (كمعاينة عرض حيّ ضمن الصفحة
   * الرئيسية عبر LivePreview.tsx) — وإلا يظهر h1 ثانٍ متنافس على نفس الصفحة
   * بنص عيّنة عشوائي (SAMPLE_OBITUARY_DATA)، وهذا يربك ترتيب العناوين للسيو.
   * التنسيق البصري مطابق تماماً بين الحالتين، الفرق دلالي (semantic) بحت.
   */
  nameHeadingLevel?: "h1" | "div"
  ignoreFontPreview?: boolean
}) {
  const NameTag = nameHeadingLevel
  const { deceased, funeral } = data
  const {
    tokens, divider, nameLayout, showPrintFooter, relativesLayout,
    nameSizeEm: templateNameSizeEm, quranPlacement, familiesLineScope, emphasizePrayerLocation,
  } = template
  // "نص مخصص" ليس آية فعلية في السجلّ — quranVerseId === "custom" يعني عرض
  // deceased.customTopText كنص حيّ بخط فني بدل البحث في QURAN_VERSES. راجع
  // Calligraphy.tsx (customText prop) وStep1Deceased.tsx (خيار "نص مخصص").
  const isCustomTopText = deceased.quranVerseId === "custom"
  const verse = deceased.quranVerseId && !isCustomTopText ? QURAN_VERSES.find((v) => v.id === deceased.quranVerseId) : undefined
  const institutionHeader = funeral.institutionHeader?.trim()
  const hasTopVerseContent = Boolean(verse) || (isCustomTopText && Boolean(deceased.customTopText?.trim()))
  /** تكبير افتراضي للنص المخصّص — بلا هذا يبدو صغيراً جداً مقارنة بالمخطوطات
   * المرسومة يدوياً (نفس سبب liveTextFontSizeEm الخاص بآية "نفس مطمئنة"). */
  const CUSTOM_TOP_TEXT_FONT_SIZE_EM = 2
  const innaLillahVerse = QURAN_VERSES.find((v) => v.id === "inna-lillah")
  const identity = identityParts(deceased, data.format)
  const birthInfo = birthInfoLine(data)
  const relatives = relativesBlocks(data)
  const procession = processionLine(data)
  const footerText = printFooterText(data, showPrintFooter)

  const relativeNameStyle: CSSProperties = data.relativeNameStyle?.underline
    ? { textDecoration: "underline", textUnderlineOffset: "0.25em" }
    : {}
  if (data.relativeNameStyle?.bold) relativeNameStyle.fontWeight = 700
  const funeralBoxWeight = funeral.funeralBoxBold ? 700 : undefined

  // معاينة عابرة (hover) من FontPicker.tsx — أولوية أعلى من القيمة الفعلية المحفوظة،
  // بلا أي تعديل على data نفسها. undefined دائماً ما لم يكن المؤشر فوق اسم خط فعلياً.
  const previewBodyFontFamily = useEditorStore((s) => (ignoreFontPreview ? undefined : s.previewBodyFontFamily))
  const previewNameFontFamily = useEditorStore((s) => (ignoreFontPreview ? undefined : s.previewNameFontFamily))

  const nameFontFamily = previewNameFontFamily || data.nameStyle?.fontFamily || tokens.nameFont
  const nameSizeEm = (templateNameSizeEm ?? 2.5) * (data.nameStyle?.sizeMultiplier ?? 1)
  const nameBold = data.nameStyle?.bold ?? true
  // عبارة الترحّم ("المرحوم" مثلاً) — ١.١٥em ثابت افتراضياً، أو نفس حجم اسم الفقيد
  // بالضبط عند تفعيل deceased.marhoomEnlarged (زر تبديل واحد في بيانات الفقيد).
  const marhoomFontSizeEm = deceased.marhoomEnlarged ? nameSizeEm : 1.15
  const marhoomText = marhoomWord(deceased)
  // خط جميع النصوص (عدا اسم الفقيد الذي له تحكّمه الخاص أعلاه) — قابل للتخصيص من
  // "إعدادات النصوص"، وإلا يُستعمل bodyFont الخاص بالقالب المختار (كان مُعرَّفاً في
  // كل قالب لكن لم يُطبَّق فعلياً على أي عنصر — عطل حقيقي أُصلح هنا: كل الفقرات كانت
  // تُعرض بخط الصفحة الافتراضي (Cairo) بصرف النظر عن bodyFont المقصود لكل قالب).
  const bodyFontFamily = previewBodyFontFamily || data.bodyFontFamily || tokens.bodyFont

  const condolences = condolenceLines(data)
  const condolenceField = (line: string) =>
    line === funeral.condolencesGeneral ? "condolencesGeneral" : line.startsWith("للنساء:") ? "condolencesWomen" : "condolencesMen"
  // نعوة بلا اسم: لا سطر للاسم يُنقر عليه، فعبارة الترحّم فوق مكانه تفتح حقله.
  const marhoomEdit = deceased.name.trim() ? { "data-edit": "static:marhoom" } : { "data-edit": "static:identity", "data-edit-field": "name" }
  // الحدّ الرمادي الغامق يختفي على الخلفية السوداء لليلي الفخم، فيأخذ لون النص الثانوي.
  const funeralBoxBorder = template.calligraphyInvert ? tokens.muted : FUNERAL_BOX_BORDER

  /** اللقب بخط أصغر ملاصق للاسم، فلا يبتعد عنه حين يوزّع auto-fit الفراغ بين الكتل. */
  const nameBlock = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.2em" }}>
      <NameTag
        data-edit="static:identity"
        data-edit-field="name"
        style={{
          fontFamily: nameFontFamily,
          fontSize: `${nameSizeEm}em`,
          fontWeight: nameBold ? 700 : 500,
          lineHeight: 1.25,
          margin: 0,
          ...(nameLayout === "badge"
            ? { border: `2px solid ${tokens.accent}`, borderRadius: "9999px", padding: "0.3em 1em" }
            : {}),
        }}
      >
        {divider && nameLayout === "plain" ? `${divider} ${deceasedNameLine(deceased)} ${divider}` : deceasedNameLine(deceased)}
      </NameTag>
      {deceased.nickname?.trim() && (
        <p
          data-edit="static:identity"
          data-edit-field="nickname"
          style={{ margin: 0, fontFamily: nameFontFamily, fontSize: `${nameSizeEm * NICKNAME_SCALE}em`, fontWeight: nameBold ? 700 : 500, lineHeight: 1.3 }}
        >
          {deceased.nickname}
        </p>
      )}
    </div>
  )
  // سطر الهوية ومعلومات الميلاد تحت الاسم دائماً، حتى حين تكون الصورة جانبية (بطلب صريح).
  const identityBlock = (
    <>
      {(identity.spouse || identity.deathInfo) && (
        <p style={{ margin: 0, fontSize: "1.05em" }}>
          {identity.spouse && <span data-edit="static:spouse" data-edit-field="spouseName">{identity.spouse}</span>}
          {identity.spouse && identity.deathInfo && "، "}
          {identity.deathInfo && <span data-edit="static:death-date" data-edit-field="deathDate">{identity.deathInfo}</span>}
        </p>
      )}
      {birthInfo && <p data-edit="static:birth-info" style={{ margin: 0, fontSize: "0.9em", color: tokens.muted }}>{birthInfo}</p>}
    </>
  )

  return (
    <div
      dir="rtl"
      style={{
        textAlign: "center",
        // يمنع سقوط كلمة أو كلمتين وحدهما في السطر الأخير من الفقرات المتوسِّطة (خاصية موروثة).
        textWrap: "balance",
        color: tokens.ink,
        minHeight: A4_HEIGHT_PX,
        fontFamily: bodyFontFamily,
        display: "flex",
        flexDirection: "column",
        // بادئاً كانت px-14/py-16/gap-3 أصنافاً بوحدة rem ثابتة لا تتأثر بتصغير
        // auto-fit للخط (content.style.fontSize يُطبَّق على هذا العنصر تحديداً) —
        // فتحوّلت لهدر مساحة رأسية متزايد كل ما اشتدت كثافة البيانات. تحويلها لـ
        // em يجعلها تتقلّص تلقائياً مع الخط في المرحلة ١ من useAutoFit، والفراغ
        // بين الأقسام (gap) يُضيَّق إضافياً في المرحلة ٢ عبر --fit-tightness.
        // الهامش العلوي تحديداً (paddingTop) يُضيَّق أكثر من السفلي — طُلب صراحةً
        // تقليص فراغات الأعلى تحديداً؛ السفلي أقل حساسية لأن الفقرات الأخيرة مثبَّتة
        // أسفل الصفحة بـmarginTop:auto فلا تستفيد من ضغطه بقدر ما يخسر شكل الصفحة.
        paddingInline: PAGE_PADDING,
        paddingTop: `calc(${PAGE_PADDING} * var(--fit-tightness, 1))`,
        paddingBottom: PAGE_PADDING_BOTTOM,
        gap: "calc(0.75em * var(--fit-tightness, 1) * var(--fit-spread, 1))",
      }}
    >
      {/* ١. البسملة — حجمها قابل للتحكم اليدوي من (بيانات الفقيد) عبر basmalaScale */}
      {deceased.hasBasmala && (
        <Calligraphy
          id="basmala"
          fontFamily={tokens.calligraphyFont}
          widthPx={BASMALA_WIDTH_PX * (deceased.basmalaScale ?? 1)}
          className="mx-auto"
          invert={template.calligraphyInvert}
          editId="static:quran"
        />
      )}

      {/* ٢-٣. المخطوطة القرآنية + الجهة الناعية. طرابلس وشمال لبنان (quranPlacement
          === "corner"): صفّ واحد — الجهة الناعية تتصدّر يمين الصفحة (أول عنصر DOM
          يُرسم يميناً مع dir="rtl")، والمخطوطة مصغّرة في الزاوية اليسرى بجانبها،
          بدل التتابع الرأسي المتوسِّط المعتاد في بقية القوالب. */}
      {quranPlacement === "corner" ? (
        (hasTopVerseContent || institutionHeader) && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", gap: "0.75em" }}>
            <div style={{ flex: "1 1 auto", textAlign: "right" }}>
              {institutionHeader && (
                <p data-edit="static:institution" data-edit-field="institutionHeader" style={{ margin: 0, fontSize: "1.15em", fontWeight: (funeral.institutionHeaderBold ?? true) ? 700 : 400, color: tokens.muted }}>
                  {institutionHeader}
                </p>
              )}
            </div>
            {hasTopVerseContent && (
              <div data-edit="static:quran" style={{ flex: "0 0 auto" }}>
                <Calligraphy
                  id={verse?.id ?? "custom"}
                  handmadeFile={verse?.handmadeFile}
                  fontFamily={isCustomTopText ? (deceased.customTopTextFontFamily || tokens.calligraphyFont) : tokens.calligraphyFont}
                  widthPx={QURAN_CORNER_WIDTH_PX * (deceased.quranVerseScale ?? 1)}
                  style={{ color: tokens.ink }}
                  invert={template.calligraphyInvert}
                  fontSizeEm={
                    isCustomTopText
                      ? CUSTOM_TOP_TEXT_FONT_SIZE_EM * (deceased.quranVerseScale ?? 1) * 0.5
                      : verse?.liveTextFontSizeEm
                        ? verse.liveTextFontSizeEm * (deceased.quranVerseScale ?? 1) * 0.5
                        : undefined
                  }
                  customText={isCustomTopText ? deceased.customTopText : undefined}
                />
              </div>
            )}
          </div>
        )
      ) : (
        <>
          {/* حجمها قابل للتحكم اليدوي عبر quranVerseScale. الهامش الرأسي حولها من
              أكبر فراغات أعلى الصفحة، فيُضيَّق أيضاً مع --fit-tightness. */}
          {hasTopVerseContent && (
            <div data-edit="static:quran" style={{ marginBlock: `calc(${nameLayout === "calligraphy-dominant" ? "0.4em" : "0.2em"} * var(--fit-tightness, 1))` }}>
              <Calligraphy
                id={verse?.id ?? "custom"}
                handmadeFile={verse?.handmadeFile}
                fontFamily={isCustomTopText ? (deceased.customTopTextFontFamily || tokens.calligraphyFont) : tokens.calligraphyFont}
                widthPx={(verse?.targetWidthPx ?? CALLIGRAPHY_DEFAULT_WIDTH_PX) * (deceased.quranVerseScale ?? 1)}
                className="mx-auto"
                style={{ color: tokens.ink }}
                invert={template.calligraphyInvert}
                fontSizeEm={
                  isCustomTopText
                    ? CUSTOM_TOP_TEXT_FONT_SIZE_EM * (deceased.quranVerseScale ?? 1)
                    : verse?.liveTextFontSizeEm
                      ? verse.liveTextFontSizeEm * (deceased.quranVerseScale ?? 1)
                      : undefined
                }
                customText={isCustomTopText ? deceased.customTopText : undefined}
              />
              {verse?.isQuran && (
                <div style={{ fontSize: "0.7em", color: tokens.muted, marginTop: "0.2em" }}>(صدق الله العظيم)</div>
              )}
            </div>
          )}

          {/* الجهة الناعية — بين المخطوطة العلوية وجملة النعي. حجم مكبَّر درجة عن سائر
              النص (1.15em) بطلب صريح، وخط عريض افتراضياً (institutionHeaderBold ??
              true) قابل للإلغاء من (٢. الجنازة والتعزية). */}
          {institutionHeader && (
            <p data-edit="static:institution" data-edit-field="institutionHeader" style={{ fontSize: "1.15em", fontWeight: (funeral.institutionHeaderBold ?? true) ? 700 : 400, color: tokens.muted }}>
              {institutionHeader}
            </p>
          )}
        </>
      )}

      {divider && <div style={{ color: tokens.accent, fontSize: "1em" }}>{divider}</div>}

      {/* ٤-٦. جملة النعي + سطر الترحّم + المرحوم + صورة الفقيد + اسم الفقيد.
          photoSideBySide (معطَّل افتراضياً، undefined=false — طُلب صراحةً توسيط
          الصورة فوق الاسم كوضع افتراضي): صفّ واحد — النص (أول عنصر DOM يُرسم
          يميناً مع dir="rtl") جهة اليمين، والصورة جهة اليسار، بدل الاستهلاك
          الرأسي للمساحة الذي يُسرِّع تفعيل تصغير auto-fit. بلا صورة، أو والخيار
          مُعطَّل، يبقى التخطيط المتوسِّط/المكدَّس الرأسي هو الافتراضي. */}
      {deceased.photoDataUrl && deceased.photoSideBySide ? (
        <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: "1em", width: "100%" }}>
          {/* النص بين الفراغ والصورة يُتوسَّط كتلةً وسطراً (بدل الالتصاق يميناً) —
              alignItems يُتوسِّط عرض العنصر (مهم لصيغة "badge" ذات العرض inline-block)
              وtextAlign يُتوسِّط سطور النص نفسها. */}
          <div
            style={{
              flex: "1 1 auto",
              minWidth: 0,
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "calc(0.75em * var(--fit-tightness, 1) * var(--fit-spread, 1))",
            }}
          >
            <p data-edit="static:custom-texts" data-edit-field="mourningLine" style={{ margin: 0, fontSize: "1.05em", lineHeight: "calc(1.6 * var(--fit-tightness, 1))" }}>{mourningLine(data)}</p>
            {marhoomText && <p {...marhoomEdit} style={{ margin: 0, fontSize: `${marhoomFontSizeEm}em`, fontWeight: 700 }}>{marhoomText}</p>}
            {nameBlock}
            {identityBlock}
          </div>
          <DeceasedPhoto
            photoDataUrl={deceased.photoDataUrl}
            crop={deceased.photoCrop ?? DEFAULT_PHOTO_CROP}
            corners={deceased.photoCorners}
            sizeScale={deceased.photoSizeScale ?? 1}
            style={{ flex: "0 0 auto" }}
          />
        </div>
      ) : (
        <>
          {/* ٤. جملة النعي + سطر الترحّم — سطر واحد مدمج، قابل للتخصيص عبر "نصوص مخصّصة" */}
          <p data-edit="static:custom-texts" data-edit-field="mourningLine" style={{ fontSize: "1.05em", lineHeight: "calc(1.6 * var(--fit-tightness, 1))" }}>{mourningLine(data)}</p>

          {/* ٥. عبارة الترحّم — سطر مستقل تماماً، غير مشمول بالدمج أعلاه */}
          {marhoomText && <p {...marhoomEdit} style={{ fontSize: `${marhoomFontSizeEm}em`, fontWeight: 700 }}>{marhoomText}</p>}

          {/* صورة الفقيد — فوق الاسم، إطار ثابت ٧×١٠سم (object-fit:cover + تحكّم المستخدم
              بالتكبير/التحريك عبر photoCrop)، يتقلّص بحد أقصى ٣٠٪ فقط مع كثافة النص */}
          {deceased.photoDataUrl && (
            <DeceasedPhoto
              photoDataUrl={deceased.photoDataUrl}
              crop={deceased.photoCrop ?? DEFAULT_PHOTO_CROP}
              corners={deceased.photoCorners}
              sizeScale={deceased.photoSizeScale ?? 1}
              style={{ marginInline: "auto" }}
            />
          )}

          {/* ٦. اسم الفقيد — أكبر عنصر وأوضحه في الصفحة، بخط/حجم قابلين للتخصيص من الإعدادات */}
          {nameBlock}
          {identityBlock}
        </>
      )}

      {/* ٨. كتلة الأقارب. طرابلس وشمال لبنان (justified-lines): سلوك ثابت بصرف
          النظر عن الكثافة — كل فئة سطر مستقل (أسلوب تنضيد صحف تقليدي مقصود).
          بقية القوالب (centered-wrap): كثافة العرض يختارها useAutoFit بحسب امتلاء الصفحة.
          لا فاصل زخرفي قبل الكتلة ولا بعدها، بطلب صريح. */}
      {relatives.length > 0 && relativesLayout === "justified-lines" ? (
        // طرابلس وشمال لبنان — كل فئة سطر مستقل بعرض الصفحة كاملاً، بلا توسيط،
        // بتسمية مطوَّلة بحرف التطويل قبل النقطتين (راجع stretchRelativeLabel أعلاه)
        // مطابقةً لتنضيد الصحف الورقية. text-align-last: justify يمدّد الفراغ بين
        // كلمات القيمة حتى نهاية السطر بدل تركها متكدّسة قرب البداية.
        <div style={{ fontSize: "1em", lineHeight: "calc(1.9 * var(--fit-tightness, 1))", width: "100%" }}>
          {(() => {
            const targetLen = relativeLabelTargetLen(relatives.map((g) => g.label))
            return relatives.map((g) => (
              <p
                key={g.id}
                data-edit={`relative:${g.groupId}`}
                style={{ margin: 0, textAlign: "justify", textAlignLast: "justify", textWrap: "wrap" }}
              >
                <span style={{ fontWeight: 700 }}>{stretchRelativeLabel(g.label, targetLen)}</span>
                {": "}
                <RelativeNames parts={g.parts} nameStyle={relativeNameStyle} />
              </p>
            ))
          })()}
        </div>
      ) : (
        relatives.length > 0 &&
        (() => {
          const gap = { stacked: "0.5em * var(--fit-spread, 1)", paired: "0.3em * var(--fit-tightness, 1)", flowing: "0.2em * var(--fit-tightness, 1)" }[density]
          return (
            <div
              style={{
                fontSize: "1em",
                lineHeight: "calc(1.7 * var(--fit-tightness, 1))",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: `calc(${gap})`,
              }}
            >
              {packRelativeRows(relatives, RELATIVES_ROW_LIMITS[density]).map((row) => (
                <p
                  key={row[0].id}
                  style={{ margin: 0, textWrap: density === "flowing" ? "wrap" : "balance" }}
                >
                  {row.map((g, i) => (
                    <Fragment key={g.id}>
                      {/* فاصل بصري واضح بين الفئات — الفاصلة العادية كانت تختلط بفواصل الأسماء. */}
                      {i > 0 && <span data-group-separator style={GROUP_SEPARATOR_STYLE}> </span>}
                      {/* مسافة غير قابلة للكسر: التسمية لا تبقى وحدها في آخر السطر. */}
                      <span
                        data-edit={`relative:${g.groupId}`}
                        style={{ ...RELATIVE_GROUP_STYLE, textWrap: g.text.length > BALANCE_MAX_CHARS ? "pretty" : "balance" }}
                      >
                        <span style={{ fontWeight: 700 }}>{`${g.label}:\u00a0`}</span>
                        <RelativeNames parts={g.parts} nameStyle={relativeNameStyle} />
                      </span>
                    </Fragment>
                  ))}
                </p>
              ))}
            </div>
          )
        })()
      )}

      {/*
        ٩+١٠. التشييع والصلاة والدفن والتعزية معاً — إطار (stroke) مربع اختياري
        حول القسمين معاً (emphasizeFuneralBox، مفعّل افتراضياً) لتركيز الانتباه
        على المعلومات المهمة؛ لا يشمل "ملاحظات إضافية" بعده عمداً. راجع
        Step2Funeral.tsx (CondolencesFields) للتحكّم.
      */}
      {(() => {
        const funeralAndCondolences = (
          <>
            {/* ٩. صلاة الجنازة — "ويوارى الثرى في…" ملحقة داخل funeralSentence نفسها
                (بفاصلة، سطر مكمّل لا فقرة منفصلة)، وليست <p> مستقلة هنا. طرابلس وشمال
                لبنان (emphasizePrayerLocation): اسم المسجد يُفصل كسطر عريض مستقل بعد
                جملة الصلاة، بدل دمجه داخلها — راجع funeralSentenceCore/prayerLocationLine
                في render.ts (funeralSentence نفسها بلا تغيير، تبقى لبقية القوالب). */}
            <div data-fit-box style={{ fontSize: funeralBoxFontSize(1), fontWeight: funeralBoxWeight, lineHeight: FUNERAL_BOX_LINE_HEIGHT }}>
              {procession && <p data-edit="static:institution" data-edit-field="processionFrom">{procession}</p>}
              {emphasizePrayerLocation ? (
                <>
                  <p data-edit="static:prayer-burial" data-edit-field="prayerLocation">{funeralSentenceCore(data)}</p>
                  {prayerLocationLine(data) && (
                    <p data-edit="static:prayer-burial" data-edit-field="prayerLocation" style={{ fontSize: "1.3em", fontWeight: 700, margin: "0.2em 0" }}>{prayerLocationLine(data)}</p>
                  )}
                  {burialLine(data) && <p data-edit="static:prayer-burial" data-edit-field="burialLocation" style={{ fontSize: "0.85em", color: tokens.muted }}>{burialLine(data)}</p>}
                </>
              ) : (
                <p data-edit="static:prayer-burial" data-edit-field="prayerLocation">{funeralSentence(data)}</p>
              )}
            </div>

            {/* ١٠. التعزية */}
            {condolences.length > 0 && (
              <div data-fit-box style={{ fontSize: funeralBoxFontSize(0.95), fontWeight: funeralBoxWeight, color: tokens.muted, lineHeight: FUNERAL_BOX_LINE_HEIGHT }}>
                {condolences.map((line, i) => <p key={i} data-edit="static:condolences" data-edit-field={condolenceField(line)}>{line}</p>)}
              </div>
            )}
          </>
        )

        return (funeral.emphasizeFuneralBox ?? true) ? (
          <div style={{ border: `1px solid ${funeralBoxBorder}`, borderRadius: FUNERAL_BOX_RADIUS_PX, background: FUNERAL_BOX_BACKGROUND, padding: "0.6em 0.75em", display: "flex", flexDirection: "column", gap: "0.5em" }}>
            {funeralAndCondolences}
          </div>
        ) : (
          funeralAndCondolences
        )
      })()}

      {funeral.extraNotes?.trim() && <p data-edit="static:condolences" data-edit-field="extraNotes" style={{ fontSize: "0.9em", color: tokens.muted }}>{funeral.extraNotes}</p>}

      {/*
        الفقرات الثلاث الأخيرة ثابتة أسفل الصفحة دائماً (خاتمة الدعاء، إنّا لله وإنّا
        إليه راجعون، سطر العائلات) — margin-top:auto يدفعها للأسفل عند وجود فراغ
        (نعوة قصيرة النص)، بفضل minHeight الثابت على الجذر أعلاه. لا تُغيَّر إلى flex-grow
        على عنصر آخر — هذا يكسر حساب auto-fit (راجع useAutoFit.ts).
        متقاربة الأسطر دائماً ولا تأخذ من --fit-spread، بطلب صريح: الفراغ لنصوص الأعلى.
      */}
      <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "0.25em", lineHeight: 1.35 }}>
        {funeral.extraDividerLine && (
          <div style={{ borderTop: `1px solid ${tokens.muted}`, opacity: 0.8, marginBlock: "0.3em" }} />
        )}

        {/* ١١. خاتمة الدعاء */}
        <p data-edit="static:custom-texts" data-edit-field="closingDua" style={{ fontSize: "1.05em", fontWeight: 600, margin: 0 }}>{closingDua(data)}</p>

        {/*
          ١٢. إنّا لله وإنّا إليه راجعون — نفس ملف SVG اليدوي المستعمل أعلى الصفحة
          (handmadeFile="1")، لكن بعرض أصغر بكثير هنا (INNA_LILLAH_FOOTER_WIDTH_PX
          وليس targetWidthPx من QURAN_VERSES) — علامة ختامية صغيرة، لا مخطوطة رئيسية.
          حجمها قابل للتحكم اليدوي أيضاً عبر innaLillahScale.
        */}
        {deceased.hasInnaLillah && (
          <Calligraphy
            id="inna-lillah"
            handmadeFile={innaLillahVerse?.handmadeFile}
            fontFamily={tokens.calligraphyFont}
            widthPx={INNA_LILLAH_FOOTER_WIDTH_PX * (deceased.innaLillahScale ?? 1)}
            className="mx-auto"
            style={{ transform: `scaleX(${INNA_LILLAH_FOOTER_SCALE_X})` }}
            invert={template.calligraphyInvert}
            editId="static:quran"
          />
        )}

        {/* ١٣. سطر العائلات — familiesLineScope="parents-only" (طرابلس وشمال لبنان
            حصراً): عائلة الأب وعائلة الأم فقط، لا كل عائلات الأقارب والأصهار. */}
        <p data-edit="static:families" style={{ fontSize: "1.1em", fontWeight: 700, margin: 0 }}>{familiesLine(data, familiesLineScope)}</p>

        {/* ١٤. فوتر المطبعة — قابل للتفعيل والتحرير من المحرر. سطر واحد دائماً بنسبة
            ٨٠٪ من عرض الصفحة: يكبَّر النص القصير ويصغَّر الطويل (FitOneLine). */}
        {footerText && (
          <div data-edit="static:custom-texts" data-edit-field="printFooterText" style={{ marginTop: "0.15em", paddingTop: "0.2em", borderTop: `1px solid ${tokens.ink}`, color: tokens.muted }}>
            <FitOneLine text={footerText} />
          </div>
        )}
      </div>
    </div>
  )
}
