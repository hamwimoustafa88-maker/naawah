"use client"

// رسم البطاقة بمقاسها الكامل (١٠٨٠×١٣٥٠). النصوص عمودان مرنان، وكل عنصر فيهما يُزاح عن مكانه بـ
// transform. الخطوط من التخطيط الجذري وحده: البطاقة تُعرض داخل portal خارج متغيّرات خطوط /create.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react"
import { Calligraphy } from "@/components/canvas/Calligraphy"
import { photoCropTransform } from "@/lib/obituary/photoCrop"
import type { ObituaryData, PhotoCardExtraId, PhotoCardItemId, PhotoCardTextId } from "@/lib/obituary/types"
import {
  BOTTOM_TEXT_IDS, CARD_BACKGROUND, CARD_HEIGHT_PX, CARD_WIDTH_PX, SIDE_TEXT_IDS,
  cardExtraIds, cardItemLabel, defaultLineWidth, extraTop, isCardItemAbsent, isExtraId, photoBox, photoFades, resolveCardItem, resolveCardPhoto,
  resolveCardVerse,
} from "@/lib/photoCard/photoCard"

const GOLD = "#d9b365"
const IVORY = "#f3eee3"
const PADDING_PX = { x: 64, y: 92 }
const COLUMNS_GAP_PX = 36
const VERSE_WIDTH_PX = 430
const MIN_FIT = 0.55
const FIT_ITERATIONS = 8

type TextStyle = CSSProperties & { sizePx: number }
const EXTRA_STYLE: TextStyle = { sizePx: 36, lineHeight: 1.5, color: IVORY, fontFamily: "var(--font-tajawal)", fontWeight: 500 }
const TEXT_STYLES: Record<PhotoCardTextId, TextStyle> = {
  verse: { sizePx: 50, lineHeight: 1.6, color: "#ffffff", fontFamily: "var(--font-amiri)" },
  intro: { sizePx: 33, lineHeight: 1.65, color: IVORY, fontFamily: "var(--font-tajawal)" },
  title: { sizePx: 38, lineHeight: 1.4, color: IVORY, fontFamily: "var(--font-tajawal)", fontWeight: 700 },
  name: { sizePx: 78, lineHeight: 1.35, color: GOLD, fontFamily: "var(--font-cairo)", fontWeight: 700 },
  about: { sizePx: 34, lineHeight: 1.5, color: IVORY, fontFamily: "var(--font-tajawal)", fontWeight: 500 },
  death: { sizePx: 30, lineHeight: 1.6, color: GOLD, fontFamily: "var(--font-tajawal)", fontWeight: 500 },
  funeral: { sizePx: 30, lineHeight: 1.6, color: IVORY, fontFamily: "var(--font-tajawal)" },
  dua: { sizePx: 35, lineHeight: 1.7, color: IVORY, fontFamily: "var(--font-tajawal)" },
}

/** كل مقاس يتبع --card-fit، فيصغر النص كله معاً حين لا تتّسع له البطاقة. */
const fitted = (px: number) => `calc(${px}px * var(--card-fit, 1))`

/** تدرّج بمنحنى ناعم من طرفيه: التدرّج الخطي يترك خطاً ظاهراً على الوجه حيث ينتهي. */
const FADE_STOPS = Array.from({ length: 11 }, (_, i) => {
  const t = i / 10
  return `rgb(12 12 13 / ${(1 - t * t * (3 - 2 * t)).toFixed(3)}) ${(2 + t * 98).toFixed(1)}%`
}).join(", ")
const fadeStops = (direction: string) => `linear-gradient(to ${direction}, ${FADE_STOPS})`

/** التلاشي طبقات بلون الخلفية لا mask-image: قناع CSS داخل SVG الملتقط لا يُرسم في كل المتصفحات. */
function Fades({ box }: { box: ReturnType<typeof photoBox> }) {
  const fades = photoFades(box)
  const layers: CSSProperties[] = [
    { insetBlock: -4, left: -4, width: `${fades.left * 100}%`, background: fadeStops("right") },
    { insetBlock: -4, right: -4, width: `${fades.right * 100}%`, background: fadeStops("left") },
    { insetInline: -4, top: -4, height: `${fades.top * 100}%`, background: fadeStops("bottom") },
    { insetInline: -4, bottom: -4, height: `${fades.bottom * 100}%`, background: fadeStops("top") },
  ]
  return layers.map((style, i) => <div key={i} style={{ position: "absolute", pointerEvents: "none", ...style }} />)
}

function Ornament() {
  return (
    <svg viewBox="0 0 260 16" style={{ display: "block", width: fitted(260), marginInline: "auto" }} aria-hidden>
      <g fill={GOLD} stroke={GOLD}>
        <path d="M4,8 H104 M156,8 H256" strokeWidth={1.25} fill="none" />
        <rect x="125" y="3" width="10" height="10" transform="rotate(45 130 8)" stroke="none" />
        <rect x="112" y="5.5" width="5" height="5" transform="rotate(45 114.5 8)" stroke="none" />
        <rect x="143" y="5.5" width="5" height="5" transform="rotate(45 145.5 8)" stroke="none" />
      </g>
    </svg>
  )
}

/** خطان ذهبيان بزوايا مقعّرة تتوسّط كلاً منها نجمة ثمانية. */
function CardFrame() {
  const outline = (inset: number, radius: number) => {
    // القوس حول زاوية الإطار الخارجي نفسها في الخطين، فيبقيان متوازيين.
    const reach = Math.sqrt(radius ** 2 - (inset - 30) ** 2) + 30
    const [right, bottom] = [CARD_WIDTH_PX, CARD_HEIGHT_PX]
    const arc = `A${radius},${radius} 0 0 0`
    return `M${reach},${inset} H${right - reach} ${arc} ${right - inset},${reach} V${bottom - reach} ${arc} ${right - reach},${bottom - inset} H${reach} ${arc} ${inset},${bottom - reach} V${reach} ${arc} ${reach},${inset}Z`
  }
  const star = Array.from({ length: 16 }, (_, i) => {
    const radius = i % 2 === 0 ? 17 : 10.5
    return `${(radius * Math.sin((Math.PI / 8) * i)).toFixed(2)},${(-radius * Math.cos((Math.PI / 8) * i)).toFixed(2)}`
  }).join(" ")
  return (
    <svg
      viewBox={`0 0 ${CARD_WIDTH_PX} ${CARD_HEIGHT_PX}`}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      aria-hidden
    >
      <g fill="none" stroke={GOLD}>
        <path d={outline(30, 58)} strokeWidth={2} />
        <path d={outline(40, 70)} strokeWidth={0.9} opacity={0.75} />
      </g>
      {[[46, 46], [CARD_WIDTH_PX - 46, 46], [46, CARD_HEIGHT_PX - 46], [CARD_WIDTH_PX - 46, CARD_HEIGHT_PX - 46]].map(([x, y]) => (
        <polygon key={`${x}-${y}`} points={star} transform={`translate(${x} ${y})`} fill={GOLD} />
      ))}
    </svg>
  )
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
}

export function PhotoCardCanvas({ data, drag, selectedId, ref }: {
  data: ObituaryData
  /** إزاحة العنصر المسحوب الآن، قبل حفظها عند الإفلات. */
  drag: CardDrag | null
  selectedId: PhotoCardItemId | null
  ref: Ref<HTMLDivElement>
}) {
  const photo = resolveCardPhoto(data)
  const photoItem = { ...resolveCardItem("photo", data), ...(drag?.id === "photo" && drag) }
  const hasPhoto = photo !== null && !photoItem.hidden
  const texts = [...SIDE_TEXT_IDS, ...BOTTOM_TEXT_IDS].map((id) => ({ id, ...resolveCardItem(id, data) }))
  const verse = resolveCardVerse(data)
  const columnRef = useCardFit(JSON.stringify([hasPhoto, verse.id, verse.text, texts.map(({ text, scale, width, hidden }) => [text, scale, width, hidden])]))

  const itemProps = (id: PhotoCardItemId) => ({
    "data-card-item": id,
    "data-selected": selectedId === id || undefined,
    tabIndex: 0,
    role: "button",
    "aria-label": `${cardItemLabel(id, data)}: اسحبه أو حرّكه بالأسهم`,
    "aria-pressed": selectedId === id,
  })

  const renderText = (id: PhotoCardTextId | PhotoCardExtraId): ReactNode => {
    if (isCardItemAbsent(id, data)) return null
    const item = resolveCardItem(id, data)
    const { dx, dy } = drag?.id === id ? drag : item
    const frame: CSSProperties = {
      width: "max-content",
      maxWidth: item.width ?? defaultLineWidth(id, hasPhoto),
      transform: `translate(${dx}px, ${dy}px)`,
      pointerEvents: "auto",
      textAlign: "center",
    }
    if (id === "verse" && verse.file) {
      const widthPx = (verse.wide ? defaultLineWidth("verse", hasPhoto) : VERSE_WIDTH_PX) * item.scale
      return (
        <div key={id} {...itemProps(id)} style={{ ...frame, maxWidth: undefined }}>
          <div style={{ width: fitted(widthPx), marginInline: "auto", marginBottom: fitted(16) }}>
            <Calligraphy id={verse.id} handmadeFile={verse.file} widthPx={widthPx} fontFamily="var(--font-amiri)" invert />
          </div>
          <Ornament />
        </div>
      )
    }
    const { sizePx, ...style } = isExtraId(id) ? EXTRA_STYLE : TEXT_STYLES[id]
    return (
      <div key={id} {...itemProps(id)} style={{ ...frame, ...style, fontSize: fitted(sizePx * item.scale), textWrap: "balance", overflowWrap: "anywhere" }}>
        {id === "dua" && <div style={{ marginBottom: fitted(18) }}><Ornament /></div>}
        {/* سطر لكل فقرة لا white-space: التصدير يثبّت الأسطر بـnowrap الذي يلغي فواصل المستخدم. */}
        {(id === "verse" ? verse.text : item.text).split("\n").map((line, i) => <div key={i}>{line.trim() || <br />}</div>)}
        {id === "verse" && <div style={{ marginTop: fitted(10) }}><Ornament /></div>}
      </div>
    )
  }

  const box = photoBox(photoItem)
  const columnStyle: CSSProperties = { display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }

  return (
    <div
      ref={ref}
      data-photo-card
      dir="rtl"
      style={{ position: "relative", width: CARD_WIDTH_PX, height: CARD_HEIGHT_PX, overflow: "hidden", background: CARD_BACKGROUND, userSelect: "none", WebkitUserSelect: "none", touchAction: "none" }}
    >
      {hasPhoto && (
        <div {...itemProps("photo")} style={{ position: "absolute", ...box }}>
          {/* القص على الصورة وحدها: التلاشي يتجاوز حافتها ببكسلات فلا يبقى خط رفيع عندها. */}
          <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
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
          <Fades box={box} />
        </div>
      )}
      <CardFrame />
      <div
        ref={columnRef}
        style={{
          position: "absolute", insetInline: PADDING_PX.x, insetBlock: PADDING_PX.y,
          display: "flex", flexDirection: "column", justifyContent: "space-between", pointerEvents: "none",
        }}
      >
        <div style={{ ...columnStyle, marginBlock: "auto", gap: fitted(26), ...(hasPhoto && { alignSelf: "flex-end", width: defaultLineWidth("name", true) }) }}>
          {SIDE_TEXT_IDS.map(renderText)}
        </div>
        <div style={{ ...columnStyle, gap: fitted(20) }}>{BOTTOM_TEXT_IDS.map(renderText)}</div>
      </div>
      {/* النصوص الحرّة فوق العمودين لا فيهما: إضافة نص لا تزيح ما رتّبه المستخدم. */}
      {cardExtraIds(data).map((id) => (
        <div key={id} style={{ position: "absolute", insetInline: 0, top: extraTop(id), display: "flex", justifyContent: "center", pointerEvents: "none" }}>
          {renderText(id)}
        </div>
      ))}
    </div>
  )
}
