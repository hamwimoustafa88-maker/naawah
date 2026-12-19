import { canvas, expect, fieldAfterLabel, nameInput, openEditor, relativeCard, test } from "./fixtures"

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
  await expect(undo).toBeDisabled()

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

  await page.getByRole("button", { name: "نعواتي المحفوظة" }).click()
  await page.getByRole("button", { name: "نعوة جديدة" }).click()
  await expect(nameInput(page)).toHaveValue("")
  await expect(page.getByRole("button", { name: "تراجع" })).toBeDisabled()
})

test("زر الوضع الافتراضي يفرّغ النعوة ويبقى المسح بعد إعادة الفتح", async ({ page }) => {
  const clear = page.getByRole("button", { name: "العودة إلى الوضع الافتراضي" })
  await expect(clear).toHaveCount(0)

  await nameInput(page).fill("نعوة سابقة")
  await page.waitForTimeout(500)
  await clear.click()
  await expect(nameInput(page)).toHaveValue("")
  await expect(clear).toHaveCount(0)

  await page.reload()
  await page.waitForLoadState("networkidle")
  await page.waitForTimeout(400)
  await expect(nameInput(page)).toHaveValue("")

  await page.getByRole("button", { name: "نعواتي المحفوظة" }).click()
  await expect(page.getByRole("dialog", { name: "نعواتي المحفوظة" })).toContainText("نعوة سابقة")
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
      return { ratio: el.offsetWidth / box.clientWidth, oneLine: el.offsetHeight < parseFloat(getComputedStyle(el).fontSize) * 2.5 }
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
  await expect(page.getByRole("button", { name: "العودة إلى الوضع الافتراضي" })).toHaveCount(0)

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
