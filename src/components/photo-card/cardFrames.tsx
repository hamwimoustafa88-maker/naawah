// إطارات أشكال البطاقة وزخارفها. SVG بلا معرّفات ولا <pattern>: نسخ البطاقة تظهر معاً في قائمة الأشكال.

import type { CSSProperties, ReactNode } from "react"
import { CARD_HEIGHT_PX, CARD_WIDTH_PX } from "@/lib/photoCard/photoCard"
import type { Box, CardTemplate, CardTemplateId } from "@/lib/photoCard/templates"

const [W, H] = [CARD_WIDTH_PX, CARD_HEIGHT_PX]
const CORNERS = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const
/** ينقل رسم الزاوية العليا اليسرى إلى الزوايا الأربع. */
const inCorners = (draw: ReactNode) =>
  CORNERS.map(([x, y]) => (
    <g key={`${x}${y}`} transform={`translate(${x > 0 ? 0 : W} ${y > 0 ? 0 : H}) scale(${x} ${y})`}>{draw}</g>
  ))

const starPoints = (outer: number, inner: number, points = 8) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const radius = i % 2 === 0 ? outer : inner
    const angle = (Math.PI / points) * i
    return `${(radius * Math.sin(angle)).toFixed(2)},${(-radius * Math.cos(angle)).toFixed(2)}`
  }).join(" ")

/** خطان بزوايا مقعّرة تتوسّط كلاً منها نجمة ثمانية. */
function NightFrame({ accent }: { accent: string }) {
  const outline = (inset: number, radius: number) => {
    // القوس حول زاوية الإطار الخارجي نفسها في الخطين، فيبقيان متوازيين.
    const reach = Math.sqrt(radius ** 2 - (inset - 30) ** 2) + 30
    const arc = `A${radius},${radius} 0 0 0`
    return `M${reach},${inset} H${W - reach} ${arc} ${W - inset},${reach} V${H - reach} ${arc} ${W - reach},${H - inset} H${reach} ${arc} ${inset},${H - reach} V${reach} ${arc} ${reach},${inset}Z`
  }
  return (
    <>
      <path d={outline(30, 58)} fill="none" stroke={accent} strokeWidth={2} />
      <path d={outline(40, 70)} fill="none" stroke={accent} strokeWidth={0.9} opacity={0.75} />
      {inCorners(<polygon points={starPoints(17, 10.5)} transform="translate(46 46)" fill={accent} />)}
    </>
  )
}

/** إطار مخطوط قديم: حافة عريضة وخط رفيع تتقاطع أطرافه عند الزوايا. */
function IvoryFrame({ accent }: { accent: string }) {
  return (
    <>
      <rect x={24} y={24} width={W - 48} height={H - 48} fill="none" stroke={accent} strokeWidth={7} />
      <path d={`M46,46 H${W - 46} V${H - 46} H46Z`} fill="none" stroke={accent} strokeWidth={1.5} />
      {inCorners(
        <g fill="none" stroke={accent} strokeWidth={1.5}>
          <path d="M46,122 H84 V84 H122 V46" />
          <rect x={56} y={56} width={18} height={18} transform="rotate(45 65 65)" fill={accent} stroke="none" />
        </g>
      )}
    </>
  )
}

/** شريط أغمق يمرّ خلف الصورة، يمتد بعرض البطاقة. */
function RibbonFrame({ hasPhoto }: { hasPhoto: boolean }) {
  return (
    <>
      {hasPhoto && <rect x={0} y={0} width={W} height={480} fill="#d6cfc2" />}
      <rect x={0} y={H - 34} width={W} height={34} fill="#171513" />
    </>
  )
}

function WhiteFrame() {
  return <rect x={0} y={H - 20} width={W} height={20} fill="#111111" />
}

/** لوح أفتح خلف الصورة، وخطان قصيران يحدّان النص. */
function NavyFrame({ accent, hasPhoto }: { accent: string; hasPhoto: boolean }) {
  return (
    <>
      {hasPhoto && <rect x={0} y={0} width={310} height={H} fill="#1b2d4d" />}
      <rect x={0} y={0} width={W} height={14} fill={accent} />
      <rect x={0} y={H - 14} width={W} height={14} fill={accent} />
    </>
  )
}

/** زوايا فقط، كي لا يُحاط الوجه بإطار. */
function PortraitFrame({ accent }: { accent: string }) {
  return <>{inCorners(<path d="M36,130 V36 H130" fill="none" stroke={accent} strokeWidth={3} />)}</>
}

/** ألوان عريضة خلف الصورة، وبقية الإطارات فوقها. */
export const FRAME_BEHIND_PHOTO: CardTemplateId[] = ["navy", "ribbon"]

export function CardFrame({ template, hasPhoto }: { template: CardTemplate; hasPhoto: boolean }) {
  const { accent } = template.colors
  const frames: Record<CardTemplateId, ReactNode> = {
    night: <NightFrame accent={accent} />,
    ivory: <IvoryFrame accent={accent} />,
    ribbon: <RibbonFrame hasPhoto={hasPhoto} />,
    white: <WhiteFrame />,
    navy: <NavyFrame accent={accent} hasPhoto={hasPhoto} />,
    portrait: <PortraitFrame accent={accent} />,
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} aria-hidden>
      {frames[template.id]}
    </svg>
  )
}

/** border-radius لشكل الصورة. */
export function photoRadius({ photoShape }: CardTemplate, box: Box): string | undefined {
  return photoShape === "arch" ? `${box.width / 2}px ${box.width / 2}px 0 0` : undefined
}

/** زخرفة تتبع الصورة حين تُسحب أو تُكبَّر. */
export function PhotoSurround({ template, box }: { template: CardTemplate; box: Box }) {
  const { accent } = template.colors
  const ring = (gap: number, width: number, extra: CSSProperties = {}) => (
    <div style={{ position: "absolute", inset: -gap, border: `${width}px solid ${accent}`, pointerEvents: "none", ...extra }} />
  )
  switch (template.photoShape) {
    case "ribbon": {
      // إطار أبيض كالصور المطبوعة، وشريط أسود يلفّ زاويته.
      const [mat, start, band] = [18, box.width * 0.27, box.width * 0.13]
      const [width, height] = [box.width + mat * 2, box.height + mat * 2]
      return (
        <>
          {ring(mat, mat, { borderColor: "#ffffff" })}
          {ring(mat + 1.5, 1.5)}
          <svg viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", left: -mat, top: -mat, width, height, maxWidth: "none", pointerEvents: "none" }} aria-hidden>
            <polygon points={`0,${start} ${start},0 ${start + band},0 0,${start + band}`} fill="#111111" />
          </svg>
        </>
      )
    }
    case "arch": {
      const radius = (gap: number) => `${box.width / 2 + gap}px ${box.width / 2 + gap}px 0 0`
      return <>{ring(8, 4, { borderRadius: radius(8) })}{ring(20, 1.5, { borderRadius: radius(20) })}</>
    }
    case "framed":
      return ring(0, 3, { transform: "translate(22px, 22px)" })
    case "fade":
      return null
  }
}

export function Ornament({ template, width }: { template: CardTemplate; width: string }) {
  if (template.ornament === "none") return null
  const { accent } = template.colors
  return (
    <svg viewBox="0 0 260 16" style={{ display: "block", width, marginInline: "auto" }} aria-hidden>
      {template.ornament === "line" ? <path d="M90,8 H170" stroke={accent} strokeWidth={2} /> : (
        <g fill={accent} stroke={accent}>
          <path d="M4,8 H104 M156,8 H256" strokeWidth={1.25} fill="none" />
          <rect x="125" y="3" width="10" height="10" transform="rotate(45 130 8)" stroke="none" />
          <rect x="112" y="5.5" width="5" height="5" transform="rotate(45 114.5 8)" stroke="none" />
          <rect x="143" y="5.5" width="5" height="5" transform="rotate(45 145.5 8)" stroke="none" />
        </g>
      )}
    </svg>
  )
}
