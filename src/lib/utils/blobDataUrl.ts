// بديل FileReader: وضع Lockdown في iPhone يلغيه كلياً.

const CHUNK_BYTES = 0x8000

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ""
  // على دفعات: تمرير ملف كامل دفعة واحدة يتجاوز حدّ عدد المعاملات في المتصفح.
  for (let i = 0; i < bytes.length; i += CHUNK_BYTES) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK_BYTES))
  return `data:${blob.type || "application/octet-stream"};base64,${btoa(binary)}`
}

/** ما تستعمله html-to-image من FileReader فقط. */
class MinimalFileReader {
  result: string | null = null
  error: unknown = null
  onloadend: (() => void) | null = null
  onerror: ((error: unknown) => void) | null = null

  readAsDataURL(blob: Blob) {
    blobToDataUrl(blob).then(
      (dataUrl) => {
        this.result = dataUrl
        this.onloadend?.()
      },
      (error) => {
        this.error = error
        this.onerror?.(error)
      }
    )
  }
}

/** html-to-image تقرأ الخطوط والصور عبر FileReader، فبلا هذا يفشل كل تصدير في وضع Lockdown. */
export function ensureFileReader() {
  if (typeof FileReader === "undefined") Object.assign(globalThis, { FileReader: MinimalFileReader })
}
