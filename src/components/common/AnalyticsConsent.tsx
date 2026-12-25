"use client"

import { useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { GoogleAnalytics } from "@next/third-parties/google"
import { cn } from "@/lib/utils/cn"

// Google Analytics لا يُحمَّل إلا بعد قبول الزائر الصريح (فحص كاشف:
// compliance.pre-consent-tracking). القرار محفوظ في localStorage فقط (تفضيل
// للزائر لا يصل للخادم)، ويُعرض الشريط بخياري قبول/رفض متكافئين بصرياً.

// معرّف قياس GA4 (يبدأ بـG-) — من env var لا مكتوباً حرفياً، حتى لا يُرسِل
// التطوير المحلي بيانات لنفس الخاصية، ولتفادي تسجيله في الكود المصدري. يبقى
// التتبّع مطفأً بأمان (بلا أي خطأ) ما لم يُضبَط NEXT_PUBLIC_GA_ID في الإنتاج.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID
const STORAGE_KEY = "analytics-consent"
type Choice = "granted" | "denied" | null

// يبقى القرار لهذه الزيارة حتى لو منع المتصفح localStorage.
let sessionChoice: Choice = null
const listeners = new Set<() => void>()

function readChoice(): Choice {
  if (sessionChoice) return sessionChoice
  try {
    const v = window.localStorage.getItem(STORAGE_KEY)
    return v === "granted" || v === "denied" ? v : null
  } catch {
    return null
  }
}

function decide(value: Exclude<Choice, null>) {
  sessionChoice = value
  try {
    window.localStorage.setItem(STORAGE_KEY, value)
  } catch {}
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// الخادم يرى undefined (لا شريط) ثم يصحَّح بعد الترطيب بلا وميض hydration.
const useChoice = () => useSyncExternalStore<Choice | undefined>(subscribe, readChoice, () => undefined)

/** لا شريط موافقة ظاهراً الآن. */
export const useAnalyticsDecided = () => {
  const choice = useChoice()
  return !GA_ID || (choice !== null && choice !== undefined)
}

function ConsentButtons({ className }: { className: string }) {
  return (
    <>
      <button type="button" onClick={() => decide("denied")} className={className}>
        رفض
      </button>
      <button type="button" onClick={() => decide("granted")} className={className}>
        قبول
      </button>
    </>
  )
}

export function AnalyticsConsent() {
  const choice = useChoice()
  // في /create تعرضه الترويسة (AnalyticsConsentStrip)، لأن أسفل الشاشة هناك للوحة التعديل.
  const inHeader = usePathname() === "/create"
  if (!GA_ID) return null

  return (
    <>
      {choice === "granted" && <GoogleAnalytics gaId={GA_ID} />}
      {choice === null && !inHeader && (
        <div
          role="dialog"
          aria-label="الموافقة على التحليلات"
          className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 text-sm text-neutral-800 shadow-xl sm:flex-row sm:items-center dark:border-white/15 dark:bg-neutral-900 dark:text-neutral-100"
        >
          <p className="flex-1 leading-relaxed">
            نستخدم Google Analytics لقياس الاستخدام وتحسين الأداة، ولا نفعّله إلا بموافقتك.{" "}
            <a href="/privacy" className="underline underline-offset-2">سياسة الخصوصية</a>
          </p>
          <div className="flex gap-2">
            <ConsentButtons className="min-h-11 flex-1 rounded-xl border border-black/20 px-4 font-bold dark:border-white/25" />
          </div>
        </div>
      )}
    </>
  )
}

/** سطر الموافقة داخل ترويسة /create: يأخذ مساحته من الصفحة فلا يغطي لوحة التعديل. */
export function AnalyticsConsentStrip({ className }: { className?: string }) {
  const choice = useChoice()
  if (!GA_ID || choice !== null) return null

  return (
    <div role="region" aria-label="الموافقة على التحليلات" className={cn("border-t border-(--home-border) text-(--home-fg)", className)}>
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-2 text-xs sm:text-sm">
        <p className="min-w-0 flex-1 leading-relaxed">
          نقيس استخدام الموقع عبر Google Analytics إن وافقت.{" "}
          <a href="/privacy" className="underline underline-offset-2">التفاصيل</a>
        </p>
        <ConsentButtons className="h-10 shrink-0 rounded-lg border border-(--home-border) px-3.5 font-bold" />
      </div>
    </div>
  )
}
