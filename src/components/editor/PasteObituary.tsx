"use client"

// لصق نص نعوة كامل (رسالة العائلة من واتساب مثلاً) وتوزيعه على الحقول بعد مراجعته.

import { useMemo, useState } from "react"
import { ChevronDown, CircleCheck, ClipboardPaste } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Card } from "@/components/ui/Card"
import { Textarea } from "@/components/ui/Field"
import { isDifferentPerson } from "@/lib/drafts/samePerson"
import { CATEGORY_REQUIRES_DECEASED_GENDER, RELATIVE_CATEGORY_OPTIONS } from "@/lib/obituary/defaults"
import { PARENT_LABELS } from "@/lib/obituary/grammar"
import { applyParsedItems, LINK_FIELDS, linkLine, looksLikeNames, parseObituaryText, type LinkTarget } from "@/lib/obituary/parseObituary"
import { deceasedNameLine } from "@/lib/obituary/render"
import type { Gender } from "@/lib/obituary/types"
import { createEmptyData, useEditorStore, withDefaultDates } from "@/store/editorStore"
import { cn } from "@/lib/utils/cn"

type Links = Readonly<Record<string, LinkTarget>>

function relativeTargets(gender: Gender): { target: LinkTarget; label: string }[] {
  return [
    { target: "father", label: PARENT_LABELS.father[gender] },
    { target: "mother", label: PARENT_LABELS.mother[gender] },
    ...RELATIVE_CATEGORY_OPTIONS.filter(({ key }) => {
      const required = CATEGORY_REQUIRES_DECEASED_GENDER[key]
      return key !== "parents" && key !== "custom" && (!required || required === gender)
    }).map((o) => ({ target: `relative:${o.key}` as const, label: gender === "male" ? o.labelMale : o.labelFemale })),
  ]
}

/** الأسطر التي لم يُعرف مكانها: الضغط على أي سطر يفتح قائمة الأماكن، ويُربط بما يختاره المستخدم. */
function UnknownLines({ lines, links, gender, onLink }: {
  lines: string[]
  links: Links
  gender: Gender
  onLink: (lines: string[], target: LinkTarget | undefined) => void
}) {
  const relatives = relativeTargets(gender)
  const labelOf = (target: LinkTarget) =>
    relatives.find((r) => r.target === target)?.label ?? LINK_FIELDS[target as keyof typeof LINK_FIELDS]?.label ?? ""

  return (
    <div className="rounded-lg border border-amber-700/30 bg-amber-50 text-sm text-amber-900">
      <p className="px-3 pt-2.5 font-bold">لم يُعرف مكانها. اضغط على السطر واختر أين يوضع:</p>
      <ul aria-label="أسطر لم يُعرف مكانها" className="mt-1.5 flex flex-col divide-y divide-amber-700/20">
        {lines.map((line, i) => {
          const target = links[line]
          // أسماء تحت بعضها فقدت عنوانها: ربط أولها يكفي لربط ما يليه.
          const end = lines.findIndex((next, n) => n > i && (links[next] !== undefined || !looksLikeNames(next)))
          const following = target && !(target in LINK_FIELDS) && target !== "father" && target !== "mother"
            ? lines.slice(i + 1, end === -1 ? undefined : end)
            : []
          return (
            <li key={line}>
              <div className={cn("relative flex items-center gap-2 px-3 py-2.5 focus-within:ring-2 focus-within:ring-accent/60 focus-within:ring-inset", target && "bg-green-50 text-green-900")}>
                <span className="min-w-0 flex-1 leading-relaxed">
                  {target && <span className="font-bold">{labelOf(target)}: </span>}
                  {line}
                </span>
                <span className="flex shrink-0 items-center gap-0.5 text-xs font-bold">
                  {target ? "تغيير" : "اختر المكان"}
                  <ChevronDown size={14} aria-hidden="true" />
                </span>
                {/* قائمة الجهاز نفسها فوق السطر كله: أسهل على الهاتف من قائمة مخصّصة طويلة. text-base يمنع تكبير iPhone للصفحة. */}
                <select
                  aria-label={`مكان السطر: ${line}`}
                  value={target ?? ""}
                  onChange={(e) => onLink([line], (e.target.value || undefined) as LinkTarget | undefined)}
                  className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-base text-foreground opacity-0"
                >
                  <option value="">{target ? "إلغاء الربط" : "بلا ربط"}</option>
                  <optgroup label="الأقارب">
                    {relatives.map((r) => <option key={r.target} value={r.target}>{r.label}</option>)}
                  </optgroup>
                  <optgroup label="بيانات النعوة">
                    {Object.entries(LINK_FIELDS).map(([key, field]) => <option key={key} value={key}>{field.label}</option>)}
                  </optgroup>
                </select>
              </div>
              {target && following.length > 0 && (
                <button
                  type="button"
                  onClick={() => onLink(following, target)}
                  className="flex min-h-10 w-full items-center px-3 pb-2 text-right text-xs font-bold text-accent underline underline-offset-4"
                >
                  {following.length === 1 ? "أضف السطر التالي" : `أضف الأسطر التالية (${following.length.toLocaleString("ar-EG")})`} إلى «{labelOf(target)}» أيضاً
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** asNew: عُبّئت في نعوة جديدة لا في المفتوحة. */
export function PasteObituaryFields({ onApplied }: { onApplied?: (asNew: boolean) => void }) {
  const applyToData = useEditorStore((s) => s.applyToData)
  const currentName = useEditorStore((s) => s.data.deceased.name)
  const currentNameLine = useEditorStore((s) => deceasedNameLine(s.data.deceased))
  const [text, setText] = useState("")
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set())
  const { items, unused } = useMemo(() => parseObituaryText(text), [text])
  const [links, setLinks] = useState<Links>({})
  const currentGender = useEditorStore((s) => s.data.deceased.gender)
  const genderItem = items.find((item) => item.key === "gender" && !excluded.has(item.key))
  const gender = genderItem ? genderItem.apply(createEmptyData()).deceased.gender : currentGender
  const selected = [
    ...items.filter((item) => !excluded.has(item.key)),
    ...unused.flatMap((line) => (links[line] ? linkLine(line, links[line], gender) : [])),
  ]

  const toggle = (key: string) =>
    setExcluded((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })

  // نص نعوة شخص آخر فوق نعوة مفتوحة: تعبئتها كانت تُبقي صورة الفقيد السابق وآيته وأقاربه
  // في النعوة الجديدة، فيُعرض البدء من نعوة فارغة.
  const pastedName = applyParsedItems(createEmptyData(), selected).deceased.name
  const anotherPerson = Boolean(pastedName) && isDifferentPerson(currentName, pastedName)

  const finish = (asNew: boolean) => {
    setText("")
    setExcluded(new Set())
    setLinks({})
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
          لم يُعثر في النص على معلومات واضحة. تأكّد أنه يحوي اسم الفقيد أو عناوين مثل «أولاده:» و«يصلى على جثمانه»{unused.length > 0 ? "، أو اختر مكان كل سطر بنفسك" : ""}.
        </p>
      )}

      {(items.length > 0 || unused.length > 0) && (
        <>
          {items.length > 0 && (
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
          )}

          {unused.length > 0 && (
            <UnknownLines
              lines={unused}
              links={links}
              gender={gender}
              onLink={(lines, target) => setLinks((current) => {
                const next = { ...current }
                for (const line of lines) {
                  if (target) next[line] = target
                  else delete next[line]
                }
                return next
              })}
            />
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
