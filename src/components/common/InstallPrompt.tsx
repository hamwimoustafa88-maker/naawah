"use client"

// دعوة لوضع أيقونة الموقع على شاشة الهاتف. أندرويد يعطي نافذة تثبيت جاهزة (beforeinstallprompt)،
// وiPhone لا يتيح ذلك لأي موقع، فتُعرض خطواته. لا تظهر على الكمبيوتر، ولا لمن فتح الموقع من الأيقونة.

import { useState, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import Image from "next/image"
import { Share, X } from "lucide-react"
import { Dialog } from "@/components/ui/Dialog"
import { useAnalyticsDecided } from "@/components/common/AnalyticsConsent"
import { INSTALL_EVENT, installMode, type InstallEvent, type InstallMode } from "@/lib/pwa/install"
import { cn } from "@/lib/utils/cn"

const DISMISSED_KEY = "naawah-install-dismissed-at"
const DISMISSED_FOR_MS = 30 * 24 * 60 * 60 * 1000

let hiddenNow = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

function readMode(): InstallMode | null {
  if (hiddenNow) return null
  try {
    if (Date.now() - Number(localStorage.getItem(DISMISSED_KEY) ?? 0) < DISMISSED_FOR_MS) return null
  } catch {}
  return installMode(window)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener(INSTALL_EVENT, listener)
  window.addEventListener("appinstalled", dismiss)
  return () => {
    listeners.delete(listener)
    window.removeEventListener(INSTALL_EVENT, listener)
    window.removeEventListener("appinstalled", dismiss)
  }
}

function dismiss() {
  hiddenNow = true
  try {
    localStorage.setItem(DISMISSED_KEY, String(Date.now()))
  } catch {}
  notify()
}

function IosSteps({ inApp, onClose }: { inApp: boolean; onClose: () => void }) {
  return (
    <Dialog title="أيقونة الموقع على شاشة iPhone" onClose={onClose}>
      <ol className="flex list-inside list-decimal flex-col gap-2.5 text-sm leading-relaxed">
        {inApp && <li>افتح الموقع في متصفح Safari أولاً: أنت الآن داخل تطبيق آخر لا يتيح ذلك.</li>}
        <li>
          اضغط زر المشاركة <Share size={16} aria-hidden="true" className="inline align-text-bottom text-accent" /> في المتصفح. إن لم يظهر فاضغط زر النقاط الثلاث أولاً.
        </li>
        <li>مرّر القائمة واختر «إضافة إلى الشاشة الرئيسية» <span dir="ltr" className="inline-block">(Add to Home Screen)</span>.</li>
        <li>اضغط «إضافة» <span dir="ltr">(Add)</span>.</li>
      </ol>
      <p className="text-xs leading-relaxed text-black/65">
        النعوات المحفوظة في المتصفح لا تنتقل إلى الأيقونة وحدها. لفتح نعوة منها هناك استعمل «التعديل من جهاز آخر».
      </p>
    </Dialog>
  )
}

/** inHeader: سطر داخل ترويسة /create، لأن أسفل الشاشة هناك للوحة التعديل. */
export function InstallPrompt({ inHeader = false }: { inHeader?: boolean }) {
  const pathname = usePathname()
  const mode = useSyncExternalStore(subscribe, readMode, () => null)
  // شريطان معاً يملآن شاشة الهاتف، فتنتظر الدعوة قرار التحليلات.
  const analyticsDecided = useAnalyticsDecided()
  const [showSteps, setShowSteps] = useState(false)

  // صفحة النعوة العامة لأهل الفقيد ومعارفه، لا لمن يريد أداة.
  const belongsHere = inHeader ? pathname === "/create" : pathname !== "/create" && !/^\/(?:n|admin)(?:\/|$)/.test(pathname)
  if (!mode || !analyticsDecided || !belongsHere) return null

  const install = async () => {
    if (mode !== "prompt") {
      setShowSteps(true)
      return
    }
    const event = (window as { naawahInstall?: InstallEvent }).naawahInstall
    if (!event) return
    await event.prompt()
    // الحدث يصلح لمرة واحدة، قبِل المستخدم أو رفض.
    dismiss()
  }

  return (
    <>
      <div
        role="region"
        aria-label="أيقونة الموقع على الهاتف"
        className={cn(
          "flex items-center gap-2.5",
          inHeader
            ? "border-t border-(--home-border) px-4 py-2 text-(--home-fg) in-data-keyboard-open:hidden"
            : "fixed inset-x-3 bottom-3 z-50 mx-auto max-w-xl rounded-2xl border border-black/10 bg-white p-3 text-neutral-800 shadow-xl dark:border-white/15 dark:bg-neutral-900 dark:text-neutral-100"
        )}
      >
        <Image src="/icon-192.png" alt="" width={36} height={36} className="size-9 shrink-0 rounded-lg" />
        <p className="min-w-0 flex-1 text-xs leading-relaxed">ضع أيقونة الموقع على شاشة هاتفك لتفتحه بضغطة.</p>
        <button type="button" onClick={() => void install()} className="h-10 shrink-0 rounded-lg bg-accent px-3.5 text-xs font-bold text-white">
          {mode === "prompt" ? "تثبيت" : "كيف؟"}
        </button>
        <button type="button" onClick={dismiss} aria-label="إخفاء" className="-me-2 flex size-10 shrink-0 items-center justify-center opacity-70">
          <X size={17} />
        </button>
      </div>
      {showSteps && <IosSteps inApp={mode === "ios-in-app"} onClose={() => setShowSteps(false)} />}
    </>
  )
}
