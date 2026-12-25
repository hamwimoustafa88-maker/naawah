import type { Page } from "@playwright/test"
import { DENSE_OBITUARY, expect, openEditor, openSavedObituary, pageFit, PASTED_MESSAGE, test } from "./fixtures"

/** النعوة الفارغة تفتح على «الاسم والهوية»، وأغلب الاختبارات تبدأ من قائمة الأقسام. */
async function openEditorAtMenu(page: Page) {
  await openEditor(page)
  const back = page.getByRole("dialog").getByRole("button", { name: "رجوع" })
  if (await back.isVisible()) await back.click()
}

test.beforeEach(async ({ page }) => {
  await openEditorAtMenu(page)
})

test("النعوة الفارغة تبدأ من حقل الاسم، والرجوع يعرض القائمة", async ({ page }) => {
  await openEditor(page)
  const dialog = page.getByRole("dialog")
  await expect(page.getByRole("dialog", { name: "الاسم والهوية" })).toBeVisible()
  await expect(dialog.locator('[data-field="name"] input')).toBeVisible()
  await dialog.getByRole("button", { name: "رجوع" }).click()
  await expect(dialog.getByRole("button", { name: /الاسم والهوية/ })).toBeVisible()

  await dialog.getByRole("button", { name: "إعدادات إضافية" }).click()
  await dialog.getByRole("button", { name: "تنسيق التاريخ" }).click()
  await expect(page.getByRole("dialog", { name: "تنسيق التاريخ" })).toBeVisible()
  await dialog.getByRole("button", { name: "رجوع" }).click()
  await expect(page.getByRole("dialog", { name: "إعدادات إضافية" })).toBeVisible()
})

test("لا تمرير أفقي وأزرار الترويسة كلها ظاهرة", async ({ page }) => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  for (const name of ["النعوات السابقة", "نعوة جديدة"]) {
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

  await sheet(page).getByRole("button", { name: "إعدادات إضافية" }).click()
  await sheet(page).getByRole("button", { name: "ملء الفراغ" }).click()
  await sheet(page).getByText("ملء الصفحة تلقائياً").click()
  await expect.poll(async () => (await pageFit(mobileCanvas(page))).fontPx).toBe(16)
  expect((await pageFit(mobileCanvas(page))).freePx).toBeGreaterThan(filled.freePx + 20)

  await sheet(page).getByText("ملء الصفحة تلقائياً").click()
  await expect.poll(async () => (await pageFit(mobileCanvas(page))).fontPx).toBe(filled.fontPx)
})

const savedList = (page: Page) => page.getByRole("dialog", { name: "النعوات السابقة" })

async function openSavedList(page: Page) {
  await page.getByRole("button", { name: "النعوات السابقة" }).click()
  await expect(savedList(page)).toBeVisible()
}

test("زرا نعوة جديدة والنعوات السابقة ظاهران بنصهما على الشاشات الضيقة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 740 })
    for (const name of ["نعوة جديدة", "النعوات السابقة"]) {
      const button = page.getByRole("button", { name })
      await expect(button).toBeInViewport({ ratio: 1 })
      await expect(button).toContainText(/جديدة|السابقة/)
    }
    await expect(page.getByRole("link", { name: "الذهاب إلى الصفحة الرئيسية" })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), String(width)).toBeLessThanOrEqual(0)
  }
})

test("نعوة جديدة ثم العودة إلى السابقة وتعديلها، ولا تضيع أي منهما", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await page.getByRole("button", { name: "نعوة جديدة" }).click()
  await expect(mobileCanvas(page)).not.toContainText("يوسف اختبار نوري")
  // النعوة الجديدة تفتح على حقل الاسم مباشرة.
  await sheet(page).locator('[data-field="name"] input').fill("كمال اختبار درويش")
  // فوراً بعد الكتابة، قبل مهلة الحفظ: آخر تعديل لا يضيع.
  await page.getByRole("button", { name: "نعوة جديدة" }).click()

  await openSavedList(page)
  await expect(savedList(page)).toContainText("كمال اختبار درويش")
  await savedList(page).getByRole("button", { name: /يوسف اختبار نوري/ }).click()
  await expect(mobileCanvas(page)).toContainText("غازي وفيصل وفاروق")
  await sheet(page).getByRole("button", { name: "الصلاة والدفن" }).click()
  await sheet(page).locator('[data-field="prayerLocation"] input').fill("مسجد التعديل اللاحق")
  await page.waitForTimeout(400)
  await openEditorAtMenu(page)
  await expect(mobileCanvas(page)).toContainText("مسجد التعديل اللاحق")
  await openSavedList(page)
  await expect(savedList(page).getByRole("button", { name: "حذف النعوة" })).toHaveCount(2)
})

test("كتابة اسم شخص آخر فوق نعوة محفوظة تُبقي السابقة كما كانت بلا مغادرة الشاشة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await sheet(page).getByRole("button", { name: "الاسم والهوية" }).click()
  const name = sheet(page).locator('[data-field="name"] input')
  await name.fill("")
  await page.waitForTimeout(400)
  await name.pressSequentially("كمال اختبار درويش", { delay: 30 })
  await name.blur()
  await expect(page.getByRole("status").filter({ hasText: "بقيت نعوة «الحاج يوسف اختبار نوري» محفوظة" })).toBeVisible()
  await expect(name).toHaveValue("كمال اختبار درويش")

  await page.waitForTimeout(300)
  await openEditorAtMenu(page)
  await expect(mobileCanvas(page)).toContainText("كمال اختبار درويش")
  await openSavedList(page)
  await expect(savedList(page).getByRole("button", { name: "حذف النعوة" })).toHaveCount(2)
  await savedList(page).getByRole("button", { name: /يوسف اختبار نوري/ }).click()
  await expect(mobileCanvas(page)).toContainText("يوسف اختبار نوري")
})

test("تصحيح الاسم يدمج النسختين في نعوة واحدة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await sheet(page).getByRole("button", { name: "الاسم والهوية" }).click()
  const name = sheet(page).locator('[data-field="name"] input')
  await name.fill("يوسف اختبار النوري")
  await name.blur()
  await expect(page.getByRole("button", { name: "هذا تصحيح للاسم فقط" })).toHaveCount(0)

  await name.fill("يونس اختبار النوري")
  await name.blur()
  await page.getByRole("button", { name: "هذا تصحيح للاسم فقط" }).click()
  await page.waitForTimeout(400)
  await openSavedList(page)
  await expect(savedList(page).getByRole("button", { name: "حذف النعوة" })).toHaveCount(1)
  await expect(savedList(page)).toContainText("يونس اختبار النوري")
})

test("حذف النعوة المفتوحة لا يعيدها، ولصق نص شخص آخر يُبقي السابقة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await pasteMessage(page)
  await sheet(page).getByRole("button", { name: "تعبئة نعوة جديدة" }).click()
  await expect(page.getByText("عُبّئت الحقول في نعوة جديدة")).toBeVisible()
  // الحفظ التلقائي بعد مهلة قصيرة.
  await page.waitForTimeout(400)

  await openSavedList(page)
  const rows = savedList(page).getByRole("button", { name: "حذف النعوة" })
  await expect(rows).toHaveCount(2)
  await rows.first().click()
  await savedList(page).getByRole("button", { name: "تأكيد حذف النعوة نهائياً" }).click()
  await expect(rows).toHaveCount(1)
  await page.waitForTimeout(500)
  await openEditorAtMenu(page)
  await openSavedList(page)
  await expect(rows).toHaveCount(1)
  await expect(savedList(page)).toContainText("يوسف اختبار نوري")
  await expect(savedList(page)).not.toContainText("سامر")
})

test("نسخ نعوة محفوظة يفتح نسخة مستقلة، والأصل يبقى كما هو", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await page.setViewportSize({ width: 360, height: 740 })
  await openSavedList(page)
  await savedList(page).getByRole("button", { name: "نسخ النعوة" }).click()
  await expect(page.getByText("هذه نسخة من نعوة «الحاج يوسف اختبار نوري»")).toBeVisible()
  // الرسالة لا تغطي رأس لوحة التعديل: elementFromPoint في وسط زر الإغلاق هو الزر نفسه.
  await page.waitForTimeout(300)
  const closeReachable = await sheet(page).getByRole("button", { name: "إغلاق" }).evaluate((button) => {
    const { left, top, width, height } = button.getBoundingClientRect()
    return button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
  })
  expect(closeReachable).toBe(true)
  await sheet(page).getByRole("button", { name: "الصلاة والدفن" }).click()
  await sheet(page).locator('[data-field="prayerLocation"] input').fill("مسجد الأربعين")
  await page.waitForTimeout(400)

  await openSavedList(page)
  await expect(savedList(page).getByText("نسخة ·")).toHaveCount(1)
  await savedList(page).getByRole("button", { name: /يوسف اختبار نوري/ }).nth(1).click()
  await expect(mobileCanvas(page)).toContainText("مسجد الاختبار (الجامعة العربية)")
  await expect(mobileCanvas(page)).not.toContainText("مسجد الأربعين")
})

test("Enter يضيف الاسم التالي على الجوال ويبقيه فوق لوحة المفاتيح", async ({ page }) => {
  await sheet(page).getByRole("button", { name: "ولده" }).click()
  const names = sheet(page).getByPlaceholder("الاسم", { exact: true })
  await names.first().fill("خالد")
  await names.first().press("Enter")
  await expect(names.nth(1)).toBeFocused()
  await expect(names.nth(1)).toBeInViewport({ ratio: 1 })
})

test("زرا التراجع والإعادة يظهران عند توفر خطوة فقط، ولا يزيحان بقية الأزرار", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const undo = page.getByRole("button", { name: "تراجع" })
  const redo = page.getByRole("button", { name: "إعادة", exact: true })
  const savedX = async () => (await page.getByRole("button", { name: "النعوات السابقة" }).boundingBox())!.x
  await expect(undo).toBeHidden()
  await expect(redo).toBeHidden()

  await sheet(page).getByRole("button", { name: /الاسم والهوية/ }).click()
  const name = sheet(page).locator('[data-field="name"] input')
  await name.fill("سامي")
  await page.waitForTimeout(700)
  await expect(undo).toBeInViewport({ ratio: 1 })
  await expect(redo).toBeHidden()
  const before = await savedX()

  await undo.click()
  await expect(name).toHaveValue("")
  await expect(undo).toBeHidden()
  await expect(redo).toBeInViewport({ ratio: 1 })
  expect(await savedX()).toBeCloseTo(before, 0)

  await redo.click()
  await expect(name).toHaveValue("سامي")
  await expect(redo).toBeHidden()
})

test("حذف الفئة من شاشتها يعيد القائمة بلا شريط التنقّل", async ({ page }) => {
  await sheet(page).getByRole("button", { name: /ولده/ }).click()
  await sheet(page).getByRole("button", { name: "حذف فئة القرابة" }).click()
  await expect(sheet(page).getByRole("button", { name: /الاسم والهوية/ })).toBeVisible()
  await expect(sheet(page).getByRole("button", { name: "إنهاء البناء" })).toHaveCount(0)
  await expect(sheet(page).getByRole("button", { name: "→ السابق" })).toHaveCount(0)
})

test("أزرار بطاقة القريب بمساحة لمس كافية، والأسماء تُرتَّب بالسحب بالإصبع", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await sheet(page).getByRole("button", { name: /ولده/ }).click()
  const names = sheet(page).getByPlaceholder("الاسم", { exact: true })
  await names.first().fill("خالد")
  await names.first().press("Enter")
  await names.nth(1).fill("وليد")

  for (const label of ["إضافة اسم", "لصق عدة أسماء", "حذف فئة القرابة", "حذف الاسم", "ترتيب الاسم"]) {
    const box = (await sheet(page).getByRole("button", { name: label }).first().boundingBox())!
    expect(box.height, label).toBeGreaterThanOrEqual(36)
    expect(box.width, label).toBeGreaterThanOrEqual(28)
  }
  // اللقب والاسم يبقيان في سطر واحد رغم تكبير الأزرار.
  const honorific = (await sheet(page).getByLabel("اللقب").first().boundingBox())!
  expect(Math.abs(honorific.y - (await names.first().boundingBox())!.y)).toBeLessThan(6)

  const handles = sheet(page).getByRole("button", { name: "ترتيب الاسم" })
  const [from, to] = [(await handles.nth(0).boundingBox())!, (await handles.nth(1).boundingBox())!]
  const x = from.x + from.width / 2
  const startY = from.y + from.height / 2
  // أحداث لمس حقيقية من المتصفح، فهي وحدها تكشف إن كان التمرير سيلغي السحب.
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: startY }] })
  for (let step = 1; step <= 12; step++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: startY + ((to.y - from.y + 10) * step) / 12 }] })
    await page.waitForTimeout(20)
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await expect(page.locator("#obituary-canvas-mobile")).toContainText("وليد وخالد")
})

test("ترتيب الفئات على الجوال بالسهمين وبالسحب يصل النعوة، وزر واحد يعيد التلقائي", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  const labels = mobileCanvas(page).locator('[data-edit^="relative:"] > span:first-child')
  await sheet(page).getByRole("button", { name: "ترتيب الفئات" }).click()
  await expect(sheet(page).getByRole("button", { name: "التالي ←" })).toHaveCount(0)
  await expect(sheet(page).getByRole("button", { name: "رفع الوالدين" })).toBeDisabled()
  await sheet(page).getByRole("button", { name: "رفع بناته" }).click()
  await expect(labels.nth(2)).toHaveText("بناته:")

  const handle = (await sheet(page).getByRole("button", { name: "سحب فئة بناته" }).boundingBox())!
  const target = (await sheet(page).getByRole("button", { name: "سحب فئة أشقاؤه" }).boundingBox())!
  const x = handle.x + handle.width / 2
  const startY = handle.y + handle.height / 2
  const cdp = await page.context().newCDPSession(page)
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: startY }] })
  for (let step = 1; step <= 12; step++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: startY + ((target.y - handle.y + 8) * step) / 12 }] })
    await page.waitForTimeout(20)
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
  await expect(labels.nth(4)).toHaveText("بناته:")

  await sheet(page).getByRole("button", { name: "العودة إلى الترتيب التلقائي" }).click()
  await expect(labels.nth(3)).toHaveText("بناته:")
})

test("المراجعة على الجوال: كل سطر يفتح حقله", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  await page.getByRole("button", { name: "مراجعة قبل التصدير" }).click()
  const review = page.getByRole("dialog", { name: "مراجعة قبل التصدير" })
  await expect(review).toContainText("غازي وفيصل وفاروق وهلال ونبيه وطلال")
  await expect(review).toContainText("جبانة الاختبار")
  await review.getByRole("button", { name: /مكان الصلاة/ }).click()
  await expect(review).toHaveCount(0)
  await expect(page.getByRole("dialog", { name: "الصلاة والدفن" }).locator('[data-field="prayerLocation"]')).toBeInViewport()
})

test("تكبير المعاينة: نص أكبر، تنقّل بالسحب، ولمس السطر يفتح حقله", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  const small = (await mobileCanvas(page).boundingBox())!.width
  await page.getByRole("button", { name: "تكبير المعاينة" }).click()
  const zoom = page.getByRole("dialog", { name: "معاينة مكبّرة" })
  const zoomedCanvas = zoom.locator("#obituary-canvas-zoom")
  expect((await zoomedCanvas.boundingBox())!.width).toBeGreaterThan(small * 2)
  // الصفحة متوسّطة أفقياً عند الفتح، وكل أطرافها قابلة للوصول.
  const scroll = zoom.locator("[data-zoom-scroll]")
  const position = await scroll.evaluate((el) => ({ left: el.scrollLeft, max: el.scrollWidth - el.clientWidth, top: el.scrollTop }))
  expect(position.left).toBeCloseTo(position.max / 2, -1)
  expect(position.top).toBe(0)

  const before = (await zoomedCanvas.boundingBox())!.width
  await zoom.getByRole("button", { name: "تكبير" }).click()
  expect((await zoomedCanvas.boundingBox())!.width).toBeGreaterThan(before * 1.3)
  // التوزيع نفسه في النسختين: التكبير بصري فقط.
  const fontOf = (id: string) => page.locator(id).evaluate((el) => (el.children[1] as HTMLElement).style.fontSize)
  expect(await fontOf("#obituary-canvas-zoom")).toBe(await fontOf("#obituary-canvas-mobile"))

  await zoomedCanvas.locator('[data-edit-field="name"]').click()
  await expect(zoom).toHaveCount(0)
  await expect(page.getByRole("dialog", { name: "الاسم والهوية" }).locator('[data-field="name"]')).toBeInViewport()
})

test("أزرار ما تحت المعاينة لا تفيض على الشاشات الضيقة", async ({ page }) => {
  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 740 })
    for (const name of ["تكبير المعاينة", "مراجعة قبل التصدير", "نسخ النص", "رابط ورمز QR"]) {
      const box = (await page.getByRole("button", { name }).boundingBox())!
      expect(box.x, `${name} ${width}`).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, `${name} ${width}`).toBeLessThanOrEqual(width)
      expect(box.height, `${name} ${width}`).toBeGreaterThanOrEqual(40)
    }
  }
})

/** يحاكي هاتفاً يدعم مشاركة الملفات ويرفض أول طلب لأن نقرة المستخدم صارت قديمة. */
async function rejectFirstShare(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { shares: string[] }
    w.shares = []
    navigator.canShare = () => true
    navigator.share = async (payload) => {
      w.shares.push(`${payload?.files?.[0]?.type} ${payload?.files?.[0]?.name}`)
      if (w.shares.length === 1) throw new DOMException("expired", "NotAllowedError")
    }
  })
}
const shares = (page: Page) => page.evaluate(() => (window as unknown as { shares: string[] }).shares)

test("هاتف بطيء: الصورة الجاهزة تُشارك بضغطة ثانية بلا تجهيز جديد", async ({ page, calls }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await sheet(page).getByRole("button", { name: "إغلاق" }).click()
  await rejectFirstShare(page)
  await page.getByRole("button", { name: "مشاركة", exact: true }).locator("visible=true").click()
  const ready = page.getByRole("dialog", { name: "الصورة جاهزة" })
  await expect(ready).toBeVisible({ timeout: 20_000 })
  expect(calls.stats).toBe(0)
  await ready.getByRole("button", { name: "شارك الآن" }).click()
  await expect(ready).toHaveCount(0)
  expect(await shares(page)).toEqual(Array(2).fill("image/png النعوة الإلكترونية - يوسف اختبار نوري.png"))
  await expect(page.getByText("تعذّرت المشاركة")).toHaveCount(0)
  await expect.poll(() => calls.archive, { timeout: 20_000 }).toBe(1)
  expect(calls.stats).toBe(1)
})

test("النسخة الاحتياطية تُستعاد على متصفح آخر، وتكرارها لا يضيف نسخاً", async ({ page, browser }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openSavedList(page)
  const download = page.waitForEvent("download")
  await savedList(page).getByRole("button", { name: "حفظ نسخة احتياطية" }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^نسخة احتياطية للنعوات - \d{4}-\d{2}-\d{2}\.json$/)
  const path = await file.path()

  const otherContext = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: "ar", serviceWorkers: "block" })
  const other = await otherContext.newPage()
  await other.route("**/api/**", (route) => route.fulfill({ json: { ok: true } }))
  await openEditorAtMenu(other)
  await openSavedList(other)
  const input = savedList(other).getByLabel("ملف النسخة الاحتياطية")
  await input.setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") })
  await expect(savedList(other).getByText("تعذّرت الاستعادة")).toBeVisible()

  await input.setInputFiles(path)
  await expect(savedList(other).getByText("النعوات المضافة: ١.")).toBeVisible()
  await savedList(other).getByRole("button", { name: /يوسف اختبار نوري/ }).click()
  await expect(mobileCanvas(other)).toContainText("غازي وفيصل وفاروق")

  await other.waitForTimeout(400)
  await openSavedList(other)
  await input.setInputFiles(path)
  await expect(savedList(other).getByText("موجودة هنا مسبقاً: ١.")).toBeVisible()
  await expect(savedList(other).getByRole("button", { name: "حذف النعوة" })).toHaveCount(1)
  await otherContext.close()
})

test.describe("شريط الموافقة على التحليلات", () => {
  test.use({ newVisitor: true })

  test("في صفحة الإنشاء لا يغطي لوحة التعديل، وقراره ينطبق على بقية الموقع", async ({ page }) => {
    const strip = page.getByRole("region", { name: "الموافقة على التحليلات" })
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 740 })
      await expect(strip).toBeVisible()
      await page.waitForTimeout(300)
      const stripBox = (await strip.boundingBox())!
      const panel = (await sheet(page).locator("[data-sheet-body]").locator("xpath=..").boundingBox())!
      expect(stripBox.y + stripBox.height).toBeLessThanOrEqual(panel.y)
      expect(stripBox.x + stripBox.width).toBeLessThanOrEqual(width)
      expect(panel.y + panel.height).toBeLessThanOrEqual(741)
    }
    // آخر زر في اللوحة قابل للضغط والشريط ظاهر.
    await sheet(page).getByRole("button", { name: /صورة الفقيد/ }).click()
    await sheet(page).getByRole("button", { name: /التالي/ }).click()

    await strip.getByRole("button", { name: "رفض" }).click()
    await expect(strip).toHaveCount(0)
    await expect(page.locator('script[src*="googletagmanager"]')).toHaveCount(0)
    await page.goto("/about")
    await page.waitForLoadState("networkidle")
    await expect(page.getByRole("dialog", { name: "الموافقة على التحليلات" })).toHaveCount(0)
  })

  test("القبول من ترويسة الإنشاء يفعّل التحليلات، وبقية الصفحات تعرض الشريط أسفلها", async ({ page }) => {
    await page.goto("/about")
    await expect(page.getByRole("dialog", { name: "الموافقة على التحليلات" })).toBeVisible()
    await openEditorAtMenu(page)
    await expect(page.locator('script[src*="googletagmanager"]')).toHaveCount(0)
    await page.getByRole("region", { name: "الموافقة على التحليلات" }).getByRole("button", { name: "قبول" }).click()
    await expect(page.locator('script[src*="googletagmanager"]').first()).toBeAttached()
  })
})

test("إعدادات النصوص: النعوة ظاهرة فوق اللوحة وتُمرَّر", async ({ page }) => {
  await sheet(page).getByRole("button", { name: "إعدادات النصوص" }).click()
  await page.waitForTimeout(500)
  const panel = (await sheet(page).getByText("خط جميع النصوص").first().locator("xpath=ancestor::*[contains(@class,'rounded-t-2xl')]").boundingBox())!
  expect(panel.y).toBeGreaterThan(844 * 0.5)
  const preview = (await mobileCanvas(page).boundingBox())!
  expect(preview.y).toBeLessThan(panel.y - 200)
  await page.mouse.move(195, 350)
  await page.mouse.wheel(0, 200)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50)
  await sheet(page).getByRole("button", { name: "رجوع" }).click()
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden")
})
