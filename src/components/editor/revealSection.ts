// الانتقال إلى حقل بعينه في نموذج التعديل: تمرير إليه ووميض قصير يدلّ عليه.
// الأقسام معلَّمة بـdata-section (معرّف التنقّل نفسه في MobileEditorView) والحقول بـdata-field.

const FLASH_CLASS = "edit-flash"
const TEXT_FIELDS = "input:not([type=checkbox]):not([type=file]), textarea, select"

export interface EditTarget {
  navId: string
  field?: string
}

/** focus على سطح المكتب فقط: على الجوال يفتح لوحة المفاتيح قبل أن يرى المستخدم الحقل. */
export function revealSection({ navId, field }: EditTarget, { focus }: { focus: boolean }) {
  // القسم نفسه مركَّب مرتين في الصفحة (الجوال وسطح المكتب)، والمخفي منهما بلا أبعاد.
  const section = [...document.querySelectorAll<HTMLElement>(`[data-section="${CSS.escape(navId)}"]`)].find((el) => el.getClientRects().length > 0)
  if (!section) return
  const target = (field && section.querySelector<HTMLElement>(`[data-field="${CSS.escape(field)}"]`)) || section

  const sheetBody = target.closest<HTMLElement>("[data-sheet-body]")
  if (sheetBody) {
    // scrollIntoView يمرّر الصفحة خلف اللوحة أيضاً.
    const bodyRect = sheetBody.getBoundingClientRect()
    const rect = target.getBoundingClientRect()
    sheetBody.scrollTop += rect.top - bodyRect.top - Math.max((bodyRect.height - rect.height) / 2, 0)
  } else {
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ block: target.offsetHeight > window.innerHeight ? "start" : "center", behavior: reduceMotion ? "auto" : "smooth" })
  }

  target.classList.remove(FLASH_CLASS)
  // قراءة الأبعاد تعيد تشغيل الحركة عند النقر على السطر نفسه مرتين.
  void target.offsetWidth
  target.classList.add(FLASH_CLASS)
  target.addEventListener("animationend", () => target.classList.remove(FLASH_CLASS), { once: true })

  if (focus && field) target.querySelector<HTMLElement>(TEXT_FIELDS)?.focus({ preventScroll: true })
}
