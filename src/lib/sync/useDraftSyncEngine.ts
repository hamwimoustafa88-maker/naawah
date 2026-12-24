"use client"

import { useEffect } from "react"
import { useEditorStore } from "@/store/editorStore"
import { flushDraftSends, onObituaryOpened, openFromEditKey, refreshDraft } from "./draftSync"
import { EDIT_KEY_EVENT, takePendingEditKey } from "./editLinks"

/** جهاز بقي مفتوحاً على المكتب لا يصله حدث عودة، فيُفحص كل دقيقة ما دامت الصفحة ظاهرة. */
const REFRESH_INTERVAL_MS = 60_000

/** يربط المحرر برابط التعديل: يفتح النعوة منه، ويجلب تعديلات الجهاز الآخر ويرسل تعديلات هذا. */
export function useDraftSyncEngine() {
  const draftsReady = useEditorStore((s) => s.draftsReady)

  useEffect(() => {
    if (!draftsReady) return
    const openPending = () => {
      const key = takePendingEditKey()
      if (key !== undefined) void openFromEditKey(key)
      return key !== undefined
    }
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") refreshDraft()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushDraftSends()
      else refreshDraft()
    }

    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      // بعد انتهاء هذا التحديث لا داخله: الحفظ التلقائي مشترك في التحديث نفسه.
      if (state.archiveKey !== previous.archiveKey) queueMicrotask(onObituaryOpened)
    })
    document.addEventListener("visibilitychange", onVisibilityChange)
    window.addEventListener("pagehide", flushDraftSends)
    window.addEventListener("focus", refreshIfVisible)
    window.addEventListener("online", refreshIfVisible)
    window.addEventListener(EDIT_KEY_EVENT, openPending)
    const timer = setInterval(refreshIfVisible, REFRESH_INTERVAL_MS)
    if (!openPending()) refreshDraft()

    return () => {
      unsubscribe()
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.removeEventListener("pagehide", flushDraftSends)
      window.removeEventListener("focus", refreshIfVisible)
      window.removeEventListener("online", refreshIfVisible)
      window.removeEventListener(EDIT_KEY_EVENT, openPending)
      clearInterval(timer)
      flushDraftSends()
    }
  }, [draftsReady])
}
