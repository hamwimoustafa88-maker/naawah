"use client"

import { useEffect, useState } from "react"
import { Check, Copy, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { Dialog } from "@/components/ui/Dialog"
import { QrCode } from "@/components/ui/QrCode"
import { isBlankObituary } from "@/lib/drafts/useObituaryAutosave"
import { deceasedNameLine } from "@/lib/obituary/render"
import { getEditLink, stopEditLink, useDraftSync } from "@/lib/sync/draftSync"
import { DRAFT_LIFETIME_DAYS } from "@/lib/sync/limits"
import { useEditorStore } from "@/store/editorStore"

/** رابط التعديل: ينشأ بضغطة صريحة لأنه يرسل النعوة (مشفّرة) إلى الخادم. */
export function EditLinkDialog({ onClose }: { onClose: () => void }) {
  const linked = useDraftSync((s) => s.linked)
  const isBlank = useEditorStore((s) => isBlankObituary(s.data))
  const [link, setLink] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const attempt = async (action: () => Promise<void>, message: string) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      console.error(err)
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!linked) return
    let cancelled = false
    void getEditLink().then((url) => {
      if (!cancelled) setLink(url)
    })
    return () => {
      cancelled = true
    }
  }, [linked])

  const createLink = () => attempt(async () => setLink(await getEditLink()), "تعذّر إنشاء الرابط. تأكّد من الاتصال وحاول مجدداً.")

  const copy = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch (err) {
      console.error(err)
      setError("تعذّر النسخ. اضغط على الرابط مطوّلاً وانسخه.")
    }
  }

  const stop = () => {
    if (!confirmStop) {
      setConfirmStop(true)
      return
    }
    void attempt(async () => {
      await stopEditLink()
      onClose()
    }, "تعذّر إيقاف الرابط. تأكّد من الاتصال وحاول مجدداً.")
  }

  const whatsappUrl = () => {
    const name = deceasedNameLine(useEditorStore.getState().data.deceased)
    return `https://wa.me/?text=${encodeURIComponent(`رابط تعديل نعوة ${name}\n${link}`)}`
  }

  return (
    <Dialog title="التعديل من جهاز آخر" onClose={onClose}>
      {link ? (
        <>
          <p className="text-sm leading-relaxed text-black/75">
            أرسل هذا الرابط إلى نفسك، وافتحه على الهاتف أو الكمبيوتر الآخر لتكمل التعديل. كل ما تكتبه على أحدهما يظهر على الآخر.
          </p>
          <div className="self-center">
            <QrCode value={link} label="رمز QR لرابط التعديل" />
          </div>
          <input readOnly dir="ltr" value={link} aria-label="رابط التعديل" onFocus={(e) => e.target.select()} className="w-full rounded-lg border border-black/25 px-3 py-2 text-xs" />
          <div className="flex gap-2">
            <Button onClick={copy} variant="secondary" size="md" className="flex-1">
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "تم النسخ" : "نسخ الرابط"}
            </Button>
            <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="flex flex-1 items-center justify-center rounded-lg bg-accent px-3 text-sm font-medium text-white">
              إرسال عبر واتساب
            </a>
          </div>
          <p className="text-xs leading-relaxed text-black/65">
            كل من يملك هذا الرابط يستطيع تعديل النعوة، فلا ترسله مع النعوة إلى الناس. يتوقف وحده بعد {DRAFT_LIFETIME_DAYS.toLocaleString("ar-EG")} يوماً بلا تعديل.
          </p>
          <button type="button" onClick={stop} disabled={busy} className="min-h-10 self-start text-xs font-medium text-red-700 underline disabled:opacity-50">
            {confirmStop ? "اضغط مرة أخرى لإيقاف الرابط على كل الأجهزة" : "إيقاف الرابط"}
          </button>
        </>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-black/75">
            أنشئ رابطاً خاصاً يفتح هذه النعوة على أي هاتف أو كمبيوتر، لتكمل تعديلها من حيث وصلت. تُحفظ النعوة على خادمنا مشفّرة، ولا يقرؤها إلا من يملك الرابط.
          </p>
          <Button size="lg" onClick={createLink} disabled={busy || isBlank}>
            {busy && <Loader2 size={18} className="animate-spin" />}
            إنشاء رابط التعديل
          </Button>
          {isBlank && <p className="text-xs text-black/65">اكتب اسم الفقيد أولاً، فالنعوة ما زالت فارغة.</p>}
        </>
      )}
      {error && <p role="alert" className="text-xs font-medium text-red-600">{error}</p>}
    </Dialog>
  )
}
