"use client"

// صورة جُهّزت ويلزمها فعل من المستخدم: ضغطة جديدة للمشاركة، أو ضغط مطوّل لحفظها في هاتف بلا مشاركة.

import { Download, Share2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog } from "@/components/ui/Dialog"
import type { ReadyImage, ReadyShare } from "@/lib/export/actions"

export function ReadyExportDialog({ ready, imageAlt, onClose, onShareFailed }: {
  ready: ReadyShare | ReadyImage | null
  imageAlt: string
  onClose: () => void
  onShareFailed: () => void
}) {
  if (!ready) return null

  if (ready.kind === "image") {
    const close = () => {
      URL.revokeObjectURL(ready.url)
      onClose()
    }
    return (
      <Dialog title="الصورة جاهزة" onClose={close}>
        <p className="text-sm text-black/70">
          اضغط مطوّلاً على الصورة، ثم اختر الحفظ في الصور أو المشاركة. بعد حفظها أرسلها من واتساب كأي صورة.
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- صورة مؤقتة في المتصفح لا يصلها مُحسِّن الصور */}
        <img src={ready.url} alt={imageAlt} className="mx-auto max-h-[55dvh] w-auto max-w-full rounded border border-black/15" />
        <Button variant="outline" onClick={ready.download}>
          <Download size={16} />
          تحميل كملف
        </Button>
      </Dialog>
    )
  }

  /** المشاركة تُفتح فوراً بلا انتظار تجهيز الصورة. */
  const share = async () => {
    onClose()
    try {
      await ready.share()
    } catch (err) {
      onShareFailed()
      console.error(err)
    }
  }

  return (
    <Dialog title="الصورة جاهزة" onClose={onClose}>
      <p className="text-sm text-black/70">استغرق تجهيز الصورة وقتاً، فطلب الهاتف ضغطة جديدة لفتح المشاركة.</p>
      <Button size="lg" onClick={() => void share()}>
        <Share2 size={18} />
        شارك الآن
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          ready.download()
          onClose()
        }}
      >
        <Download size={16} />
        تحميل الصورة بدلاً من ذلك
      </Button>
    </Dialog>
  )
}
