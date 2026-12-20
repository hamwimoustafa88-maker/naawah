"use client"

// رفع صورة الفقيد — تبقى في المتصفح (data URL) أثناء التحرير، لكنها تصل الأرشيف ضمن
// صورة النعوة المُصدَّرة (راجع lib/export/archive.ts). تُعرض دائماً داخل إطار ثابت
// طولي — راجع PhotoCropper.tsx (التعديل التفاعلي) وObituaryBlocks.tsx (العرض
// الفعلي في النعوة، نفس الحساب بالضبط عبر lib/obituary/photoCrop.ts).

import { useRef, useState } from "react"
import { ImagePlus, Minus, Plus, X } from "lucide-react"
import { useEditorStore } from "@/store/editorStore"
import { Label } from "@/components/ui/Field"
import { PhotoCropper } from "@/components/editor/PhotoCropper"
import {
  DEFAULT_PHOTO_CROP, DEFAULT_PHOTO_SIZE_SCALE, PHOTO_CORNER_OPTIONS, PHOTO_FRAME_HEIGHT_PX, PHOTO_FRAME_WIDTH_PX,
  PHOTO_SIZE_SCALE_MAX, PHOTO_SIZE_SCALE_MIN, PHOTO_SIZE_SCALE_STEP, photoCornerRadius,
} from "@/lib/obituary/photoCrop"
import type { PhotoCorners } from "@/lib/obituary/types"
import { cn } from "@/lib/utils/cn"

/** زرا تكبير/تصغير حجم إطار الصورة نفسه على الصفحة (لا محتواها الداخلي — راجع
 * PhotoCropper.tsx لذلك) — بخطوات ١٠٪، نفس نمط أزرار تكبير المخطوطات القرآنية. */
function PhotoSizeStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.min(PHOTO_SIZE_SCALE_MAX, Math.max(PHOTO_SIZE_SCALE_MIN, +v.toFixed(2)))
  return (
    <div className="mt-2 flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => onChange(clamp(value - PHOTO_SIZE_SCALE_STEP))}
        disabled={value <= PHOTO_SIZE_SCALE_MIN}
        aria-label="تصغير الصورة"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-black/25 hover:bg-black/5 disabled:opacity-30"
      >
        <Minus size={14} />
      </button>
      <span className="w-11 shrink-0 text-center text-xs tabular-nums text-black/75">{Math.round(value * 100)}%</span>
      <button
        type="button"
        onClick={() => onChange(clamp(value + PHOTO_SIZE_SCALE_STEP))}
        disabled={value >= PHOTO_SIZE_SCALE_MAX}
        aria-label="تكبير الصورة"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-black/25 hover:bg-black/5 disabled:opacity-30"
      >
        <Plus size={14} />
      </button>
      <span className="text-xs text-black/65">حجم الصورة</span>
    </div>
  )
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** أطول ضلع يكفي الطباعة، وصور الهاتف الأكبر تثقل الحفظ والمعاينة والتصدير بلا فائدة. */
const MAX_PHOTO_SIDE_PX = 2400

/**
 * يتأكد أن المتصفح يقدر أن يعرض الصورة (HEIC مثلاً لا تُعرض على ويندوز، وصورة مكسورة
 * تُفشل التصدير كله)، ويصغّر الكبيرة. يرمي خطأ إن تعذّر عرضها.
 */
async function preparePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const ratio = MAX_PHOTO_SIDE_PX / Math.max(img.naturalWidth, img.naturalHeight)
    if (ratio >= 1) return await fileToDataUrl(file)
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(img.naturalWidth * ratio)
    canvas.height = Math.round(img.naturalHeight * ratio)
    const context = canvas.getContext("2d")
    if (!context) return await fileToDataUrl(file)
    context.drawImage(img, 0, 0, canvas.width, canvas.height)
    // PNG وWebP قد تكونان بخلفية شفافة، وJPEG يجعلها سوداء.
    return /png|webp/.test(file.type) ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.92)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function PhotoCornersPicker({ value, onChange }: { value: PhotoCorners | undefined; onChange: (corners: PhotoCorners | undefined) => void }) {
  return (
    <div role="group" aria-label="حواف الصورة" className="mt-2 rounded-lg bg-black/5 px-3 py-2">
      <p className="mb-1.5 text-xs font-medium text-foreground">حواف الصورة</p>
      <div className="grid grid-cols-4 gap-1.5">
        {PHOTO_CORNER_OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={value === option.corners}
            onClick={() => onChange(option.corners)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-lg border px-1 py-2 text-xs font-medium transition-colors",
              value === option.corners ? "border-accent bg-accent text-white" : "border-black/25 bg-white text-foreground hover:bg-black/5"
            )}
          >
            {/* نموذج مصغّر بنسبة الإطار الحقيقي. */}
            <span
              aria-hidden="true"
              className="block border-2 border-current"
              style={{ width: PHOTO_FRAME_WIDTH_PX / 14, height: PHOTO_FRAME_HEIGHT_PX / 14, borderRadius: photoCornerRadius(option.corners, (px) => `${px / 7}px`) }}
            />
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function PhotoUpload() {
  const photoDataUrl = useEditorStore((s) => s.data.deceased.photoDataUrl)
  const photoCrop = useEditorStore((s) => s.data.deceased.photoCrop)
  const photoCorners = useEditorStore((s) => s.data.deceased.photoCorners)
  const photoSizeScale = useEditorStore((s) => s.data.deceased.photoSizeScale ?? DEFAULT_PHOTO_SIZE_SCALE)
  // معطَّل افتراضياً (undefined=false) بطلب صريح — الصورة متوسِّطة فوق الاسم
  // كوضع افتراضي، لا جانب النص.
  const photoSideBySide = useEditorStore((s) => s.data.deceased.photoSideBySide ?? false)
  const update = useEditorStore((s) => s.updateDeceased)
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState(false)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setError(false)
    const { archiveKey } = useEditorStore.getState()
    const dataUrl = await preparePhoto(file).catch(() => null)
    if (!dataUrl) {
      setError(true)
      return
    }
    if (useEditorStore.getState().archiveKey !== archiveKey) return
    // صورة جديدة = وضعية جديدة دائماً (لا نُبقي تكبير/تحريك/حجم الصورة السابقة
    // عالقاً على صورة مختلفة تماماً).
    update({ photoDataUrl: dataUrl, photoCrop: DEFAULT_PHOTO_CROP, photoSizeScale: DEFAULT_PHOTO_SIZE_SCALE })
  }

  return (
    <div data-section="static:photo">
      <Label>صورة الفقيد (اختياري)</Label>

      {photoDataUrl ? (
        <div className="relative">
          <PhotoCropper
            photoDataUrl={photoDataUrl}
            crop={photoCrop ?? DEFAULT_PHOTO_CROP}
            borderRadius={photoCornerRadius(photoCorners, (px) => `${px}px`)}
            onChange={(crop) => update({ photoCrop: crop })}
          />
          <button
            type="button"
            onClick={() => update({ photoDataUrl: undefined, photoCrop: undefined, photoSizeScale: undefined })}
            // مكبَّر ١٤٠٪ عن حجمه الأصلي بطلب صريح (كان صغيراً جداً) — scale بدل
            // تكبير size/padding يدوياً، فيحافظ على تناسق الشكل (أيقونة+حشوة+ظل) تماماً.
            className="absolute -left-2 -top-2 scale-[1.4] rounded-full bg-white p-1 text-black/70 shadow hover:text-red-600"
            aria-label="حذف الصورة"
          >
            <X size={14} />
          </button>

          {/* حجم الصورة على الصفحة — منفصل عن التكبير/التحريك داخل الإطار أعلاه. */}
          <PhotoSizeStepper value={photoSizeScale} onChange={(v) => update({ photoSizeScale: v })} />
          <PhotoCornersPicker value={photoCorners} onChange={(corners) => update({ photoCorners: corners })} />
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="flex h-24 w-18 flex-col items-center justify-center gap-1 rounded-md border border-dashed border-black/25 text-black/60 hover:border-accent hover:text-accent"
          >
            <ImagePlus size={18} />
            <span className="text-[10px]">إضافة</span>
          </button>
          <p className="text-xs leading-relaxed text-black/65">
            تُعرض دائماً داخل إطار طولي ثابت (٧×١٠سم تقريباً) بصرف النظر عن اتجاه الصورة —
            يمكن تكبيرها وتحريكها ضمن الإطار بعد رفعها.
            <br />
            تبقى في متصفحك أثناء التحرير، وتُحفظ ضمن نسخة النعوة في أرشيفنا عند التصدير.
          </p>
        </div>
      )}

      {/* معطَّل افتراضياً بطلب صريح (الصورة متوسِّطة فوق الاسم كوضع افتراضي) —
          تفعيله يضع الصورة جهة اليسار والنص جهة اليمين في صفّ واحد بدل ذلك،
          مفيد لتقليل الاستهلاك الرأسي للمساحة الذي يُسرِّع تفعيل تصغير auto-fit.
          يظهر فقط عند وجود صورة. */}
      {photoDataUrl && (
        <label className="mt-2 flex items-center gap-2 text-xs text-black/75">
          <input
            type="checkbox"
            checked={photoSideBySide}
            onChange={(e) => update({ photoSideBySide: e.target.checked })}
            className="h-3.5 w-3.5 accent-accent"
          />
          وضع الصورة جانب النص (الصورة يساراً، النص يميناً) بدل توسيطها فوق الاسم
        </label>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          // بلا التفريغ لا يُطلق المتصفح الحدث عند إعادة اختيار الصورة نفسها بعد حذفها.
          e.target.value = ""
        }}
      />
      {error && (
        <p role="alert" className="mt-2 text-xs text-red-700">
          تعذّر فتح هذه الصورة. جرّب صورة بصيغة JPG أو PNG، أو التقط لقطة شاشة لها وارفعها.
        </p>
      )}
    </div>
  )
}
