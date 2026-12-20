"use client"

// عنصر تحكم عام لأي نص ثابت قابل للتخصيص (customTexts) — يعرض القيمة المحسوبة
// افتراضياً كمعاينة، ويسمح بتفعيل نص حرّ بدلاً منها عبر مفتاح واحد.

import { Checkbox, Label, Textarea } from "@/components/ui/Field"

export function CustomTextOverride({
  label, computedDefault, value, onChange, field,
}: {
  label: string
  field?: string
  computedDefault: string
  value?: string
  onChange: (v: string | undefined) => void
}) {
  // مشتقّة من القيمة لا حالة محلية، فيبقى المفتاح صحيحاً بعد التراجع وبعد مسح النص كله.
  const isCustom = value !== undefined

  return (
    <div data-field={field}>
      <div className="mb-1.5 flex items-center justify-between">
        <Label className="mb-0">{label}</Label>
        <Checkbox
          label="تخصيص"
          checked={isCustom}
          onChange={(e) => {
            if (!e.target.checked) {
              onChange(undefined)
            } else {
              // نملأ النص الحقيقي المحسوب فور التفعيل بدل ترك مربع فارغ برمادي
              // placeholder فقط — كان هذا يوحي بأن الحقل غير قابل للتحرير فعلياً.
              onChange(computedDefault)
            }
          }}
        />
      </div>
      {isCustom ? (
        <Textarea aria-label={label} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={computedDefault} />
      ) : (
        <p className="rounded-lg border border-dashed border-black/25 bg-black/2 px-3 py-2 text-sm text-black/70">
          {computedDefault}
        </p>
      )}
    </div>
  )
}
