// مزامنة النعوة المفتوحة مع رابط تعديلها: كل حفظ محلي يُرسل بعد مهلة قصيرة، وكل عودة إلى
// الصفحة تجلب ما كُتب على جهاز آخر. لا يُستبدل تعديل لم يُرسل أبداً بلا سؤال المستخدم.

import { create } from "zustand"
import { getSavedObituary, saveObituary } from "@/lib/drafts/savedObituaries"
import { withCustomTextBases } from "@/lib/obituary/customTexts"
import { withAutoRelativesOrder } from "@/lib/obituary/defaults"
import type { ObituaryData } from "@/lib/obituary/types"
import { useEditorStore } from "@/store/editorStore"
import { createEditKey, decryptText, encryptText, isEditKey } from "./draftCrypto"
import { obituaryDigest, parsePayload, serializePayload, withSendablePhoto } from "./draftPayload"
import {
  deleteDraft, editLinkUrl, fetchDraft, findObituaryByEditKey, forgetEditLink, readEditLink, sendDraft, writeEditLink,
} from "./editLinks"

const SEND_DELAY_MS = 1500
const MAX_UNCONFIRMED = 10

interface RemoteVersion {
  data: ObituaryData
  version: number
  digest: string
}

interface DraftSyncState {
  /** النعوة المفتوحة لها رابط تعديل. */
  linked: boolean
  status: "sending" | "synced" | "failed"
  /** عُدّلت النعوة نفسها على جهازين معاً، وعلى المستخدم أن يختار. */
  conflict: (RemoteVersion & { id: string }) | null
  opening: boolean
  notice: string | null
}

export const useDraftSync = create<DraftSyncState>(() => ({ linked: false, status: "synced", conflict: null, opening: false, notice: null }))

const { setState } = useDraftSync
const editor = useEditorStore
const isCurrent = (id: string) => editor.getState().archiveKey === id

const setStatus = (id: string, status: DraftSyncState["status"]) => {
  if (isCurrent(id)) setState({ status })
}

// عملية واحدة في كل لحظة: إرسال وجلب متداخلان يقرآن رقم الإصدار نفسه فيتعارضان بلا سبب.
let queue: Promise<unknown> = Promise.resolve()
function inOrder<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task)
  queue = result.catch(() => {})
  return result
}

function linkEnded(id: string) {
  forgetEditLink(id)
  if (isCurrent(id)) {
    setState({ linked: false, conflict: null, notice: "توقّف رابط التعديل لهذه النعوة. النعوة باقية على هذا الجهاز، ويمكنك إنشاء رابط جديد." })
  }
}

function applyRemote(id: string, remote: RemoteVersion) {
  const record = readEditLink(id)
  if (!record) return
  writeEditLink(id, { key: record.key, version: remote.version, digest: remote.digest })
  // mountKey جديد: الحقول تشتق حالتها عند التركيب. والمعرّف نفسه، فيبقى زر التراجع يعيد ما كان هنا.
  editor.setState({ data: withCustomTextBases(withAutoRelativesOrder(remote.data)), mountKey: crypto.randomUUID() })
  setState({ conflict: null, status: "synced" })
}

async function send(id: string, data: ObituaryData): Promise<void> {
  const record = readEditLink(id)
  if (!record || useDraftSync.getState().conflict?.id === id) return
  const local = await obituaryDigest(data)
  if (local === record.digest) {
    setStatus(id, "synced")
    return
  }
  setStatus(id, "sending")
  const sendable = await withSendablePhoto(data)
  const bytes = await encryptText(serializePayload({ archiveKey: id, data: sendable }), record.key)
  const attempt = { local, remote: await obituaryDigest(sendable) }
  writeEditLink(id, { ...record, unconfirmed: [...(record.unconfirmed ?? []), attempt].slice(-MAX_UNCONFIRMED) })
  const result = await sendDraft(record.key, bytes, record.version)
  if (result.status === "gone") linkEnded(id)
  else if (result.status === "conflict") await receive(id, data)
  else {
    writeEditLink(id, { key: record.key, version: result.version, digest: local })
    setStatus(id, "synced")
  }
}

/** يجلب ما كُتب على جهاز آخر. data هي النسخة المحلية المعروفة لنعوة ليست المفتوحة الآن. */
async function receive(id: string, data?: ObituaryData): Promise<void> {
  const record = readEditLink(id)
  if (!record || useDraftSync.getState().conflict?.id === id) return
  const fetched = await fetchDraft(record.key, record.version)
  if (fetched.status === "gone") {
    linkEnded(id)
    return
  }
  const localData = isCurrent(id) ? editor.getState().data : data
  if (!localData) return
  if (fetched.status === "unchanged") {
    // تعديل كُتب بلا اتصال ينتظر الإرسال.
    await send(id, localData)
    return
  }

  const { data: remoteData } = parsePayload(await decryptText(fetched.bytes, record.key))
  const remote: RemoteVersion = { data: remoteData, version: fetched.version, digest: await obituaryDigest(remoteData) }
  const local = await obituaryDigest(localData)
  const ours = record.unconfirmed?.find((attempt) => attempt.remote === remote.digest)
  if (ours) {
    // إرسال من هذا الجهاز وصل وانقطع ردّه.
    writeEditLink(id, { key: record.key, version: remote.version, digest: ours.local })
    await send(id, localData)
  } else if (remote.digest === local) {
    writeEditLink(id, { key: record.key, version: remote.version, digest: local })
    setStatus(id, "synced")
  } else if (isCurrent(id)) {
    const editedMeanwhile = editor.getState().data !== localData
    if (local === record.digest && !editedMeanwhile) applyRemote(id, remote)
    else setState({ conflict: { id, ...remote } })
  }
}

function reportFailure(id: string) {
  return (error: unknown) => {
    console.error(error)
    setStatus(id, "failed")
  }
}

const waiting = new Map<string, { data: ObituaryData; timer: ReturnType<typeof setTimeout> }>()

function sendWaiting(id: string) {
  const item = waiting.get(id)
  if (!item) return
  clearTimeout(item.timer)
  waiting.delete(id)
  void inOrder(() => send(id, item.data)).catch(reportFailure(id))
}

/** يُستدعى مع كل حفظ محلي. نعوة بلا رابط تعديل لا يُرسل منها شيء. */
export function queueDraftSend(id: string, data: ObituaryData) {
  if (!readEditLink(id)) return
  clearTimeout(waiting.get(id)?.timer)
  waiting.set(id, { data, timer: setTimeout(() => sendWaiting(id), SEND_DELAY_MS) })
  setStatus(id, "sending")
}

/** قبل إخفاء الصفحة: لا ننتظر المهلة، فقد يغادر المستخدم الجهاز الآن. */
export function flushDraftSends() {
  for (const id of [...waiting.keys()]) sendWaiting(id)
}

/** يجلب آخر تعديل للنعوة المفتوحة إن كان لها رابط، ويعيد إرسال ما فشل. */
export function refreshDraft() {
  const id = editor.getState().archiveKey
  const linked = Boolean(id && readEditLink(id))
  if (useDraftSync.getState().linked !== linked) setState({ linked })
  if (!linked) return
  sendWaiting(id)
  void inOrder(() => receive(id)).catch(reportFailure(id))
}

/** فُتحت نعوة أخرى في المحرر. */
export function onObituaryOpened() {
  setState({ conflict: null, notice: null, status: "synced" })
  refreshDraft()
}

/** رابط تعديل النعوة المفتوحة، يُنشأ إن لم يوجد. */
export async function getEditLink(): Promise<string> {
  const { archiveKey: id, data } = editor.getState()
  const existing = readEditLink(id)
  if (existing) return editLinkUrl(existing.key)
  return inOrder(async () => {
    const created = readEditLink(id)
    if (created) return editLinkUrl(created.key)
    const key = createEditKey()
    const sendable = await withSendablePhoto(data)
    const result = await sendDraft(key, await encryptText(serializePayload({ archiveKey: id, data: sendable }), key), 0)
    if (result.status !== "saved") throw new Error("تعذّر إنشاء رابط التعديل")
    writeEditLink(id, { key, version: result.version, digest: await obituaryDigest(data) })
    if (isCurrent(id)) {
      setState({ linked: true, status: "synced", notice: null })
      // ما كُتب أثناء الإنشاء.
      queueDraftSend(id, editor.getState().data)
    }
    return editLinkUrl(key)
  })
}

export async function stopEditLink(): Promise<void> {
  const id = editor.getState().archiveKey
  await inOrder(async () => {
    const record = readEditLink(id)
    if (record) await deleteDraft(record.key)
    forgetEditLink(id)
  })
  if (isCurrent(id)) setState({ linked: false, conflict: null })
}

export function resolveConflict(keep: "remote" | "local") {
  const { conflict } = useDraftSync.getState()
  if (!conflict || !isCurrent(conflict.id)) return
  if (keep === "remote") {
    applyRemote(conflict.id, conflict)
    return
  }
  const record = readEditLink(conflict.id)
  // بصمة فارغة: النسخة المحلية تُعدّ كلها تعديلاً فوق إصدار الجهاز الآخر، فتُرسل.
  if (record) writeEditLink(conflict.id, { key: record.key, version: conflict.version, digest: "" })
  setState({ conflict: null })
  queueDraftSend(conflict.id, editor.getState().data)
}

/** يفتح نعوة من رابط تعديل. نعوات هذا الجهاز لا تُستبدل. */
export async function openFromEditKey(key: string): Promise<void> {
  setState({ opening: true, notice: null })
  try {
    if (!isEditKey(key)) {
      setState({ notice: "رابط التعديل ناقص. انسخه كاملاً وافتحه من جديد." })
      return
    }
    const knownId = findObituaryByEditKey(key)
    const known = knownId ? await getSavedObituary(knownId).catch(() => undefined) : undefined
    if (knownId && known) {
      if (isCurrent(knownId)) refreshDraft()
      else editor.getState().openObituary(knownId, known.data)
      return
    }
    if (knownId) forgetEditLink(knownId)

    const fetched = await inOrder(() => fetchDraft(key, 0))
    if (fetched.status !== "changed") {
      setState({ notice: "هذا الرابط لم يعد يعمل: أوقفه صاحبه أو انتهت مدته." })
      return
    }
    const { archiveKey, data } = parsePayload(await decryptText(fetched.bytes, key))
    const digest = await obituaryDigest(data)
    const local = isCurrent(archiveKey) ? { data: editor.getState().data } : await getSavedObituary(archiveKey).catch(() => undefined)
    // النعوة نفسها هنا بمحتوى مختلف (من نسخة احتياطية مثلاً) تبقى كما هي، وتُفتح هذه بجانبها.
    const id = local && (await obituaryDigest(local.data)) !== digest ? crypto.randomUUID() : archiveKey
    writeEditLink(id, { key, version: fetched.version, digest })
    if (isCurrent(id)) {
      refreshDraft()
      return
    }
    // تُحفظ قبل فتحها: إغلاق الصفحة فوراً لا يُضيعها.
    await saveObituary({ id, data, lastUsedAt: Date.now() }).catch(() => {})
    editor.setState((s) => ({ savedIds: s.savedIds.includes(id) ? s.savedIds : [...s.savedIds, id] }))
    editor.getState().openObituary(id, data)
  } catch (error) {
    console.error(error)
    setState({ notice: "تعذّر فتح النعوة من الرابط. تأكّد من الاتصال، ثم افتح الرابط من جديد." })
  } finally {
    setState({ opening: false })
  }
}
