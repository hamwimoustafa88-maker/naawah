"use client"

// نافذة وسط الشاشة. portal وz-70 إلزاميان: ترويسة المحرر (z-60) تعلو أي نافذة داخل اللوحة الجانبية.

import { useEffect, useRef, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"

export function Dialog({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const opener = document.activeElement
    panelRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      // الإغلاق بفتح حقل ينقل التركيز إليه، فلا يُعاد إلى الزر الذي فتح النافذة.
      if (opener instanceof HTMLElement && (document.activeElement === document.body || !document.activeElement)) opener.focus({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-xl bg-white text-foreground shadow-xl focus:outline-none"
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-3">
          <h2 className="text-base font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="-m-2 flex size-10 items-center justify-center text-black/60 hover:text-black/80">
            <X size={18} />
          </button>
        </div>
        <div className="flex min-h-0 flex-col gap-3 overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4">{children}</div>
        {footer && <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-black/15 px-4 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}
