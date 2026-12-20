"use client"

import { CircleAlert, CircleCheck } from "lucide-react"
import type { EditTarget } from "@/components/editor/revealSection"
import { missingEssentials, suggestedAdditions, type MissingItem } from "@/lib/obituary/progress"
import { useEditorStore } from "@/store/editorStore"

function ItemButtons({ items, onSelect }: { items: MissingItem[]; onSelect: (target: EditTarget) => void }) {
  return items.map((item) => (
    <button
      key={item.label}
      type="button"
      onClick={() => onSelect(item)}
      className="rounded-full border border-current/30 bg-white px-3.5 py-2 text-xs font-bold lg:py-1 hover:bg-black/5"
    >
      {item.label}
    </button>
  ))
}

/** ما ينقص النعوة وما قد يُضاف إليها — كل بند زر يفتح حقله. */
export function ProgressSummary({ onSelect }: { onSelect: (target: EditTarget) => void }) {
  const data = useEditorStore((s) => s.data)
  const missing = missingEssentials(data)
  const suggestions = suggestedAdditions(data)

  return (
    <section aria-label="ما ينقص النعوة" className="flex flex-col gap-2.5 rounded-xl border border-black/15 bg-white p-3 text-sm">
      {missing.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-amber-800">
          <CircleAlert size={17} className="shrink-0" />
          <span className="font-bold">ينقص:</span>
          <ItemButtons items={missing} onSelect={onSelect} />
        </div>
      ) : (
        <p className="flex items-center gap-2 font-bold text-green-800">
          <CircleCheck size={17} className="shrink-0" />
          المعلومات الأساسية مكتملة
        </p>
      )}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-black/70">
          <span>قد ترغب بإضافة:</span>
          <ItemButtons items={suggestions} onSelect={onSelect} />
        </div>
      )}
    </section>
  )
}
