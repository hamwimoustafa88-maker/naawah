export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  // يجب إلحاق العنصر بالمستند قبل click() — بعض المتصفحات تتجاهل تنزيل عنصر منفصل عن DOM.
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
