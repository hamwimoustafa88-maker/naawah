import { readFile } from "node:fs/promises"
import { DENSE_OBITUARY, PUBLIC_ID, canvas, expect, fillCompleteObituary, openEditor, openSavedObituary, test } from "./fixtures"

const CONTINUE = "المتابعة رغم ذلك"
const pngButton = "تحميل صورة PNG"
const pdfButton = "تحميل PDF (A4)"

test.beforeEach(async ({ page }) => {
  await openEditor(page)
})

test("نعوة ناقصة تُظهر تنبيهاً يمكن الرجوع منه", async ({ page }) => {
  await page.getByRole("button", { name: pngButton }).first().click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toContainText("لم يُكتب اسم الفقيد")
  await expect(dialog).toContainText("مكان صلاة الجنازة")
  await dialog.getByRole("button", { name: "العودة للتعديل" }).click()
  await expect(dialog).toHaveCount(0)
})

test("نعوة بلا اسم تُصدَّر عند الإصرار ولا تُحتسب ولا تُؤرشف", async ({ page, calls }) => {
  await page.getByRole("button", { name: pdfButton }).first().click()
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: CONTINUE }).click()
  expect((await download).suggestedFilename()).toBe("النعوة الإلكترونية.pdf")
  await page.waitForTimeout(500)
  expect(calls).toEqual({ archive: 0, stats: 0 })
})

test("PNG وPDF بأسماء صحيحة وأرشفة عند اكتمال النعوة", async ({ page, calls }) => {
  await fillCompleteObituary(page)
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await page.locator("input[type=date]:visible").first().fill("2026-03-05")

  const png = page.waitForEvent("download")
  await page.getByRole("button", { name: pngButton }).first().click()
  expect((await png).suggestedFilename()).toBe("النعوة الإلكترونية - محمود اختبار شهاب.png")

  await expect.poll(() => calls.archive, { timeout: 20_000 }).toBe(1)
  expect(calls.stats).toBe(1)

  const pdf = page.waitForEvent("download")
  await page.getByRole("button", { name: pdfButton }).first().click()
  expect((await pdf).suggestedFilename()).toBe("النعوة الإلكترونية - محمود اختبار شهاب.pdf")
})

test("PDF المطبعة أكبر من A4 بهوامش النزف والقص", async ({ page }) => {
  await fillCompleteObituary(page)
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await page.locator("input[type=date]:visible").first().fill("2026-03-05")

  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "تحميل", exact: true }).click()
  await page.getByRole("menuitem", { name: "PDF للمطبعة" }).click()
  const file = await download
  expect(file.suggestedFilename()).toContain("للمطبعة")

  const bytes = await readFile(await file.path())
  // ٢٣٠×٣١٧مم = ٦٥٢×٨٩٩ نقطة تقريباً.
  expect(bytes.toString("latin1")).toMatch(/MediaBox \[0 0 65[12]\.\d+ 89[89]\.\d+\]/)
})

test("رابط النعوة يعرض الرابط وQR وواتساب", async ({ page, calls }) => {
  await fillCompleteObituary(page)
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await page.locator("input[type=date]:visible").first().fill("2026-03-05")

  await page.getByRole("button", { name: "رابط ورمز QR" }).click()
  const dialog = page.getByRole("dialog", { name: "رابط النعوة" })
  await expect(dialog.getByLabel("الرابط")).toHaveValue(new RegExp(`/n/${PUBLIC_ID}$`))
  await expect(dialog.getByRole("img", { name: "رمز QR لرابط النعوة" }).locator("path")).toHaveAttribute("d", /^M/)
  await expect(dialog.getByRole("link", { name: "إرسال عبر واتساب" })).toHaveAttribute("href", /^https:\/\/wa\.me\//)
  expect(calls.archive).toBe(1)
})

test("رابط النعوة بلا اسم يطلب الاسم ولا يرسل شيئاً", async ({ page, calls }) => {
  await page.getByRole("button", { name: "رابط ورمز QR" }).click()
  await expect(page.getByText("أدخل اسم الفقيد أولاً").first()).toBeVisible()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  expect(calls.archive).toBe(0)
})

// html-to-image تُنقص حجم الخط ما لم يُتجاوز ذلك في actions.ts، فيختلف التفاف الأسطر عن المعاينة.
test("الملف المصدَّر يحمل حجم خط المعاينة نفسه", async ({ page }) => {
  await fillCompleteObituary(page)
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await page.locator("input[type=date]:visible").first().fill("2026-03-05")
  await page.evaluate(() => {
    const w = window as unknown as { captured: string[] }
    w.captured = []
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      ...src,
      set(value: string) {
        if (value.startsWith("data:image/svg+xml")) w.captured.push(decodeURIComponent(value.slice(value.indexOf(",") + 1)))
        src.set!.call(this, value)
      },
    })
  })
  const sizes = await canvas(page).evaluate((c) => [
    ...new Set([...c.querySelectorAll("p, span")].map((el) => getComputedStyle(el).fontSize)),
  ])
  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: pngButton }).first().click()
  await download
  const svgs = await page.evaluate(() => (window as unknown as { captured: string[] }).captured)
  expect(sizes.length).toBeGreaterThan(1)
  // المتصفح يكتب الحجم بالصيغة المختصرة: font: 400 25.2px / 37.8px …
  for (const size of sizes) expect(svgs.some((svg) => svg.includes(` ${size} / `)), size).toBe(true)
})

// بعض الهواتف تقيس الحروف داخل صورة SVG أعرض قليلاً من الشاشة، فكانت أسماء الأقارب تلتفّ وتتداخل
// في الملف وحده. متصفح الاختبار لا يفعل ذلك، فتُوسَّع المسافات في الملف الملتقط لمحاكاته.
test("أسطر الأقارب في الملف المصدَّر هي أسطر المعاينة نفسها، بكل الخطوط", async ({ page }) => {
  test.setTimeout(240_000)
  const photoDataUrl = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
  const fonts = ["tajawal", "scheherazade", "cairo", "amiri", "almarai", "noto-naskh", "ibm-plex-arabic", "markazi"]
  for (const font of fonts) {
    await openSavedObituary(page, {
      ...DENSE_OBITUARY,
      bodyFontFamily: `var(--font-${font})`,
      deceased: { ...DENSE_OBITUARY.deceased, photoDataUrl, photoSideBySide: true },
    })
    await page.waitForTimeout(500)
    await page.evaluate(() => {
      const w = window as unknown as { captured: string }
      const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!
      Object.defineProperty(HTMLImageElement.prototype, "src", {
        ...src,
        set(value: string) {
          if (value.startsWith("data:image/svg+xml") && value.includes("foreignObject")) w.captured ??= value
          src.set!.call(this, value)
        },
      })
    })
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: pngButton }).first().click()
    await page.getByRole("button", { name: "المتابعة رغم ذلك" }).click({ timeout: 1500 }).catch(() => {})
    await download
    const moved = await canvas(page).evaluate((live) => {
      const { captured } = window as unknown as { captured: string }
      const svg = new DOMParser().parseFromString(decodeURIComponent(captured.slice(captured.indexOf(",") + 1)), "image/svg+xml")
      const host = document.createElement("div")
      host.style.cssText = "position:absolute;top:0;left:0"
      const copy = document.importNode(svg.querySelector("foreignObject")!.firstElementChild!, true) as HTMLElement
      host.append(copy)
      document.body.append(host)
      for (const el of copy.querySelectorAll<HTMLElement>("p, p *, h1")) {
        el.style.wordSpacing = `${(parseFloat(el.style.wordSpacing) || 0) + 0.6}px`
      }
      const scale = live.getBoundingClientRect().width / (live as HTMLElement).offsetWidth
      // آخر سطر من كل فئة، مقيساً من أعلى الصفحة: ينزل إن انكسر النص أو انتقلت الفئة.
      const bottoms = (root: Element, ratio: number) =>
        [...root.querySelectorAll('[data-edit^="relative:"], p')].map((group) => {
          const range = document.createRange()
          range.selectNodeContents(group)
          return (Math.max(...[...range.getClientRects()].map((r) => r.bottom)) - root.getBoundingClientRect().top) / ratio
        })
      const [before, after] = [bottoms(live, scale), bottoms(copy, 1)]
      host.remove()
      return before.filter((value, i) => Math.abs(value - after[i]) > 3).length
    })
    expect.soft(moved, font).toBe(0)
  }
})

// وضع Lockdown في iPhone يمنع خطوط الموقع في الصفحة ويسمح بها داخل الملف، فخرجت الأسماء عن الصفحة.
for (const blocked of [true, false]) {
  test(`خطوط الموقع ${blocked ? "الممنوعة لا تُضمَّن" : "المعروضة تُضمَّن"} في الملف`, async ({ page }) => {
    if (blocked) await page.route("**/*", (route) => (/\.woff2?($|\?)/.test(route.request().url()) && route.request().resourceType() !== "fetch" ? route.abort() : route.fallback()))
    await openSavedObituary(page, DENSE_OBITUARY)
    await page.evaluate(() => {
      const w = window as unknown as { captured: string[] }
      w.captured = []
      const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src")!
      Object.defineProperty(HTMLImageElement.prototype, "src", {
        ...src,
        set(value: string) {
          if (value.startsWith("data:image/svg+xml") && value.includes("foreignObject")) w.captured.push(decodeURIComponent(value))
          src.set!.call(this, value)
        },
      })
    })
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: pngButton }).first().click()
    await page.getByRole("button", { name: CONTINUE }).click({ timeout: 1500 }).catch(() => {})
    await download
    const embedded = await page.evaluate(() => (window as unknown as { captured: string[] }).captured.map((svg) => /@font-face[^}]*base64/.test(svg)))
    expect(embedded.length).toBeGreaterThan(0)
    expect(embedded.every((value) => value === !blocked)).toBe(true)
  })
}
