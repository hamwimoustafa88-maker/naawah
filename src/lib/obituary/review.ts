// قائمة المراجعة قبل التصدير: كل اسم وتاريخ ومكان كما سيُطبع، وكل بند يفتح حقله.

import { formatDualDate, formatWeekdayName } from "./hijri"
import {
  birthInfoLine, condolenceLines, deceasedNameLine, FAMILIES_LINE_PREFIX, familiesLine, identityParts, marhoomWord, processionLine, relativesBlocks,
  type FamiliesScope,
} from "./render"
import type { ObituaryData } from "./types"

export interface ReviewRow {
  navId: string
  field?: string
  label: string
  /** فارغ = معلومة أساسية لم تُكتب. */
  value: string
  note?: string
}

export interface ReviewSection {
  title: string
  rows: ReviewRow[]
}

export function reviewSections(data: ObituaryData, scope?: FamiliesScope): ReviewSection[] {
  const { deceased, funeral, format } = data
  const fullDate = (iso: string) =>
    iso
      ? `${formatWeekdayName(iso)} ${formatDualDate(iso, {
          hijriOffsetDays: deceased.hijriOffsetDays, order: format.dateOrder, numerals: format.numerals, months: format.months,
        })}`
      : ""
  const { spouse } = identityParts(deceased, format)
  const birth = birthInfoLine(data)
  const burialDate = funeral.burialDateISO || deceased.deathDateISO
  const families = familiesLine(data, scope).replace(FAMILIES_LINE_PREFIX, "").trim()
  /** معلومة اختيارية: لا تظهر في القائمة إن لم تُكتب. */
  const optional = (row: Omit<ReviewRow, "value">, value: string | null | undefined): ReviewRow[] => (value?.trim() ? [{ ...row, value: value.trim() }] : [])

  return [
    {
      title: "الفقيد",
      rows: [
        { navId: "static:identity", field: "name", label: "الاسم", value: deceased.name.trim() && [marhoomWord(deceased), deceasedNameLine(deceased)].filter(Boolean).join(" ") },
        ...optional({ navId: "static:identity", field: "nickname", label: "اللقب" }, deceased.nickname),
        ...optional({ navId: "static:spouse", field: "spouseName", label: "الزوج" }, spouse),
        ...optional({ navId: "static:birth-info", label: "الميلاد" }, birth),
        { navId: "static:death-date", field: "deathDate", label: "تاريخ الوفاة", value: fullDate(deceased.deathDateISO), note: deceased.showDeathInfo ? undefined : "لا يُطبع، وتُحسب منه أيام التعزية" },
        ...optional({ navId: "static:death-date", label: "مكان الوفاة" }, deceased.showDeathInfo ? deceased.deathPlaceNote : ""),
      ],
    },
    {
      title: "الصلاة والتعزية",
      rows: [
        { navId: "static:prayer-burial", field: "burialDate", label: "الصلاة والدفن", value: [funeral.prayerTimeNote, fullDate(burialDate)].filter(Boolean).join("، ") },
        { navId: "static:prayer-burial", field: "prayerLocation", label: "مكان الصلاة", value: funeral.prayerLocation.trim() },
        { navId: "static:prayer-burial", field: "burialLocation", label: "مكان الدفن", value: funeral.burialLocation?.trim() ?? "" },
        ...optional({ navId: "static:institution", field: "processionFrom", label: "التشييع" }, processionLine(data)),
        ...condolenceLines(data).map((line) => ({ navId: "static:condolences", label: "التعزية", value: line })),
        ...optional({ navId: "static:condolences", field: "extraNotes", label: "ملاحظات" }, funeral.extraNotes),
      ],
    },
    {
      title: "الأقارب",
      rows: [
        ...relativesBlocks(data).map((block) => ({ navId: `relative:${block.groupId}`, label: block.label, value: block.text })),
        ...optional({ navId: "static:families", label: "العائلات" }, families),
      ],
    },
  ].filter((section) => section.rows.length > 0)
}
