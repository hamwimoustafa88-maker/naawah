"use client"

// لوحة "إعدادات النصوص" — قسمان: (١) خط جميع نصوص النعوة (bodyFontFamily، يشمل كل
// شيء عدا اسم الفقيد)، و(٢) إعدادات اسم الفقيد تحديداً (الخط الأبرز في الصفحة):
// خطه المستقل، حجمه، ووزنه. كل الخطوط من كتالوج TEXT_FONT_OPTIONS المستضاف ذاتياً.
//
// TextSettingsFields مُصدَّرة مستقلة (بلا زر تشغيل ولا بوب-أوفر) لإعادة استعمالها
// كقسم كامل داخل بوتوم-شيت الجوال (mobile/sectionRegistry.tsx) — التصميم الصغير
// المُعلَّق بموضع مطلق (TextSettingsPanel أدناه) هش على الجوال أصلاً (راجع تعليق
// z-index في CreateHeader.tsx)، فالجوال يستعمل هذا القسم مباشرة داخل البوتوم-شيت
// بدل الزر المنبثق الصغير.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { X } from "lucide-react"
import { useEditorStore } from "@/store/editorStore"
import { Checkbox, Label } from "@/components/ui/Field"
import { Button } from "@/components/ui/Button"
import { FontPicker } from "@/components/editor/FontPicker"

export function TextSettingsFields() {
  const bodyFontFamily = useEditorStore((s) => s.data.bodyFontFamily)
  const setBodyFontFamily = useEditorStore((s) => s.setBodyFontFamily)
  const setPreviewBodyFontFamily = useEditorStore((s) => s.setPreviewBodyFontFamily)
  const nameStyle = useEditorStore((s) => s.data.nameStyle)
  const updateNameStyle = useEditorStore((s) => s.updateNameStyle)
  const setPreviewNameFontFamily = useEditorStore((s) => s.setPreviewNameFontFamily)
  const relativeNameStyle = useEditorStore((s) => s.data.relativeNameStyle)
  const updateRelativeNameStyle = useEditorStore((s) => s.updateRelativeNameStyle)

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Label>خط جميع النصوص</Label>
        <FontPicker value={bodyFontFamily ?? ""} onChange={setBodyFontFamily} onPreview={setPreviewBodyFontFamily} />
      </div>

      <div className="mt-1 flex flex-col gap-3 border-t border-black/20 pt-4">
        <p className="text-xs font-bold text-black/75">إعدادات اسم الفقيد</p>

        <div>
          <Label>خط الاسم</Label>
          <FontPicker
            value={nameStyle?.fontFamily ?? ""}
            onChange={(v) => updateNameStyle({ fontFamily: v })}
            onPreview={setPreviewNameFontFamily}
          />
        </div>

        <div>
          <Label>حجم الاسم</Label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0.7}
              max={1.6}
              step={0.05}
              value={nameStyle?.sizeMultiplier ?? 1}
              onChange={(e) => updateNameStyle({ sizeMultiplier: Number(e.target.value) })}
              className="flex-1 accent-accent"
            />
            <span className="w-10 text-center text-xs tabular-nums text-black/75">
              {Math.round((nameStyle?.sizeMultiplier ?? 1) * 100)}%
            </span>
          </div>
        </div>

        <Checkbox
          label="خط عريض (تسميك الاسم)"
          checked={nameStyle?.bold ?? true}
          onChange={(e) => updateNameStyle({ bold: e.target.checked })}
        />
      </div>

      <div className="mt-1 flex flex-col gap-3 border-t border-black/20 pt-4">
        <p className="text-xs font-bold text-black/75">أسماء الأقارب</p>
        <Checkbox
          label="خط عريض (Bold)"
          checked={relativeNameStyle?.bold ?? false}
          onChange={(e) => updateRelativeNameStyle({ bold: e.target.checked })}
        />
        <Checkbox
          label="خط تحت الأسماء (Underline)"
          checked={relativeNameStyle?.underline ?? false}
          onChange={(e) => updateRelativeNameStyle({ underline: e.target.checked })}
        />
      </div>
    </div>
  )
}

const PANEL_GAP_PX = 12
const PANEL_WIDTH_PX = 288

/**
 * موضع اللوحة بجانب المعاينة لا فوقها، كي يرى المستخدم أثر كل تغيير وهو يعدّله. تقف فوق عمود
 * الحقول بمحاذاة الزر الذي فتحها، وتُحصر داخل الشاشة.
 */
function besidePreview(trigger: HTMLElement, placement: "up" | "down"): CSSProperties {
  const preview = document.getElementById("obituary-canvas")?.getBoundingClientRect()
  const button = trigger.getBoundingClientRect()
  const left = Math.min((preview?.right ?? button.right) + PANEL_GAP_PX, window.innerWidth - PANEL_WIDTH_PX - PANEL_GAP_PX)
  return {
    left,
    width: PANEL_WIDTH_PX,
    maxHeight: `calc(100vh - ${placement === "down" ? button.bottom + PANEL_GAP_PX * 2 : PANEL_GAP_PX * 2}px)`,
    ...(placement === "down"
      ? { top: button.bottom + PANEL_GAP_PX }
      : { bottom: Math.max(PANEL_GAP_PX, window.innerHeight - button.bottom) }),
  }
}

export function TextSettingsPanel({
  placement = "up",
  triggerSize = "md",
  triggerClassName,
}: {
  placement?: "up" | "down"
  triggerSize?: "sm" | "md"
  /** إن مُرِّرت، يُستبدل زر Button المشترك (المصبوغ دائماً بألوان ثابتة) بزر خام
   * بهذه الأصناف — يسمح بمطابقة الزر لسياق بصري مختلف (مثال: ترويسة CreateHeader
   * الداكنة/الفاتحة القابلة للتبديل عبر .home-scope). */
  triggerClassName?: string
}) {
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<CSSProperties>()

  useLayoutEffect(() => {
    if (!open) return
    const place = () => panelRef.current && setPosition(besidePreview(panelRef.current, placement))
    place()
    window.addEventListener("resize", place)
    return () => window.removeEventListener("resize", place)
  }, [open, placement])

  // إغلاق اللوحة عند النقر خارجها أو عند الضغط على Esc
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  return (
    <div className="relative" ref={panelRef}>
      {triggerClassName ? (
        <button type="button" onClick={() => setOpen((v) => !v)} className={triggerClassName}>
          إعدادات النصوص
        </button>
      ) : (
        <Button variant="outline" size={triggerSize} onClick={() => setOpen((v) => !v)}>
          إعدادات النصوص
        </Button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="إعدادات النصوص"
          style={position}
          className="fixed z-10 overflow-x-hidden overflow-y-auto rounded-xl border border-black/20 bg-white p-4 text-foreground shadow-lg"
        >
          <div className="mb-3 flex items-center justify-between">
            <p className="text-sm font-bold">إعدادات النصوص</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="إغلاق"
              className="text-black/60 hover:text-black/80"
            >
              <X size={16} />
            </button>
          </div>

          <TextSettingsFields />
        </div>
      )}
    </div>
  )
}
