"use client"

import { useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { useEditorStore } from "@/store/editorStore"
import { VISIBLE_TEMPLATES } from "@/lib/templates/registry"

/**
 * يقرأ ?template=<id> من رابط "صمّم نعوتك بهذا القالب" في صفحة القالب (`/templates/[slug]`)
 * ويبدأ به نعوة جديدة، مرة واحدة بعد انتهاء استعادة آخر نعوة محفوظة (draftsReady).
 *
 * لا يُطبَّق على النعوة المستعادة: كان يستبدل قالب آخر نعوة محفوظة بصمت ويحفظها به، والمستخدم
 * جاء ليبدأ نعوة جديدة. أما نعوة لم تُحفظ بعد (فارغة، أو كُتبت قبل انتهاء الاستعادة) فيُطبَّق عليها.
 * ثم يُحذف من العنوان، وإلا بدأت كل إعادة تحميل نعوة جديدة فوق ما كتبه المستخدم.
 * مُغلَّف بـ<Suspense> في create/page.tsx لأن useSearchParams يتطلّب ذلك.
 */
export function TemplateFromQuery() {
  const searchParams = useSearchParams()
  const draftsReady = useEditorStore((s) => s.draftsReady)

  useEffect(() => {
    if (!draftsReady) return
    const templateId = searchParams.get("template")
    if (!templateId || !VISIBLE_TEMPLATES.some((t) => t.id === templateId)) return
    const { archiveKey, savedIds, reset, setTemplate } = useEditorStore.getState()
    if (savedIds.includes(archiveKey)) reset()
    setTemplate(templateId)
    const url = new URL(window.location.href)
    url.searchParams.delete("template")
    window.history.replaceState(window.history.state, "", url)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- مرة واحدة بعد انتهاء الاستعادة فقط
  }, [draftsReady])

  return null
}
