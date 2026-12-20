// تنبيهات ما قبل التصدير — تحذيرات يمكن تجاوزها لا موانع.

import { staleCustomTexts } from "./customTexts"
import { missingEssentials } from "./progress"
import type { ObituaryData } from "./types"

/** حالة ملاءمة المحتوى لصفحة A4 — يحسبها ObituaryCanvas بعد auto-fit. */
export type FitStatus = "ok" | "small" | "overflow"

export function exportIssues(data: ObituaryData, fit: FitStatus): string[] {
  const issues = missingEssentials(data).flatMap((item) => item.issue ?? [])
  const { deathDateISO, birthDateISO, showBirthInfo } = data.deceased
  const { burialDateISO } = data.funeral
  if (deathDateISO && burialDateISO && burialDateISO < deathDateISO) {
    issues.push("تاريخ الصلاة والدفن يسبق تاريخ الوفاة.")
  }
  if (showBirthInfo && birthDateISO && deathDateISO && birthDateISO > deathDateISO) {
    issues.push("تاريخ الميلاد بعد تاريخ الوفاة.")
  }
  issues.push(...staleCustomTexts(data).map((text) => text.message))
  if (fit === "overflow") issues.push("المحتوى أطول من صفحة A4 وسيُقصّ أسفله.")
  return issues
}
