import { describe, expect, it } from "vitest"
import { detectPlatform, visibleFontOptions } from "./textFonts"

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1"
const ANDROID = "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36"
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36"
const ids = (userAgent: string, selected = "") => visibleFontOptions(detectPlatform(userAgent), selected).map((f) => f.id)

describe("خطوط النظام حسب الجهاز", () => {
  it("خط كل هاتف يظهر على هاتفه فقط", () => {
    expect(ids(IPHONE)).toContain("iphone")
    expect(ids(IPHONE)).not.toContain("android")
    expect(ids(ANDROID)).toContain("android")
    expect(ids(ANDROID)).not.toContain("iphone")
    expect(ids(WINDOWS).filter((id) => ["iphone", "android"].includes(id))).toEqual([])
  })

  it("Arial وTimes New Roman على كل الأجهزة", () => {
    for (const ua of [IPHONE, ANDROID, WINDOWS]) expect(ids(ua)).toEqual(expect.arrayContaining(["arial", "times"]))
  })

  it("الخط المُزال من القائمة يبقى ظاهراً لنعوة محفوظة اختارته", () => {
    expect(ids(WINDOWS)).not.toContain("aref-ruqaa")
    expect(ids(WINDOWS, "var(--font-aref-ruqaa)")).toContain("aref-ruqaa")
  })
})
