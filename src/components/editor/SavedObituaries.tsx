"use client"

import { useEffect, useState } from "react"
import { Check, Copy, FolderOpen, Pencil, Plus, Trash2, X } from "lucide-react"
import { deleteSavedObituary, listSavedObituaries, type SavedObituary } from "@/lib/drafts/savedObituaries"
import { deceasedNameLine } from "@/lib/obituary/render"
import { useEditorStore } from "@/store/editorStore"

/** زرا «نعوة جديدة» و«النعوات السابقة» في الترويسة، بنص ظاهر على الجوال أيضاً. */
export const HEADER_LABEL_BUTTON_CLASS =
  "inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-(--home-border) px-2.5 text-xs font-medium text-(--home-fg) transition-colors hover:bg-(--home-bg) disabled:pointer-events-none disabled:opacity-40 sm:gap-1.5 sm:px-3 sm:text-sm"

/** زر "النعوات السابقة" في ترويسة المحرر ونافذة النعوات المحفوظة في هذا المتصفح. */
export function SavedObituaries() {
  const archiveKey = useEditorStore((s) => s.archiveKey)
  const openObituary = useEditorStore((s) => s.openObituary)
  const openCopy = useEditorStore((s) => s.openCopy)
  const reset = useEditorStore((s) => s.reset)
  const savedCount = useEditorStore((s) => s.savedIds.length)
  const [items, setItems] = useState<SavedObituary[] | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [error, setError] = useState(false)
  const open = items !== null

  const close = () => {
    setItems(null)
    setConfirmDeleteId(null)
    setError(false)
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [open])

  const loadItems = async () => {
    try {
      const saved = await listSavedObituaries()
      setItems(saved)
      useEditorStore.setState({ savedIds: saved.map((item) => item.id) })
    } catch (err) {
      console.error(err)
      setItems([])
      setError(true)
    }
  }

  const handleNew = () => {
    reset()
    close()
  }

  const handleOpen = (item: SavedObituary) => {
    if (item.id !== archiveKey) openObituary(item.id, item.data)
    close()
  }

  const handleCopy = (item: SavedObituary) => {
    // المفتوحة الآن قد تحمل تعديلاً أحدث من المحفوظ.
    const data = item.id === archiveKey ? useEditorStore.getState().data : item.data
    openCopy(data, deceasedNameLine(data.deceased) || "بدون اسم")
    close()
  }

  const handleDelete = async (item: SavedObituary) => {
    if (confirmDeleteId !== item.id) {
      setConfirmDeleteId(item.id)
      return
    }
    try {
      // التفريغ أولاً: يحفظ آخر تعديل معلَّق في النعوة، فلو تأخّر عن الحذف أعادها.
      if (item.id === archiveKey) reset()
      await deleteSavedObituary(item.id)
      setConfirmDeleteId(null)
      await loadItems()
    } catch (err) {
      console.error(err)
      setError(true)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={loadItems}
        aria-label="النعوات السابقة"
        title="افتح نعوة محفوظة في هذا المتصفح وعدّلها"
        className={HEADER_LABEL_BUTTON_CLASS}
      >
        <FolderOpen size={16} className="max-[359px]:hidden" />
        <span className="lg:hidden">السابقة</span>
        <span className="hidden lg:inline">النعوات السابقة</span>
        {savedCount > 0 && (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-white">
            {savedCount.toLocaleString("ar-EG")}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 p-4" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="النعوات السابقة"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-md flex-col gap-3 rounded-xl bg-white p-4 text-foreground shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">النعوات السابقة</h2>
              <button type="button" onClick={close} aria-label="إغلاق" className="text-black/60 hover:text-black/80">
                <X size={18} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleNew}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-accent bg-accent px-3 py-2 text-sm font-medium text-white"
            >
              <Plus size={16} />
              نعوة جديدة
            </button>

            {error && <p className="text-xs font-medium text-red-600">تعذّر الوصول إلى النعوات المحفوظة في هذا المتصفح.</p>}

            <div className="flex min-h-0 flex-col gap-1.5 overflow-x-hidden overflow-y-auto">
              {items.length === 0 && !error && (
                <p className="py-6 text-center text-sm text-black/65">لا توجد نعوات محفوظة بعد.</p>
              )}
              {items.map((item) => (
                <div key={item.id} className="flex items-center gap-2 rounded-lg border border-black/20 p-2">
                  <button type="button" onClick={() => handleOpen(item)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-right hover:text-accent">
                    <Pencil size={16} aria-hidden="true" className="shrink-0 text-accent" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {deceasedNameLine(item.data.deceased) || "نعوة بدون اسم"}
                      </span>
                      <span className="block text-xs text-black/65">
                        {item.data.isCopy && "نسخة · "}
                        {item.id === archiveKey
                          ? "مفتوحة الآن"
                          : new Date(item.lastUsedAt).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" })}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(item)}
                    aria-label="نسخ النعوة"
                    title="نسخ النعوة، مثلاً للأربعين أو الذكرى السنوية"
                    className="flex h-11 w-9 shrink-0 items-center justify-center text-black/50 hover:text-accent"
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label={confirmDeleteId === item.id ? "تأكيد حذف النعوة نهائياً" : "حذف النعوة"}
                    title={confirmDeleteId === item.id ? "اضغط مرة أخرى للحذف نهائياً" : "حذف النعوة"}
                    className={
                      confirmDeleteId === item.id
                        ? "flex shrink-0 items-center gap-1 rounded-md bg-red-600 px-2 py-1 text-xs font-medium text-white"
                        : "shrink-0 p-1 text-black/50 hover:text-red-600"
                    }
                  >
                    {confirmDeleteId === item.id ? (
                      <>
                        <Check size={14} />
                        تأكيد الحذف
                      </>
                    ) : (
                      <Trash2 size={16} />
                    )}
                  </button>
                </div>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-black/65">
              اضغط على الاسم لفتح النعوة وتعديلها، أو على زر النسخ لإعداد نعوة الأربعين أو الذكرى السنوية بالبيانات نفسها. تُحفظ كل نعوة تلقائياً في هذا المتصفح مع آخر تعديل، ومسح بياناته يحذفها. أما عند التصدير فتُحفظ نسخة من النعوة في أرشيف الموقع.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
