"use client"

// إطار العنصر المختار ومقابض زواياه. يُرسم خارج البطاقة نفسها فلا يصل إلى الصورة المصدَّرة، ويتبع
// العنصر بقياس مكانه بعد كل رسم. السحب نفسه في PhotoCardStudio.

import { useLayoutEffect, useRef, type CSSProperties, type RefObject } from "react"
import type { CardDrag } from "@/components/photo-card/PhotoCardCanvas"
import type { ObituaryData, PhotoCardItemId } from "@/lib/obituary/types"
import { CARD_HEIGHT_PX, CARD_WIDTH_PX, resolveCardTemplate } from "@/lib/photoCard/photoCard"

// كل المقاسات هنا ببكسل الشاشة، فلا تصغر المقابض مع البطاقة على الهاتف.
const GAP_PX = 6
const HANDLE_PX = 14
/** مساحة اللمس خارج الزاوية، وداخلها على الأكثر. */
const TOUCH_OUTSIDE_PX = 22
const TOUCH_INSIDE_PX = 20

const CORNERS = [
  { name: "top-left", x: "left", y: "top", cursor: "nwse-resize" },
  { name: "top-right", x: "right", y: "top", cursor: "nesw-resize" },
  { name: "bottom-left", x: "left", y: "bottom", cursor: "nesw-resize" },
  { name: "bottom-right", x: "right", y: "bottom", cursor: "nwse-resize" },
] as const
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" } as const

const px = (value: number) => `calc(${value} * var(--screen-px))`

export function TransformBox({ cardRef, id, data, drag, stageScale }: {
  cardRef: RefObject<HTMLDivElement | null>
  id: PhotoCardItemId
  data: ObituaryData
  drag: CardDrag | null
  stageScale: number
}) {
  const frameRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const [card, frame] = [cardRef.current, frameRef.current]
    if (!card || !frame) return
    const place = () => {
      const element = card.querySelector(`[data-card-item="${id}"]`)
      frame.hidden = !element
      if (!element) return
      const [outer, rect] = [card.getBoundingClientRect(), element.getBoundingClientRect()]
      // صورة تتجاوز البطاقة: الإطار عند حافة البطاقة كي تبقى الزوايا في متناول الإصبع.
      const edge = HANDLE_PX / 2 + 1
      const left = Math.max(rect.left - outer.left - GAP_PX, edge)
      const top = Math.max(rect.top - outer.top - GAP_PX, edge)
      const right = Math.min(rect.right - outer.left + GAP_PX, CARD_WIDTH_PX * stageScale - edge)
      const bottom = Math.min(rect.bottom - outer.top + GAP_PX, CARD_HEIGHT_PX * stageScale - edge)
      Object.assign(frame.style, { left: px(left), top: px(top), width: px(right - left), height: px(bottom - top) })
      // نص صغير: المقابض تترك وسطه للسحب.
      frame.style.setProperty("--touch-inside", px(Math.min(TOUCH_INSIDE_PX, (right - left) / 4, (bottom - top) / 4)))
    }
    place()
    // الخطوط والصور تصل بعد الرسم وتغيّر مقاس أي عنصر، فينزاح ما تحته.
    const observer = new ResizeObserver(place)
    card.querySelectorAll("[data-card-item]").forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [cardRef, id, data, drag, stageScale])

  const { outline } = resolveCardTemplate(data)
  return (
    <div
      ref={frameRef}
      data-transform-box
      aria-hidden="true"
      className="pointer-events-none absolute box-border"
      style={{ "--screen-px": `${1 / stageScale}px`, border: `${px(1.5)} solid ${outline}` } as CSSProperties}
    >
      {CORNERS.map(({ name, x, y, cursor }) => (
        <div
          key={name}
          data-corner={name}
          className="pointer-events-auto absolute"
          style={{ [x]: px(-TOUCH_OUTSIDE_PX), [y]: px(-TOUCH_OUTSIDE_PX), width: `calc(${px(TOUCH_OUTSIDE_PX)} + var(--touch-inside))`, height: `calc(${px(TOUCH_OUTSIDE_PX)} + var(--touch-inside))`, cursor, touchAction: "none" }}
        >
          <div
            className="absolute box-border rounded-[20%] bg-white"
            style={{
              [OPPOSITE[x]]: `calc(var(--touch-inside) - ${px(HANDLE_PX / 2)})`, [OPPOSITE[y]]: `calc(var(--touch-inside) - ${px(HANDLE_PX / 2)})`,
              width: px(HANDLE_PX), height: px(HANDLE_PX), border: `${px(2)} solid ${outline}`,
            }}
          />
        </div>
      ))}
    </div>
  )
}
