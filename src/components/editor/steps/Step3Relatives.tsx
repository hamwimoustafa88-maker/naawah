"use client"

import { useState, type KeyboardEvent } from "react"
import { flushSync } from "react-dom"
import {
  DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core"
import {
  SortableContext, arrayMove, useSortable, verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { ArrowDown, ArrowUp, ClipboardList, GripVertical, Plus, Trash2 } from "lucide-react"
import {
  CATEGORY_REQUIRES_DECEASED_GENDER, FIXED_GENDER_BY_CATEGORY, RELATIVE_CATEGORY_OPTIONS, SINGLE_HIDDEN_RELATIVE_CATEGORIES,
  honorificForGender,
} from "@/lib/obituary/defaults"
import { parseBulkNames } from "@/lib/obituary/bulkNames"
import { relativeCategoryLabel } from "@/lib/obituary/grammar"
import { relativesBlocks, visibleRelativeGroups } from "@/lib/obituary/render"
import { useEditorStore } from "@/store/editorStore"
import type { Person, RelativeCategoryKey, RelativeGroup } from "@/lib/obituary/types"
import { CustomTextOverride } from "@/components/editor/CustomTextOverride"
import { HonorificSelect } from "@/components/editor/HonorificSelect"
import { cn } from "@/lib/utils/cn"
import { Card, CardTitle } from "@/components/ui/Card"
import { Button } from "@/components/ui/Button"
import { Checkbox, FieldGroup, Input, Select, Textarea, Toggle } from "@/components/ui/Field"

/**
 * تلميحا مكان (placeholder) — لا سطر منفصل — يظهران فقط في فئة "الوالدين"
 * (categoryKey === "parents") — عضواها الثابتان (أب/أم) يُفرَّقان بجنس العضو نفسه
 * لا بالفهرس (المستخدم قد يقلب ترتيبهما بالسحب). hint.spouse يحلّ محلّ placeholder
 * حقل اسم الزوج/ة الافتراضي، موضّحاً أن هذا السطر خاص بزواج ثانٍ فعلي (زوجة أب
 * أخرى/زوج أم آخر)، لا بزوج/ة الوالد الأصلي (غير مطلوب ذكره أصلاً).
 */
function parentHints(gender: Person["gender"]): { name: string; spouse: string } {
  return gender === "male"
    ? { name: "اسم الأب", spouse: "زوجة الأب — في حال كان متزوجاً من امرأة ثانية" }
    : { name: "اسم الأم", spouse: "زوج الأم — في حال كانت متزوجة من رجل آخر" }
}

/** "متوفى" أو "متوفاة" بجنس الشخص نفسه — بلا صيغة "مذكر/مؤنث" مدمَجة، بطلب صريح. */
function deceasedWordFor(gender: Person["gender"]): "متوفى" | "متوفاة" {
  return gender === "male" ? "متوفى" : "متوفاة"
}

/**
 * كلمتا "الزوج/ة" (اسم/لقب الزوج-ة) و"متوفى/ة" الخاصتَين بالزوج-ة نفسه/ها —
 * بجنس *الزوج المُدخَل*، أي عكس جنس الشخص صاحب السطر (الأب رجل فزوجه امرأة
 * "زوجة"، والأم امرأة فزوجها رجل "زوج") — لا بجنس الشخص نفسه. بلا صيغة مدمَجة،
 * بطلب صريح: "أريد كل جنس أن يكون له زر خاص به بدون عبارة (مذكر/مؤنث)".
 */
function spouseTerms(personGender: Person["gender"]): { gender: Person["gender"]; noun: "زوجة" | "زوج"; deceasedWord: "متوفاة" | "متوفى" } {
  return personGender === "male"
    ? { gender: "female", noun: "زوجة", deceasedWord: "متوفاة" }
    : { gender: "male", noun: "زوج", deceasedWord: "متوفى" }
}

// مساحة لمس مريحة على الهاتف، وبحجم الأيقونة على سطح المكتب.
const ICON_BUTTON_CLASS = "flex size-9 shrink-0 items-center justify-center text-black/50 lg:size-auto"
/** touch-none إلزامي: بلا هذا يمرّر المتصفح الصفحة عند السحب بالإصبع ويلغي الترتيب. */
const DRAG_HANDLE_CLASS = "-ms-2 h-9 w-7 shrink-0 touch-none cursor-grab items-center justify-center text-black/50 hover:text-black/80 lg:ms-0 lg:h-auto lg:w-auto"

function PersonRow({
  groupId, person, fixedGender, isParentsCategory, allowSpouse = true, onEnter,
}: {
  groupId: string
  person: Person
  fixedGender?: Person["gender"]
  isParentsCategory?: boolean
  /**
   * "زوجاته"/"زوجها" استثناء: عضو هذه الفئة هو زوج/ة الفقيد نفسه، فزوج/ته هو
   * الفقيد ذاته — لا معنى لحقل "اسم الزوج/ة" هنا إطلاقاً. GroupCard يمرّر false
   * حصراً لهاتين الفئتين، فتختفي خانة "زوج/ة" والسطر الثاني بالكامل معها.
   */
  allowSpouse?: boolean
  onEnter: (personId: string) => void
}) {
  const updatePerson = useEditorStore((s) => s.updatePerson)
  const removePerson = useEditorStore((s) => s.removePerson)
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: person.id })

  const patch = (p: Partial<Person>) => updatePerson(groupId, person.id, p)
  const hints = isParentsCategory ? parentHints(person.gender) : undefined
  const spouse = spouseTerms(person.gender)

  // السطر الثاني (لقب/اسم الزوج/ة) مطويّ افتراضياً تخفيفاً للتفاصيل، وظاهر دائماً ما دام
  // فيه ما يُطبع (ولو أعاده زر التراجع). إلغاء الزر يحذفه من النعوة، وإعادته تسترجع ما حُذف.
  const [spouseOpened, setSpouseOpened] = useState(Boolean(person.spouseName || person.spouseHonorific))
  const [removedSpouse, setRemovedSpouse] = useState<Partial<Person>>({})
  const showSpouse = spouseOpened || Boolean(person.spouseName || person.spouseHonorific)

  const toggleSpouse = (open: boolean) => {
    setSpouseOpened(open)
    if (open) {
      patch({ ...removedSpouse, spouseHonorific: honorificForGender(removedSpouse.spouseHonorific, spouse.gender) })
      return
    }
    const { spouseName, spouseHonorific, spouseIsDeceased, widowStyle } = person
    setRemovedSpouse({ spouseName, spouseHonorific, spouseIsDeceased, widowStyle })
    patch({ spouseName: undefined, spouseHonorific: undefined, spouseIsDeceased: undefined, widowStyle: undefined })
  }

  // isComposing: Enter يؤكّد اقتراح لوحة المفاتيح أولاً. وenterKeyHint="enter" لأن زر
  // «التالي» على أندرويد ينقل التركيز بنفسه ولا يرسل Enter.
  const enterProps = {
    enterKeyHint: "enter" as const,
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key !== "Enter" || e.nativeEvent.isComposing) return
      e.preventDefault()
      onEnter(person.id)
    },
  }

  const setGender = (gender: Person["gender"]) =>
    patch({
      gender,
      honorific: honorificForGender(person.honorific, gender),
      spouseHonorific: honorificForGender(person.spouseHonorific, spouseTerms(gender).gender),
    })

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="flex flex-col gap-1.5 rounded-lg border border-black/20 bg-white p-2.5"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" {...attributes} {...listeners} aria-label="ترتيب الاسم" className={cn("flex", DRAG_HANDLE_CLASS)}>
          <GripVertical size={16} />
        </button>
        <HonorificSelect
          value={person.honorific}
          gender={person.gender}
          onChange={(honorific) => patch({ honorific })}
          emptyLabel="اللقب"
          ariaLabel="اللقب"
          className="w-28 shrink-0"
          customClassName="w-24 min-w-24"
        />
        <Input placeholder={hints?.name ?? "الاسم"} value={person.name} onChange={(e) => patch({ name: e.target.value })} className="min-w-32 flex-1" data-person-name={person.id} {...enterProps} />
        {/* محدِّد الجنس يظهر فقط في الفئات المختلطة — فئة ثابتة الجنس (بناته مثلاً) لا تحتاجه.
            "الوالدين" مستثناة أيضاً بطلب صريح رغم كونها فئة مختلطة تقنياً — عضواها الاثنان
            محسومان دائماً (أب ذكر/أم أنثى) عند الإنشاء، فلا داعي لمحدِّد جنس ظاهر. */}
        {!fixedGender && !isParentsCategory && (
          <Select value={person.gender} onChange={(e) => setGender(e.target.value as Person["gender"])} className="w-20 shrink-0" aria-label="الجنس">
            <option value="male">ذكر</option>
            <option value="female">أنثى</option>
          </Select>
        )}
        <Toggle label={deceasedWordFor(person.gender)} checked={person.isDeceased} onChange={(checked) => patch({ isDeceased: checked })} className="shrink-0" />
        {allowSpouse && (
          <Toggle label={spouse.noun} checked={showSpouse} onChange={toggleSpouse} className="shrink-0" />
        )}
        <button type="button" onClick={() => removePerson(groupId, person.id)} aria-label="حذف الاسم" title="حذف الاسم" className={cn(ICON_BUTTON_CLASS, "hover:text-red-600")}>
          <Trash2 size={16} />
        </button>
      </div>
      {allowSpouse && showSpouse && (
        <div className="flex flex-wrap items-center gap-1.5 pr-6">
          <HonorificSelect
            value={person.spouseHonorific}
            gender={spouse.gender}
            onChange={(spouseHonorific) => patch({ spouseHonorific })}
            emptyLabel={`لقب ${spouse.noun}`}
            ariaLabel={`لقب ${spouse.noun}`}
            className="w-28 shrink-0"
            customClassName="w-24 min-w-24"
          />
          <Input
            placeholder={hints?.spouse ?? `اسم ${spouse.noun} (اختياري)`}
            value={person.spouseName ?? ""}
            onChange={(e) => {
              setSpouseOpened(true)
              patch({ spouseName: e.target.value || undefined })
            }}
            className="min-w-32 flex-1"
            {...enterProps}
          />
          <Toggle label={`${spouse.noun} ${spouse.deceasedWord}`} checked={person.spouseIsDeceased ?? false} onChange={(checked) => patch({ spouseIsDeceased: checked })} className="shrink-0" />
          {person.gender === "female" && person.spouseIsDeceased && (
            <Select
              value={person.widowStyle ?? "زوجة"}
              onChange={(e) => patch({ widowStyle: e.target.value as NonNullable<Person["widowStyle"]> })}
              className="w-36 shrink-0"
              aria-label="صيغة ذكر الزوج المتوفى"
            >
              <option value="زوجة">زوجة المرحوم</option>
              <option value="أرملة">أرملة المرحوم</option>
            </Select>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * أزرار إضافة فئة قرابة — مُصدَّرة لإعادة استعمالها كقسم جوال مستقل صغير
 * (mobile/sectionRegistry.tsx) بجانب استعمالها أسفل قائمة الفئات في سطح المكتب.
 * `onAdded` اختياري: يُستدعى بـ id الفئة الجديدة فور إضافتها — تستهلكه واجهة
 * الجوال (MobileEditorView.tsx) للتنقّل مباشرة إلى شاشة الفئة الجديدة بدل البقاء
 * على شاشة "إضافة فئة قرابة" فارغة (عطل حقيقي: لم يكن يظهر أي أثر للإضافة إلا
 * بالنقر يدوياً على "السابق"). سطح المكتب لا يمرّر هذا الـprop، فيبقى سلوكه كما هو.
 */
export function AddRelativeCategoryField({ onAdded }: { onAdded?: (groupId: string) => void } = {}) {
  const relatives = useEditorStore((s) => s.data.relatives)
  const addRelativeGroup = useEditorStore((s) => s.addRelativeGroup)
  const deceasedGender = useEditorStore((s) => s.data.deceased.gender)
  const isSingle = useEditorStore((s) => s.data.deceased.isSingle ?? false)

  const usedKeys = new Set(relatives.map((g) => g.categoryKey))
  const available = RELATIVE_CATEGORY_OPTIONS.filter((o) => {
    if (o.key !== "custom" && usedKeys.has(o.key)) return false
    if (isSingle && SINGLE_HIDDEN_RELATIVE_CATEGORIES.includes(o.key)) return false
    const requiredGender = CATEGORY_REQUIRES_DECEASED_GENDER[o.key]
    return !requiredGender || requiredGender === deceasedGender
  })

  return (
    <div className="flex items-center gap-3">
      <Plus size={16} className="shrink-0 text-black/60" />
      <Select
        aria-label="إضافة فئة قرابة"
        value=""
        onChange={(e) => {
          if (!e.target.value) return
          const groupId = addRelativeGroup(e.target.value as RelativeCategoryKey)
          onAdded?.(groupId)
        }}
        className="flex-1"
      >
        <option value="">إضافة فئة قرابة…</option>
        {available.map((o) => (
          <option key={o.key} value={o.key}>
            {deceasedGender === "male" ? o.labelMale : o.labelFemale}
          </option>
        ))}
      </Select>
    </div>
  )
}

/**
 * سطر "العائلات" — انتقل إلى هنا من (١. بيانات الفقيد) بطلب صريح ليظهر مباشرة بعد
 * (إضافة فئة قرابة)، وصار مُشتقّاً تلقائياً من أسماء عائلة كل الأقارب المُدخَلين
 * أعلاه (بلا تكرار) بدل الإدخال اليدوي البحت — راجع defaultFamiliesLine في
 * render.ts. يبقى قابلاً للتخصيص الحرّ عبر نفس آلية "نصوص مخصّصة" المستعملة لبقية
 * الجمل المحسوبة (CustomTextOverride).
 */
export function FamiliesField() {
  const updateFuneral = useEditorStore((s) => s.updateFuneral)
  const { includeAreaResidents, areaResidentsName, includeInlaws, familiesClosing } = useEditorStore((s) => s.data.funeral)

  return (
    <div data-section="static:families" className="flex flex-col gap-3">
      <CustomTextOverride textKey="familiesLine" label="العائلات" />
      <Checkbox
        label="إضافة «وعموم أهالي…» في آخر الأسماء"
        checked={includeAreaResidents ?? false}
        onChange={(e) => updateFuneral({ includeAreaResidents: e.target.checked })}
      />
      {includeAreaResidents && (
        <Input
          aria-label="اسم المنطقة"
          placeholder="اسم المنطقة، مثال: شحيم"
          value={areaResidentsName ?? ""}
          onChange={(e) => updateFuneral({ areaResidentsName: e.target.value })}
        />
      )}
      <Checkbox
        label="إضافة «وأنسبائهم» بعد الأسماء"
        checked={includeInlaws ?? false}
        onChange={(e) => updateFuneral({ includeInlaws: e.target.checked })}
      />
      <FieldGroup label="كلمة في آخر العبارة (اختياري، تليها نقطة)">
        <Input
          placeholder="مثال: الكرام"
          value={familiesClosing ?? ""}
          onChange={(e) => updateFuneral({ familiesClosing: e.target.value })}
        />
      </FieldGroup>
    </div>
  )
}

/** صندوق لصق عدة أسماء — يُطوى بعد الإضافة، ويبقى النص إن لم يُستخرج منه أي اسم. */
function BulkNamesBox({ groupId, onDone }: { groupId: string; onDone: () => void }) {
  const addPersons = useEditorStore((s) => s.addPersons)
  const [text, setText] = useState("")

  const submit = () => {
    const entries = parseBulkNames(text)
    if (entries.length === 0) return
    addPersons(groupId, entries)
    onDone()
  }

  return (
    <div className="mb-2 flex flex-col gap-1.5">
      <Textarea
        aria-label="أسماء متعددة"
        rows={4}
        placeholder={"اكتب كل اسم في سطر أو افصل بفاصلة\nاكتب «المرحوم» قبل اسم المتوفى"}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <Button onClick={submit} disabled={text.trim() === ""} size="sm" className="self-start">
        إضافة الأسماء
      </Button>
    </div>
  )
}

function EnterHint({ className }: { className?: string }) {
  return <p className={cn("text-xs text-black/65", className)}>اضغط Enter (⏎) بعد الاسم لإضافة اسم آخر.</p>
}

export function GroupCard({ groupId }: { groupId: string }) {
  const group = useEditorStore((s) => s.data.relatives.find((g) => g.id === groupId))
  const deceasedGender = useEditorStore((s) => s.data.deceased.gender)
  const addPerson = useEditorStore((s) => s.addPerson)
  const [showBulk, setShowBulk] = useState(false)
  const removeRelativeGroup = useEditorStore((s) => s.removeRelativeGroup)
  const updateRelativeGroup = useEditorStore((s) => s.updateRelativeGroup)
  const reorderPersons = useEditorStore((s) => s.reorderPersons)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: groupId })

  if (!group) return null
  const fixedGender = FIXED_GENDER_BY_CATEGORY[group.categoryKey]
  const hasBothParents =
    group.categoryKey === "parents" && group.members.some((m) => m.gender === "male") && group.members.some((m) => m.gender === "female")

  const canAddByEnter = group.categoryKey !== "parents" && group.categoryKey !== "husband"

  /** Enter بعد اسم: ينتقل إلى الاسم التالي، أو يضيف اسماً جديداً بعد الأخير. */
  const focusNextName = (personId: string) => {
    const index = group.members.findIndex((m) => m.id === personId)
    let next = group.members[index + 1]
    if (!next) {
      if (!canAddByEnter || !group.members[index]?.name.trim()) return
      // متزامن: الجوال لا يُبقي لوحة المفاتيح مفتوحة إلا إن انتقل التركيز داخل حدث المستخدم نفسه.
      flushSync(() => addPerson(groupId))
      next = useEditorStore.getState().data.relatives.find((g) => g.id === groupId)!.members.at(-1)!
    }
    const inputs = document.querySelectorAll<HTMLInputElement>(`[data-person-name="${next.id}"]`)
    Array.from(inputs).find((input) => input.getClientRects().length > 0)?.focus()
  }

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const oldIndex = group.members.findIndex((m) => m.id === active.id)
    const newIndex = group.members.findIndex((m) => m.id === over.id)
    reorderPersons(groupId, arrayMove(group.members, oldIndex, newIndex))
  }

  return (
    <Card
      ref={setNodeRef}
      data-section={`relative:${groupId}`}
      className="p-3"
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {/* على الهاتف تُفتح كل فئة في شاشة وحدها، وترتيبها في شاشة «ترتيب الفئات». */}
          <button
            type="button"
            {...attributes}
            {...listeners}
            className={cn("hidden lg:flex", DRAG_HANDLE_CLASS)}
            aria-label="ترتيب فئة القرابة"
          >
            <GripVertical size={16} />
          </button>
          <span className="text-sm font-bold">
            {relativeCategoryLabel(group.categoryKey, deceasedGender, group.members, group.customLabel)}
          </span>
        </div>
        {/* "إضافة اسم" انتقل إلى هنا (أيقونة فقط) بجانب حذف الفئة — بدل زر نصّي
            منفصل أسفل البطاقة، تجميعاً لأزرار الفعل في زاوية واحدة وتخفيفاً للتفاصيل. */}
        <div className="flex items-center gap-1">
          {group.categoryKey !== "parents" && (
            <button
              type="button"
              onClick={() => setShowBulk((open) => !open)}
              aria-label="لصق عدة أسماء"
              aria-expanded={showBulk}
              title="لصق عدة أسماء"
              className={cn(ICON_BUTTON_CLASS, "hover:text-accent")}
            >
              <ClipboardList size={16} />
            </button>
          )}
          {!hasBothParents && (
            <button
              type="button"
              onClick={() => addPerson(groupId)}
              aria-label="إضافة اسم"
              title="إضافة اسم"
              className={cn(ICON_BUTTON_CLASS, "hover:text-accent")}
            >
              <Plus size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => removeRelativeGroup(groupId)}
            aria-label="حذف فئة القرابة"
            title="حذف فئة القرابة"
            className={cn(ICON_BUTTON_CLASS, "hover:text-red-600")}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>

      {showBulk && <BulkNamesBox groupId={groupId} onDone={() => setShowBulk(false)} />}

      {group.categoryKey === "custom" && (
        <Input
          className="mb-2"
          placeholder="تسمية الفئة المخصّصة"
          value={group.customLabel ?? ""}
          onChange={(e) => updateRelativeGroup(groupId, { customLabel: e.target.value })}
        />
      )}

      {/*
        id صريح وثابت (لا افتراضي) — بلا هذا، @dnd-kit/core يولّد
        aria-describedby ("DndDescribedBy-N") عبر عدّاد على مستوى الوحدة (module-level)
        يتزايد مع كل DndContext يُركَّب؛ عدّاد الخادم (طويل العمر عبر طلبات/إعادات
        تحميل ساخنة كثيرة أثناء dev) وعدّاد المتصفح (يبدأ من صفر عند كل تحميل صفحة)
        لا يتطابقان أبداً إلا صدفة — عطل hydration mismatch حقيقي واجهناه هنا تحديداً
        (بطاقة قرابة واحدة من عدة بطاقات، كل بطاقة تُركِّب DndContext خاصاً بها).
        تمرير id ثابت (هنا مشتقّ من groupId نفسه — نفس القيمة حتماً في كل بيئة لأنه
        جزء من بيانات المتجر لا رقماً مولَّداً وقت العرض) يجعل useUniqueId يتجاوز
        العدّاد كليّاً (dnd-kit/core: useUniqueId(prefix, value) يُعيد value مباشرة
        إن وُجدت). راجع نفس المنطق على DndContext الخارجي أسفل (إعادة ترتيب الفئات).
      */}
      <DndContext id={`relatives-dnd-${groupId}`} sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={group.members.map((m) => m.id)} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-1.5">
            {group.members.map((m) => (
              <PersonRow
                key={m.id}
                groupId={groupId}
                person={m}
                fixedGender={fixedGender}
                isParentsCategory={group.categoryKey === "parents"}
                allowSpouse={group.categoryKey !== "wives" && group.categoryKey !== "husband"}
                onEnter={focusNextName}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {/* على سطح المكتب يظهر التلميح مرة واحدة فوق كل الفئات (Step3Relatives). */}
      {canAddByEnter && <EnterHint className="mt-2 lg:hidden" />}
    </Card>
  )
}

/** ترتيب فئات القرابة — بالسحب على سطح المكتب، وبالسحب أو الأسهم في شاشة الهاتف. */
function useGroupsOrder() {
  const data = useEditorStore((s) => s.data)
  const reorderRelativeGroups = useEditorStore((s) => s.reorderRelativeGroups)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  // إعادة الترتيب تعمل دائماً على المصفوفة الكاملة (data.relatives) — لا على
  // النسخة المرئية وحدها — حتى لا تُفقَد فئات مخفيّة بخيار "عازب/ة" (تُستبدَل
  // relatives بالكامل في reorderRelativeGroups، فتمريرها مبتورة يحذفها فعلياً).
  // المعروض فعلياً (visibleGroups) نسخة مُصفّاة للعرض فقط.
  const { relatives } = data
  const moveGroup = (id: unknown, toId: unknown) =>
    reorderRelativeGroups(arrayMove(relatives, relatives.findIndex((g) => g.id === id), relatives.findIndex((g) => g.id === toId)))

  const onGroupsDragEnd = ({ active, over }: DragEndEvent) => {
    if (over && active.id !== over.id) moveGroup(active.id, over.id)
  }

  return { data, visibleGroups: visibleRelativeGroups(data), sensors, moveGroup, onGroupsDragEnd }
}

function RestoreOrderButton() {
  const isManual = useEditorStore((s) => s.data.relativesOrderManual)
  const restoreAutoRelativesOrder = useEditorStore((s) => s.restoreAutoRelativesOrder)
  if (!isManual) return null
  return (
    <Button variant="outline" size="sm" onClick={restoreAutoRelativesOrder} className="self-start">
      العودة إلى الترتيب التلقائي
    </Button>
  )
}

function GroupOrderRow({ group, label, names, onMoveUp, onMoveDown }: {
  group: RelativeGroup
  label: string
  names: string
  onMoveUp?: () => void
  onMoveDown?: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: group.id })
  const arrowClass = "flex size-10 shrink-0 items-center justify-center rounded-lg border border-black/20 text-black/70 active:bg-black/5 disabled:opacity-30"

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 }}
      className="flex items-center gap-1.5 rounded-lg border border-black/20 bg-white p-2"
    >
      <button type="button" {...attributes} {...listeners} aria-label={`سحب فئة ${label}`} className={cn("flex", DRAG_HANDLE_CLASS, "ms-0 h-10")}>
        <GripVertical size={18} />
      </button>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold">{label}</span>
        <span className="block truncate text-xs text-black/65">{names || "بلا أسماء، فلا تُطبع"}</span>
      </span>
      <button type="button" onClick={onMoveUp} disabled={!onMoveUp} aria-label={`رفع ${label}`} className={arrowClass}>
        <ArrowUp size={17} />
      </button>
      <button type="button" onClick={onMoveDown} disabled={!onMoveDown} aria-label={`إنزال ${label}`} className={arrowClass}>
        <ArrowDown size={17} />
      </button>
    </li>
  )
}

/** ترتيب الفئات على الهاتف، حيث تُفتح كل فئة في شاشة وحدها فلا تُرتَّب بسحب بطاقاتها. */
export function RelativeGroupsOrder() {
  const { data, visibleGroups, sensors, moveGroup, onGroupsDragEnd } = useGroupsOrder()
  const blocks = relativesBlocks(data)

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-black/70">اسحب الفئة من مقبضها أو استعمل السهمين. تُطبع الفئات في النعوة بهذا الترتيب.</p>
      <DndContext id="mobile-groups-order-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onGroupsDragEnd}>
        <SortableContext items={visibleGroups.map((g) => g.id)} strategy={verticalListSortingStrategy}>
          <ul aria-label="ترتيب الفئات" className="flex flex-col gap-2">
            {visibleGroups.map((group, i) => {
              const [previous, next] = [visibleGroups[i - 1], visibleGroups[i + 1]]
              return (
                <GroupOrderRow
                  key={group.id}
                  group={group}
                  label={relativeCategoryLabel(group.categoryKey, data.deceased.gender, group.members, group.customLabel)}
                  names={blocks.filter((block) => block.groupId === group.id).map((block) => block.text).join("، ")}
                  onMoveUp={previous && (() => moveGroup(group.id, previous.id))}
                  onMoveDown={next && (() => moveGroup(group.id, next.id))}
                />
              )
            })}
          </ul>
        </SortableContext>
      </DndContext>
      <RestoreOrderButton />
    </div>
  )
}

export function Step3Relatives() {
  const { visibleGroups, sensors, onGroupsDragEnd } = useGroupsOrder()

  return (
    <div data-section="relatives" className="flex flex-col gap-3">
      <EnterHint />
      {/* id ثابت — نفس سبب id على DndContext داخل GroupCard أعلاه (تفادي عدّاد
          aria-describedby المُولِّد لعطل hydration mismatch). نسخة واحدة هنا فقط
          (لا تتكرر لكل فئة)، فسلسلة حرفية ثابتة تكفي بلا اشتقاق من أي شيء. */}
      <DndContext id="relatives-groups-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onGroupsDragEnd}>
        <SortableContext items={visibleGroups.map((g) => g.id)} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-2.5">
            {visibleGroups.map((g) => (
              <GroupCard key={g.id} groupId={g.id} />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <RestoreOrderButton />

      {/* اختيار فئة من اللائحة يضيفها فوراً — بلا زر منفصل — تسريعاً للعملية.
          إن لم يرغب المستخدم بما اختاره، يحذفه بسهولة عبر أيقونة السلة في بطاقة الفئة.
          خلفية مميّزة (لون التمييز الفاتح) عمداً — بطلب صريح: تبرز كبطاقة "فعل"
          مختلفة عن بطاقات الفئات (بيضاء) بدل الاندماج بصرياً معها. */}
      <Card className="border-accent/30 bg-accent/5 p-3">
        <AddRelativeCategoryField />
      </Card>

      {/* "العائلات" — بعد إضافة فئة القرابة مباشرة بطلب صريح، مُشتقّة تلقائياً من الأقارب أعلاه. */}
      <Card>
        <CardTitle>العائلات</CardTitle>
        <FamiliesField />
      </Card>
    </div>
  )
}
