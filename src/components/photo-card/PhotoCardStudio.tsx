"use client"

// شاشة كاملة لبطاقة صورة الفقيد: البطاقة بجانب أدواتها على الكمبيوتر وفوقها على الهاتف. البطاقة
// تُعرض دائماً كاملة بلا تمرير، فالسحب عليها يحرّك عناصرها فقط.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"
import { createPortal } from "react-dom"
import { ChevronRight, Download, Loader2, Share2, Undo2 } from "lucide-react"
import { ReadyExportDialog } from "@/components/editor/ReadyExportDialog"
import { PhotoCardCanvas, type CardDrag } from "@/components/photo-card/PhotoCardCanvas"
import { PhotoCardPanel } from "@/components/photo-card/PhotoCardPanel"
import { TransformBox } from "@/components/photo-card/TransformBox"
import { Button } from "@/components/ui/Button"
import { exportPhotoCard, type ReadyImage, type ReadyShare } from "@/lib/export/actions"
import type { PhotoCardItemId } from "@/lib/obituary/types"
import { CARD_HEIGHT_PX, CARD_WIDTH_PX, boundedOffset, fittedScale, isCardItemRightAligned, isExtraId, resizedFromCorner, resolveCardItem, resolveCardPhoto, snappedOffset, type Box, type CardCorner } from "@/lib/photoCard/photoCard"
import { useEditorStore } from "@/store/editorStore"

/** حركة أقل من هذا ضغطة لاختيار العنصر لا سحب له. */
const DRAG_THRESHOLD_PX = 5
const ARROW_STEP_PX = 10
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/** المنطقة المرئية فوق لوحة المفاتيح، وundefined بلا لوحة مفاتيح. */
function useAreaAboveKeyboard() {
  const [area, setArea] = useState<{ top: number; height: number }>()
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      const keyboardOpen = window.innerHeight - viewport.height > 1 && viewport.scale <= 1.01
      const next = keyboardOpen ? { top: Math.round(viewport.offsetTop), height: Math.round(viewport.height) } : undefined
      setArea((current) => (current?.top === next?.top && current?.height === next?.height ? current : next))
    }
    update()
    viewport.addEventListener("resize", update)
    viewport.addEventListener("scroll", update)
    return () => {
      viewport.removeEventListener("resize", update)
      viewport.removeEventListener("scroll", update)
    }
  }, [])
  return area
}

const itemAt = (element: Element) => element.closest<HTMLElement>("[data-card-item]")?.dataset.cardItem as PhotoCardItemId | undefined

export function PhotoCardStudio({ onClose }: { onClose: () => void }) {
  const data = useEditorStore((s) => s.data)
  const updateItem = useEditorStore((s) => s.updatePhotoCardItem)
  const updateCard = useEditorStore((s) => s.updatePhotoCard)
  const undo = useEditorStore((s) => s.undo)
  const canUndo = useEditorStore((s) => s.past.length > 0)

  const [pickedId, setSelectedId] = useState<PhotoCardItemId | null>(() => (resolveCardPhoto(data) ? null : "photo"))
  // نص حرّ حُذف، بزره أو بالتراجع، لم يعد مختاراً.
  const selectedId = pickedId && isExtraId(pickedId) && !data.photoCard?.items?.[pickedId] ? null : pickedId
  const [drag, setDrag] = useState<CardDrag | null>(null)
  const [busy, setBusy] = useState<"download" | "share" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState<ReadyShare | ReadyImage | null>(null)

  const dialogRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const pressRef = useRef<{ id: PhotoCardItemId; pointerId: number; x: number; y: number; from: { dx: number; dy: number; scale: number }; box: Box; corner?: CardCorner; moved: boolean; last?: CardDrag } | null>(null)
  const [scale, setScale] = useState(0)
  const visibleArea = useAreaAboveKeyboard()

  useLayoutEffect(() => {
    const area = areaRef.current
    if (!area) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setScale(Math.max(0, Math.min(width / CARD_WIDTH_PX, height / CARD_HEIGHT_PX)))
    })
    observer.observe(area)
    return () => observer.disconnect()
  }, [])

  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])
  useEffect(() => {
    const opener = document.activeElement
    dialogRef.current?.focus()
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      // نافذة «الصورة جاهزة» فوق هذه الشاشة، وEscape يغلق العليا وحدها.
      const dialogs = document.querySelectorAll('body > [role="dialog"], body > * > [role="dialog"]')
      if (e.key === "Escape" && dialogs[dialogs.length - 1] === dialogRef.current) onCloseRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    document.addEventListener("keydown", onKeyDown, true)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener("keydown", onKeyDown, true)
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  /** موضع العنصر الحالي ببكسل البطاقة، بإزاحته. */
  const boxOf = (id: PhotoCardItemId): Box | null => {
    const card = cardRef.current
    const element = card?.querySelector(`[data-card-item="${id}"]`)
    if (!card || !element) return null
    const outer = card.getBoundingClientRect()
    const rect = element.getBoundingClientRect()
    const ratio = outer.width / CARD_WIDTH_PX
    return { left: (rect.left - outer.left) / ratio, top: (rect.top - outer.top) / ratio, width: rect.width / ratio, height: rect.height / ratio }
  }

  const moveTo = (id: PhotoCardItemId, to: { dx: number; dy: number }) => {
    const box = boxOf(id)
    if (!box) return
    const current = resolveCardItem(id, useEditorStore.getState().data)
    const next = boundedOffset(id, box, current, to)
    if (next.dx !== current.dx || next.dy !== current.dy) updateItem(id, next)
  }

  /** نص كبر أو طال قد يتجاوز حافة البطاقة، فيُعاد إلى داخلها بعد رسمه. */
  const keepInside = (id: PhotoCardItemId) => {
    requestAnimationFrame(() => {
      const box = boxOf(id)
      const item = resolveCardItem(id, useEditorStore.getState().data)
      const largest = box ? fittedScale(id, box, item.scale) : item.scale
      if (item.scale <= largest) return moveTo(id, item)
      updateItem(id, { scale: largest })
      requestAnimationFrame(() => moveTo(id, item))
    })
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (pressRef.current || e.button !== 0) return
    const target = e.target as Element
    const handle = target.closest<HTMLElement>("[data-corner]")?.dataset.corner
    const id = handle && selectedId ? selectedId : itemAt(target)
    setSelectedId(id ?? null)
    const box = id && boxOf(id)
    if (!id || !box) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const corner: CardCorner | undefined = handle ? { x: handle.includes("right") ? 1 : -1, y: handle.includes("bottom") ? 1 : -1 } : undefined
    pressRef.current = { id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, from: resolveCardItem(id, data), box, corner, moved: false }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const press = pressRef.current
    if (!press || press.pointerId !== e.pointerId) return
    const [x, y] = [e.clientX - press.x, e.clientY - press.y]
    if (!press.moved && Math.hypot(x, y) < DRAG_THRESHOLD_PX) return
    press.moved = true
    const { id, box, from, corner } = press
    if (corner) {
      press.last = { id, ...resizedFromCorner(id, box, from, corner, { x: x / scale, y: y / scale }, isCardItemRightAligned(id, data) ? 1 : 0.5) }
    } else {
      const to = { dx: from.dx + x / scale, dy: from.dy + y / scale }
      press.last = { id, scale: from.scale, ...boundedOffset(id, box, from, snappedOffset(id, box, from, to)) }
    }
    setDrag(press.last)
  }

  // الحفظ عند الإفلات وحده: كل تغيير في المتجر يعيد قياس صفحة النعوة خلف هذه الشاشة.
  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const press = pressRef.current
    if (press?.pointerId !== e.pointerId) return
    pressRef.current = null
    // من المرجع لا من الحالة: الإفلات السريع يسبق رسم آخر حركة فيضيع جزء من السحب.
    if (press.last) {
      const { id, dx, dy, scale: resized } = press.last
      updateItem(id, press.corner ? { dx, dy, scale: resized } : { dx, dy })
    } else if (press.corner) {
      // ضغطة بلا سحب على زاوية تغطي عنصراً مجاوراً: المقصود ذلك العنصر.
      const beneath = document.elementsFromPoint(e.clientX, e.clientY).map(itemAt).find(Boolean)
      if (beneath) setSelectedId(beneath)
    }
    setDrag(null)
  }

  const onCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const id = (e.target as HTMLElement).dataset.cardItem as PhotoCardItemId | undefined
    if (!id) return
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      setSelectedId(id)
      return
    }
    const arrow = ARROWS[e.key]
    if (!arrow) return
    e.preventDefault()
    setSelectedId(id)
    const { dx, dy } = resolveCardItem(id, data)
    moveTo(id, { dx: dx + arrow[0] * ARROW_STEP_PX, dy: dy + arrow[1] * ARROW_STEP_PX })
  }

  const run = async (action: "download" | "share") => {
    const card = cardRef.current
    if (!card) return
    const name = resolveCardItem("name", data)
    if (!name.hidden && !name.text.trim()) {
      setSelectedId("name")
      setError("اكتب اسم الفقيد أولاً.")
      return
    }
    setBusy(action)
    setError(null)
    try {
      setReady((await exportPhotoCard(card, data, action)) ?? null)
    } catch (err) {
      setError(action === "share" ? "تعذّرت المشاركة. حاول مجدداً." : "تعذّر تحميل البطاقة. حاول مجدداً.")
      console.error(err)
    } finally {
      setBusy(null)
    }
  }

  return createPortal(
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="بطاقة بصورة الفقيد"
      className="fixed inset-x-0 top-0 z-70 flex h-dvh flex-col bg-background text-foreground focus:outline-none"
      style={visibleArea}
    >
      <div className="flex shrink-0 items-center gap-1.5 border-b border-black/15 bg-white px-3 py-2">
        <Button variant="ghost" onClick={onClose} aria-label="العودة إلى النعوة" className="px-2">
          <ChevronRight size={20} />
          <span className="max-sm:hidden">النعوة</span>
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-sm font-bold sm:text-base">بطاقة الصورة</h2>
        <Button variant="ghost" onClick={undo} disabled={!canUndo} aria-label="تراجع" title="خطوة إلى الوراء" className="w-10 px-0">
          <Undo2 size={18} />
        </Button>
        <Button variant="outline" onClick={() => void run("download")} disabled={busy !== null} className="px-3">
          {busy === "download" ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          تحميل
        </Button>
        <Button onClick={() => void run("share")} disabled={busy !== null} className="px-3">
          {busy === "share" ? <Loader2 size={16} className="animate-spin" /> : <Share2 size={16} />}
          مشاركة
        </Button>
      </div>
      {error && <p role="alert" className="shrink-0 bg-red-50 px-4 py-2 text-center text-sm font-medium text-red-700">{error}</p>}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row-reverse">
        <div className="min-h-0 min-w-0 flex-1 bg-neutral-800 p-3 lg:p-6">
          <div ref={areaRef} className="flex h-full items-center justify-center overflow-hidden">
            {/* transform لا يغيّر الأبعاد، فهذا الصندوق يعطي البطاقة مساحتها المصغّرة. */}
            <div className="shrink-0 overflow-hidden" dir="ltr" style={{ width: CARD_WIDTH_PX * scale, height: CARD_HEIGHT_PX * scale }}>
              <div
                className="photo-card-stage relative origin-top-left"
                style={{ width: CARD_WIDTH_PX, height: CARD_HEIGHT_PX, transform: `scale(${scale})`, touchAction: "none" }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                onKeyDown={onCardKeyDown}
              >
                <PhotoCardCanvas ref={cardRef} data={data} drag={drag} selectedId={selectedId} />
                {selectedId && scale > 0 && <TransformBox key={selectedId} cardRef={cardRef} id={selectedId} data={data} drag={drag} stageScale={scale} />}
              </div>
            </div>
          </div>
        </div>
        {/* ارتفاع ثابت على الهاتف: لوحة تكبر عند اختيار عنصر تصغّر البطاقة تحت إصبع من يسحبه. */}
        <div className="shrink-0 overflow-x-hidden overflow-y-auto overscroll-contain bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] max-lg:h-[42%] lg:w-96">
          <PhotoCardPanel selectedId={selectedId} onSelect={setSelectedId} onResized={keepInside} onResetDesign={() => updateCard({ items: undefined })} />
        </div>
      </div>
      <ReadyExportDialog ready={ready} imageAlt="بطاقة الفقيد" onClose={() => setReady(null)} onShareFailed={() => setError("تعذّرت المشاركة. حاول مجدداً.")} />
    </div>,
    document.body
  )
}
