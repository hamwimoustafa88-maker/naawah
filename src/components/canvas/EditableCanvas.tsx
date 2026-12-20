"use client"

// غلاف المعاينة القابلة للنقر: كل كتلة في ObituaryBlocks.tsx تحمل data-edit (القسم)
// وdata-edit-field (الحقل). يبقى خارج #obituary-canvas فلا يدخل التصدير.

import type { MouseEvent, ReactNode } from "react"
import type { EditTarget } from "@/components/editor/revealSection"

/** أسطر المعاينة على الهاتف بارتفاع ٦-٨ بكسل، فالنقرة القريبة من السطر تكفي. */
const TOUCH_SLOP_PX = 24

function distanceToRect(rect: DOMRect, x: number, y: number): number {
  return Math.hypot(Math.max(rect.left - x, 0, x - rect.right), Math.max(rect.top - y, 0, y - rect.bottom))
}

function nearestBlock(root: HTMLElement, x: number, y: number): HTMLElement | undefined {
  let nearest: HTMLElement | undefined
  let shortest = TOUCH_SLOP_PX
  for (const el of root.querySelectorAll<HTMLElement>("[data-edit]")) {
    // getClientRects لا getBoundingClientRect: المقطع الملتف على سطرين ليس مستطيلاً واحداً.
    for (const rect of el.getClientRects()) {
      const distance = distanceToRect(rect, x, y)
      if (distance < shortest) {
        shortest = distance
        nearest = el
      }
    }
  }
  return nearest
}

export function EditableCanvas({ onEdit, children }: { onEdit: (target: EditTarget) => void; children: ReactNode }) {
  const handleClick = (event: MouseEvent<HTMLDivElement>) => {
    // تحديد نص لنسخه ليس طلب تعديل.
    if (window.getSelection()?.toString()) return
    const direct = (event.target as Element).closest<HTMLElement>("[data-edit]")
    const block = direct ?? nearestBlock(event.currentTarget, event.clientX, event.clientY)
    if (block?.dataset.edit) onEdit({ navId: block.dataset.edit, field: block.dataset.editField })
  }

  return (
    <div className="editable-canvas" onClick={handleClick}>
      {children}
    </div>
  )
}
