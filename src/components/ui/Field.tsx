"use client"

// عناصر إدخال أساسية موحّدة الشكل — بلا اعتماد على مكتبة خارجية.

import { cn } from "@/lib/utils/cn"
import { ChevronDown } from "lucide-react"
import { createContext, useContext, useId } from "react"
import type { InputHTMLAttributes, LabelHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react"

// مُصدَّرة عمداً: FontPicker.tsx (قائمة خطوط مخصّصة بمعاينة hover، بديلة عن <select>
// الأصلي في هذه الحالة تحديداً) تحتاج نفس شكل الحقل القياسي دون تكرار السلسلة.
export const FIELD_BASE =
  "w-full rounded-lg border border-black/25 bg-white px-3 py-2 text-sm text-foreground placeholder:text-black/50 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent"

/** معرّف عنوان FieldGroup المحيط — يسمّي الحقول داخله لقارئ الشاشة بلا تمرير id يدوياً. */
const FieldLabelContext = createContext<string | undefined>(undefined)

function useFieldLabel(ariaLabel: string | undefined): string | undefined {
  const labelId = useContext(FieldLabelContext)
  return ariaLabel ? undefined : labelId
}

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-sm font-medium text-foreground", className)} {...props} />
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  const labelledBy = useFieldLabel(props["aria-label"])
  return <input aria-labelledby={labelledBy} className={cn(FIELD_BASE, className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const labelledBy = useFieldLabel(props["aria-label"])
  return <textarea aria-labelledby={labelledBy} className={cn(FIELD_BASE, "min-h-20 resize-y", className)} {...props} />
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const labelledBy = useFieldLabel(props["aria-label"])
  // className يُطبَّق على الحاوية الخارجية (للتحكم بالعرض من الخارج كما كان)،
  // بينما شكل الحقل نفسه ثابت دائماً.
  return (
    <div className={cn("relative", className)}>
      <select aria-labelledby={labelledBy} className={cn(FIELD_BASE, "w-full appearance-none bg-white pl-8")} {...props}>
        {children}
      </select>
      {/* السهم مثبَّت يسار الحقل (الجهة الختامية في RTL) — pointer-events-none لئلا يحجب النقر */}
      <ChevronDown size={16} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-black/65" />
    </div>
  )
}

export function Checkbox({ className, label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={cn("flex items-center gap-2 text-sm text-foreground cursor-pointer", className)}>
      <input type="checkbox" className="h-4 w-4 rounded border-black/25 accent-accent" {...props} />
      {label}
    </label>
  )
}

/**
 * زر تبديل (on/off) بنصّه الكامل داخله — بدل مربّع اختيار تقليدي (وبدل مفتاح
 * انزلاقي/switch جُرِّب أولاً ثم رُفض صراحةً: طُلب زر بنص "ليكون مفهوماً بنفس
 * الشكل" الشائع في التطبيق). لذا نفس أصناف زرَّي "ذكر/أنثى" في IdentityFields
 * أعلاه بالضبط — حدّ خفيف وخلفية بيضاء حين متوقف، تعبئة accent كاملة بنص أبيض
 * حين مفعّل — فيبدو عضواً طبيعياً من نفس عائلة الأزرار في التطبيق لا عنصراً
 * غريباً عنها. <button> حقيقي لا <input> مخفياً خلفه (لا حاجة له بعد اختفاء شكل
 * المفتاح)؛ role="switch"+aria-checked يحملان الدلالة الصحيحة لقارئ الشاشة مع
 * سلوك الأزرار الطبيعي (Enter/Space، تركيز واضح) دون أي عنصر إضافي خفي.
 */
export function Toggle({
  className, label, checked, onChange,
}: {
  className?: string
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
        checked ? "border-accent bg-accent text-white" : "border-black/25 bg-white text-foreground hover:bg-black/5",
        className
      )}
    >
      {label}
    </button>
  )
}

export function FieldGroup({ label, children, hint, field }: {
  label: string
  children: ReactNode
  hint?: string
  /** اسم الحقل للانتقال إليه من المعاينة (راجع revealSection.ts). */
  field?: string
}) {
  const labelId = useId()
  return (
    <div data-field={field}>
      <Label id={labelId}>{label}</Label>
      <FieldLabelContext value={labelId}>{children}</FieldLabelContext>
      {hint && <p className="mt-1 text-xs text-black/65">{hint}</p>}
    </div>
  )
}
