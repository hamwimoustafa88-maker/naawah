"use client"

import { CircleCheck, X } from "lucide-react"
import { mergeIntoPrevious } from "@/lib/drafts/useObituaryAutosave"
import { useEditorStore } from "@/store/editorStore"

/** يظهر حين تنفصل النعوة الحالية عن نعوة محفوظة: كُتب اسم شخص آخر فوقها، أو فُتحت نسخة منها. */
export function KeptObituaryNotice() {
  const kept = useEditorStore((s) => s.keptPrevious)
  const copiedFrom = useEditorStore((s) => s.copiedFrom)
  if (!kept && !copiedFrom) return null

  const merge = () => {
    mergeIntoPrevious().catch((err) => {
      console.error(err)
      useEditorStore.setState({ draftSaveFailed: true })
    })
  }

  return (
    <div role="status" className="in-data-keyboard-open:hidden border-t border-green-700/30 bg-green-50 text-green-900">
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-2 text-sm">
        <CircleCheck size={17} className="shrink-0" />
        <p className="min-w-0 flex-1">
          {kept ? (
            <>
              بقيت نعوة «{kept.name}» محفوظة في «النعوات السابقة»، وهذه نعوة جديدة.{" "}
              <button type="button" onClick={merge} className="font-bold underline">
                هذا تصحيح للاسم فقط
              </button>
            </>
          ) : (
            <>هذه نسخة من نعوة «{copiedFrom}». عدّلها كما تريد، والأصل محفوظ في «النعوات السابقة».</>
          )}
        </p>
        <button
          type="button"
          onClick={() => useEditorStore.setState({ keptPrevious: null, copiedFrom: null })}
          aria-label="إخفاء الرسالة"
          className="flex h-9 w-9 shrink-0 items-center justify-center"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
