import type { Page } from "@playwright/test"
import { DENSE_OBITUARY, expect, openSavedObituary, test } from "./fixtures"

const studio = (page: Page) => page.getByRole("dialog", { name: "بطاقة بصورة الفقيد" })
const item = (page: Page, id: string) => page.locator(`[data-card-item="${id}"]`)

test.beforeEach(async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  const close = page.getByRole("dialog").getByRole("button", { name: "إغلاق" })
  if (await close.isVisible()) await close.click()
  await page.locator('button:visible:has-text("بطاقة بصورة الفقيد للمشاركة")').click()
  await expect(studio(page)).toBeVisible()
})

test("السحب بالإصبع يحرّك النص بلا تمرير الصفحة، والبطاقة كاملة على الشاشة", async ({ page }) => {
  await expect(page.locator(".photo-card-stage")).toBeInViewport({ ratio: 0.99 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)

  const session = await page.context().newCDPSession(page)
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints: points })
  const dragDown = async (id: string) => {
    const before = (await item(page, id).boundingBox())!
    const [x, y] = [before.x + before.width / 2, before.y + before.height / 2]
    await touch("touchStart", [{ x, y }])
    for (let step = 1; step <= 6; step++) await touch("touchMove", [{ x, y: y + step * 10 }])
    await touch("touchEnd", [])
    await expect.poll(async () => (await item(page, id).boundingBox())!.y - before.y, id).toBeCloseTo(60, -1)
  }

  // البطاقة لا تتغيّر مقاساً عند اختيار عنصر، وإلا تحرّكت تحت الإصبع.
  const card = await page.locator(".photo-card-stage").boundingBox()
  await dragDown("name")
  await expect(studio(page).getByRole("button", { name: "الاسم", exact: true })).toHaveAttribute("aria-pressed", "true")
  expect(await page.locator(".photo-card-stage").boundingBox()).toEqual(card)

  await dragDown("verse")

  // نص صغير على الهاتف: زاويته تُسحب بالإصبع، ووسطه يبقى للتحريك.
  await dragDown("title")
  const title = (await item(page, "title").boundingBox())!
  const handle = (await page.locator('[data-corner="bottom-right"] > div').boundingBox())!
  const [x, y] = [handle.x + handle.width / 2, handle.y + handle.height / 2]
  await touch("touchStart", [{ x, y }])
  for (let step = 1; step <= 6; step++) await touch("touchMove", [{ x: x + step * 6, y: y + step * 2 }])
  await touch("touchEnd", [])
  await expect.poll(async () => (await item(page, "title").boundingBox())!.width).toBeGreaterThan(title.width * 1.2)
  expect(await page.locator(".photo-card-stage").boundingBox()).toEqual(card)

  await studio(page).getByRole("button", { name: /^الصورة(?! الكاملة)/ }).click()
  await page.getByLabel("صورة البطاقة").setInputFiles("e2e/files/photo.webp")
  await expect(item(page, "photo")).toBeVisible()
  await dragDown("photo")
})

test("مشاركة البطاقة ترسل صورتها، وضغطة ثانية تكفي إن انتهت مهلة الأولى", async ({ page, calls }) => {
  await page.evaluate(() => {
    const w = window as unknown as { shares: string[] }
    w.shares = []
    navigator.canShare = () => true
    navigator.share = async (payload) => {
      w.shares.push(`${payload?.files?.[0]?.type} ${payload?.files?.[0]?.name}`)
      if (w.shares.length === 1) throw new DOMException("expired", "NotAllowedError")
    }
  })
  await studio(page).getByRole("button", { name: "مشاركة" }).click()
  const ready = page.getByRole("dialog", { name: "الصورة جاهزة" })
  await expect(ready).toBeVisible({ timeout: 20_000 })
  await ready.getByRole("button", { name: "شارك الآن" }).click()
  await expect(ready).toHaveCount(0)
  expect(await page.evaluate(() => (window as unknown as { shares: string[] }).shares)).toEqual(
    Array(2).fill("image/jpeg النعوة الإلكترونية - يوسف اختبار نوري - بطاقة.jpg")
  )
  await expect(studio(page)).toBeVisible()
  expect(calls).toEqual({ archive: 0, stats: 0 })
})
