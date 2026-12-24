"use client"

import { useEffect } from "react"
import { isDifferentPerson } from "@/lib/drafts/samePerson"
import { deleteSavedObituary, getSavedObituary, listSavedObituaries, requestDurableStorage, saveObituary } from "@/lib/drafts/savedObituaries"
import { queueDraftSend } from "@/lib/sync/draftSync"
import { deceasedNameLine } from "@/lib/obituary/render"
import type { ObituaryData } from "@/lib/obituary/types"
import { createEmptyData, useEditorStore, withDefaultDates } from "@/store/editorStore"

// قصيرة عمداً: Chrome يلغي كتابة IndexedDB التي تبدأ أثناء تدمير الصفحة (إغلاق/إعادة تحميل)،
// فهذه المهلة هي النافذة الوحيدة التي قد يضيع فيها آخر تعديل.
const SAVE_DELAY_MS = 200

// القالب مستثنى: فتح /create?template=… يغيّره قبل أي كتابة، وذلك لا يجعل النعوة تستحق الحفظ.
const blankFingerprint = (data: ObituaryData) => JSON.stringify({ ...data, templateId: "" })

/** الاسم والصورة يحسمان معظم الحالات قبل تسلسل البيانات، فالفحص يعمل مع كل تغيّر في المتجر. */
export function isBlankObituary(data: ObituaryData): boolean {
  if (data.deceased.name || data.deceased.photoDataUrl) return false
  // يُقارَن بتاريخ النعوة نفسها لا بتاريخ اليوم: محرر بقي مفتوحاً بعد منتصف الليل لا يصير "غير فارغ".
  return blankFingerprint(data) === blankFingerprint(withDefaultDates(createEmptyData(), data.deceased.deathDateISO))
}

// النعوة الفارغة لا تُحفظ، فبعد المسح كانت إعادة الفتح تستعيد النعوة السابقة من جديد.
const START_BLANK_KEY = "naawah-start-blank"

function setStartBlank(startBlank: boolean) {
  try {
    if (startBlank) localStorage.setItem(START_BLANK_KEY, "1")
    else localStorage.removeItem(START_BLANK_KEY)
  } catch {
    // التخزين معطّل: تبقى استعادة آخر نعوة هي السلوك.
  }
}

function shouldStartBlank(): boolean {
  try {
    return localStorage.getItem(START_BLANK_KEY) === "1"
  } catch {
    return false
  }
}

const PRESS_EVENTS = ["pointerdown", "pointerup", "pointercancel"] as const

const isEditingName = () => Boolean(document.activeElement?.closest('[data-field="name"]'))

/**
 * يستعيد آخر نعوة عند فتح المحرر، ثم يحفظ كل تعديل تلقائياً في المتصفح.
 *
 * لكل فقيد نعوة محفوظة وحدها: إن استُبدل الاسم باسم شخص آخر فوق نعوة محفوظة، تبقى
 * السابقة كما كانت قبل تغيير الاسم، وتُحفظ الحالية بمعرّف جديد (وملف أرشيف جديد).
 */
export function useObituaryAutosave() {
  useEffect(() => {
    const { getState, setState, subscribe } = useEditorStore
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    /** آخر حالة للنعوة باسم مكتمل — هي ما يبقى محفوظاً إن صار الاسم لشخص آخر. */
    let settled: { id: string; data: ObituaryData } | undefined
    let lastSavedAt = 0

    const persist = (id: string, data: ObituaryData) => {
      if (!id) return
      // نعوة حُفظت سابقاً تبقى تُحفظ حتى لو أُفرغت حقولها، كي لا يعود النص الممسوح عند إعادة الفتح.
      const { savedIds } = getState()
      if (!savedIds.includes(id)) {
        if (isBlankObituary(data)) return
        setState({ savedIds: [...savedIds, id] })
      }
      if (id === getState().archiveKey) setStartBlank(false)
      lastSavedAt = Date.now()
      queueDraftSend(id, data)
      saveObituary({ id, data, lastUsedAt: lastSavedAt })
        .then(() => {
          setState({ draftSaveFailed: false })
          requestDurableStorage()
        })
        .catch((err) => {
          console.error(err)
          setState({ draftSaveFailed: true })
        })
    }

    const save = () => {
      clearTimeout(timer)
      timer = undefined
      persist(getState().archiveKey, getState().data)
    }
    const scheduleSave = () => {
      clearTimeout(timer)
      timer = setTimeout(save, SAVE_DELAY_MS)
    }
    const flush = () => {
      if (timer !== undefined) save()
    }

    const holdsAnotherPerson = (id: string, data: ObituaryData) =>
      settled?.id === id && isDifferentPerson(settled.data.deceased.name, data.deceased.name)

    let pressed = false
    let afterRelease: (() => void) | undefined
    const onPress = (event: PointerEvent) => {
      pressed = event.type === "pointerdown"
      if (!pressed && afterRelease) setTimeout(afterRelease)
    }
    /** الرسالة تزيح الصفحة، فإن ظهرت بين ضغط زر آخر وإفلاته ضاعت النقرة عليه. */
    const announceKept = (id: string, keptPrevious: { id: string; name: string }) => {
      const show = () => {
        afterRelease = undefined
        if (getState().archiveKey === id) setState({ keptPrevious })
      }
      if (pressed) afterRelease = show
      else setTimeout(show)
    }

    /** اكتملت كتابة الاسم (غادر المستخدم الحقل، أو عبّأه اللصق): يُفصل إن كان لشخص آخر. */
    const settleName = () => {
      const { archiveKey, data } = getState()
      if (!archiveKey || !data.deceased.name.trim()) return
      const previous = settled
      if (previous && holdsAnotherPerson(archiveKey, data)) {
        const id = crypto.randomUUID()
        settled = { id, data }
        // المعرّف يتغيّر فوراً: نقرة على «تحميل» الآن يجب ألا تستبدل أرشيف الفقيد السابق.
        setState({ archiveKey: id })
        announceKept(id, { id: previous.id, name: deceasedNameLine(previous.data.deceased) })
        persist(previous.id, previous.data)
        save()
      } else {
        settled = { id: archiveKey, data }
      }
    }
    const onFocusOut = (event: FocusEvent) => {
      if ((event.target as Element).closest('[data-field="name"]')) settleName()
    }

    // الجوال قد يقتل الصفحة بلا إنذار بعد إخفائها، فلا ننتظر انتهاء المهلة.
    const saveBeforeLeaving = () => {
      settleName()
      flush()
    }
    /** النعوة نفسها مفتوحة في تبويبين: العائد إلى الأقدم يرى آخر ما حُفظ بدل أن يمحوه بأول تعديل. */
    const refreshFromOtherTab = async () => {
      const { archiveKey, data, savedIds } = getState()
      if (timer !== undefined || !savedIds.includes(archiveKey)) return
      const stored = await getSavedObituary(archiveKey).catch(() => undefined)
      if (cancelled || !stored || stored.lastUsedAt <= lastSavedAt || getState().data !== data) return
      if (JSON.stringify(stored.data) === JSON.stringify(data)) return
      settled = { id: archiveKey, data: stored.data }
      setState({ data: stored.data, mountKey: crypto.randomUUID() })
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") saveBeforeLeaving()
      else void refreshFromOtherTab()
    }
    const onWindowFocus = () => void refreshFromOtherTab()

    const unsubscribe = subscribe((state, previous) => {
      if (state.archiveKey !== previous.archiveKey) {
        // البيانات نفسها بمعرّف آخر: فصل أو دمج، وصاحبه يتولّى الحفظ.
        if (state.data === previous.data) {
          settled = { id: state.archiveKey, data: state.data }
          return
        }
        // فُتحت نعوة أخرى أو بدأت جديدة قبل انتهاء مهلة الحفظ: لا يضيع آخر ما كُتب في السابقة.
        if (previous.archiveKey && timer !== undefined) {
          clearTimeout(timer)
          timer = undefined
          if (settled && holdsAnotherPerson(previous.archiveKey, previous.data)) {
            persist(settled.id, settled.data)
            persist(crypto.randomUUID(), previous.data)
          } else {
            persist(previous.archiveKey, previous.data)
          }
        }
        if (previous.archiveKey && isBlankObituary(state.data)) setStartBlank(true)
        settled = state.data.deceased.name.trim() ? { id: state.archiveKey, data: state.data } : undefined
        scheduleSave()
        return
      }
      if (state.data === previous.data) return
      scheduleSave()
      // نسخة من تبويب أو جهاز آخر: اسمها تصحيح وصل مكتملاً، لا نعوة شخص آخر كُتبت هنا.
      if (state.mountKey !== previous.mountKey) settled = state.data.deceased.name.trim() ? { id: state.archiveKey, data: state.data } : undefined
      else if (state.data.deceased.name === settled?.data.deceased.name) settled = { id: state.archiveKey, data: state.data }
      // اللصق والتراجع يغيّران الاسم بلا دخول حقله، فلا مغادرة تُنتظر. بعد انتهاء هذا التحديث لا داخله.
      else if (!isEditingName()) queueMicrotask(settleName)
    })
    document.addEventListener("focusout", onFocusOut)
    document.addEventListener("visibilitychange", onVisibilityChange)
    window.addEventListener("focus", onWindowFocus)
    for (const type of PRESS_EVENTS) document.addEventListener(type, onPress, true)
    window.addEventListener("pagehide", saveBeforeLeaving)

    listSavedObituaries()
      .catch((err) => {
        console.error(err)
        return []
      })
      .then((saved) => {
        if (cancelled) return
        setState({ savedIds: saved.map((item) => item.id) })
        const { archiveKey, data } = getState()
        // الحقول تعمل قبل انتهاء القراءة، وكانت الاستعادة تمحو ما كُتب فيها بلا حفظ (هاتف بطيء أو
        // نعوات كثيرة بصورها). ما كُتب يبقى نعوة مستقلة، بلا إعادة تركيب كي لا يضيع تركيز الحقل.
        if (!archiveKey && !isBlankObituary(data)) {
          setState({ archiveKey: crypto.randomUUID() })
          scheduleSave()
        } else if (!archiveKey) {
          const latest = shouldStartBlank() ? undefined : saved[0]
          if (latest) getState().openObituary(latest.id, latest.data)
          else getState().startNewObituary()
        }
        setState({ draftsReady: true })
      })

    return () => {
      cancelled = true
      unsubscribe()
      document.removeEventListener("focusout", onFocusOut)
      document.removeEventListener("visibilitychange", onVisibilityChange)
      window.removeEventListener("focus", onWindowFocus)
      for (const type of PRESS_EVENTS) document.removeEventListener(type, onPress, true)
      window.removeEventListener("pagehide", saveBeforeLeaving)
      saveBeforeLeaving()
      setState({ draftsReady: false })
    }
  }, [])
}

/** كان تغيير الاسم تصحيحاً لا نعوة جديدة: تحلّ الحالية محل السابقة وتُحذف النسخة الزائدة. */
export async function mergeIntoPrevious(): Promise<void> {
  const { archiveKey, data, keptPrevious, savedIds } = useEditorStore.getState()
  if (!keptPrevious) return
  useEditorStore.setState({ archiveKey: keptPrevious.id, keptPrevious: null, savedIds: savedIds.filter((id) => id !== archiveKey) })
  queueDraftSend(keptPrevious.id, data)
  await saveObituary({ id: keptPrevious.id, data, lastUsedAt: Date.now() })
  await deleteSavedObituary(archiveKey)
}
