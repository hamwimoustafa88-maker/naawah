// تشفير نعوة رابط التعديل داخل المتصفح (AES-GCM). مفتاح الرابط هو السرّ الوحيد: منه يُشتق
// معرّف الصف على الخادم باتجاه واحد، فمن يرى قاعدة البيانات لا يقرأ النعوة ولا يصنع رابطها.

const IV_BYTES = 12
const EDIT_KEY_PATTERN = /^[\w-]{43}$/

function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0))
}

export const isEditKey = (value: string) => EDIT_KEY_PATTERN.test(value)

export const createEditKey = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)))

export async function digestOf(text: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))))
}

export const draftIdOf = (editKey: string) => digestOf(`naawah-edit:${editKey}`)

const importKey = (editKey: string, usage: "encrypt" | "decrypt") =>
  crypto.subtle.importKey("raw", fromBase64Url(editKey), "AES-GCM", false, [usage])

export async function encryptText(text: string, editKey: string): Promise<Uint8Array<ArrayBuffer>> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importKey(editKey, "encrypt"), new TextEncoder().encode(text))
  const result = new Uint8Array(IV_BYTES + encrypted.byteLength)
  result.set(iv)
  result.set(new Uint8Array(encrypted), IV_BYTES)
  return result
}

/** يرمي إن كان المفتاح لغير هذه النعوة أو تغيّر المحتوى. */
export async function decryptText(bytes: Uint8Array<ArrayBuffer>, editKey: string): Promise<string> {
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, IV_BYTES) },
    await importKey(editKey, "decrypt"),
    bytes.slice(IV_BYTES)
  )
  return new TextDecoder().decode(decrypted)
}
