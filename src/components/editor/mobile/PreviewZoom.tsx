"use client"

// معاينة ملء الشاشة على الهاتف: الصفحة بحجمها الحقيقي أو أكبر، والتنقّل فيها بالسحب.

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { X, ZoomIn, ZoomOut } from "lucide-react"
import { EditableCanvas } from "@/components/canvas/EditableCanvas"
import { ObituaryCanvas } from "@/components/canvas/ObituaryCanvas"
import type { EditTarget } from "@/components/editor/revealSection"
import { A4_HEIGHT_PX, A4_WIDTH_PX } from "@/lib/obituary/pageSize"
import { useEditorStore } from "@/store/editorStore"

const ZOOM_LEVELS = [0.7, 1, 1.4, 1.9]
const INITIAL_LEVEL = 1

export function PreviewZoom({ onEdit, onClose }: { onEdit: (target: EditTarget) => void; onClose: () => void }) {
  const data = useEditorStore((s) => s.data)
  const [level, setLevel] = useState(INITIAL_LEVEL)
  const scrollRef = useRef<HTMLDivElement>(null)
  /** نقطة الصفحة التي تبقى وسط الشاشة عند تغيير الحجم، كنسبة من أبعادها: أعلى الصفحة ووسطها أولاً. */
  const centerRef = useRef({ x: 0.5, y: 0 })
  const scale = ZOOM_LEVELS[level]

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    el.scrollLeft = centerRef.current.x * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = centerRef.current.y * el.scrollHeight - el.clientHeight / 2
  }, [scale])

  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [])

  const changeLevel = (step: number) => {
    const el = scrollRef.current
    if (el) {
      centerRef.current = {
        x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
        y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
      }
    }
    setLevel((current) => current + step)
  }

  const buttonClass = "flex size-11 items-center justify-center rounded-full bg-white/15 text-white active:bg-white/30 disabled:opacity-35"

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="معاينة مكبّرة" className="fixed inset-0 z-70 flex flex-col bg-neutral-900 lg:hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 px-3 py-2 text-white">
        <button type="button" onClick={onClose} aria-label="إغلاق" className={buttonClass}>
          <X size={20} />
        </button>
        <p className="min-w-0 text-center text-xs text-white/85">اسحب للتنقّل، واضغط على أي سطر لتعديله</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => changeLevel(-1)} disabled={level === 0} aria-label="تصغير" className={buttonClass}>
            <ZoomOut size={20} />
          </button>
          <button type="button" onClick={() => changeLevel(1)} disabled={level === ZOOM_LEVELS.length - 1} aria-label="تكبير" className={buttonClass}>
            <ZoomIn size={20} />
          </button>
        </div>
      </div>
      {/* dir="ltr" كي تكون قيم scrollLeft موجبة من يسار الصفحة؛ الكانفاس نفسه يبقى rtl. */}
      <div ref={scrollRef} dir="ltr" data-zoom-scroll className="min-h-0 flex-1 overflow-auto overscroll-contain">
        {/* transform لا يغيّر الأبعاد الفعلية، فهذا الصندوق يعطي التمرير مساحته. */}
        <div style={{ width: A4_WIDTH_PX * scale, height: A4_HEIGHT_PX * scale, marginInline: "auto", overflow: "hidden" }}>
          <div style={{ width: A4_WIDTH_PX, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <EditableCanvas
              onEdit={(target) => {
                onClose()
                onEdit(target)
              }}
            >
              {/* معرّف لا يعرفه التصدير (CANVAS_IDS)، وبلا reportFit: النسخة المعروضة خلفها تبلّغ الحالة. */}
              <ObituaryCanvas data={data} id="obituary-canvas-zoom" nameHeadingLevel="div" />
            </EditableCanvas>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
