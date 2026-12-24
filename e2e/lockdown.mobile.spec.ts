import type { Page } from "@playwright/test"
import { expect, test } from "./fixtures"

// وضع Lockdown في iPhone يلغي هذه الواجهات كلها؛ كان التصدير والحفظ يفشلان فيه.
async function simulateLockdown(page: Page) {
  await page.addInitScript(() => {
    for (const name of ["FileReader", "caches", "indexedDB"]) {
      delete (window as unknown as Record<string, unknown>)[name]
      delete (Window.prototype as unknown as Record<string, unknown>)[name]
    }
    for (const name of ["share", "canShare"]) delete (Navigator.prototype as unknown as Record<string, unknown>)[name]
  })
}

const nameField = (page: Page) => page.locator('input[placeholder="محمود محمد شهاب"]:visible')

test.beforeEach(async ({ page }) => {
  await simulateLockdown(page)
  await page.goto("/create")
  await page.waitForLoadState("networkidle")
  await page.waitForTimeout(400)
  expect(await page.evaluate(() => [typeof FileReader, typeof indexedDB, typeof caches, typeof navigator.canShare])).toEqual(Array(4).fill("undefined"))
  await nameField(page).fill("سامي اختبار نوري")
  await page.waitForTimeout(500)
})

test("وضع Lockdown: النعوة تبقى بعد إعادة الفتح", async ({ page }) => {
  await page.reload()
  await expect(page.locator("#obituary-canvas-mobile")).toContainText("سامي اختبار نوري")
  await expect(page.getByText("تعذّر الحفظ")).toHaveCount(0)
})

for (const button of ["مشاركة", "صورة PNG"]) {
  test(`وضع Lockdown: «${button}» تعرض صورة كاملة تُحفظ بالضغط المطوّل`, async ({ page, calls }) => {
    await page.keyboard.press("Escape")
    if (button === "صورة PNG") {
      await page.getByRole("button", { name: "تحميل", exact: true }).click()
      await page.getByRole("menuitem", { name: button }).click()
    } else {
      await page.getByRole("button", { name: button, exact: true }).click()
    }
    await page.getByRole("button", { name: "المتابعة رغم ذلك" }).click({ timeout: 3000 }).catch(() => {})
    const image = page.getByRole("dialog", { name: "الصورة جاهزة" }).getByRole("img", { name: "النعوة" })
    await expect(image).toBeVisible({ timeout: 30_000 })
    const result = await image.evaluate(async (img: HTMLImageElement) => {
      await img.decode()
      const canvas = document.createElement("canvas")
      canvas.width = 200
      canvas.height = 283
      const context = canvas.getContext("2d")!
      context.drawImage(img, 0, 0, 200, 283)
      const { data } = context.getImageData(0, 0, 200, 283)
      let dark = 0
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] < 380 && data[i + 3] > 200) dark++
      return { width: img.naturalWidth, height: img.naturalHeight, dark }
    })
    expect(result.width).toBe(794 * 3)
    expect(result.height).toBe(1123 * 3)
    // نص فعلي لا صفحة فارغة.
    expect(result.dark).toBeGreaterThan(100)
    await expect.poll(() => calls.archive, { timeout: 20_000 }).toBe(1)

    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "تحميل كملف" }).click()
    expect((await download).suggestedFilename()).toBe("النعوة الإلكترونية - سامي اختبار نوري.png")
  })
}
