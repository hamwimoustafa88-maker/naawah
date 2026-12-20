"use client"

// عنصر تحكم عام لأي نص ثابت قابل للتخصيص (customTexts) — يعرض القيمة المحسوبة
// افتراضياً كمعاينة، ويسمح بتفعيل نص حرّ بدلاً منها عبر مفتاح واحد. وينبّه حين تتغيّر
// البيانات بعد التخصيص، لأن النص المخصّص لا يتبعها (راجع lib/obituary/customTexts.ts).

import { TriangleAlert } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Checkbox, Label, Textarea } from "@/components/ui/Field"
import { customTextDefault, staleCustomTexts } from "@/lib/obituary/customTexts"
import type { CustomTextKey } from "@/lib/obituary/types"
import { useEditorStore } from "@/store/editorStore"

export function CustomTextOverride({ textKey, label }: { textKey: CustomTextKey; label: string }) {
  const data = useEditorStore((s) => s.data)
  const updateCustomText = useEditorStore((s) => s.updateCustomText)
  const settleCustomText = useEditorStore((s) => s.settleCustomText)
  const value = data.customTexts?.[textKey]
  const computedDefault = customTextDefault(data, textKey)
  // مشتقّة من القيمة لا حالة محلية، فيبقى المفتاح صحيحاً بعد التراجع وبعد مسح النص كله.
  const isCustom = value !== undefined
  const stale = staleCustomTexts(data).find((text) => text.key === textKey)

  return (
    <div data-field={textKey}>
      <div className="mb-1.5 flex items-center justify-between">
        <Label className="mb-0">{label}</Label>
        {/* التفعيل يملأ النص المحسوب بدل ترك مربع فارغ برمادي placeholder فقط — كان هذا
            يوحي بأن الحقل غير قابل للتحرير فعلياً. */}
        <Checkbox
          label="تخصيص"
          checked={isCustom}
          onChange={(e) => updateCustomText(textKey, e.target.checked ? computedDefault : undefined)}
        />
      </div>
      {isCustom ? (
        <Textarea aria-label={label} value={value} onChange={(e) => updateCustomText(textKey, e.target.value)} placeholder={computedDefault} />
      ) : (
        <p className="rounded-lg border border-dashed border-black/25 bg-black/2 px-3 py-2 text-sm text-black/70">
          {computedDefault}
        </p>
      )}
      {stale && (
        <div role="status" className="mt-2 flex flex-col gap-2 rounded-lg border border-amber-700/40 bg-amber-50 p-2.5 text-sm text-amber-900">
          <p className="flex items-start gap-1.5">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" />
            {stale.message}
          </p>
          <div className="flex flex-wrap gap-2">
            {stale.updated !== undefined && (
              <Button size="sm" onClick={() => settleCustomText(textKey, stale.updated)}>تحديث النص</Button>
            )}
            <Button size="sm" variant="outline" onClick={() => settleCustomText(textKey)}>إبقاؤه كما هو</Button>
          </div>
        </div>
      )}
    </div>
  )
}
