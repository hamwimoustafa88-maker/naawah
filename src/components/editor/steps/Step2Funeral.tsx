"use client"

// كل قسم هنا مُصدَّر (export) كمكوّن مستقل بجانب استعماله في التركيبة الافتراضية
// أسفل الملف (Step2Funeral لسطح المكتب) — نفس الحقول تُعاد استعمالها حرفياً في
// أقسام الجوال الصغيرة (mobile/sectionRegistry.tsx) بلا أي تكرار للمنطق أو الحقول.

import { useState } from "react"
import { CustomTextOverride } from "@/components/editor/CustomTextOverride"
import { CONDOLENCE_TIME_OPTIONS, todayISO } from "@/lib/obituary/defaults"
import { formatDays, formatDualDate } from "@/lib/obituary/hijri"
import {
  condolenceDates, defaultClosingDua, defaultCondolencesGeneral, defaultMourningLine, defaultPrintFooterText,
  defaultProcessionFrom, isUnfinishedProcession,
} from "@/lib/obituary/render"
import { getTemplate } from "@/lib/templates/registry"
import { useEditorStore } from "@/store/editorStore"
import { Checkbox, FieldGroup, Input, Select, Textarea } from "@/components/ui/Field"
import { Button } from "@/components/ui/Button"
import { Card, CardTitle } from "@/components/ui/Card"
import type { CondolenceDetails } from "@/lib/obituary/types"

/**
 * "ملاحظة الوقت" — كانت حقل نص حرّ (بطلب صريح صارت لائحة اختيار ثابتة بدل ذلك).
 * القيمة تتضمّن "بعد صلاة" صراحةً (بطلب صريح) — تُدرَج كما هي مباشرة داخل
 * funeralSentence (راجع render.ts) فتُطبع حرفياً "...جثمانه الطاهر بعد صلاة
 * الفجر يوم...". هذا يخالف عمداً صيغة SAMPLE_OBITUARY_DATA المنفصلة ("عصر" وحدها
 * بلا بادئة) — تلك مطابقة حرفية لمرفق مرجعي حقيقي مختلف، تبقى كما هي بلا تغيير.
 */
const PRAYER_TIME_NOTE_OPTIONS = [
  "بعد صلاة الفجر", "بعد صلاة الظهر", "بعد صلاة العصر", "بعد صلاة المغرب", "بعد صلاة العشاء", "بعد صلاة الجمعة",
]

export function InstitutionFields() {
  const funeral = useEditorStore((s) => s.data.funeral)
  const gender = useEditorStore((s) => s.data.deceased.gender)
  const updateFuneral = useEditorStore((s) => s.updateFuneral)

  return (
    <div data-section="static:institution" className="flex flex-col gap-4">
      <FieldGroup field="institutionHeader" label="الجهة الناعية (اختياري)" hint="مثال: تنعي وزارة التربية…">
        <Input value={funeral.institutionHeader ?? ""} onChange={(e) => updateFuneral({ institutionHeader: e.target.value })} />
        <Checkbox
          className="mt-2"
          label="خط عريض (Bold)"
          checked={funeral.institutionHeaderBold ?? true}
          onChange={(e) => updateFuneral({ institutionHeaderBold: e.target.checked })}
        />
      </FieldGroup>

      <FieldGroup field="processionFrom" label="من أين سيُشيَّع الجثمان" hint="يُضاف تلقائياً في المقدمة: «سيُشيَّع الجثمان من …»">
        <Input
          value={funeral.processionFrom ?? ""}
          onFocus={() => {
            if (!funeral.processionFrom) updateFuneral({ processionFrom: defaultProcessionFrom(gender) })
          }}
          onBlur={() => {
            if (isUnfinishedProcession(funeral.processionFrom ?? "")) updateFuneral({ processionFrom: undefined })
          }}
          onChange={(e) => updateFuneral({ processionFrom: e.target.value })}
          placeholder={defaultProcessionFrom(gender)}
        />
      </FieldGroup>
    </div>
  )
}

export function PrayerBurialFields() {
  const funeral = useEditorStore((s) => s.data.funeral)
  const deceased = useEditorStore((s) => s.data.deceased)
  const format = useEditorStore((s) => s.data.format)
  const updateFuneral = useEditorStore((s) => s.updateFuneral)
  const updateDeceased = useEditorStore((s) => s.updateDeceased)

  // نفس منطق funeralSentence() في render.ts بالضبط: تاريخ الدفن إن حُدِّد، وإلا
  // تاريخ الوفاة احتياطياً — الهجري المعروض هنا يطابق ما يُطبع فعلياً في النعوة.
  const effectiveBurialDate = funeral.burialDateISO || deceased.deathDateISO
  const hijriDisplay = effectiveBurialDate
    ? formatDualDate(effectiveBurialDate, {
      hijriOffsetDays: deceased.hijriOffsetDays,
      order: "hijri-first",
      numerals: format.numerals,
      months: format.months,
    }).split("، الموافق")[0] // السطر الهجري فقط، بلا الميلادي المكرَّر هنا
    : null

  // مفتوح افتراضياً بطلب صريح — إلغاء التفعيل يطوي العرض فقط ولا يمسح أي قيمة مُدخَلة.
  const [showMore, setShowMore] = useState(true)

  return (
    <div data-section="static:prayer-burial" className="flex flex-col gap-4">
      <FieldGroup field="prayerLocation" label="مكان صلاة الجنازة">
        <Input value={funeral.prayerLocation} onChange={(e) => updateFuneral({ prayerLocation: e.target.value })} placeholder="مسجد الشهداء" />
      </FieldGroup>

      <Checkbox
        label="تفاصيل إضافية (تاريخ الصلاة والدفن، ملاحظة الوقت، التاريخ الهجري، مكان الدفن)"
        checked={showMore}
        onChange={(e) => setShowMore(e.target.checked)}
      />

      {showMore && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <FieldGroup label="تاريخ الصلاة والدفن" hint="تاريخ اليوم افتراضياً، ويمكن تغييره">
              <Input
                type="date"
                value={funeral.burialDateISO ?? ""}
                onFocus={() => {
                  if (!funeral.burialDateISO) updateFuneral({ burialDateISO: todayISO() })
                }}
                onChange={(e) => updateFuneral({ burialDateISO: e.target.value })}
              />
            </FieldGroup>
            <FieldGroup label="ملاحظة الوقت">
              <Select value={funeral.prayerTimeNote ?? ""} onChange={(e) => updateFuneral({ prayerTimeNote: e.target.value || undefined })}>
                <option value="">بلا</option>
                {PRAYER_TIME_NOTE_OPTIONS.map((label) => (
                  <option key={label} value={label}>{label}</option>
                ))}
              </Select>
            </FieldGroup>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* نفس فكرة "التاريخ الهجري" في (بيانات الفقيد ← تاريخ الوفاة)
                بالضبط — وتستهلك نفس حقل deceased.hijriOffsetDays المشترك عمداً (لا
                حقل مستقل خاص بتاريخ الدفن)، فتعديل يوم (+/-) من أيّ من الموضعين
                ينعكس فوراً في الموضع الآخر أيضاً، كما طُلب صراحةً. */}
            <FieldGroup label="التاريخ الهجري">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="h-9 w-9 shrink-0 rounded-md border border-black/25 hover:bg-black/5"
                  onClick={() => updateDeceased({ hijriOffsetDays: deceased.hijriOffsetDays - 1 })}
                  aria-label="تأخير يوم"
                >
                  −
                </button>
                <div className="flex-1 rounded-lg border border-black/25 bg-white px-3 py-2 text-center text-sm">
                  {hijriDisplay ?? "—"}
                </div>
                <button
                  type="button"
                  className="h-9 w-9 shrink-0 rounded-md border border-black/25 hover:bg-black/5"
                  onClick={() => updateDeceased({ hijriOffsetDays: deceased.hijriOffsetDays + 1 })}
                  aria-label="تقديم يوم"
                >
                  +
                </button>
              </div>
              <p className="mt-1 text-xs text-black/65">لضبط اختلاف الرؤية ±يوم — نفس الضبط في (تاريخ الوفاة)</p>
            </FieldGroup>

            <FieldGroup field="burialLocation" label="مكان الدفن (اختياري)">
              <Input value={funeral.burialLocation ?? ""} onChange={(e) => updateFuneral({ burialLocation: e.target.value })} />
            </FieldGroup>
          </div>
        </>
      )}
    </div>
  )
}

const BY_HOURS = "by-hours"

/** موعد ومكان التعزية لجمهور واحد — المكان المشترك للرجال والنساء يُحفظ في حقول الرجال. */
function CondolenceDetailsFields({ title, audience }: { title: string; audience: "Men" | "Women" }) {
  const data = useEditorStore((s) => s.data)
  const updateFuneral = useEditorStore((s) => s.updateFuneral)
  const noteKey = `condolences${audience}` as const
  const detailsKey = `condolences${audience}Details` as const
  const details = data.funeral[detailsKey]

  const patch = (p: Partial<CondolenceDetails>) => updateFuneral({ [detailsKey]: { ...details, ...p } })
  // نعوة محفوظة قبل هذه الحقول: لا تُعرض أيام مقترحة لأنها لا تُطبع فيها (راجع condolenceLines).
  const dates = details ? condolenceDates(data, details) : { first: "", second: "" }
  const weekday = (iso: string) => formatDays([iso], data.format) || undefined

  const { condolencesMenDetails: men, condolencesMen: menNote } = data.funeral
  const menHasContent = Boolean(menNote?.trim()) || Object.values(men ?? {}).some(Boolean)

  return (
    <fieldset data-field={noteKey} className="flex flex-col gap-4 rounded-lg border border-black/20 p-3">
      <legend className="px-1 text-sm font-bold text-foreground">{title}</legend>
      {audience === "Women" && (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={!menHasContent}
          onClick={() => updateFuneral({ condolencesWomenDetails: men && { ...men }, condolencesWomen: menNote })}
        >
          نسخ من تعزية الرجال
        </Button>
      )}
      <div className="grid grid-cols-2 gap-4">
        <FieldGroup label="اليوم الأول" hint={weekday(dates.first)}>
          <Input type="date" value={dates.first} onChange={(e) => patch({ firstDateISO: e.target.value })} />
        </FieldGroup>
        <FieldGroup label="اليوم الثاني" hint={weekday(dates.second)}>
          <Input type="date" value={dates.second} onChange={(e) => patch({ secondDateISO: e.target.value })} />
        </FieldGroup>
      </div>
      <p className="-mt-2 text-xs text-black/65">اليومان التاليان للوفاة تلقائياً. لتعزية يوم واحد امسح اليوم الثاني.</p>

      <div className="grid grid-cols-2 gap-4">
        <FieldGroup label="اسم القاعة (اختياري)">
          <Input value={details?.hallName ?? ""} onChange={(e) => patch({ hallName: e.target.value })} placeholder="قاعة عمر بن الخطاب" />
        </FieldGroup>
        <FieldGroup label="مكان التعزية">
          <Input value={details?.venue ?? ""} onChange={(e) => patch({ venue: e.target.value })} placeholder="مسجد الإمام علي" />
        </FieldGroup>
      </div>

      <FieldGroup label="وقت التعزية">
        <Select
          aria-label={`وقت ${title}`}
          value={details?.byHours ? BY_HOURS : details?.timeNote ?? ""}
          onChange={(e) =>
            patch(e.target.value === BY_HOURS ? { byHours: true, timeNote: undefined } : { byHours: false, timeNote: e.target.value || undefined })
          }
        >
          <option value="">بلا</option>
          {CONDOLENCE_TIME_OPTIONS.map((label) => (
            <option key={label} value={label}>{label}</option>
          ))}
          <option value={BY_HOURS}>من ساعة إلى ساعة…</option>
        </Select>
      </FieldGroup>
      {details?.byHours && (
        <div className="grid grid-cols-2 gap-4">
          <FieldGroup label="من الساعة">
            <Input aria-label="من الساعة" type="time" value={details.timeFrom ?? ""} onChange={(e) => patch({ timeFrom: e.target.value })} />
          </FieldGroup>
          <FieldGroup label="حتى الساعة">
            <Input aria-label="حتى الساعة" type="time" value={details.timeTo ?? ""} onChange={(e) => patch({ timeTo: e.target.value })} />
          </FieldGroup>
        </div>
      )}

      <FieldGroup label="تفاصيل أخرى (اختياري)">
        <Textarea
          aria-label={`تفاصيل أخرى — ${title}`}
          value={data.funeral[noteKey] ?? ""}
          onChange={(e) => updateFuneral({ [noteKey]: e.target.value })}
        />
      </FieldGroup>
    </fieldset>
  )
}

export function CondolencesFields() {
  const deceased = useEditorStore((s) => s.data.deceased)
  const funeral = useEditorStore((s) => s.data.funeral)
  const updateFuneral = useEditorStore((s) => s.updateFuneral)
  const defaultCondolences = defaultCondolencesGeneral(deceased.gender)

  // مفتوح افتراضياً بطلب صريح، مثل showMore في PrayerBurialFields.
  const [showMore, setShowMore] = useState(true)

  return (
    <div data-section="static:condolences" className="flex flex-col gap-4">
      <FieldGroup field="condolencesGeneral" label="التعزية العامة">
        <Textarea
          value={funeral.condolencesGeneral ?? ""}
          onFocus={() => {
            if (!funeral.condolencesGeneral) updateFuneral({ condolencesGeneral: defaultCondolences })
          }}
          onChange={(e) => updateFuneral({ condolencesGeneral: e.target.value })}
          placeholder={defaultCondolences}
        />
      </FieldGroup>

      <Checkbox
        label="خط عريض (Bold) لكامل النص داخل المربع"
        checked={funeral.funeralBoxBold ?? false}
        onChange={(e) => updateFuneral({ funeralBoxBold: e.target.checked })}
      />

      <Checkbox label="تفاصيل إضافية (أماكن التعزية، الإطار المربع، ملاحظات)" checked={showMore} onChange={(e) => setShowMore(e.target.checked)} />

      {showMore && (
        <>
          <Checkbox
            label="نفس المكان للرجال والنساء"
            checked={funeral.condolencesShared ?? false}
            onChange={(e) => updateFuneral({ condolencesShared: e.target.checked })}
          />

          {funeral.condolencesShared ? (
            <CondolenceDetailsFields title="التعزية للرجال والنساء" audience="Men" />
          ) : (
            <>
              <CondolenceDetailsFields title="تعزية الرجال" audience="Men" />
              <CondolenceDetailsFields title="تعزية النساء" audience="Women" />
            </>
          )}

          <div>
            <Checkbox
              label="إطار مربع حول التشييع والصلاة والدفن والتعزية"
              checked={funeral.emphasizeFuneralBox ?? true}
              onChange={(e) => updateFuneral({ emphasizeFuneralBox: e.target.checked })}
            />
            <p className="mt-1 text-xs text-black/65">للتركيز على المعلومات المهمة بداخله</p>
          </div>

          <FieldGroup field="extraNotes" label="ملاحظات إضافية (اختياري)">
            <Textarea value={funeral.extraNotes ?? ""} onChange={(e) => updateFuneral({ extraNotes: e.target.value })} />
          </FieldGroup>
        </>
      )}
    </div>
  )
}

export function FillGapFields() {
  const funeral = useEditorStore((s) => s.data.funeral)
  const updateFuneral = useEditorStore((s) => s.updateFuneral)
  const fitAtBaseSize = useEditorStore((s) => s.fitAtBaseSize)
  const autoFill = funeral.autoFillPage ?? true

  return (
    <div data-section="static:fill-gap" className="flex flex-col gap-3">
      <Checkbox
        label="ملء الصفحة تلقائياً (تكبير النص وتوزيع المسافات)"
        checked={autoFill}
        onChange={(e) => updateFuneral({ autoFillPage: e.target.checked })}
      />
      {autoFill && fitAtBaseSize && (
        <p className="text-xs text-black/65">الصفحة ممتلئة الآن بأكبر خط يتّسع، فلا فراغ لتوزيعه.</p>
      )}
      <Checkbox
        label="إضافة خط فاصل فوق الفقرات الأخيرة"
        checked={funeral.extraDividerLine ?? false}
        onChange={(e) => updateFuneral({ extraDividerLine: e.target.checked })}
      />
    </div>
  )
}

export function CustomTextsFields() {
  const deceased = useEditorStore((s) => s.data.deceased)
  const funeral = useEditorStore((s) => s.data.funeral)
  const customTexts = useEditorStore((s) => s.data.customTexts)
  const templateId = useEditorStore((s) => s.data.templateId)
  const updateFuneral = useEditorStore((s) => s.updateFuneral)
  const updateCustomText = useEditorStore((s) => s.updateCustomText)

  // نفس منطق printFooterText() في render.ts: الحالة الفعلية = قيمة صريحة، وإلا اقتراح القالب.
  const templateSuggestsFooter = getTemplate(templateId).showPrintFooter
  const printFooterChecked = funeral.printFooterEnabled ?? templateSuggestsFooter

  return (
    <div data-section="static:custom-texts" className="flex flex-col gap-4">
      <p className="-mt-1 text-xs text-black/65">
        كل جملة ثابتة في النعوة قابلة للتحكم — فعّل &quot;تخصيص&quot; لتغيير أي منها بنصّك الخاص.
      </p>
      <div>
        <CustomTextOverride
          field="mourningLine"
          label="جملة النعي"
          computedDefault={defaultMourningLine(deceased.gender)}
          value={customTexts?.mourningLine}
          onChange={(v) => updateCustomText("mourningLine", v)}
        />
        <p className="mt-1 text-xs text-black/65">
          مدمجة الآن مع سطر الترحّم في سطر واحد — عبارة الترحّم (المرحوم/الشهيد) في (١. بيانات الفقيد) منفصلة تماماً عن هذا السطر.
        </p>
      </div>
      <CustomTextOverride
        field="closingDua"
        label="خاتمة الدعاء"
        computedDefault={defaultClosingDua(deceased.gender)}
        value={customTexts?.closingDua}
        onChange={(v) => updateCustomText("closingDua", v)}
      />

      <div className="border-t border-black/20 pt-4">
        <Checkbox
          label="إظهار فوتر سطر أسفل النعوة"
          checked={printFooterChecked}
          onChange={(e) => updateFuneral({ printFooterEnabled: e.target.checked })}
        />
        {printFooterChecked && (
          <div className="mt-3">
            <CustomTextOverride
              field="printFooterText"
              label="نص فوتر المطبعة"
              computedDefault={defaultPrintFooterText()}
              value={customTexts?.printFooterText}
              onChange={(v) => updateCustomText("printFooterText", v)}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export function DateFormatFields() {
  const format = useEditorStore((s) => s.data.format)
  const updateFormat = useEditorStore((s) => s.updateFormat)

  return (
    <div data-section="static:date-format" className="grid grid-cols-3 gap-4">
      <FieldGroup label="ترتيب التاريخ">
        <Select value={format.dateOrder} onChange={(e) => updateFormat({ dateOrder: e.target.value as typeof format.dateOrder })}>
          <option value="hijri-first">هجري ثم ميلادي</option>
          <option value="gregorian-first">ميلادي ثم هجري</option>
        </Select>
      </FieldGroup>
      <FieldGroup label="نظام الأرقام">
        <Select value={format.numerals} onChange={(e) => updateFormat({ numerals: e.target.value as typeof format.numerals })}>
          <option value="arabic-indic">عربي-هندي (٢٠٢٦)</option>
          <option value="western">غربي (2026)</option>
        </Select>
      </FieldGroup>
      <FieldGroup label="أسماء الأشهر">
        <Select value={format.months} onChange={(e) => updateFormat({ months: e.target.value as typeof format.months })}>
          <option value="levantine">بلاد الشام (آذار)</option>
          <option value="egyptian">اللاتينية (مارس)</option>
        </Select>
      </FieldGroup>
    </div>
  )
}

export function Step2Funeral() {
  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardTitle>الجنازة والتعزية</CardTitle>
        <div className="flex flex-col gap-4">
          <InstitutionFields />
          <PrayerBurialFields />
          <CondolencesFields />
        </div>
      </Card>

      <Card>
        <CardTitle>ملء الفراغ (للنعوة القصيرة)</CardTitle>
        <FillGapFields />
      </Card>

      <Card>
        <CardTitle>نصوص مخصّصة</CardTitle>
        <CustomTextsFields />
      </Card>

      <Card>
        <CardTitle>تنسيق التاريخ والأرقام</CardTitle>
        <DateFormatFields />
      </Card>
    </div>
  )
}
