"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Copy, Download, FolderOpen, Pencil, Plus, Trash2, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { backupFileName, obituariesToRestore, parseBackup, serializeBackup } from "@/lib/drafts/backup"
import { deleteSavedObituary, listSavedObituaries, saveObituary, type SavedObituary } from "@/lib/drafts/savedObituaries"
import { downloadBlob } from "@/lib/export/download"
import { deceasedNameLine } from "@/lib/obituary/render"
import { forgetEditLink } from "@/lib/sync/editLinks"
import { useEditorStore } from "@/store/editorStore"

/** زرا «نعوة جديدة» و«النعوات السابقة» في الترويسة، بنص ظاهر على الجوال أيضاً. */
export const HEADER_LABEL_BUTTON_CLASS =
  "inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-(--home-border) px-2.5 text-xs font-medium text-(--home-fg) transition-colors hover:bg-(--home-bg) disabled:pointer-events-none disabled:opacity-40 sm:gap-1.5 sm:px-3 sm:text-sm"

/** حفظ النعوات في ملف وفتحها على جهاز آخر — المتصفح وحده لا يحفظها إن مُسحت بياناته أو تبدّل الهاتف. */
function BackupActions({ items, onRestored }: { items: SavedObituary[]; onRestored: () => Promise<void> }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)

  const save = () => {
    // المفتوحة الآن قد تحمل تعديلاً أحدث من المحفوظ.
    const { archiveKey, data } = useEditorStore.getState()
    const latest = items.map((item) => (item.id === archiveKey ? { ...item, data } : item))
    downloadBlob(new Blob([serializeBackup(latest)], { type: "application/json" }), backupFileName())
    setMessage({ text: "حُفظت كل النعوات في ملف واحد. انقله إلى الجهاز الآخر، ثم اختر «استعادة من ملف» هناك.", isError: false })
  }

  const restore = async (file: File) => {
    try {
      const { obituaries, skipped } = parseBackup(await file.text())
      const restored = obituariesToRestore(obituaries, await listSavedObituaries())
      for (const item of restored) await saveObituary(item)
      await onRestored()
      const count = (n: number) => n.toLocaleString("ar-EG")
      const parts = [
        `النعوات المضافة: ${count(restored.length)}.`,
        obituaries.length > restored.length && `موجودة هنا مسبقاً: ${count(obituaries.length - restored.length)}.`,
        skipped > 0 && `تالفة لم تُضف: ${count(skipped)}.`,
      ]
      setMessage({ text: parts.filter(Boolean).join(" "), isError: skipped > 0 })
    } catch (err) {
      console.error(err)
      setMessage({ text: "تعذّرت الاستعادة. اختر ملف النسخة الاحتياطية المحفوظ من هذا الموقع.", isError: true })
    }
  }

  return (
    <div className="flex flex-col gap-2 border-t border-black/15 pt-3">
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={save} disabled={items.length === 0} className="h-10 flex-1 gap-1.5 px-2 text-xs">
          <Download size={16} />
          حفظ نسخة احتياطية
        </Button>
        <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()} className="h-10 flex-1 gap-1.5 px-2 text-xs">
          <Upload size={16} />
          استعادة من ملف
        </Button>
        {/* بلا accept: أندرويد يعطّل الملف في القائمة إن وصله عبر واتساب بنوع غير معروف. */}
        <input
          ref={inputRef}
          type="file"
          aria-label="ملف النسخة الاحتياطية"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            // التفريغ يسمح باختيار الملف نفسه مرة ثانية.
            e.target.value = ""
            if (file) void restore(file)
          }}
        />
      </div>
      {message && <p role="status" className={message.isError ? "text-xs font-medium text-red-600" : "text-xs font-medium text-green-800"}>{message.text}</p>}
    </div>
  )
}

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
      forgetEditLink(item.id)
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

            <BackupActions items={items} onRestored={loadItems} />

            <p className="text-xs leading-relaxed text-black/65">
              اضغط على الاسم لفتح النعوة وتعديلها، أو على زر النسخ لإعداد نعوة الأربعين أو الذكرى السنوية بالبيانات نفسها. تُحفظ كل نعوة تلقائياً في هذا المتصفح مع آخر تعديل، ومسح بياناته يحذفها، فاحفظ نسخة احتياطية منها. ولإكمال نعوة على جهاز آخر استعمل زر «التعديل من جهاز آخر» تحت المعاينة. أما عند التصدير فتُحفظ نسخة من النعوة في أرشيف الموقع.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
