// قِدم النصوص المخصّصة: النص المخصّص لا يتبع البيانات بعد كتابته، فقريب أُضيف لاحقاً لا تظهر
// عائلته في سطر العائلات، وجملة كُتبت لفقيد ذكر تبقى كما هي بعد تبديل الجنس.
// customTextBases تحفظ النص التلقائي كما كان وقت التخصيص، والمقارنة به تكشف ما تغيّر بعده.

import { getTemplate } from "@/lib/templates/registry"
import { foldSpelling } from "./familyNames"
import { defaultClosingDua, defaultFamiliesLine, defaultMourningLine, defaultPrintFooterText, FAMILIES_LINE_PREFIX, familySurnames, parentFamiliesLine } from "./render"
import type { CustomTextKey, ObituaryData } from "./types"

export interface StaleCustomText {
  key: CustomTextKey
  navId: string
  message: string
  /** النص بعد التحديث — غائب حين لا يمكن تحديثه بلا مسح ما كتبه المستخدم. */
  updated?: string
}

/** النص التلقائي الذي يحلّ محله التخصيص. */
export function customTextDefault(data: ObituaryData, key: CustomTextKey): string {
  switch (key) {
    case "mourningLine": return defaultMourningLine(data.deceased.gender)
    case "closingDua": return defaultClosingDua(data.deceased.gender)
    case "printFooterText": return defaultPrintFooterText()
    case "familiesLine": {
      const parentsOnly = getTemplate(data.templateId).familiesLineScope === "parents-only"
      return (parentsOnly ? parentFamiliesLine(data) : defaultFamiliesLine(data)) || FAMILIES_LINE_PREFIX
    }
  }
}

/**
 * يسجّل القاعدة لكل نص مخصّص بلا قاعدة، ويحذفها مع إلغاء التخصيص. النعوات المحفوظة قبل هذا
 * الحقل تأخذ قاعدتها عند فتحها، فلا يظهر تنبيه إلا لما يتغيّر بعد ذلك.
 */
export function withCustomTextBases(data: ObituaryData): ObituaryData {
  const bases: ObituaryData["customTextBases"] = {}
  let changed = false
  for (const key of Object.keys(data.customTexts ?? {}) as CustomTextKey[]) {
    if (data.customTexts?.[key] === undefined) continue
    const base = data.customTextBases?.[key]
    bases[key] = base ?? customTextDefault(data, key)
    if (base === undefined) changed = true
  }
  const count = Object.keys(data.customTextBases ?? {}).length
  return changed || count !== Object.keys(bases).length ? { ...data, customTextBases: bases } : data
}

const words = (text: string) => ` ${foldSpelling(text).replace(/[،,.:؛()«»"-]/g, " ").replace(/\s+/g, " ").trim()} `

/** «وحكيم» تُعدّ ذكراً لعائلة حكيم: كثيرون يعطفون العائلات بالواو. */
function mentions(text: string, surname: string): boolean {
  const name = foldSpelling(surname)
  return words(text).includes(` ${name} `) || words(text).includes(` و${name} `)
}

const surnamesIn = (line: string) =>
  line.replace(FAMILIES_LINE_PREFIX.trim(), "").trim().replace(/^آل\s+/, "").split("،").map((s) => s.trim()).filter(Boolean)

function staleFamilies(data: ObituaryData, text: string, base: string): StaleCustomText | null {
  const scope = getTemplate(data.templateId).familiesLineScope ?? "all"
  const before = surnamesIn(base)
  const added = familySurnames(data, scope).filter((name) => !before.includes(name) && !mentions(text, name))
  const current = [...familySurnames(data, "all"), ...familySurnames(data, scope)]
  const gone = before.filter((name) => !current.includes(name) && mentions(text, name))
  if (added.length === 0 && gone.length === 0) return null

  const message = [
    added.length > 0 && `سطر العائلات المخصّص لا يذكر: ${added.join("، ")}.`,
    gone.length > 0 && `سطر العائلات المخصّص يذكر ما لم يعد بين الأسماء: ${gone.join("، ")}.`,
  ].filter(Boolean).join(" ")

  let updated: string | undefined
  // لم يعدّله المستخدم بعد تفعيل التخصيص، فالنص التلقائي الجديد يحلّ محله كاملاً.
  if (text === base) updated = customTextDefault(data, "familiesLine")
  else if (added.length > 0) updated = `${text.replace(/[\s.،]+$/, "")}، ${added.join("، ")}`
  return { key: "familiesLine", navId: "static:families", message, updated }
}

const GENDERED_TEXTS = { mourningLine: "جملة النعي المخصّصة", closingDua: "خاتمة الدعاء المخصّصة" } as const

/** النصوص المخصّصة التي تغيّرت البيانات بعد كتابتها. نص ممسوح عمداً لا يُنبَّه إليه. */
export function staleCustomTexts(data: ObituaryData): StaleCustomText[] {
  const stale: StaleCustomText[] = []
  for (const key of ["mourningLine", "closingDua", "familiesLine"] as const) {
    const text = data.customTexts?.[key]
    const base = data.customTextBases?.[key]
    if (!text?.trim() || base === undefined) continue
    if (key === "familiesLine") {
      const families = staleFamilies(data, text, base)
      if (families) stale.push(families)
      continue
    }
    const current = customTextDefault(data, key)
    if (base === current) continue
    stale.push({
      key, navId: "static:custom-texts",
      message: `${GENDERED_TEXTS[key]} كُتبت قبل تغيير جنس الفقيد، فراجع صيغتها.`,
      updated: text === base ? current : undefined,
    })
  }
  return stale
}
