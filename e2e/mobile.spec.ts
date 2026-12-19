import type { Page } from "@playwright/test"
import { expect, openEditor, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await openEditor(page)
})

test("لا تمرير أفقي وأزرار الترويسة كلها ظاهرة", async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  for (const name of ["تراجع", "إعادة", "نعواتي المحفوظة"]) {
    await expect(page.getByRole("button", { name }).first()).toBeInViewport()
  }
})

test("إضافة فئة تنقل مباشرة لشاشتها وتظهر في النعوة", async ({ page }) => {
  await page.getByRole("button", { name: "إضافة فئة" }).click()
  await page.locator("select:visible").selectOption({ label: "أحفاده" })
  await page.locator('input[placeholder="الاسم"]:visible').fill("زياد")
  await expect(page.locator("#obituary-canvas-mobile")).toContainText("حفيده:")
})

test("لصق الأسماء متاح داخل الشاشة المنفردة", async ({ page }) => {
  await page.getByRole("button", { name: "ولده" }).click()
  await page.getByRole("button", { name: "لصق عدة أسماء" }).click()
  await page.getByLabel("أسماء متعددة").fill("خالد، عمر")
  await page.getByRole("button", { name: "إضافة الأسماء" }).click()
  await expect(page.locator("#obituary-canvas-mobile")).toContainText("خالد وعمر")
})

test("قائمة التحميل تجمع الصيغ الثلاث تحت المعاينة", async ({ page }) => {
  await page.getByRole("button", { name: "إغلاق" }).first().click()
  await expect(page.getByRole("button", { name: "رابط ورمز QR" })).toBeVisible()
  await page.getByRole("button", { name: "تحميل", exact: true }).click()
  for (const name of ["صورة PNG", "PDF (A4)", "PDF للمطبعة"]) {
    await expect(page.getByRole("menuitem", { name })).toBeVisible()
  }
})

const KEYBOARD_HEIGHT = 380

/** Playwright لا يفتح لوحة مفاتيح، فتُحاكى بتصغير visualViewport كما يفعل المتصفح الحقيقي. */
async function openKeyboard(page: Page, offsetTop: number) {
  await page.evaluate(
    ([keyboard, top]) => {
      const vv = window.visualViewport!
      Object.defineProperty(vv, "height", { configurable: true, get: () => window.innerHeight - keyboard })
      Object.defineProperty(vv, "offsetTop", { configurable: true, get: () => top })
      vv.dispatchEvent(new Event("resize"))
    },
    [KEYBOARD_HEIGHT, offsetTop]
  )
  await page.waitForTimeout(300)
}

// offsetTop > 0: المتصفح زحلق المنطقة المرئية بنفسه قبل أن تتحرّك اللوحة.
for (const offsetTop of [0, 200]) {
  test(`حقل الكتابة يبقى ظاهراً فوق لوحة المفاتيح مع ستة أخوال (زحلقة ${offsetTop})`, async ({ page }) => {
    await page.getByRole("button", { name: "إضافة فئة" }).click()
    await page.locator("select:visible").selectOption({ label: "أخواله" })
    for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "إضافة اسم" }).click()
    const names = page.locator('input[placeholder="الاسم"]:visible')
    await expect(names).toHaveCount(6)

    await names.first().focus()
    await openKeyboard(page, offsetTop)
    const visible = { top: offsetTop, bottom: offsetTop + page.viewportSize()!.height - KEYBOARD_HEIGHT }

    for (const index of [0, 3, 5]) {
      await names.nth(index).focus()
      await page.waitForTimeout(100)
      const field = (await names.nth(index).boundingBox())!
      expect(field.y).toBeGreaterThan(visible.top)
      expect(field.y + field.height).toBeLessThan(visible.bottom)
    }
    const close = (await page.getByRole("button", { name: "إغلاق" }).first().boundingBox())!
    expect(close.y).toBeGreaterThanOrEqual(visible.top)
  })
}

test("قائمة الخطوط تعرض خط أندرويد لا خط iPhone، والاختيار يصل النعوة", async ({ page }) => {
  await page.getByRole("dialog").getByRole("button", { name: "إعدادات النصوص" }).click()
  await page.getByRole("button", { name: "افتراضي القالب" }).locator("visible=true").first().click()
  const option = (name: string) => page.locator("button:visible").filter({ hasText: "المرحوم محمود" }).filter({ hasText: name })
  await expect(option("Android")).toHaveCount(1)
  await expect(option("iPhone")).toHaveCount(0)
  await expect(option("Arial")).toContainText("أقرب بديل متاح")
  await option("Times New Roman").click()
  await expect
    .poll(() => page.locator("#obituary-canvas-mobile p").first().evaluate((p) => getComputedStyle(p).fontFamily))
    .toContain("Times New Roman")
})
