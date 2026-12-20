"use client"

import { Pencil, TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog } from "@/components/ui/Dialog"
import type { EditTarget } from "@/components/editor/revealSection"
import { exportIssues } from "@/lib/obituary/exportChecks"
import { reviewSections } from "@/lib/obituary/review"
import { getTemplate } from "@/lib/templates/registry"
import { useEditorStore } from "@/store/editorStore"

/** كل اسم وتاريخ ومكان في قائمة واحدة بخط مقروء للتدقيق قبل التصدير، وكل بند يفتح حقله. */
export function ReviewDialog({ onEdit, onClose }: { onEdit: (target: EditTarget) => void; onClose: () => void }) {
  const data = useEditorStore((s) => s.data)
  const fitStatus = useEditorStore((s) => s.fitStatus)
  const issues = exportIssues(data, fitStatus)

  const edit = ({ navId, field }: EditTarget) => {
    onClose()
    onEdit({ navId, field })
  }

  return (
    <Dialog title="مراجعة قبل التصدير" onClose={onClose} footer={<Button onClick={onClose}>تمت المراجعة</Button>}>
      <p className="text-sm text-black/70">دقّق كل اسم وتاريخ ومكان. اضغط على أي سطر لتعديله.</p>
      {issues.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-lg border border-amber-700/40 bg-amber-50 p-2.5 text-sm text-amber-900">
          {issues.map((issue) => (
            <li key={issue} className="flex items-start gap-1.5">
              <TriangleAlert size={16} className="mt-0.5 shrink-0" />
              {issue}
            </li>
          ))}
        </ul>
      )}
      {reviewSections(data, getTemplate(data.templateId).familiesLineScope).map((section) => (
        <section key={section.title}>
          <h3 className="mb-1 text-xs font-bold text-black/65">{section.title}</h3>
          <ul className="divide-y divide-black/10 rounded-lg border border-black/15">
            {section.rows.map((row, i) => (
              <li key={`${row.label}-${i}`}>
                <button type="button" onClick={() => edit(row)} className="flex w-full items-center gap-3 px-3 py-2.5 text-right hover:bg-black/3 active:bg-black/5">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-black/65">{row.label}</span>
                    {row.value ? (
                      <span className="block text-base leading-relaxed font-medium text-pretty wrap-break-word">{row.value}</span>
                    ) : (
                      <span className="block text-sm font-bold text-amber-800">لم يُكتب</span>
                    )}
                    {row.note && <span className="block text-xs text-black/65">{row.note}</span>}
                  </span>
                  <Pencil size={15} aria-hidden="true" className="shrink-0 text-accent" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  )
}
