"use client"

import { useState, type ReactNode } from "react"
import { Loader2, MonitorSmartphone, TriangleAlert, X } from "lucide-react"
import { EditLinkDialog } from "@/components/editor/EditLinkDialog"
import { resolveConflict, useDraftSync } from "@/lib/sync/draftSync"
import { cn } from "@/lib/utils/cn"

const STATUS_TEXT = {
  sending: "جارٍ حفظ التعديل للأجهزة الأخرى…",
  synced: "كل التعديلات متاحة على أجهزتك الأخرى",
  failed: "لم يصل آخر تعديل بعد. سيُرسل عند عودة الاتصال",
} as const

function Strip({ tone, icon, children }: { tone: "info" | "warning"; icon: ReactNode; children: ReactNode }) {
  return (
    <div
      role="status"
      className={cn("in-data-keyboard-open:hidden border-t", tone === "info" ? "border-sky-800/25 bg-sky-50 text-sky-950" : "border-amber-700/30 bg-amber-50 text-amber-950")}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-1.5 text-xs sm:text-sm">
        {icon}
        {children}
      </div>
    </div>
  )
}

/** حالة رابط التعديل تحت الترويسة: ليعرف المستخدم أن تعديله وصل قبل أن يغادر الجهاز. */
export function EditLinkStrip() {
  const { linked, status, conflict, opening, notice } = useDraftSync()
  const [dialogOpen, setDialogOpen] = useState(false)

  if (opening) {
    return (
      <Strip tone="info" icon={<Loader2 size={16} className="shrink-0 animate-spin" />}>
        <p>جارٍ فتح النعوة من رابط التعديل…</p>
      </Strip>
    )
  }
  if (conflict) {
    const buttonClass = "min-h-10 rounded-lg border border-amber-800/40 px-3 font-bold"
    return (
      <Strip tone="warning" icon={<TriangleAlert size={17} className="shrink-0" />}>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 py-1">
          <p className="min-w-52 flex-1">عُدّلت هذه النعوة على جهاز آخر أيضاً. أي نسخة تبقى؟</p>
          <button type="button" onClick={() => resolveConflict("remote")} className={buttonClass}>نسخة الجهاز الآخر</button>
          <button type="button" onClick={() => resolveConflict("local")} className={buttonClass}>نسخة هذا الجهاز</button>
        </div>
      </Strip>
    )
  }
  if (notice) {
    return (
      <Strip tone="warning" icon={<TriangleAlert size={17} className="shrink-0" />}>
        <p className="min-w-0 flex-1">{notice}</p>
        <button type="button" onClick={() => useDraftSync.setState({ notice: null })} aria-label="إخفاء رسالة الرابط" className="flex size-9 shrink-0 items-center justify-center">
          <X size={16} />
        </button>
      </Strip>
    )
  }
  if (!linked) return null

  return (
    <>
      <Strip tone={status === "failed" ? "warning" : "info"} icon={<MonitorSmartphone size={16} className="shrink-0" />}>
        <p className="min-w-0 flex-1">{STATUS_TEXT[status]}</p>
        <button type="button" onClick={() => setDialogOpen(true)} className="min-h-8 shrink-0 px-1 font-bold underline">
          رابط التعديل
        </button>
      </Strip>
      {dialogOpen && <EditLinkDialog onClose={() => setDialogOpen(false)} />}
    </>
  )
}
