// تخزين النعوات داخل متصفح المستخدم عبر IndexedDB — لا localStorage، لأن صورة الفقيد
// (data URL) تتجاوز بسهولة حدّه (~٥ ميجابايت). لا شيء هنا يصل لأي خادم.

import type { ObituaryData } from "@/lib/obituary/types"

export interface SavedObituary {
  /** نفس archiveKey في editorStore — هوية واحدة للنعوة محلياً وفي الأرشيف. */
  id: string
  data: ObituaryData
  /** آخر تعديل أو فتح — أحدث قيمة هي النعوة التي تُستعاد عند إعادة فتح المحرر. */
  lastUsedAt: number
}

const DB_NAME = "naawah-obituaries"
const STORE_NAME = "obituaries"

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: "id" })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function runInStore<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, mode)
      const request = action(transaction.objectStore(STORE_NAME))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

/**
 * وضع Lockdown في iPhone يلغي IndexedDB، فكانت النعوة تضيع مع إغلاق الصفحة. localStorage أصغر
 * بكثير لكنه يسع النصوص دائماً، وصورة معقولة الحجم.
 */
const usesLocalStorage = () => typeof indexedDB === "undefined"
const LOCAL_PREFIX = "naawah-obituary:"

const readLocal = (key: string) => JSON.parse(localStorage.getItem(key) ?? "null") as SavedObituary | null

function saveLocal(obituary: SavedObituary) {
  const key = LOCAL_PREFIX + obituary.id
  try {
    localStorage.setItem(key, JSON.stringify(obituary))
  } catch (err) {
    // الصورة أكبر من المساحة: يُحفظ النص بلا صورة، ويبقى الخطأ ظاهراً للمستخدم.
    const { photoDataUrl, ...deceased } = obituary.data.deceased
    if (photoDataUrl) localStorage.setItem(key, JSON.stringify({ ...obituary, data: { ...obituary.data, deceased } }))
    throw err
  }
}

/** كل النعوات المحفوظة، الأحدث استعمالاً أولاً. */
export async function listSavedObituaries(): Promise<SavedObituary[]> {
  const all = usesLocalStorage()
    ? Object.keys(localStorage).filter((key) => key.startsWith(LOCAL_PREFIX)).map(readLocal).filter((item) => item !== null)
    : await runInStore<SavedObituary[]>("readonly", (store) => store.getAll())
  return all.sort((a, b) => b.lastUsedAt - a.lastUsedAt)
}

export async function getSavedObituary(id: string): Promise<SavedObituary | undefined> {
  if (usesLocalStorage()) return readLocal(LOCAL_PREFIX + id) ?? undefined
  return runInStore<SavedObituary | undefined>("readonly", (store) => store.get(id))
}

export async function saveObituary(obituary: SavedObituary): Promise<void> {
  if (usesLocalStorage()) saveLocal(obituary)
  else await runInStore("readwrite", (store) => store.put(obituary))
}

export async function deleteSavedObituary(id: string): Promise<void> {
  if (usesLocalStorage()) localStorage.removeItem(LOCAL_PREFIX + id)
  else await runInStore("readwrite", (store) => store.delete(id))
}

let durableStorageRequested = false

/** يطلب من المتصفح عدم حذف البيانات تلقائياً عند ضيق المساحة — مرة واحدة لكل جلسة. */
export function requestDurableStorage(): void {
  if (durableStorageRequested) return
  durableStorageRequested = true
  void navigator.storage?.persist?.().catch(() => {})
}
