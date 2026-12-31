"use client"

// أدوات العنصر المختار في البطاقة: نصه وحجمه وعرض سطره وإظهاره، أو صورة البطاقة.

import { useRef, useState } from "react"
import { Eye, EyeOff, ImagePlus, Loader2, LayoutTemplate, LocateFixed, Minus, PenLine, Plus, RotateCcw, Trash2, Type } from "lucide-react"
import { PHOTO_ERRORS } from "@/components/editor/PhotoUpload"
import { PhotoCropper } from "@/components/editor/PhotoCropper"
import { PhotoCardCanvas } from "@/components/photo-card/PhotoCardCanvas"
import { Button } from "@/components/ui/Button"
import { FieldGroup, Textarea, Toggle } from "@/components/ui/Field"
import { DEFAULT_PHOTO_CROP } from "@/lib/obituary/photoCrop"
import type { PhotoCardItemId } from "@/lib/obituary/types"
import {
  CARD_HEIGHT_PX, CARD_LINE_WIDTH, CARD_SCALE, CARD_WIDTH_PX, CARD_VERSES, CUSTOM_VERSE_ID, cardItemIds, cardItemLabel, defaultCardText, defaultLineWidth, isCardItemAbsent, isExtraId,
  nextExtraId, resolveCardTemplate, resolveCardItem, resolveCardPhoto, resolveCardVerse, withCardTemplate,
} from "@/lib/photoCard/photoCard"
import { CARD_TEMPLATES } from "@/lib/photoCard/templates"
import { cn } from "@/lib/utils/cn"
import { PhotoError, preparePhoto } from "@/lib/utils/preparePhoto"
import { useEditorStore } from "@/store/editorStore"

function Stepper({ label, value, display, range, onChange }: {
  label: string
  value: number
  display: string
  range: { min: number; max: number; step: number }
  onChange: (value: number) => void
}) {
  const move = (direction: 1 | -1) => onChange(Math.min(range.max, Math.max(range.min, +(value + direction * range.step).toFixed(2))))
  const buttonClass = "flex size-10 shrink-0 items-center justify-center rounded-lg border border-black/25 bg-white hover:bg-black/5 disabled:opacity-30"
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      <button type="button" onClick={() => move(-1)} disabled={value <= range.min} aria-label={`${label}: أصغر`} className={buttonClass}>
        <Minus size={16} />
      </button>
      <span className="w-11 text-center text-xs tabular-nums text-black/75">{display}</span>
      <button type="button" onClick={() => move(1)} disabled={value >= range.max} aria-label={`${label}: أكبر`} className={buttonClass}>
        <Plus size={16} />
      </button>
    </div>
  )
}

function PhotoControls() {
  const data = useEditorStore((s) => s.data)
  const updateCard = useEditorStore((s) => s.updatePhotoCard)
  const inputRef = useRef<HTMLInputElement>(null)
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cropping, setCropping] = useState(false)
  const photo = resolveCardPhoto(data)
  const ownPhoto = Boolean(data.photoCard?.photoDataUrl)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setPreparing(true)
    const { archiveKey } = useEditorStore.getState()
    try {
      const photoDataUrl = await preparePhoto(file)
      // فُتحت نعوة أخرى أثناء التجهيز.
      if (useEditorStore.getState().archiveKey === archiveKey) updateCard({ photoDataUrl, photoCrop: undefined })
    } catch (err) {
      setError(PHOTO_ERRORS[err instanceof PhotoError ? err.reason : "unsupported"])
    } finally {
      setPreparing(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={photo ? "outline" : "primary"} disabled={preparing} onClick={() => inputRef.current?.click()}>
          {preparing ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />}
          {preparing ? "جارٍ التجهيز…" : photo ? "صورة أخرى للبطاقة" : "إضافة صورة"}
        </Button>
        {photo && <Toggle label="أبيض وأسود" checked={!data.photoCard?.colorPhoto} onChange={(checked) => updateCard({ colorPhoto: checked ? undefined : true })} className="h-10" />}
        {photo && <Toggle label="تكبير الوجه داخل الصورة" checked={cropping} onChange={setCropping} className="h-10" />}
        {ownPhoto && (
          <Button variant="ghost" onClick={() => updateCard({ photoDataUrl: undefined, photoCrop: undefined })}>
            <RotateCcw size={16} />
            {data.deceased.photoDataUrl ? "العودة إلى صورة النعوة" : "حذف الصورة"}
          </Button>
        )}
      </div>
      {photo && cropping && (
        <PhotoCropper photoDataUrl={photo.url} crop={photo.crop ?? DEFAULT_PHOTO_CROP} onChange={(photoCrop) => updateCard({ photoCrop })} />
      )}
      {!data.deceased.photoDataUrl && <p className="text-xs text-black/65">الصورة التي تضيفها هنا تظهر في البطاقة وحدها، لا في النعوة.</p>}
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="صورة البطاقة"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.target.value = ""
        }}
      />
    </div>
  )
}

/** المخطوطات برسومها لا بأسمائها، وآخرها كتابة حرّة. */
function VersePicker({ onPicked }: { onPicked: () => void }) {
  const verse = useEditorStore((s) => resolveCardVerse(s.data).id)
  const hidden = useEditorStore((s) => resolveCardItem("verse", s.data).hidden)
  const updateItem = useEditorStore((s) => s.updatePhotoCardItem)
  const pick = (verseId: string) => {
    updateItem("verse", { verseId, ...(hidden && { hidden: false }) })
    onPicked()
  }
  const tileClass = (id: string) => cn(
    "flex h-16 items-center justify-center overflow-hidden rounded-lg border-2 bg-neutral-900 px-2.5 py-2 text-center text-xs text-white",
    verse === id ? "border-accent ring-2 ring-accent/30" : "border-transparent hover:border-black/40"
  )
  return (
    <div role="group" aria-label="اختر المخطوطة" className="grid grid-cols-2 gap-2">
      {CARD_VERSES.map(({ id, label, file, text }) => (
        <button key={id} type="button" aria-label={label} title={label} aria-pressed={verse === id} onClick={() => pick(id)} className={tileClass(id)}>
          {file ? (
            // eslint-disable-next-line @next/next/no-img-element -- SVG محلي بسيط
            <img src={`/calligraphy/handmade/${file}.svg`} alt="" className="size-full object-contain brightness-0 invert" />
          ) : (
            <span className="leading-relaxed" style={{ fontFamily: "var(--font-amiri)" }}>{text}</span>
          )}
        </button>
      ))}
      <button type="button" aria-pressed={verse === CUSTOM_VERSE_ID} onClick={() => pick(CUSTOM_VERSE_ID)} className={cn(tileClass(CUSTOM_VERSE_ID), "gap-1.5 text-sm font-medium")}>
        <PenLine size={16} aria-hidden="true" />
        كتابة حرّة
      </button>
    </div>
  )
}

const THUMBNAIL_WIDTH_PX = 104
const THUMBNAIL_SCALE = THUMBNAIL_WIDTH_PX / CARD_WIDTH_PX

/** الأشكال الستة ببيانات البطاقة نفسها، كل واحد بأماكنه المحفوظة. */
function TemplatePicker() {
  const data = useEditorStore((s) => s.data)
  const setTemplate = useEditorStore((s) => s.setPhotoCardTemplate)
  const currentId = resolveCardTemplate(data).id
  return (
    <div role="group" aria-label="شكل البطاقة" className="flex flex-wrap gap-3">
      {CARD_TEMPLATES.map(({ id, label }) => (
        <button key={id} type="button" aria-label={label} aria-pressed={currentId === id} onClick={() => setTemplate(id)} className="flex flex-col items-center gap-1.5" style={{ width: THUMBNAIL_WIDTH_PX }}>
          <span
            aria-hidden="true"
            dir="ltr"
            className={cn("block overflow-hidden rounded-md ring-offset-2", currentId === id ? "ring-2 ring-accent" : "ring-1 ring-black/20 hover:ring-black/50")}
            style={{ width: THUMBNAIL_WIDTH_PX, height: CARD_HEIGHT_PX * THUMBNAIL_SCALE }}
          >
            <span className="pointer-events-none block origin-top-left" style={{ width: CARD_WIDTH_PX, height: CARD_HEIGHT_PX, transform: `scale(${THUMBNAIL_SCALE})` }}>
              <PhotoCardCanvas data={{ ...data, photoCard: withCardTemplate(data.photoCard, id) }} isPreview />
            </span>
          </span>
          <span className={cn("text-xs", currentId === id ? "font-bold text-accent" : "text-black/75")}>{label}</span>
        </button>
      ))}
    </div>
  )
}

export function PhotoCardPanel({ selectedId, onSelect, onResized, onResetDesign }: {
  selectedId: PhotoCardItemId | null
  onSelect: (id: PhotoCardItemId | null) => void
  /** بعد تغيير المقاس أو النص قد يخرج العنصر من البطاقة. */
  onResized: (id: PhotoCardItemId) => void
  onResetDesign: () => void
}) {
  const data = useEditorStore((s) => s.data)
  const updateItem = useEditorStore((s) => s.updatePhotoCardItem)
  const removeItem = useEditorStore((s) => s.removePhotoCardItem)
  const photo = resolveCardPhoto(data)
  const verseId = resolveCardVerse(data).id

  const renderControls = (id: PhotoCardItemId) => {
    const item = resolveCardItem(id, data)
    const label = cardItemLabel(id, data)
    const isExtra = isExtraId(id)
    const customText = isExtra || id === "verse" ? undefined : data.photoCard?.items?.[id]?.text
    const isDrawing = id === "verse" && resolveCardVerse(data).file !== undefined
    const canWrite = id === "verse" ? verseId === CUSTOM_VERSE_ID : id !== "photo"
    const lineWidth = id !== "photo" ? item.width ?? defaultLineWidth(id, data) : 0
    const resize = (patch: { scale?: number; width?: number }) => {
      updateItem(id, patch)
      onResized(id)
    }
    return (
      <div className="flex flex-col gap-3">
        {id === "photo" && <PhotoControls />}
        {id === "verse" && <VersePicker onPicked={() => onResized("verse")} />}
        {canWrite && (
          <FieldGroup label={isExtra ? "النص" : id === "verse" ? "العبارة" : label}>
            <Textarea
              rows={2}
              // نص أُضيف الآن: الكتابة تبدأ فوراً بلا نقرة أخرى.
              autoFocus={(isExtra || id === "verse") && !item.text}
              value={item.text}
              placeholder={id === "about" ? "مثال: أخصائي عظام ومفاصل" : isExtra || id === "verse" ? "اكتب النص هنا…" : undefined}
              onChange={(e) => {
                updateItem(id, { text: e.target.value === defaultCardText(id, data) ? undefined : e.target.value, ...(item.hidden && { hidden: false }) })
                onResized(id)
              }}
              // ١٦px على الهاتف: حقل أصغر يجعل Safari يكبّر الصفحة عند التركيز.
              className="min-h-16 max-lg:text-base"
            />
          </FieldGroup>
        )}
        {(id !== "photo" || photo) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
            <Stepper label="الحجم" value={item.scale} display={`${Math.round(item.scale * 100)}%`} range={CARD_SCALE} onChange={(scale) => resize({ scale })} />
            {id !== "photo" && !isDrawing && (
              <Stepper label="عرض السطر" value={lineWidth} display={`${Math.round((lineWidth / CARD_LINE_WIDTH.max) * 100)}%`} range={CARD_LINE_WIDTH} onChange={(width) => resize({ width })} />
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {isExtra && (
            <Button variant="outline" onClick={() => removeItem(id)}>
              <Trash2 size={16} />
              حذف النص
            </Button>
          )}
          {!isExtra && (id !== "photo" || photo) && (
            <Button variant="outline" onClick={() => updateItem(id, { hidden: !item.hidden })}>
              {item.hidden ? <Eye size={16} /> : <EyeOff size={16} />}
              {item.hidden ? "إظهار في البطاقة" : "إخفاء من البطاقة"}
            </Button>
          )}
          {(item.dx !== 0 || item.dy !== 0 || item.scale !== 1) && (
            <Button
              variant="outline"
              onClick={() => {
                updateItem(id, { dx: undefined, dy: undefined, scale: undefined })
                onResized(id)
              }}
            >
              <LocateFixed size={16} />
              إعادة إلى مكانه وحجمه
            </Button>
          )}
          {customText !== undefined && (
            <Button variant="outline" onClick={() => updateItem(id, { text: undefined })}>
              <RotateCcw size={16} />
              نص النعوة
            </Button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="عناصر البطاقة" className="flex flex-wrap gap-2">
        <button
          type="button"
          aria-pressed={selectedId === null}
          onClick={() => onSelect(null)}
          className={cn(
            "flex min-h-9 items-center gap-1.5 rounded-full border border-accent px-3 text-xs font-bold transition-colors",
            selectedId === null ? "bg-accent text-white" : "bg-accent/10 text-accent hover:bg-accent/15"
          )}
        >
          <LayoutTemplate size={14} aria-hidden="true" />
          شكل البطاقة
        </button>
        {cardItemIds(data).map((id) => {
          const absent = isCardItemAbsent(id, data)
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selectedId === id}
              onClick={() => onSelect(id)}
              className={cn(
                "flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
                selectedId === id ? "border-accent bg-accent text-white" : "border-black/25 bg-white hover:bg-black/5",
                absent && selectedId !== id && "border-dashed text-black/65"
              )}
            >
              {absent && <Plus size={13} aria-hidden="true" />}
              {cardItemLabel(id, data)}
              {absent && <span className="sr-only">(غير ظاهر)</span>}
            </button>
          )
        })}
        <button
          type="button"
          onClick={() => {
            const id = nextExtraId(data)
            updateItem(id, {})
            onSelect(id)
          }}
          className="flex min-h-9 items-center gap-1.5 rounded-full border border-accent bg-accent/10 px-3 text-xs font-bold text-accent hover:bg-accent/15"
        >
          <Type size={14} aria-hidden="true" />
          إضافة نص حر
        </button>
      </div>
      {selectedId ? <div key={selectedId}>{renderControls(selectedId)}</div> : (
        <div className="flex flex-col gap-3">
          <TemplatePicker />
          <p className="text-sm text-black/70">اسحب أي نص أو الصورة إلى المكان الذي تريده، أو اضغط على عنصر لتعديله، ثم اسحب إحدى زواياه لتكبيره أو تصغيره.</p>
        </div>
      )}
      {data.photoCard?.items && (
        <button type="button" onClick={onResetDesign} className="flex min-h-10 items-center gap-1.5 self-start text-xs font-medium text-black/70 underline underline-offset-4">
          العودة إلى التصميم الأصلي
        </button>
      )}
    </div>
  )
}
