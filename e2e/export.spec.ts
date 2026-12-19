import { readFile } from "node:fs/promises"
import { PUBLIC_ID, canvas, expect, fillCompleteObituary, openEditor, test } from "./fixtures"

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
