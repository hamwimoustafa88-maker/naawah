"use client"

// رسم البطاقة بمقاسها الكامل (١٠٨٠×١٣٥٠). النصوص عمودان مرنان، وكل عنصر فيهما يُزاح عن مكانه بـ
// transform. الخطوط من التخطيط الجذري وحده: البطاقة تُعرض داخل portal خارج متغيّرات خطوط /create.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react"
import { Calligraphy } from "@/components/canvas/Calligraphy"
import { photoCropTransform } from "@/lib/obituary/photoCrop"
import type { ObituaryData, PhotoCardExtraId, PhotoCardItemId, PhotoCardTextId } from "@/lib/obituary/types"
import {
  BOTTOM_TEXT_IDS, CARD_HEIGHT_PX, CARD_WIDTH_PX, SIDE_TEXT_IDS,
  cardExtraIds, cardItemLabel, defaultLineWidth, extraHome, isCardItemAbsent, isCardItemRightAligned, isExtraId, photoBox, photoFades, resolveCardItem, resolveCardPhoto,
  resolveCardTemplate, resolveCardVerse, verseWidth,
} from "@/lib/photoCard/photoCard"
import type { Box, CardTemplate } from "@/lib/photoCard/templates"
import { CardFrame, FRAME_BEHIND_PHOTO, Ornament, PhotoSurround, photoRadius } from "./cardFrames"

const COLUMNS_GAP_PX = 36
const SIDE_PADDING_PX = 64
/** بلا صورة تأخذ النصوص البطاقة كلها. */
const FULL_TEXT_AREA = { top: 92, bottom: 92 }
const MIN_FIT = 0.55
const FIT_ITERATIONS = 8
const ORNAMENT_WIDTH_PX = 260

type TextStyle = CSSProperties & { sizePx: number }
function textStyle(id: PhotoCardTextId | PhotoCardExtraId, { colors, nameFont, bodyFont, nameSizePx }: CardTemplate): TextStyle {
  const body = { color: colors.text, fontFamily: bodyFont }
  if (isExtraId(id)) return { sizePx: 36, lineHeight: 1.5, fontWeight: 500, ...body }
  switch (id) {
    case "verse": return { sizePx: 50, lineHeight: 1.6, color: colors.name, fontFamily: "var(--font-amiri)" }
    case "intro": return { sizePx: 33, lineHeight: 1.65, ...body }
    case "title": return { sizePx: 38, lineHeight: 1.4, fontWeight: 700, ...body }
    case "name": return { sizePx: nameSizePx, lineHeight: 1.35, fontWeight: 700, color: colors.name, fontFamily: nameFont }
    case "about": return { sizePx: 34, lineHeight: 1.5, fontWeight: 500, ...body }
    case "death": return { sizePx: 30, lineHeight: 1.6, fontWeight: 500, ...body, color: colors.accent }
    case "funeral": return { sizePx: 30, lineHeight: 1.6, ...body }
    case "dua": return { sizePx: 35, lineHeight: 1.7, ...body }
  }
}

/** كل مقاس يتبع --card-fit، فيصغر النص كله معاً حين لا تتّسع له البطاقة. */
const fitted = (px: number) => `calc(${px}px * var(--card-fit, 1))`

/** تدرّج بمنحنى ناعم من طرفيه: التدرّج الخطي يترك خطاً ظاهراً على الوجه حيث ينتهي. */
function fadeStops(direction: string, color: string): string {
  const stops = Array.from({ length: 11 }, (_, i) => {
    const t = i / 10
    const alpha = Math.round((1 - t * t * (3 - 2 * t)) * 255).toString(16).padStart(2, "0")
    return `${color}${alpha} ${(2 + t * 98).toFixed(1)}%`
  })
  return `linear-gradient(to ${direction}, ${stops.join(", ")})`
}

/** تعتيم متدرّج فوق صورة كاملة: داكن خلف النصوص ثم يختفي تحت الوجه. */
const shadeStops = (color: string) => `linear-gradient(to top, ${color} 0%, ${color}f2 38%, ${color}b3 62%, ${color}4d 82%, ${color}00 100%)`

/** التلاشي طبقات بلون الخلفية لا mask-image: قناع CSS داخل SVG الملتقط لا يُرسم في كل المتصفحات. */
function Fades({ box, template }: { box: Box; template: CardTemplate }) {
  const fades = photoFades(box, template)
  const layers: CSSProperties[] = [
    { insetBlock: -4, left: -4, width: `${fades.left * 100}%`, background: fadeStops("right", template.background) },
    { insetBlock: -4, right: -4, width: `${fades.right * 100}%`, background: fadeStops("left", template.background) },
    { insetInline: -4, top: -4, height: `${fades.top * 100}%`, background: fadeStops("bottom", template.background) },
    { insetInline: -4, bottom: -4, height: `${fades.bottom * 100}%`, background: fadeStops("top", template.background) },
  ]
  return layers.map((style, i) => <div key={i} style={{ position: "absolute", pointerEvents: "none", ...style }} />)
}

/** يصغّر النصوص حتى يتّسع لها ارتفاع البطاقة، ولا يكبّرها فوق مقاس التصميم. */
function useCardFit(contentKey: string) {
  const columnRef = useRef<HTMLDivElement>(null)
  const [fontsLoaded, setFontsLoaded] = useState(0)

  useEffect(() => {
    const remeasure = () => setFontsLoaded((n) => n + 1)
    document.fonts?.addEventListener?.("loadingdone", remeasure)
    return () => document.fonts?.removeEventListener?.("loadingdone", remeasure)
  }, [])

  useLayoutEffect(() => {
    const column = columnRef.current
    if (!column) return
    // offsetHeight لا scrollHeight: الثانية تحسب إزاحات المستخدم أيضاً.
    const fits = (fit: number) => {
      column.style.setProperty("--card-fit", String(fit))
      const blocks = Array.from(column.children) as HTMLElement[]
      return blocks.reduce((sum, block) => sum + block.offsetHeight, COLUMNS_GAP_PX) <= column.clientHeight
    }
    if (fits(1)) return
    let [low, high] = [MIN_FIT, 1]
    for (let i = 0; i < FIT_ITERATIONS; i++) {
      const middle = (low + high) / 2
      if (fits(middle)) low = middle
      else high = middle
    }
    fits(low)
  }, [contentKey, fontsLoaded])

  return columnRef
}

export interface CardDrag {
  id: PhotoCardItemId
  dx: number
  dy: number
  scale: number
}

export function PhotoCardCanvas({ data, drag = null, selectedId = null, isPreview, ref }: {
  data: ObituaryData
  /** إزاحة العنصر المسحوب الآن ومقياسه، قبل حفظهما عند الإفلات. */
  drag?: CardDrag | null
  selectedId?: PhotoCardItemId | null
  /** نموذج مصغّر في قائمة الأشكال: للعرض فقط بلا عناصر قابلة للاختيار. */
  isPreview?: boolean
  ref?: Ref<HTMLDivElement>
}) {
  const template = resolveCardTemplate(data)
  const photo = resolveCardPhoto(data)
  const photoItem = { ...resolveCardItem("photo", data), ...(drag?.id === "photo" && drag) }
  const hasPhoto = photo !== null && !photoItem.hidden
  const texts = [...SIDE_TEXT_IDS, ...BOTTOM_TEXT_IDS].map((id) => ({ id, ...resolveCardItem(id, data) }))
  const verse = resolveCardVerse(data)
  const columnRef = useCardFit(JSON.stringify([template.id, hasPhoto, verse.id, verse.text, texts.map(({ text, width, hidden }) => [text, width, hidden])]))

  const itemProps = (id: PhotoCardItemId) => isPreview ? {} : ({
    "data-card-item": id,
    "data-selected": selectedId === id || undefined,
    tabIndex: 0,
    role: "button",
    "aria-label": `${cardItemLabel(id, data)}: اسحبه أو حرّكه بالأسهم`,
    "aria-pressed": selectedId === id,
  })

  /** المخطوطة في شريط فوق الصورة، لا أول عمود النصوص. */
  const verseBand = hasPhoto ? template.verseBand : undefined
  const isRightAligned = hasPhoto && template.main.align === "right"
  const renderText = (id: PhotoCardTextId | PhotoCardExtraId): ReactNode => {
    if (isCardItemAbsent(id, data)) return null
    const item = resolveCardItem(id, data)
    const { dx, dy, scale } = drag?.id === id ? drag : item
    const isRight = isCardItemRightAligned(id, data)
    const frame: CSSProperties = {
      width: "max-content",
      maxWidth: item.width ?? defaultLineWidth(id, data),
      // المقياس في transform لا في حجم الخط: التكبير لا يعيد توزيع الأسطر ولا يزيح بقية النصوص.
      transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
      transformOrigin: isRight ? "100% 50%" : "50% 50%",
      "--item-scale": scale,
      pointerEvents: "auto",
      textAlign: isRight ? "right" : "center",
    } as CSSProperties
    const ornament = <Ornament template={template} width={fitted(ORNAMENT_WIDTH_PX)} />
    if (id === "verse" && verse.file) {
      const widthPx = verseWidth(verse, data)
      return (
        <div key={id} {...itemProps(id)} style={{ ...frame, maxWidth: undefined }}>
          <div style={{ width: fitted(widthPx), marginInline: "auto", marginBottom: verseBand ? 0 : fitted(16) }}>
            <Calligraphy id={verse.id} handmadeFile={verse.file} widthPx={widthPx} fontFamily="var(--font-amiri)" invert={template.invertVerse} />
          </div>
          {!verseBand && ornament}
        </div>
      )
    }
    const { sizePx, ...style } = textStyle(id, template)
    return (
      <div key={id} {...itemProps(id)} style={{ ...frame, ...style, fontSize: fitted(sizePx), textWrap: "balance", overflowWrap: "anywhere" }}>
        {id === "dua" && template.ornament !== "none" && <div style={{ marginBottom: fitted(18) }}>{ornament}</div>}
        {/* سطر لكل فقرة لا white-space: التصدير يثبّت الأسطر بـnowrap الذي يلغي فواصل المستخدم. */}
        {(id === "verse" ? verse.text : item.text).split("\n").map((line, i) => <div key={i}>{line.trim() || <br />}</div>)}
        {id === "verse" && !verseBand && <div style={{ marginTop: fitted(10) }}>{ornament}</div>}
      </div>
    )
  }

  const box = photoBox(photoItem, template)
  const radius = photoRadius(template, box)
  const textArea = hasPhoto ? template.textArea : FULL_TEXT_AREA
  const { side, widthPx: mainWidthPx, fromTop } = template.main
  const frameBehind = FRAME_BEHIND_PHOTO.includes(template.id)
  const columnStyle: CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }

  return (
    <div
      ref={ref}
      data-photo-card
      dir="rtl"
      style={{ position: "relative", width: CARD_WIDTH_PX, height: CARD_HEIGHT_PX, overflow: "hidden", background: template.background, userSelect: "none", WebkitUserSelect: "none", touchAction: "none", "--card-outline": template.outline } as CSSProperties}
    >
      {frameBehind && <CardFrame template={template} hasPhoto={hasPhoto} />}
      {hasPhoto && (
        <div {...itemProps("photo")} style={{ position: "absolute", ...box }}>
          {/* القص على الصورة وحدها: التلاشي يتجاوز حافتها ببكسلات فلا يبقى خط رفيع عندها. */}
          <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: radius }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- صورة المستخدم من متصفحه */}
            <img
              src={photo.url}
              alt=""
              draggable={false}
              style={{
                position: "absolute", top: "50%", left: "50%", width: "calc(100% + 2px)", height: "calc(100% + 2px)", maxWidth: "none", objectFit: "cover",
                transform: photoCropTransform(photo.crop), filter: data.photoCard?.colorPhoto ? undefined : "grayscale(1)",
              }}
            />
          </div>
          {template.photoShape === "fade" ? <Fades box={box} template={template} /> : <PhotoSurround template={template} box={box} />}
        </div>
      )}
      {hasPhoto && template.shadeHeightPx && (
        <div style={{ position: "absolute", insetInline: 0, bottom: -1, height: template.shadeHeightPx, background: shadeStops(template.background), pointerEvents: "none" }} />
      )}
      {!frameBehind && <CardFrame template={template} hasPhoto={hasPhoto} />}
      {verseBand && (
        <div style={{ position: "absolute", insetInline: 0, top: verseBand.top, height: verseBand.height, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          {renderText("verse")}
        </div>
      )}
      <div
        ref={columnRef}
        style={{
          position: "absolute", insetInline: SIDE_PADDING_PX, ...textArea,
          display: "flex", flexDirection: "column", justifyContent: "space-between", pointerEvents: "none",
        }}
      >
        <div
          style={{
            ...columnStyle, gap: fitted(template.verseBand ? 16 : 26), marginBlock: hasPhoto && fromTop ? "0 auto" : "auto",
            // الاتجاه من اليمين: البداية يمين البطاقة والنهاية يسارها.
            ...(hasPhoto && side !== "center" && { alignSelf: side === "left" ? "flex-end" : "flex-start", width: mainWidthPx }),
            ...(isRightAligned && { alignItems: "flex-start" }),
          }}
        >
          {SIDE_TEXT_IDS.filter((id) => !(verseBand && id === "verse")).map(renderText)}
        </div>
        <div style={{ ...columnStyle, gap: fitted(20) }}>{BOTTOM_TEXT_IDS.map(renderText)}</div>
      </div>
      {/* النصوص الحرّة فوق العمودين لا فيهما: إضافة نص لا تزيح ما رتّبه المستخدم. */}
      {cardExtraIds(data).map((id) => {
        const { centerX, top } = extraHome(id, data)
        return (
          <div key={id} style={{ position: "absolute", left: centerX - CARD_WIDTH_PX / 2, width: CARD_WIDTH_PX, top, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
            {renderText(id)}
          </div>
        )
      })}
    </div>
  )
}
