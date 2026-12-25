import { expect, openEditor, test } from "./fixtures"

const prompt = "أيقونة الموقع على الهاتف"
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1"

test("أندرويد: زر التثبيت يفتح نافذة المتصفح، والإخفاء يبقى بعد إعادة الفتح", async ({ page }) => {
  await page.goto("/")
  await page.waitForLoadState("networkidle")
  const region = page.getByRole("region", { name: prompt })
  await expect(region).toHaveCount(0)
  const fire = () => page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true })
    Object.assign(event, { prompt: async () => { (window as unknown as { prompted: boolean }).prompted = true } })
    window.dispatchEvent(event)
  })
  await fire()
  await region.getByRole("button", { name: "تثبيت" }).click()
  expect(await page.evaluate(() => (window as unknown as { prompted?: boolean }).prompted)).toBe(true)
  await expect(region).toHaveCount(0)
  await page.reload()
  await page.waitForLoadState("networkidle")
  await fire()
  await expect(region).toHaveCount(0)
})

test.describe("iPhone", () => {
  test.use({ userAgent: IPHONE })

  test("الخطوات تظهر في الصفحة الرئيسية وفي المحرر، لا في صفحة النعوة العامة", async ({ page }) => {
    await page.goto("/n/not-a-real-id")
    await page.waitForLoadState("networkidle")
    await expect(page.getByRole("region", { name: prompt })).toHaveCount(0)
    for (const open of [() => page.goto("/"), () => openEditor(page)]) {
      await open()
      const region = page.getByRole("region", { name: prompt })
      await expect(region).toHaveCount(1)
      await region.getByRole("button", { name: "كيف؟" }).click()
      const steps = page.getByRole("dialog", { name: "أيقونة الموقع على شاشة iPhone" })
      await expect(steps).toContainText("إضافة إلى الشاشة الرئيسية")
      await steps.getByRole("button", { name: "إغلاق" }).click()
      await expect(steps).toHaveCount(0)
    }
  })

  test.describe("زائر جديد", () => {
    test.use({ newVisitor: true })
    test("الدعوة تنتظر قرار التحليلات", async ({ page }) => {
      await page.goto("/")
      const region = page.getByRole("region", { name: prompt })
      await expect(page.getByRole("button", { name: "رفض" })).toBeVisible()
      await expect(region).toHaveCount(0)
      await page.getByRole("button", { name: "رفض" }).click()
      await expect(region).toBeVisible()
    })
  })
})
