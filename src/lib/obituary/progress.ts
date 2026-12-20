// ما أُنجز وما ينقص في النعوة — مصدر واحد لعلامات الأقسام، وملخّص المحرر، وتنبيهات ما قبل التصدير.

import { staleCustomTexts } from "./customTexts"
import { condolenceLines, isUnfinishedProcession, relativesBlocks } from "./render"
import type { ObituaryData } from "./types"

export interface MissingItem {
  /** قسم المحرر بصيغة معرّفات التنقّل في MobileEditorView. */
  navId: string
  field?: string
  label: string
  /** نص التنبيه قبل التصدير — غائب للمقترحات التي لا تُعدّ نقصاً. */
  issue?: string
}

/** ما لا تكتمل النعوة بدونه. */
export function missingEssentials(data: ObituaryData): MissingItem[] {
  const { deceased, funeral } = data
  const missing: MissingItem[] = []
  if (!deceased.name.trim()) {
    missing.push({ navId: "static:identity", field: "name", label: "اسم الفقيد", issue: "لم يُكتب اسم الفقيد." })
  }
  if (!deceased.deathDateISO && !funeral.burialDateISO) {
    missing.push({ navId: "static:death-date", field: "deathDate", label: "تاريخ الوفاة", issue: "لم يُحدَّد تاريخ الوفاة أو الصلاة." })
  }
  if (!funeral.prayerLocation.trim()) {
    missing.push({ navId: "static:prayer-burial", field: "prayerLocation", label: "مكان الصلاة", issue: "لم يُحدَّد مكان صلاة الجنازة." })
  }
  return missing
}

/** معلومات تظهر في معظم النعوات، لكن غيابها لا يمنع شيئاً. */
export function suggestedAdditions(data: ObituaryData): MissingItem[] {
  const suggestions: MissingItem[] = []
  if (relativesBlocks(data).length === 0) suggestions.push({ navId: "relatives", label: "الأقارب" })
  if (!data.funeral.burialLocation?.trim()) suggestions.push({ navId: "static:prayer-burial", field: "burialLocation", label: "مكان الدفن" })
  if (condolenceLines(data).length === 0) suggestions.push({ navId: "static:condolences", label: "التعزية" })
  return suggestions
}

export type SectionStatus = "done" | "missing"

/** حالة قسم واحد في قائمة الجوال — undefined لقسم اختياري لم يُملأ، أو لا يُوصف بالاكتمال. */
export function sectionStatus(data: ObituaryData, navId: string): SectionStatus | undefined {
  if (missingEssentials(data).some((item) => item.navId === navId)) return "missing"
  if (staleCustomTexts(data).some((text) => text.navId === navId)) return "missing"
  return isFilled(data, navId) ? "done" : undefined
}

function isFilled(data: ObituaryData, navId: string): boolean {
  const { deceased, funeral } = data
  if (navId.startsWith("relative:")) {
    const group = data.relatives.find((g) => g.id === navId.slice("relative:".length))
    return group?.members.some((m) => m.name.trim()) ?? false
  }
  switch (navId) {
    case "static:identity": return true
    case "static:prayer-burial": return true
    // تاريخ الوفاة يبدأ بتاريخ اليوم تلقائياً، فوجوده وحده لا يعني أن المستخدم راجعه.
    case "static:death-date": return Boolean(deceased.showDeathInfo)
    case "static:birth-info": return Boolean(deceased.showBirthInfo && (deceased.birthDateISO || deceased.birthCountry))
    case "static:photo": return Boolean(deceased.photoDataUrl)
    case "static:spouse": return Boolean(deceased.spouseName?.trim())
    case "static:quran": return Boolean(deceased.quranVerseId || deceased.hasBasmala || deceased.hasInnaLillah)
    case "static:institution":
      return Boolean(funeral.institutionHeader?.trim() || (funeral.processionFrom?.trim() && !isUnfinishedProcession(funeral.processionFrom)))
    case "static:condolences": return condolenceLines(data).length > 0
    default: return false
  }
}
