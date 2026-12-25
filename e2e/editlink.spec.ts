import type { Browser, Page } from "@playwright/test"
import { canvas, expect, nameInput, openEditor, prayerInput, test } from "./fixtures"

interface StoredDraft {
  version: number
  body: Buffer
}

interface FakeServer {
  drafts: Map<string, StoredDraft>
  offline: boolean
  /** الطلب التالي يصل ويُحفظ لكن ردّه يضيع. */
  loseNextReply: boolean
}

/** خادم في الذاكرة بعقد /api/drafts نفسه، يشترك فيه الجهازان. */
async function connect(page: Page, server: FakeServer) {
  await page.route("**/api/drafts/**", async (route) => {
    if (server.offline) return route.abort()
    const request = route.request()
    const url = new URL(request.url())
    const id = url.pathname.split("/").at(-1)!
    const draft = server.drafts.get(id)
    if (request.method() === "GET") {
      if (!draft) return route.fulfill({ status: 404 })
      if (url.searchParams.get("after") === String(draft.version)) return route.fulfill({ status: 204 })
      return route.fulfill({ body: draft.body, headers: { "x-draft-version": String(draft.version) } })
    }
    if (request.method() === "DELETE") {
      server.drafts.delete(id)
      return route.fulfill({ status: 204 })
    }
    const base = Number(request.headers()["x-draft-version"])
    if (base > 0 && !draft) return route.fulfill({ status: 404 })
    if ((draft?.version ?? 0) !== base) return route.fulfill({ status: 409 })
    server.drafts.set(id, { version: base + 1, body: request.postDataBuffer()! })
    if (server.loseNextReply) {
      server.loseNextReply = false
      return route.abort()
    }
    return route.fulfill({ status: 204, headers: { "x-draft-version": String(base + 1) } })
  })
}

/** جهاز آخر: متصفح مستقل بلا أي نعوة محفوظة. */
async function secondDevice(browser: Browser, server: FakeServer, link: string) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" })
  const page = await context.newPage()
  await page.addInitScript(() => localStorage.setItem("analytics-consent", "denied"))
  await page.route("https://ipapi.co/**", (route) => route.fulfill({ json: {} }))
  await page.route("**/api/{archive,stats/increment}", (route) => route.fulfill({ json: { ok: true } }))
  await connect(page, server)
  await page.goto(link)
  return page
}

async function createLink(page: Page) {
  await page.getByRole("button", { name: "التعديل من جهاز آخر" }).click()
  const dialog = page.getByRole("dialog", { name: "التعديل من جهاز آخر" })
  await dialog.getByRole("button", { name: "إنشاء رابط التعديل" }).click()
  const input = dialog.getByLabel("رابط التعديل", { exact: true })
  await expect(input).toHaveValue(/\/create#edit=[\w-]{43}$/)
  const link = await input.inputValue()
  await page.keyboard.press("Escape")
  return link
}

async function synced(page: Page) {
  // الحالة تتغيّر بعد مهلة الحفظ المحلي، وقبلها تظهر حالة التعديل السابق.
  await page.waitForTimeout(500)
  await expect(page.getByText("كل التعديلات متاحة على أجهزتك الأخرى")).toBeVisible({ timeout: 10_000 })
}
/** العودة إلى الصفحة بعد استعمال جهاز آخر. */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("focus")))

let server: FakeServer
test.beforeEach(async ({ page }) => {
  server = { drafts: new Map(), offline: false, loseNextReply: false }
  await connect(page, server)
  await openEditor(page)
  await nameInput(page).fill("سامي اختبار نوري")
  await prayerInput(page).fill("مسجد الأول")
  await page.waitForTimeout(400)
})

test("النعوة تُفتح على جهاز آخر، والتعديل ينتقل في الاتجاهين", async ({ page, browser }) => {
  const link = await createLink(page)
  const [stored] = [...server.drafts.values()]
  expect(stored.body.toString("utf8")).not.toContain("سامي")
  expect(link).not.toContain([...server.drafts.keys()][0])

  const other = await secondDevice(browser, server, link)
  await expect(canvas(other)).toContainText("سامي اختبار نوري")
  // المفتاح لا يبقى في العنوان، فلا يصل إلى أداة التحليلات.
  expect(other.url()).not.toContain("#")

  await prayerInput(other).fill("مسجد الثاني")
  await synced(other)
  await comeBack(page)
  await expect(canvas(page)).toContainText("مسجد الثاني")

  // اسم مختلف كلياً من الجهاز الآخر تصحيح للنعوة نفسها، لا نعوة ثانية.
  await nameInput(page).fill("سامر اختبار نوري")
  await page.keyboard.press("Tab")
  await page.getByRole("button", { name: "هذا تصحيح للاسم فقط" }).click({ timeout: 3000 }).catch(() => {})
  await synced(page)
  await expect.poll(() => [...server.drafts.values()][0].version).toBeGreaterThan(2)
  await page.waitForTimeout(2000)
  await comeBack(other)
  await expect(canvas(other)).toContainText("سامر اختبار نوري")
  await expect(other.getByRole("button", { name: "النعوات السابقة" })).toContainText("١")

  // إعادة الفتح بلا الرابط تكمل النعوة نفسها.
  await openEditor(other)
  await expect(canvas(other)).toContainText("سامر اختبار نوري")
  await synced(other)
  await other.context().close()
})

test("تعديل الجهازين معاً يسأل المستخدم ولا يمحو شيئاً", async ({ page, browser }) => {
  const other = await secondDevice(browser, server, await createLink(page))
  await expect(canvas(other)).toContainText("مسجد الأول")
  await prayerInput(other).fill("مسجد الثاني")
  await synced(other)

  await prayerInput(page).fill("مسجد الثالث")
  await expect(page.getByText("أي نسخة تبقى؟")).toBeVisible({ timeout: 10_000 })
  await expect(canvas(page)).toContainText("مسجد الثالث")

  await page.getByRole("button", { name: "نسخة الجهاز الآخر" }).click()
  await expect(canvas(page)).toContainText("مسجد الثاني")
  await page.getByRole("button", { name: "تراجع" }).click()
  await expect(canvas(page)).toContainText("مسجد الثالث")
  await synced(page)

  await comeBack(other)
  await expect(canvas(other)).toContainText("مسجد الثالث")
  await prayerInput(page).fill("مسجد الرابع")
  await synced(page)
  await prayerInput(other).fill("مسجد الخامس")
  await other.getByRole("button", { name: "نسخة هذا الجهاز" }).click({ timeout: 10_000 })
  await synced(other)
  await comeBack(page)
  await expect(canvas(page)).toContainText("مسجد الخامس")
  await other.context().close()
})

test("انقطاع الاتصال لا يضيّع تعديلاً ولا يُحسب جهازاً آخر", async ({ page }) => {
  await createLink(page)
  const version = () => [...server.drafts.values()][0].version

  server.offline = true
  await prayerInput(page).fill("مسجد بلا اتصال")
  await expect(page.getByText("لم يصل آخر تعديل بعد")).toBeVisible({ timeout: 10_000 })
  server.offline = false
  await comeBack(page)
  await synced(page)
  expect(version()).toBe(2)

  server.loseNextReply = true
  await prayerInput(page).fill("مسجد ضاع ردّه")
  await expect(page.getByText("لم يصل آخر تعديل بعد")).toBeVisible({ timeout: 10_000 })
  expect(version()).toBe(3)
  await prayerInput(page).fill("مسجد بعده")
  await synced(page)
  await expect(page.getByText("أي نسخة تبقى؟")).toHaveCount(0)
  await expect.poll(version).toBe(4)
})

test("إيقاف الرابط يُبلَّغ للجهاز الآخر، والنعوة تبقى عنده", async ({ page, browser }) => {
  const link = await createLink(page)
  const other = await secondDevice(browser, server, link)
  await expect(canvas(other)).toContainText("مسجد الأول")

  await page.getByRole("button", { name: "رابط التعديل" }).click()
  await page.getByRole("button", { name: "إيقاف الرابط" }).click()
  await page.getByRole("button", { name: "اضغط مرة أخرى لإيقاف الرابط" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)
  expect(server.drafts.size).toBe(0)

  await comeBack(other)
  await expect(other.getByText("توقّف رابط التعديل")).toBeVisible()
  await expect(canvas(other)).toContainText("مسجد الأول")
  await other.context().close()

  const third = await secondDevice(browser, server, link)
  await expect(third.getByText("هذا الرابط لم يعد يعمل")).toBeVisible()
  await third.context().close()
})

test("رابط يُلصق في تبويب مفتوح، ولا يمحو نعوة ذلك الجهاز", async ({ page, browser }) => {
  const link = await createLink(page)
  const other = await secondDevice(browser, server, "/create")
  await openEditor(other)
  await nameInput(other).fill("وليد اختبار درويش")
  await other.waitForTimeout(400)
  await other.evaluate((hash) => (location.hash = hash), new URL(link).hash)
  await expect(canvas(other)).toContainText("سامي اختبار نوري")
  expect(other.url()).not.toContain("#")
  await other.getByRole("button", { name: "النعوات السابقة" }).click()
  await expect(other.getByRole("dialog")).toContainText("وليد اختبار درويش")
  await other.context().close()
})

test("صورة أكبر من الحد تُصغَّر عند الإرسال وتصل الجهاز الآخر", async ({ page, browser }) => {
  await page.evaluate(async () => {
    const canvas = document.createElement("canvas")
    canvas.width = 1500
    canvas.height = 2000
    const context = canvas.getContext("2d")!
    const noise = context.createImageData(1500, 2000)
    for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : ((i * 7919) % 251 ^ (i >> 7)) & 255
    context.putImageData(noise, 0, 0)
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"))
    const transfer = new DataTransfer()
    transfer.items.add(new File([blob], "photo.png", { type: "image/png" }))
    const input = [...document.querySelectorAll<HTMLInputElement>('input[type=file][accept="image/*"]')].at(-1)!
    input.files = transfer.files
    input.dispatchEvent(new Event("change", { bubbles: true }))
  })
  const photo = canvas(page).locator('img[src^="data:image/"]')
  await expect(photo).toHaveCount(1, { timeout: 15_000 })
  expect((await photo.getAttribute("src"))!.length).toBeGreaterThan(2 * 1024 * 1024)
  const link = await createLink(page)
  expect([...server.drafts.values()][0].body.length).toBeLessThan(2 * 1024 * 1024)
  const other = await secondDevice(browser, server, link)
  await expect(canvas(other).locator('img[src^="data:image/jpeg"]')).toHaveCount(1)
  await other.context().close()
})
