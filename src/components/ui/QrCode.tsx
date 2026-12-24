"use client"

import { useEffect, useState } from "react"

const QR_QUIET_ZONE = 4

export function QrCode({ value, label }: { value: string; label: string }) {
  const [matrix, setMatrix] = useState<{ size: number; path: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    // المكتبة لا تلزم إلا من ينشئ رابطاً، فلا تدخل حزمة المحرر الأساسية.
    void import("qrcode-generator").then(({ default: qrcode }) => {
      if (cancelled) return
      const qr = qrcode(0, "M")
      qr.addData(value)
      qr.make()
      const count = qr.getModuleCount()
      let path = ""
      for (let row = 0; row < count; row++) {
        for (let col = 0; col < count; col++) {
          if (qr.isDark(row, col)) path += `M${col + QR_QUIET_ZONE} ${row + QR_QUIET_ZONE}h1v1h-1z`
        }
      }
      setMatrix({ size: count + QR_QUIET_ZONE * 2, path })
    })
    return () => {
      cancelled = true
    }
  }, [value])

  if (!matrix) return <div className="h-44 w-44" />
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${matrix.size} ${matrix.size}`} className="h-44 w-44 bg-white">
      <path d={matrix.path} fill="#000" />
    </svg>
  )
}
