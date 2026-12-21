"use client"

// لصق نص نعوة كامل (رسالة العائلة من واتساب مثلاً) وتوزيعه على الحقول بعد مراجعته.

import { useMemo, useState } from "react"
import { CircleCheck, ClipboardPaste } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { Textarea } from "@/components/ui/Field"
import { isDifferentPerson } from "@/lib/drafts/samePerson"
import { applyParsedItems, parseObituaryText } from "@/lib/obituary/parseObituary"
import { deceasedNameLine } from "@/lib/obituary/render"
import { createEmptyData, useEditorStore, withDefaultDates } from "@/store/editorStore"

/** asNew: عُبّئت في نعوة جديدة لا في المفتوحة. */
export function PasteObituaryFields({ onApplied }: { onApplied?: (asNew: boolean) => void }) {
  const applyToData = useEditorStore((s) => s.applyToData)
  const currentName = useEditorStore((s) => s.data.deceased.name)
  const currentNameLine = useEditorStore((s) => deceasedNameLine(s.data.deceased))
  const [text, setText] = useState("")
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set())
  const { items, unused } = useMemo(() => parseObituaryText(text), [text])
  const selected = items.filter((item) => !excluded.has(item.key))

  const toggle = (key: string) =>
    setExcluded((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })

  // نص نعوة شخص آخر فوق نعوة مفتوحة: تعبئتها كانت تُبقي صورة الفقيد السابق وآيته وأقاربه
  // في النعوة الجديدة، فيُعرض البدء من نعوة فارغة.
  const nameItem = selected.find((item) => item.key === "name")
  const pastedName = nameItem ? nameItem.apply(createEmptyData()).deceased.name : ""
  const anotherPerson = Boolean(pastedName) && isDifferentPerson(currentName, pastedName)

  const finish = (asNew: boolean) => {
    setText("")
    setExcluded(new Set())
    onApplied?.(asNew)
  }
  const apply = () => {
    applyToData((data) => applyParsedItems(data, selected))
    finish(false)
  }
  const applyAsNew = () => {
    const { templateId } = useEditorStore.getState().data
    // النعوة المفتوحة تبقى محفوظة كما هي، والجديدة تحتفظ بالقالب المختار. بلا تغيير mountKey
    // (بخلاف reset): إعادة التركيب كانت تُخفي رسالة نجاح التعبئة، والتعبئة العادية لا تعيده أيضاً.
    useEditorStore.setState({
      data: withDefaultDates({ ...createEmptyData(), templateId }),
      archiveKey: crypto.randomUUID(),
      keptPrevious: null,
      copiedFrom: null,
    })
    applyToData((blank) => applyParsedItems(blank, selected))
    finish(true)
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs leading-relaxed text-black/65">
        الصق رسالة العائلة أو نص نعوة سابقة كما هو. تظهر المعلومات المقروءة منه هنا لتراجعها قبل تعبئة الحقول.
      </p>
      <Textarea
        aria-label="نص النعوة"
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"انتقل إلى رحمة الله تعالى الحاج …\nأولاده: …\nيصلى على جثمانه بعد صلاة العصر في مسجد …"}
      />

      {text.trim() && items.length === 0 && (
        <p role="status" className="text-sm text-black/75">
          لم يُعثر في النص على معلومات واضحة. تأكّد أنه يحوي اسم الفقيد أو عناوين مثل «أولاده:» و«يصلى على جثمانه».
        </p>
      )}

      {items.length > 0 && (
        <>
          <ul aria-label="المعلومات المقروءة من النص" className="flex flex-col divide-y divide-black/10 rounded-lg border border-black/20 bg-white">
            {items.map((item) => (
              <li key={item.key}>
                <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2.5 text-sm">
                  <input
                    type="checkbox"
                    checked={!excluded.has(item.key)}
                    onChange={() => toggle(item.key)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-accent"
                  />
                  <span className="min-w-0">
                    <span className="font-bold">{item.label}: </span>
                    {item.value}
                  </span>
                </label>
              </li>
            ))}
          </ul>

          {unused.length > 0 && (
            <div className="rounded-lg border border-amber-700/30 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <p className="font-bold">لم يُعرف مكانها، أضفها بنفسك إن لزم:</p>
              <ul className="mt-1 list-inside list-disc">
                {unused.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            </div>
          )}

          {anotherPerson ? (
            <>
              <p className="text-sm leading-relaxed text-black/75">
                هذا النص لشخص غير «{currentNameLine}» المفتوحة الآن. النعوة الجديدة تبدأ فارغة، وتبقى نعوة «{currentNameLine}» محفوظة كما هي.
              </p>
              <Button onClick={applyAsNew}>تعبئة نعوة جديدة</Button>
              <Button variant="outline" onClick={apply}>تعبئة النعوة المفتوحة</Button>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-black/65">
                تحلّ هذه القيم محل المكتوب في حقولها، أما أسماء الأقارب فتُضاف إلى الموجود. راجع الأسماء قبل التصدير.
              </p>
              <Button onClick={apply} disabled={selected.length === 0}>تعبئة الحقول المحددة</Button>
            </>
          )}
        </>
      )}
    </div>
  )
}

/** رسالة النجاح بعد التعبئة، مشتركة بين الجوال وسطح المكتب. */
export function PasteAppliedNotice({ asNew = false }: { asNew?: boolean }) {
  // لصق نعوة شخص آخر فوق نعوة محفوظة يفصلهما، فلا تراجع بينهما (راجع useObituaryAutosave).
  const splitFromPrevious = useEditorStore((s) => s.keptPrevious !== null) || asNew
  return (
    <p role="status" className="flex items-start gap-2 rounded-lg bg-green-50 px-3 py-2.5 text-sm text-green-900">
      <CircleCheck size={17} className="mt-0.5 shrink-0" />
      {splitFromPrevious ? "عُبّئت الحقول في نعوة جديدة. راجعها." : "عُبّئت الحقول. راجعها، ويمكنك إلغاء التعبئة بزر التراجع أعلى الصفحة."}
    </p>
  )
}

/** بطاقة سطح المكتب — مطوية حتى يطلبها المستخدم. */
export function PasteObituaryCard() {
  const [open, setOpen] = useState(false)
  const [applied, setApplied] = useState<false | "new" | "filled">(false)

  return (
    <Card className="flex flex-col gap-3 border-accent/30 bg-accent/5 p-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setApplied(false)
        }}
        className="flex items-center gap-2 text-sm font-bold text-foreground"
      >
        <ClipboardPaste size={17} className="text-accent" />
        لصق نص نعوة كامل
        <span className="font-normal text-black/65">(من واتساب مثلاً)</span>
      </button>
      {applied && <PasteAppliedNotice asNew={applied === "new"} />}
      {open && (
        <PasteObituaryFields
          onApplied={(asNew) => {
            setOpen(false)
            setApplied(asNew ? "new" : "filled")
          }}
        />
      )}
    </Card>
  )
}
