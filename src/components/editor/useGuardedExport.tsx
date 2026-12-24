"use client"

// منطق التصدير المشترك بين شريط التصدير وترويسة المحرر: حالة الانشغال والخطأ،
// ونافذة التنبيهات قبل التصدير. portal إلزامي لأن ترويسة z-60 تعلو أي نافذة داخل اللوحة الجانبية.

import { useState } from "react"
import { createPortal } from "react-dom"
import { AlertTriangle, Download, Share2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog } from "@/components/ui/Dialog"
import { createPublicLink, exportPdf, exportPng, exportPrintPdf, exportShare, type ExportKind, type ReadyImage, type ReadyShare } from "@/lib/export/actions"
import { exportIssues } from "@/lib/obituary/exportChecks"
import { useEditorStore } from "@/store/editorStore"

export type GuardedExportKind = ExportKind | "link"

const ERROR_MESSAGES: Record<GuardedExportKind, string> = {
  png: "تعذّر تصدير الصورة. حاول مجدداً.",
  pdf: "تعذّر تصدير PDF. حاول مجدداً.",
  print: "تعذّر تجهيز نسخة المطبعة. حاول مجدداً.",
  share: "تعذّرت المشاركة. حاول مجدداً.",
  link: "تعذّر إنشاء الرابط. تأكّد من اتصالك وحاول مجدداً.",
}

export function useGuardedExport() {
  const data = useEditorStore((s) => s.data)
  const archiveKey = useEditorStore((s) => s.archiveKey)
  const fitStatus = useEditorStore((s) => s.fitStatus)
  const [busy, setBusy] = useState<GuardedExportKind | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [publicLink, setPublicLink] = useState<string | null>(null)
  const [ready, setReady] = useState<ReadyShare | ReadyImage | null>(null)
  const [pending, setPending] = useState<{ kind: GuardedExportKind; issues: string[] } | null>(null)

  const perform = async (kind: GuardedExportKind) => {
    setPending(null)
    setBusy(kind)
    setError(null)
    try {
      if (kind === "png") setReady((await exportPng(data, archiveKey)) ?? null)
      else if (kind === "pdf") await exportPdf(data, archiveKey)
      else if (kind === "print") await exportPrintPdf(data, archiveKey)
      else if (kind === "share") setReady((await exportShare(data, archiveKey)) ?? null)
      else setPublicLink(await createPublicLink(data, archiveKey))
    } catch (err) {
      setError(ERROR_MESSAGES[kind])
      console.error(err)
    } finally {
      setBusy(null)
    }
  }

  const run = (kind: GuardedExportKind) => {
    // الرابط صفحة لنعوة مؤرشفة، والنعوة بلا اسم لا تُؤرشف، فكان يظهر خطأ اتصال لا علاقة له بالسبب.
    if (kind === "link" && !data.deceased.name.trim()) {
      setError("أدخل اسم الفقيد أولاً، فالرابط يُنشأ لنعوة فيها اسم.")
      return
    }
    const issues = exportIssues(data, fitStatus)
    if (issues.length > 0) setPending({ kind, issues })
    else void perform(kind)
  }

  /** نقرة جديدة على صورة جاهزة: المشاركة تُفتح فوراً بلا انتظار تجهيزها. */
  const shareReady = async (image: ReadyShare) => {
    setReady(null)
    try {
      await image.share()
    } catch (err) {
      setError(ERROR_MESSAGES.share)
      console.error(err)
    }
  }

  const closeReady = () => {
    if (ready?.kind === "image") URL.revokeObjectURL(ready.url)
    setReady(null)
  }

  const readyImageDialog = ready?.kind === "image" && (
    <Dialog title="الصورة جاهزة" onClose={closeReady}>
      <p className="text-sm text-black/70">
        اضغط مطوّلاً على الصورة، ثم اختر الحفظ في الصور أو المشاركة. بعد حفظها أرسلها من واتساب كأي صورة.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- صورة مؤقتة في المتصفح لا يصلها مُحسِّن الصور */}
      <img src={ready.url} alt="النعوة" className="mx-auto max-h-[55dvh] w-auto max-w-full rounded border border-black/15" />
      <Button variant="outline" onClick={ready.download}>
        <Download size={16} />
        تحميل كملف
      </Button>
    </Dialog>
  )

  const readyShareDialog = ready?.kind === "share" && (
    <Dialog title="الصورة جاهزة" onClose={closeReady}>
      <p className="text-sm text-black/70">استغرق تجهيز الصورة وقتاً، فطلب الهاتف ضغطة جديدة لفتح المشاركة.</p>
      <Button size="lg" onClick={() => void shareReady(ready)}>
        <Share2 size={18} />
        شارك الآن
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          ready.download()
          closeReady()
        }}
      >
        <Download size={16} />
        تحميل الصورة بدلاً من ذلك
      </Button>
    </Dialog>
  )

  const issuesDialog = pending
    ? createPortal(
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/40 p-4" onClick={() => setPending(null)}>
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="تنبيه قبل التصدير"
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-sm flex-col gap-3 rounded-xl bg-white p-4 text-foreground shadow-xl"
          >
            <h2 className="flex items-center gap-2 text-base font-bold">
              <AlertTriangle size={18} className="text-amber-600" />
              النعوة غير مكتملة
            </h2>
            <ul className="flex list-inside list-disc flex-col gap-1 text-sm">
              {pending.issues.map((issue) => <li key={issue}>{issue}</li>)}
            </ul>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => void perform(pending.kind)} className="rounded-lg border border-black/25 px-3 py-2 text-sm font-medium">
                المتابعة رغم ذلك
              </button>
              <button type="button" onClick={() => setPending(null)} className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-white">
                العودة للتعديل
              </button>
            </div>
          </div>
        </div>,
        document.body
      )
    : null

  const dialog = issuesDialog ?? (readyImageDialog || readyShareDialog)

  return { busy, error, run, dialog, publicLink, clearPublicLink: () => setPublicLink(null) }
}
