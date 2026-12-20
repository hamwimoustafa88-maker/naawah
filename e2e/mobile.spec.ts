import type { Page } from "@playwright/test"
import { DENSE_OBITUARY, expect, openEditor, openSavedObituary, pageFit, PASTED_MESSAGE, test } from "./fixtures"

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

const sheet = (page: Page) => page.getByRole("dialog")
const mobileCanvas = (page: Page) => page.locator("#obituary-canvas-mobile")

async function pasteMessage(page: Page) {
  await sheet(page).getByRole("button", { name: "لصق نص نعوة كامل" }).click()
  await sheet(page).getByLabel("نص النعوة").fill(PASTED_MESSAGE)
}

test("لصق رسالة كاملة يملأ النعوة بعد المراجعة، وزر التراجع يلغيها دفعة واحدة", async ({ page }) => {
  await pasteMessage(page)
  const review = sheet(page).getByRole("list", { name: "المعلومات المقروءة من النص" })
  await expect(review).toContainText("مسجد الرحمة")
  await expect(sheet(page)).toContainText("للاستفسار: 70123456")
  await review.getByRole("listitem").filter({ hasText: "مكان الدفن" }).getByRole("checkbox").uncheck()
  await sheet(page).getByRole("button", { name: "تعبئة الحقول المحددة" }).click()

  await expect(sheet(page).getByText("عُبّئت الحقول")).toBeInViewport()
  await expect(mobileCanvas(page)).toContainText("سامر اختبار النجار")
  await expect(mobileCanvas(page)).toContainText("خالد ووليد")
  await expect(mobileCanvas(page)).not.toContainText("جبانة الاختبار")

  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  await page.getByRole("button", { name: "تراجع" }).first().click()
  await expect(mobileCanvas(page)).not.toContainText("سامر اختبار النجار")
  await expect(mobileCanvas(page)).not.toContainText("خالد ووليد")
})

test("علامات الأقسام وملخّص ما ينقص يتبعان البيانات", async ({ page }) => {
  const chip = (name: string) => sheet(page).getByRole("button", { name })
  await expect(chip("الاسم والهوية (ناقص)")).toBeVisible()
  await expect(chip("الصلاة والدفن (ناقص)")).toBeVisible()

  await sheet(page).getByRole("button", { name: "مكان الصلاة", exact: true }).click()
  const prayer = page.locator('input[placeholder="مسجد الشهداء"]:visible')
  await expect(prayer).toBeInViewport()
  await prayer.fill("مسجد الاختبار")
  await sheet(page).getByRole("button", { name: "رجوع" }).click()
  await expect(chip("الصلاة والدفن (مكتمل)")).toBeVisible()
  await expect(sheet(page).getByRole("button", { name: "مكان الصلاة", exact: true })).toHaveCount(0)

  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  await expect(page.getByRole("button", { name: "تعديل البيانات" })).toContainText("١")
})

test("لمس أي سطر في المعاينة يفتح قسمه عند الحقل نفسه بلا لوحة مفاتيح", async ({ page }) => {
  await pasteMessage(page)
  await sheet(page).getByRole("button", { name: "تعبئة الحقول المحددة" }).click()
  await sheet(page).getByRole("button", { name: "إغلاق" }).click()

  const cases = [
    { line: "سامر اختبار النجار", title: "الاسم والهوية", field: "name" },
    { line: "خالد ووليد", title: "أولاده" },
    { line: "بعد صلاة العصر", title: "الصلاة والدفن", field: "prayerLocation" },
    { line: "جبانة الاختبار", title: "الصلاة والدفن" },
    { line: "تُقبل التعازي", title: "التعزية", field: "condolencesGeneral" },
    { line: "الراضون بقضاء الله", title: "العائلات" },
  ]
  for (const { line, title, field } of cases) {
    const block = mobileCanvas(page).locator("[data-edit]").filter({ hasText: line }).first()
    // نقر بالإحداثيات كما تفعل الإصبع، لا بالعنصر.
    await block.scrollIntoViewIfNeeded()
    const box = (await block.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    const dialog = page.getByRole("dialog", { name: title })
    await expect(dialog, line).toBeVisible()
    if (field) await expect(dialog.locator(`[data-field="${field}"]`), line).toBeInViewport()
    expect(await page.evaluate(() => document.activeElement?.matches("input, textarea")), line).toBe(false)
    await dialog.getByRole("button", { name: "إغلاق" }).click()
    await expect(page.getByRole("dialog")).toHaveCount(0)
  }
})

test("لمسة قريبة من السطر تكفي، والبعيدة عن كل الأسطر لا تفتح شيئاً", async ({ page }) => {
  await pasteMessage(page)
  await sheet(page).getByRole("button", { name: "تعبئة الحقول المحددة" }).click()
  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  await expect(page.getByRole("dialog")).toHaveCount(0)

  const name = (await mobileCanvas(page).locator('[data-edit-field="name"]').boundingBox())!
  const frame = (await mobileCanvas(page).boundingBox())!
  const onlyNear = await mobileCanvas(page).evaluate((root) => {
    // فراغ رأسي بين كتلتين يبعد عن كل منهما أكثر من مسافة التسامح.
    const rects = [...root.querySelectorAll("[data-edit]")].flatMap((el) => [...el.getClientRects()]).sort((a, b) => a.top - b.top)
    let bottom = 0
    for (const r of rects) {
      if (bottom && r.top - bottom > 60) return (r.top + bottom) / 2
      bottom = Math.max(bottom, r.bottom)
    }
    return null
  })
  if (onlyNear !== null) {
    await page.mouse.click(frame.x + frame.width / 2, onlyNear)
    await page.waitForTimeout(200)
    await expect(page.getByRole("dialog")).toHaveCount(0)
  }
  await page.mouse.click(name.x - 10, name.y + name.height / 2)
  await expect(page.getByRole("dialog")).toBeVisible()
})

test("تاريخ الوفاة ظاهر بلا تفعيل خيار الطباعة", async ({ page }) => {
  await sheet(page).getByRole("button", { name: "تاريخ الوفاة" }).click()
  await expect(sheet(page).locator('[data-field="deathDate"] input')).toBeVisible()
  await expect(sheet(page).getByLabel("إظهار تاريخ ومكان الوفاة في النعوة")).not.toBeChecked()
  await expect(sheet(page).getByText("مكان وفاة (اختياري)")).toHaveCount(0)
})

test("نعوة محفوظة بترتيب قديم تُفتح بالترتيب الحالي، بلا خطوط حول الأسماء", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  const labels = mobileCanvas(page).locator('[data-edit^="relative:"] > span:first-child')
  await expect(labels).toHaveText([
    "والده:", "والدته:", "أرملته:", "بناته:", "أشقاؤه:", "شقيقته:", "أخواله:", "عمته:", "خالته:", "عدلاؤه:",
  ])
  await expect(mobileCanvas(page)).toContainText("غازي وفيصل وفاروق وهلال ونبيه وطلال")
  const loneMarks = await mobileCanvas(page).evaluate(
    (root) => [...root.querySelectorAll("div, p")].filter((el) => /^[—–✦✷◈]$/.test(el.textContent!.trim())).length
  )
  expect(loneMarks).toBe(0)
})

test("ملء الصفحة يكبّر خط نعوة كثيفة ويستهلك الفراغ، وإيقافه يعيد الحجم العادي", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  const filled = await pageFit(mobileCanvas(page))
  expect(filled.fontPx).toBeGreaterThan(16)
  expect(filled.freePx).toBeLessThan(30)
  expect(filled.overflowPx).toBeLessThanOrEqual(0)

  await sheet(page).getByRole("button", { name: "ملء الفراغ" }).click()
  await sheet(page).getByText("ملء الصفحة تلقائياً").click()
  await expect.poll(async () => (await pageFit(mobileCanvas(page))).fontPx).toBe(16)
  expect((await pageFit(mobileCanvas(page))).freePx).toBeGreaterThan(filled.freePx + 20)

  await sheet(page).getByText("ملء الصفحة تلقائياً").click()
  await expect.poll(async () => (await pageFit(mobileCanvas(page))).fontPx).toBe(filled.fontPx)
})
