import type { Page } from "@playwright/test"
import {
  canvas, DENSE_OBITUARY, expect, fieldAfterLabel, nameInput, openEditor, openSavedObituary, pageFit, PASTED_MESSAGE, prayerInput, relativeCard, test,
} from "./fixtures"

test.beforeEach(async ({ page }) => {
  await openEditor(page)
})

test("صياغة نعوة ذكر مع المتوفين والعائلات المركّبة", async ({ page }) => {
  await nameInput(page).fill("محمود اختبار شمس الدين")
  await relativeCard(page, 0).locator('input[placeholder="اسم الأب"]').fill("أحمد شمس الدين")
  await relativeCard(page, 0).getByText("متوفى", { exact: true }).first().click()
  await relativeCard(page, 1).locator(`input[placeholder="الاسم"]`).fill("سعاد كرم")

  await expect(canvas(page)).toContainText("والده:")
  await expect(canvas(page)).toContainText("المرحوم أحمد شمس الدين")
  await expect(canvas(page)).toContainText("أرملته:")
  await expect(canvas(page)).toContainText("آل شمس الدين، كرم")
})

test("التاريخ يُطبع بصيغة «المتوفى» الصحيحة", async ({ page }) => {
  await nameInput(page).fill("فلان اختبار")
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await page.locator("input[type=date]:visible").first().fill("2026-03-05")

  await expect(canvas(page)).toContainText("المتوفى بتاريخ")
  await expect(canvas(page)).not.toContainText("المتوفي")
})

test("فقيدة أنثى: لا بطاقة أرملته ولا طباعتها", async ({ page }) => {
  await relativeCard(page, 1).locator(`input[placeholder="الاسم"]`).fill("اسم لا يجوز طبعه")
  await expect(canvas(page)).toContainText("أرملته:")

  await page.getByRole("button", { name: "أنثى", exact: true }).click()

  await expect(canvas(page)).not.toContainText("أرملته")
  await expect(canvas(page)).not.toContainText("اسم لا يجوز طبعه")
})

test("عازبة: لا يبقى سطر الزوج مطبوعاً", async ({ page }) => {
  await page.getByRole("button", { name: "أنثى", exact: true }).click()
  await nameInput(page).fill("نازك اختبار")
  await fieldAfterLabel(page, "اسم الزوج").fill("كمال اختبار")
  await expect(canvas(page)).toContainText("زوجة كمال اختبار")

  await page.getByText("عازبة (لم تتزوّج قط)").click()

  await expect(canvas(page)).not.toContainText("كمال اختبار")
})

test("لصق عدة أسماء يملأ الصف الفارغ ويلتقط المتوفين", async ({ page }) => {
  const sons = relativeCard(page, 2)
  await sons.getByRole("button", { name: "لصق عدة أسماء" }).click()
  await sons.getByLabel("أسماء متعددة").fill("خالد\nوليد، والمرحوم عمر")
  await sons.getByRole("button", { name: "إضافة الأسماء" }).click()

  await expect(sons.locator(`input[placeholder="الاسم"]`)).toHaveCount(3)
  await expect(canvas(page)).toContainText("خالد ووليد والمرحوم عمر")
  await expect(sons.getByLabel("أسماء متعددة")).toHaveCount(0)
})

test("التراجع والإعادة يجمعان الكتابة المتتالية", async ({ page }) => {
  const undo = page.getByRole("button", { name: "تراجع" })
  const redo = page.getByRole("button", { name: "إعادة", exact: true })
  await expect(undo).toBeHidden()

  await nameInput(page).pressSequentially("سامي", { delay: 30 })
  await expect(canvas(page)).toContainText("سامي")
  await page.waitForTimeout(700)

  await undo.click()
  await expect(nameInput(page)).toHaveValue("")
  await expect(canvas(page)).not.toContainText("سامي")

  await redo.click()
  await expect(nameInput(page)).toHaveValue("سامي")
})

test("اختصار Ctrl+Z يعمل خارج حقول النص", async ({ page }) => {
  await nameInput(page).fill("سامي")
  await page.waitForTimeout(700)
  await page.locator("h3, h2").first().click()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await page.keyboard.press("Control+KeyZ")
  await expect(nameInput(page)).toHaveValue("")
})

test("الحفظ التلقائي يستعيد النعوة، ونعوة جديدة تفرّغها", async ({ page }) => {
  await nameInput(page).fill("اختبار الاستعادة")
  await page.waitForTimeout(500)
  await page.reload()
  await page.waitForLoadState("networkidle")
  await expect(nameInput(page)).toHaveValue("اختبار الاستعادة")

  await page.getByRole("button", { name: "نعوة جديدة" }).click()
  await expect(nameInput(page)).toHaveValue("")
  await expect(page.getByRole("button", { name: "تراجع" })).toBeHidden()
})

test("زر نعوة جديدة يفرّغ النعوة ويبقى المسح بعد إعادة الفتح", async ({ page }) => {
  const clear = page.getByRole("button", { name: "نعوة جديدة" })
  await expect(clear).toBeDisabled()

  await nameInput(page).fill("نعوة سابقة")
  await page.waitForTimeout(500)
  await clear.click()
  await expect(nameInput(page)).toHaveValue("")
  await expect(clear).toBeDisabled()

  await page.reload()
  await page.waitForLoadState("networkidle")
  await page.waitForTimeout(400)
  await expect(nameInput(page)).toHaveValue("")

  await page.getByRole("button", { name: "النعوات السابقة" }).click()
  await expect(page.getByRole("dialog", { name: "النعوات السابقة" })).toContainText("نعوة سابقة")
})

test("قسم القالب يعرض بقية القوالب بنعوة المستخدم ويخفي القالب الحالي", async ({ page }) => {
  await nameInput(page).fill("اسم حقيقي للمعاينة")
  const previews = page.locator('[id^="template-preview-"]:visible')
  await expect(previews).toHaveCount(6)
  for (let i = 0; i < 6; i++) await expect(previews.nth(i)).toContainText("اسم حقيقي للمعاينة")
})

test("فوتر المطبعة سطر واحد بنحو ٨٠٪ من العرض، قصيراً كان نصه أو طويلاً", async ({ page }) => {
  const line = canvas(page).locator("[data-fit-line]")
  const fill = async () =>
    line.evaluate((node) => {
      const el = node as HTMLElement
      const box = el.parentElement as HTMLElement
      return { ratio: el.offsetWidth / box.clientWidth, oneLine: el.offsetHeight < parseFloat(getComputedStyle(el).lineHeight) * 1.5 }
    })

  await expect.poll(async () => (await fill()).ratio, { timeout: 10_000 }).toBeGreaterThan(0.72)
  expect((await fill()).ratio).toBeLessThanOrEqual(0.82)
  expect((await fill()).oneLine).toBe(true)

  const footerSettings = page.locator("div.mt-3:visible", { hasText: "نص فوتر المطبعة" })
  await footerSettings.getByText("تخصيص", { exact: true }).click()
  for (const text of ["نص طويل جداً في الفوتر ".repeat(20), "مشروع خيري"]) {
    await footerSettings.locator("textarea").fill(text)
    await expect(line).toHaveText(text)
    await expect.poll(async () => (await fill()).ratio, { timeout: 10_000 }).toBeLessThanOrEqual(1)
    expect((await fill()).oneLine).toBe(true)
  }
})

test("تنبيه الخط الصغير يظهر مع المحتوى الكثيف", async ({ page }) => {
  const sons = relativeCard(page, 2)
  await sons.getByRole("button", { name: "لصق عدة أسماء" }).click()
  const names = Array.from({ length: 260 }, (_, i) => `محمد عبد الرحمن الاختبار الطويل عائلة${i % 9}`).join("\n")
  await sons.getByLabel("أسماء متعددة").fill(names)
  await sons.getByRole("button", { name: "إضافة الأسماء" }).click()

  await expect(page.locator("p[role=status]:visible")).toContainText(/(أقل من ١٢|أطول من صفحة)/, { timeout: 15_000 })
})

test("المعاينة تعرض الصفحة كاملة بلا تمرير داخلي", async ({ page }) => {
  const box = await canvas(page).boundingBox()
  expect(box).not.toBeNull()
  expect(box!.y + box!.height).toBeLessThanOrEqual(page.viewportSize()!.height)
})

test("نعوة جديدة: تواريخ اليوم والتفاصيل الإضافية مفعّلة", async ({ page }) => {
  const today = await page.evaluate(() => new Date().toLocaleDateString("en-CA"))
  const plusDays = (days: number) => new Date(Date.parse(today) + days * 86_400_000).toISOString().slice(0, 10)

  await expect(fieldAfterLabel(page, "تاريخ الصلاة والدفن")).toHaveValue(today)
  await expect(fieldAfterLabel(page, "اليوم الأول")).toHaveValue(plusDays(1))
  await expect(fieldAfterLabel(page, "اليوم الثاني")).toHaveValue(plusDays(2))
  await expect(page.getByLabel("نفس المكان للرجال والنساء").locator("visible=true")).toBeChecked()
  // التواريخ الافتراضية وحدها لا تجعل النعوة "غير فارغة".
  await expect(page.getByRole("button", { name: "نعوة جديدة" })).toBeDisabled()

  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await expect(fieldAfterLabel(page, "تاريخ الوفاة")).toHaveValue(today)
})

test("التعزية: القاعة والمكان والوقت تُطبع مع أيامها", async ({ page }) => {
  await fieldAfterLabel(page, "اسم القاعة (اختياري)").fill("قاعة الاختبار")
  await fieldAfterLabel(page, "مكان التعزية").fill("مسجد الاختبار")
  await page.getByLabel("وقت التعزية للرجال والنساء").locator("visible=true").selectOption("بعد صلاة العصر")
  await expect(canvas(page)).toContainText(/للرجال والنساء: يومي .+ بعد صلاة العصر في قاعة الاختبار، مسجد الاختبار/)
})

test("الفئة المضافة تأخذ موضعها الأساسي لا آخر القائمة", async ({ page }) => {
  const add = page.locator("select:visible").filter({ hasText: "إضافة فئة قرابة" })
  await expect(add).not.toContainText("أزواج شقيقاته")
  for (const label of ["فئة مخصّصة", "أحفاده", "أخواله"]) await add.selectOption({ label })

  await expect(page.locator('button[aria-label="ترتيب فئة القرابة"]:visible + span')).toHaveText([
    "الوالدين", "أرملته", "ولده", "ابنته", "شقيقه", "شقيقته", "خاله", "حفيده", "أقارب",
  ])
})

test("فقيدة لها زوج: تاريخ الوفاة يُطبع بعد سطر الزوج", async ({ page }) => {
  await page.getByRole("button", { name: "أنثى", exact: true }).click()
  await fieldAfterLabel(page, "اسم الزوج").fill("كمال اختبار")
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  await expect(canvas(page)).toContainText("زوجة كمال اختبار، المتوفاة بتاريخ")
})

test("بداية التشييع الجاهزة لا تُطبع وحدها وتتبع جنس الفقيد", async ({ page }) => {
  const field = fieldAfterLabel(page, "من أين سيُشيَّع الجثمان")
  await field.focus()
  await expect(field).toHaveValue("منزله الكائن في محلة ")
  await expect(canvas(page)).not.toContainText("سيُشيَّع")
  await page.keyboard.press("Tab")
  await expect(field).toHaveValue("")

  await field.focus()
  await page.keyboard.press("End")
  await page.keyboard.type("المزرعة")
  await page.getByPlaceholder(/^تُقبل التعازي/).locator("visible=true").focus()
  await page.getByRole("button", { name: "أنثى", exact: true }).click()
  await expect(canvas(page)).toContainText("سيُشيَّع الجثمان من منزلها الكائن في محلة المزرعة")
  await expect(canvas(page)).toContainText("في منزل الفقيدة")
})

test("كشف المكان لا يكتب فوق ما كتبه المستخدم أثناء الانتظار", async ({ page }) => {
  await page.route("https://ipapi.co/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800))
    await route.fulfill({ json: { city: "Tripoli", country_name: "Lebanon" } })
  })
  await page.getByText("إظهار تاريخ ومكان الوفاة في النعوة").click()
  const place = fieldAfterLabel(page, "مكان وفاة (اختياري)")
  const detected = page.waitForResponse("https://ipapi.co/**")
  await place.focus()
  await place.fill("باريس")
  await detected
  await page.waitForTimeout(200)
  await expect(place).toHaveValue("باريس")
})

test("الوالدان: الإضافة تعيد الناقص منهما فقط", async ({ page }) => {
  const parents = relativeCard(page, 0)
  await expect(parents.getByRole("button", { name: "إضافة اسم" })).toHaveCount(0)
  await parents.getByRole("button", { name: "حذف الاسم" }).last().click()
  await parents.getByRole("button", { name: "إضافة اسم" }).click()
  await parents.locator('input[placeholder="اسم الأم"]').fill("هدى كرم")
  await expect(canvas(page)).toContainText("والدته:")
})

test("صورة لا يقدر المتصفح على عرضها تُرفض برسالة، والصالحة الكبيرة تُصغَّر", async ({ page }) => {
  const input = page.locator('input[type="file"][accept="image/*"]').first()
  await input.setInputFiles({ name: "IMG.heic", mimeType: "image/heic", buffer: Buffer.from("ليست صورة") })
  await expect(page.getByRole("alert").filter({ hasText: "تعذّر فتح هذه الصورة" }).first()).toBeVisible()

  const base64 = await page.evaluate(() => {
    const c = document.createElement("canvas")
    c.width = 4000
    c.height = 3000
    c.getContext("2d")!.fillRect(0, 0, 4000, 3000)
    return c.toDataURL("image/jpeg").split(",")[1]
  })
  const photo = { name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from(base64, "base64") }
  await input.setInputFiles(photo)
  const cropped = page.getByAltText("معاينة صورة الفقيد").first()
  await expect.poll(() => cropped.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(2400)
  await expect(page.getByText("تعذّر فتح هذه الصورة")).toHaveCount(0)

  // الصورة نفسها تُقبل ثانية بعد حذفها.
  await page.getByRole("button", { name: "حذف الصورة" }).first().click()
  await expect(cropped).toHaveCount(0)
  await input.setInputFiles(photo)
  await expect(cropped).toBeVisible()
})

test("التراجع عن تخصيص نص يعيد مفتاح التخصيص إلى حالته", async ({ page }) => {
  const toggle = page.getByLabel("تخصيص").locator("visible=true").first()
  await toggle.click()
  await expect(toggle).toBeChecked()
  await page.waitForTimeout(700)
  await page.getByRole("button", { name: "تراجع" }).click()
  await expect(toggle).not.toBeChecked()
})

async function pasteAndFill(page: Page) {
  await page.locator("button:visible", { hasText: "لصق نص نعوة كامل" }).click()
  await page.getByLabel("نص النعوة").fill(PASTED_MESSAGE)
  await page.getByRole("button", { name: "تعبئة الحقول المحددة" }).click()
}

test("لصق نص كامل على سطح المكتب يملأ الحقول ويُتراجع عنه بخطوة واحدة", async ({ page }) => {
  await pasteAndFill(page)
  await expect(nameInput(page)).toHaveValue("سامر اختبار النجار")
  await expect(prayerInput(page)).toHaveValue("مسجد الرحمة")
  await expect(page.locator("p:visible", { hasText: "المعلومات الأساسية مكتملة" })).toBeVisible()
  await page.getByRole("button", { name: "تراجع" }).click()
  await expect(nameInput(page)).toHaveValue("")
  await expect(prayerInput(page)).toHaveValue("")
})

test("النقر على سطر في المعاينة يضع المؤشر في حقله", async ({ page }) => {
  await pasteAndFill(page)
  await canvas(page).locator('[data-edit-field="name"]').click()
  await expect(nameInput(page)).toBeFocused()
  await canvas(page).locator('[data-edit-field="prayerLocation"]').first().click()
  await expect(prayerInput(page)).toBeFocused()
  await expect(prayerInput(page)).toBeInViewport()
})

test("كل كتلة في المعاينة لها قسم ظاهر في النموذج", async ({ page }) => {
  await pasteAndFill(page)
  await page.getByLabel("إظهار تاريخ ومكان الوفاة في النعوة").locator("visible=true").check()
  const orphans = await canvas(page).evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("[data-edit]")]
      .map((el) => el.dataset.edit!)
      .filter((id) => ![...document.querySelectorAll(`[data-section="${id}"]`)].some((el) => el.getClientRects().length > 0))
  )
  expect(orphans).toEqual([])
})

test("تاريخ الوفاة ظاهر دائماً وأيام التعزية تتبعه", async ({ page }) => {
  await page.locator('[data-section="static:death-date"]:visible input[type=date]').fill("2026-03-10")
  await page.locator('[data-section="static:prayer-burial"]:visible input[type=date]').fill("2026-03-10")
  await page.locator('[data-field="condolencesMen"]:visible input:not([type=date])').first().fill("قاعة الاختبار")
  await expect(canvas(page)).toContainText("الأربعاء ١١ والخميس ١٢ آذار")
})

test("ترتيب الفئات بالسحب يبقى بعد إعادة الفتح، وزر واحد يعيد الترتيب التلقائي", async ({ page }) => {
  await openSavedObituary(page, { ...DENSE_OBITUARY, relatives: DENSE_OBITUARY.relatives.slice(0, 3) })
  const titles = page.locator('button[aria-label="ترتيب فئة القرابة"]:visible + span')
  const restore = page.getByRole("button", { name: "العودة إلى الترتيب التلقائي" })
  await expect(titles).toHaveText(["الوالدين", "أرملته", "بناته"])
  await expect(restore).toHaveCount(0)

  const handles = page.locator('button[aria-label="ترتيب فئة القرابة"]:visible')
  await handles.nth(2).scrollIntoViewIfNeeded()
  const from = (await handles.nth(2).boundingBox())!
  const to = (await handles.nth(1).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y - 10, { steps: 12 })
  await page.mouse.up()
  await expect(titles).toHaveText(["الوالدين", "بناته", "أرملته"])

  await page.waitForTimeout(500)
  await openEditor(page)
  await expect(titles).toHaveText(["الوالدين", "بناته", "أرملته"])
  await restore.click()
  await expect(titles).toHaveText(["الوالدين", "أرملته", "بناته"])
  await expect(restore).toHaveCount(0)
})

test("صورة الفقيد مع نص كثيف: الصفحة تستقر بلا فيض والكتابة تستجيب", async ({ page }) => {
  const photoDataUrl = await page.evaluate(() => {
    const c = document.createElement("canvas")
    c.width = 300
    c.height = 400
    c.getContext("2d")!.fillRect(0, 0, 300, 400)
    return c.toDataURL("image/jpeg")
  })
  await openSavedObituary(page, { ...DENSE_OBITUARY, deceased: { ...DENSE_OBITUARY.deceased, photoDataUrl } })
  const photo = canvas(page).locator('[data-edit="static:photo"]')
  await expect(photo).toBeVisible()
  const fit = await pageFit(canvas(page))
  expect(fit.overflowPx).toBeLessThanOrEqual(0)
  expect(fit.freePx).toBeLessThan(40)
  // الصورة تصغر مع النص، لكن ليس تحت ٦٠٪ من ارتفاعها (٣٧٨px).
  expect(await photo.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(226)

  await nameInput(page).fill("اسم جديد للاختبار")
  await expect(canvas(page)).toContainText("اسم جديد للاختبار", { timeout: 3_000 })
})

/** نعوة تكبر فيها الصفحة فتنكسر جمل المربع: أماكن طويلة وخط عريض. */
const LONG_BOX_OBITUARY = {
  ...DENSE_OBITUARY,
  bodyFontFamily: "var(--font-tajawal)",
  funeral: {
    ...DENSE_OBITUARY.funeral,
    funeralBoxBold: true,
    prayerTimeNote: "بعد صلاة العصر",
    burialLocation: "جبانة الاختبار الاولى (المدافن الجديدة)",
    condolencesGeneral: "تُقبل التعازي قبل الدفن وبعده في منزل الفقيد بناية الاختبار (المدينة الرياضية) طابق الخامس",
    condolencesMenDetails: { venue: "مسجد الاختبار", hallName: "قاعة الاختبار الكبيرة", timeNote: "بعد صلاة العصر" },
  },
}

test("نص المربع يُصغَّر ليأخذ أسطراً أقل، وزواياه مستديرة، والصفحة تبقى ممتلئة", async ({ page }) => {
  await openSavedObituary(page, LONG_BOX_OBITUARY)
  const box = await canvas(page).evaluate((root) => {
    const content = root.children[1] as HTMLElement
    const lines = () =>
      Array.from(root.querySelectorAll<HTMLElement>("[data-fit-box] p")).map((p) => Math.round(p.offsetHeight / parseFloat(getComputedStyle(p).lineHeight)))
    const fitted = lines()
    const scale = content.style.getPropertyValue("--fit-box")
    content.style.setProperty("--fit-box", "1")
    const unfitted = lines()
    content.style.setProperty("--fit-box", scale)
    const funeral = root.querySelector<HTMLElement>("[data-fit-box]")!
    return { fitted, unfitted, scale: Number(scale), fontPx: parseFloat(getComputedStyle(funeral).fontSize), radius: parseFloat(getComputedStyle(funeral.parentElement!).borderRadius) }
  })
  const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0)
  expect(sum(box.fitted)).toBeLessThan(sum(box.unfitted))
  expect(box.fontPx).toBeGreaterThanOrEqual(11.9)
  expect(box.radius).toBeGreaterThanOrEqual(16)
  const fit = await pageFit(canvas(page))
  expect(fit.overflowPx).toBeLessThanOrEqual(0)
  expect(fit.freePx).toBeLessThan(40)
})

test("Enter بعد اسم القريب يضيف سطراً وينقل المؤشر إليه، ولا يضيف بعد اسم فارغ", async ({ page }) => {
  await openEditor(page)
  const names = relativeCard(page, 2).getByPlaceholder("الاسم", { exact: true })
  await names.first().press("Enter")
  await expect(names).toHaveCount(1)
  await names.first().fill("خالد")
  await names.first().press("Enter")
  await expect(names).toHaveCount(2)
  await expect(names.nth(1)).toBeFocused()
  await page.keyboard.type("وليد")
  await expect(canvas(page)).toContainText("خالد ووليد")
  await names.first().press("Enter")
  await expect(names.nth(1)).toBeFocused()
  await expect(names).toHaveCount(2)
})

test("إلغاء زر الزوجة يحذف اسمها من النعوة، وإعادته تسترجعه", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  const card = page.locator('[data-section="relative:brothers"]:visible')
  const toggle = card.getByRole("switch", { name: "زوجة", exact: true }).first()
  await expect(canvas(page)).toContainText("رولا العوني")
  await toggle.click()
  await expect(canvas(page)).not.toContainText("رولا")
  await expect(canvas(page)).toContainText("ريم جابر")
  await toggle.click()
  await expect(canvas(page)).toContainText("رولا العوني")
})

test("نسخ تعزية الرجال إلى النساء ثم تعديل المختلف", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await page.getByRole("checkbox", { name: "نفس المكان للرجال والنساء" }).uncheck()
  await page.getByRole("button", { name: "نسخ من تعزية الرجال" }).click()
  const women = page.getByRole("group", { name: "تعزية النساء" })
  await expect(women.getByLabel("اسم القاعة (اختياري)")).toHaveValue("القاعة الكبرى")
  await women.getByLabel("اسم القاعة (اختياري)").fill("قاعة النساء")
  await expect(canvas(page)).toContainText(/للنساء: .*قاعة النساء، مسجد الاختبار/)
  await expect(canvas(page)).toContainText(/للرجال: .*القاعة الكبرى، مسجد الاختبار/)
})

test("النقرة الأولى بعد كتابة اسم شخص آخر لا تضيع مع ظهور الرسالة", async ({ page }) => {
  await openEditor(page)
  await nameInput(page).fill("محمود اختبار شهاب")
  await prayerInput(page).click()
  await nameInput(page).fill("هدى تجربة درويش")
  await page.evaluate(() => window.scrollTo(0, 0))
  const female = page.getByRole("button", { name: "أنثى", exact: true }).locator("visible=true").first()
  const before = (await female.boundingBox())!
  // نقرة بشرية: بين الضغط والإفلات وقت يكفي لإعادة الرسم.
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(90)
  await page.mouse.up()
  await expect(page.getByRole("button", { name: "هذا تصحيح للاسم فقط" })).toBeVisible()
  await expect(canvas(page)).toContainText("جثمانها")
})

test("«نعوة جديدة» مباشرة بعد كتابة اسم شخص آخر تُبقي النعوتين", async ({ page }) => {
  await openEditor(page)
  await nameInput(page).fill("محمود اختبار شهاب")
  await prayerInput(page).click()
  await nameInput(page).fill("خالد تجربة درويش")
  await page.waitForTimeout(400)
  await page.getByRole("button", { name: "نعوة جديدة" }).click()
  await page.getByRole("button", { name: "النعوات السابقة" }).click()
  await expect(page.getByText("محمود اختبار شهاب").first()).toBeVisible()
  await expect(page.getByText("خالد تجربة درويش").first()).toBeVisible()
})

test("العودة إلى تبويب قديم تعرض ما عُدّل في التبويب الأحدث", async ({ page, context }) => {
  await openEditor(page)
  await nameInput(page).fill("محمود اختبار شهاب")
  await page.waitForTimeout(500)
  const newer = await context.newPage()
  await openEditor(newer)
  await prayerInput(newer).fill("مسجد التبويب الأحدث")
  await newer.waitForTimeout(500)
  // التبويبات في Playwright ظاهرة كلها دائماً، فيُحاكى حدث العودة.
  await page.evaluate(() => window.dispatchEvent(new Event("focus")))
  await expect(prayerInput(page)).toHaveValue("مسجد التبويب الأحدث")
  await expect(nameInput(page)).toHaveValue("محمود اختبار شهاب")
})

test("البحث عن بلد الأصل لا يتأثر بالهمزات، والاختيار يمكن مسحه", async ({ page }) => {
  await openEditor(page)
  const section = page.locator('[data-section="static:birth-info"]:visible')
  await section.getByRole("checkbox").first().check()
  await section.locator("button:has(svg)").last().click()
  await page.getByPlaceholder("ابحث عن دولة…").locator("visible=true").fill("الامارات")
  await section.getByRole("button", { name: /الإمارات/ }).click()
  await expect(canvas(page)).toContainText("من مواليد الإمارات")
  await section.getByRole("button", { name: /الإمارات/ }).click()
  await section.getByRole("button", { name: "بلا تحديد" }).click()
  await expect(canvas(page)).not.toContainText("من مواليد")
})

test("اللقب يُطبع تحت الاسم بخط أصغر، ومع الصورة الجانبية يبقى سطر الوفاة تحت الاسم", async ({ page }) => {
  const photoDataUrl = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
  await openSavedObituary(page, { ...DENSE_OBITUARY, deceased: { ...DENSE_OBITUARY.deceased, photoDataUrl, photoSideBySide: true } })
  await page.locator('[data-field="nickname"]:visible input').fill("أبو سالم")
  const block = (field: string) => canvas(page).locator(`[data-edit-field="${field}"]`)
  const nickname = block("nickname")
  await expect(nickname).toHaveText("أبو سالم")
  await page.waitForTimeout(500)

  const fontSize = (field: string) => block(field).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(await fontSize("nickname")).toBeLessThan((await fontSize("name")) * 0.7)
  const [name, nick, death, photo] = await Promise.all(
    [block("name"), nickname, block("deathDate"), canvas(page).locator('[data-edit="static:photo"]')].map(async (el) => (await el.boundingBox())!)
  )
  expect(nick.y).toBeGreaterThanOrEqual(name.y + name.height - 1)
  expect(death.y).toBeGreaterThanOrEqual(nick.y + nick.height - 1)
  // الصورة إلى اليسار، وسطر الوفاة بجانبها لا تحتها.
  expect(death.x).toBeGreaterThanOrEqual(photo.x + photo.width)
  expect(death.y).toBeLessThan(photo.y + photo.height)
  expect((await pageFit(canvas(page))).overflowPx).toBeLessThanOrEqual(0)

  await nickname.click()
  await expect(page.locator('[data-field="nickname"]:visible input')).toBeFocused()
})
