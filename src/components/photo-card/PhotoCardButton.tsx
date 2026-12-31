"use client"

import { useState } from "react"
import { ImageUp } from "lucide-react"
import { Button } from "@/components/ui/Button"
import { PhotoCardStudio } from "@/components/photo-card/PhotoCardStudio"

/** يفتح بطاقة صورة الفقيد، تحت معاينة النعوة على الكمبيوتر والهاتف. */
export function PhotoCardButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
        title="تصميم بصورة كبيرة للفقيد ومعلومات بسيطة، يُرسل مع النعوة"
        className="h-9 w-full border border-accent/40 bg-accent/10 text-xs font-bold hover:bg-accent/15 max-lg:h-12 max-lg:text-sm"
      >
        <ImageUp size={17} className="text-accent" />
        بطاقة بصورة الفقيد للمشاركة
      </Button>
      {open && <PhotoCardStudio onClose={() => setOpen(false)} />}
    </>
  )
}
