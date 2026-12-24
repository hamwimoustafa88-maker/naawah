// روابط التعديل المعروفة على هذا الجهاز، وطلبات الخادم الخاصة بها.
// في localStorage لا IndexedDB: صغيرة، ومتاحة في وضع Lockdown أيضاً.

import { draftIdOf } from "./draftCrypto"
import { VERSION_HEADER } from "./limits"

export interface EditLinkRecord {
  /** مفتاح الرابط: من يملكه يقرأ النعوة ويعدّلها. */
  key: string
  /** آخر إصدار على الخادم وصل هذا الجهاز أو خرج منه. */
  version: number
  /** بصمة النعوة المحلية عند ذلك الإصدار: اختلافها يعني تعديلاً لم يُرسل بعد. */
  digest: string
  /** إرسالات لم تُؤكَّد: قد يصل أحدها الخادم وينقطع ردّه، فلا يُحسب بعدها تعديلاً من جهاز آخر. */
  unconfirmed?: { local: string; remote: string }[]
}

const STORAGE_KEY = "naawah-edit-links"
/** المفتاح الذي نزعه EDIT_KEY_SCRIPT من العنوان، ينتظر المحرر. */
const PENDING_KEY = "__naawahEditKey"
export const EDIT_KEY_EVENT = "naawah-edit-key"
const HASH_PREFIX = "#edit="

/**
 * ينزع مفتاح التعديل من عنوان الصفحة قبل تشغيل أي سكربت آخر: Google Analytics ترسل عنوان
 * الصفحة كاملاً، فبقاؤه فيه يسلّمها حق تعديل النعوة. يُدرج beforeInteractive في التخطيط الجذري.
 */
export const EDIT_KEY_SCRIPT = `
(function () {
  function take() {
    if (location.pathname !== "/create" || location.hash.indexOf("${HASH_PREFIX}") !== 0) return;
    window.${PENDING_KEY} = location.hash.slice(${HASH_PREFIX.length});
    history.replaceState(history.state, "", location.pathname + location.search);
    window.dispatchEvent(new Event("${EDIT_KEY_EVENT}"));
  }
  take();
  window.addEventListener("popstate", take);
  window.addEventListener("hashchange", take);
})();
`

export function takePendingEditKey(): string | undefined {
  const holder = window as unknown as Record<string, string | undefined>
  const key = holder[PENDING_KEY]
  delete holder[PENDING_KEY]
  return key
}

export const editLinkUrl = (key: string) => `${window.location.origin}/create${HASH_PREFIX}${key}`

function readAll(): Record<string, EditLinkRecord> {
  try {
    return (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") ?? {}) as Record<string, EditLinkRecord>
  } catch {
    return {}
  }
}

export const readEditLink = (obituaryId: string): EditLinkRecord | undefined => readAll()[obituaryId]

export const findObituaryByEditKey = (key: string) => Object.entries(readAll()).find(([, record]) => record.key === key)?.[0]

export function writeEditLink(obituaryId: string, record: EditLinkRecord) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readAll(), [obituaryId]: record }))
}

export function forgetEditLink(obituaryId: string) {
  const all = readAll()
  if (!all[obituaryId]) return
  delete all[obituaryId]
  localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
}

const REQUEST_TIMEOUT_MS = 45_000

const draftRequest = async (key: string, query: string, init: RequestInit) =>
  fetch(`/api/drafts/${await draftIdOf(key)}${query}`, { cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS), ...init })

const versionOf = (response: Response) => Number(response.headers.get(VERSION_HEADER))

export type FetchedDraft = { status: "unchanged" } | { status: "gone" } | { status: "changed"; version: number; bytes: Uint8Array<ArrayBuffer> }

export async function fetchDraft(key: string, afterVersion: number): Promise<FetchedDraft> {
  const response = await draftRequest(key, `?after=${afterVersion}`, {})
  if (response.status === 204) return { status: "unchanged" }
  if (response.status === 404) return { status: "gone" }
  if (!response.ok) throw new Error(`تعذّر جلب النعوة: ${response.status}`)
  return { status: "changed", version: versionOf(response), bytes: new Uint8Array(await response.arrayBuffer()) }
}

export type SentDraft = { status: "saved"; version: number } | { status: "conflict" } | { status: "gone" }

export async function sendDraft(key: string, bytes: Uint8Array<ArrayBuffer>, baseVersion: number): Promise<SentDraft> {
  const response = await draftRequest(key, "", {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream", [VERSION_HEADER]: String(baseVersion) },
    body: bytes,
  })
  if (response.status === 409) return { status: "conflict" }
  if (response.status === 404) return { status: "gone" }
  if (!response.ok) throw new Error(`تعذّر إرسال النعوة: ${response.status}`)
  return { status: "saved", version: versionOf(response) }
}

export async function deleteDraft(key: string): Promise<void> {
  const response = await draftRequest(key, "", { method: "DELETE" })
  if (!response.ok) throw new Error(`تعذّر إيقاف الرابط: ${response.status}`)
}
