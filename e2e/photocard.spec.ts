import { readFile } from "node:fs/promises"
import type { Page } from "@playwright/test"
import { DENSE_OBITUARY, expect, openEditor, openSavedObituary, test } from "./fixtures"

const studio = (page: Page) => page.getByRole("dialog", { name: "بطاقة بصورة الفقيد" })
const item = (page: Page, id: string) => page.locator(`[data-card-item="${id}"]`)
const openCard = async (page: Page) => {
  await page.locator('button:visible:has-text("بطاقة بصورة الفقيد للمشاركة")').click()
  await expect(studio(page)).toBeVisible()
}

async function dragBy(page: Page, id: string, x: number, y: number) {
  const box = (await item(page, id).boundingBox())!
  const [startX, startY] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(startX + x, startY + y, { steps: 6 })
  await page.mouse.up()
}

test("سحب النص والصورة يُحفظ بعد إعادة الفتح ويُلغى بالتراجع", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  await page.getByLabel("صورة البطاقة").setInputFiles("e2e/files/photo.webp")
  await expect(item(page, "photo")).toBeVisible()
  await page.waitForTimeout(700)

  const nameBefore = (await item(page, "name").boundingBox())!
  const introBefore = (await item(page, "intro").boundingBox())!
  await dragBy(page, "name", 90, 70)
  const nameAfter = (await item(page, "name").boundingBox())!
  expect(nameAfter.x - nameBefore.x).toBeCloseTo(90, -1)
  expect(nameAfter.y - nameBefore.y).toBeCloseTo(70, -1)
  // تحريك عنصر لا يزيح غيره.
  expect((await item(page, "intro").boundingBox())!.y).toBeCloseTo(introBefore.y, 0)

  await page.waitForTimeout(700)
  const photoBefore = (await item(page, "photo").boundingBox())!
  await dragBy(page, "photo", -80, 40)
  const photoAfter = (await item(page, "photo").boundingBox())!
  expect(photoAfter.x - photoBefore.x).toBeCloseTo(-80, -1)

  await studio(page).getByRole("button", { name: "تراجع" }).click()
  await expect.poll(async () => (await item(page, "photo").boundingBox())!.x).toBeCloseTo(photoBefore.x, 0)
  expect((await item(page, "name").boundingBox())!.x).toBeCloseTo(nameAfter.x, 0)

  await page.waitForTimeout(1500)
  await openEditor(page)
  await openCard(page)
  await expect(item(page, "photo")).toBeVisible()
  expect((await item(page, "name").boundingBox())!.x).toBeCloseTo(nameAfter.x, 0)

  await item(page, "name").click()
  await studio(page).getByRole("button", { name: "إعادة إلى مكانه" }).click()
  await expect.poll(async () => (await item(page, "name").boundingBox())!.x).toBeCloseTo(nameBefore.x, 0)
})

test("المخطوطة تُسحب بالفأرة رسمةً كانت أو كتابة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  // الضغط على الرسمة نفسها: كان المتصفح يبدأ سحب ملفها فيتوقف العنصر بعد بضعة بكسلات.
  for (const verse of ["كل نفس ذائقة الموت", "نفس مطمئنة"]) {
    await item(page, "verse").click()
    await studio(page).getByRole("button", { name: verse }).click()
    await page.waitForTimeout(700)
    const before = (await item(page, "verse").boundingBox())!
    await dragBy(page, "verse", 60, 50)
    const after = (await item(page, "verse").boundingBox())!
    expect(after.x - before.x, verse).toBeCloseTo(60, -1)
    expect(after.y - before.y, verse).toBeCloseTo(50, -1)
  }
})

const TEMPLATES = ["الليلي الذهبي", "المحراب العاجي", "شريط الحداد", "الأبيض الهادئ", "الكحلي الجانبي", "الصورة الكاملة"]
const pickTemplate = async (page: Page, name: string) => {
  await studio(page).getByRole("button", { name: "شكل البطاقة", exact: true }).click()
  await studio(page).getByRole("button", { name, exact: true }).click()
  await expect(studio(page).getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true")
}

const corner = (page: Page, name: string) => page.locator(`[data-corner="${name}"] > div`)
async function dragCorner(page: Page, name: string, x: number, y: number) {
  const box = (await corner(page, name).boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + x, box.y + box.height / 2 + y, { steps: 6 })
  await page.mouse.up()
}

test("سحب الزاوية يكبّر العنصر من مكانه بلا إزاحة غيره، ويُحفظ ويُلغى", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  await expect(page.locator("[data-transform-box]")).toBeHidden()
  await studio(page).getByRole("button", { name: /^الصورة(?! الكاملة)/ }).click()
  await page.getByLabel("صورة البطاقة").setInputFiles("e2e/files/photo.webp")
  await expect(item(page, "photo")).toBeVisible()

  for (const id of ["name", "verse", "photo"]) {
    await item(page, id).click()
    await page.waitForTimeout(700)
    const before = (await item(page, id).boundingBox())!
    const title = await item(page, "title").boundingBox()
    // الزاوية السفلى اليسرى: العليا اليمنى تبقى مكانها.
    await dragCorner(page, "bottom-left", before.width * 0.2, -before.height * 0.2)
    const after = (await item(page, id).boundingBox())!
    expect(after.width / before.width, id).toBeCloseTo(0.8, 1)
    expect(after.height / before.height, id).toBeCloseTo(0.8, 1)
    expect(Math.abs(after.x + after.width - before.x - before.width), id).toBeLessThan(2)
    expect(Math.abs(after.y - before.y), id).toBeLessThan(2)
    expect(await item(page, "title").boundingBox(), id).toEqual(title)
    // المقبض يتبع العنصر.
    const handle = (await corner(page, "bottom-left").boundingBox())!
    expect(Math.abs(handle.x + handle.width / 2 - after.x), id).toBeLessThan(10)
    expect(Math.abs(handle.y + handle.height / 2 - after.y - after.height), id).toBeLessThan(10)

    await page.waitForTimeout(700)
    await studio(page).getByRole("button", { name: "تراجع" }).click()
    await expect.poll(async () => (await item(page, id).boundingBox())!.width, id).toBeCloseTo(before.width, 0)
  }

  await item(page, "name").click()
  await page.waitForTimeout(700)
  const original = (await item(page, "name").boundingBox())!
  await dragCorner(page, "top-left", -60, -40)
  const grown = (await item(page, "name").boundingBox())!
  expect(grown.width).toBeGreaterThan(original.width + 20)
  await page.waitForTimeout(1500)
  await openEditor(page)
  await openCard(page)
  await expect.poll(async () => (await item(page, "name").boundingBox())!.width).toBeCloseTo(grown.width, 0)
  await item(page, "name").click()
  await studio(page).getByRole("button", { name: "إعادة إلى مكانه وحجمه" }).click()
  await expect.poll(async () => (await item(page, "name").boundingBox())!.width).toBeCloseTo(original.width, 0)
})

test("الأشكال الستة: النصوص داخل البطاقة بلا تداخل، بصورة وبلا صورة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  for (const withPhoto of [false, true]) {
    if (withPhoto) {
      await studio(page).getByRole("button", { name: /^الصورة(?! الكاملة)/ }).click()
      await page.getByLabel("صورة البطاقة").setInputFiles("e2e/files/photo.webp")
      await expect(item(page, "photo")).toBeVisible()
    }
    for (const name of TEMPLATES) {
      await pickTemplate(page, name)
      const problems = await page.locator(".photo-card-stage").evaluate((stage) => {
        const card = stage.getBoundingClientRect()
        const boxes = [...stage.querySelectorAll("[data-card-item]")].map((el) => ({ id: el.getAttribute("data-card-item"), box: el.getBoundingClientRect() })).filter(({ id }) => id !== "photo")
        const outside = boxes.filter(({ box }) => box.left < card.left || box.right > card.right || box.top < card.top || box.bottom > card.bottom).map(({ id }) => `${id} خارج البطاقة`)
        const overlaps = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1).map((b) => `${a.id} فوق ${b.id}`))
        return [...outside, ...overlaps]
      })
      expect(problems, `${name} ${withPhoto ? "بصورة" : "بلا صورة"}`).toEqual([])
    }
  }
})

test("تبديل الشكل يُبقي النصوص، ويحفظ لكل شكل أماكنه", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  await item(page, "name").click()
  await studio(page).getByRole("textbox").fill("أبو سالم")
  await page.waitForTimeout(700)
  await dragBy(page, "name", 70, 60)
  const moved = (await item(page, "name").boundingBox())!

  await page.waitForTimeout(700)
  await pickTemplate(page, "الأبيض الهادئ")
  await expect(item(page, "name")).toHaveText("أبو سالم")
  const card = (await page.locator(".photo-card-stage").boundingBox())!
  const centered = (await item(page, "name").boundingBox())!
  expect(centered.x + centered.width / 2).toBeCloseTo(card.x + card.width / 2, -1)

  await page.waitForTimeout(1500)
  await openEditor(page)
  await openCard(page)
  await studio(page).getByRole("button", { name: "شكل البطاقة", exact: true }).click()
  await expect(studio(page).getByRole("button", { name: "الأبيض الهادئ", exact: true })).toHaveAttribute("aria-pressed", "true")
  await pickTemplate(page, "الليلي الذهبي")
  await expect(item(page, "name")).toHaveText("أبو سالم")
  expect((await item(page, "name").boundingBox())!.x).toBeCloseTo(moved.x, 0)

  await page.waitForTimeout(700)
  await pickTemplate(page, "المحراب العاجي")
  await studio(page).getByRole("button", { name: "تراجع" }).click()
  await expect(studio(page).getByRole("button", { name: "الليلي الذهبي", exact: true })).toHaveAttribute("aria-pressed", "true")
})

test("النص يبقى داخل البطاقة عند السحب خارجها، والأسهم تحرّكه", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  await dragBy(page, "dua", 900, 600)
  const card = (await page.locator(".photo-card-stage").boundingBox())!
  const dua = (await item(page, "dua").boundingBox())!
  expect(dua.x + dua.width).toBeLessThanOrEqual(card.x + card.width)
  expect(dua.y + dua.height).toBeLessThanOrEqual(card.y + card.height)

  // نص أطول وأكبر لا يدفع العنصر خارج البطاقة.
  await studio(page).getByRole("textbox").fill("اللهم اغفر له وارحمه\n".repeat(4).trim())
  await studio(page).getByRole("button", { name: "الحجم: أكبر" }).click()
  await expect.poll(async () => {
    const box = (await item(page, "dua").boundingBox())!
    return box.y + box.height - card.y - card.height
  }).toBeLessThanOrEqual(1)

  const before = (await item(page, "name").boundingBox())!
  await item(page, "name").focus()
  await page.keyboard.press("ArrowUp")
  await page.keyboard.press("ArrowUp")
  await expect.poll(async () => (await item(page, "name").boundingBox())!.y).toBeLessThan(before.y - 5)
})

test("نصوص البطاقة تتبع النعوة، وما يُكتب فيها لا يغيّر النعوة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  await expect(item(page, "title")).toHaveText("المرحوم الحاج")
  await expect(item(page, "funeral")).toHaveCount(0)

  await item(page, "name").click()
  await studio(page).getByRole("textbox").fill("أبو سالم")
  await expect(item(page, "name")).toHaveText("أبو سالم")
  await expect(page.locator("#obituary-canvas")).toContainText("يوسف اختبار نوري")
  await studio(page).getByRole("button", { name: "نص النعوة" }).click()
  await expect(item(page, "name")).toHaveText("يوسف اختبار نوري")

  await studio(page).getByRole("button", { name: /الصلاة والدفن/ }).click()
  await studio(page).getByRole("button", { name: "إظهار في البطاقة" }).click()
  await expect(item(page, "funeral")).toContainText("مسجد الاختبار")
  await studio(page).getByRole("button", { name: "العودة إلى التصميم الأصلي" }).click()
  await expect(item(page, "funeral")).toHaveCount(0)

  await page.keyboard.press("Escape")
  await expect(studio(page)).toHaveCount(0)
})

test("تحميل البطاقة صورة ٤:٥ بلا إطار التحديد، ولا تُؤرشف ولا تُحتسب", async ({ page, calls }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  const download = async () => {
    const event = page.waitForEvent("download")
    await studio(page).getByRole("button", { name: "تحميل" }).click()
    const file = await event
    expect(file.suggestedFilename()).toBe("النعوة الإلكترونية - يوسف اختبار نوري - بطاقة.jpg")
    const bytes = await readFile(await file.path())
    // الامتداد jpg يجب أن يطابق المحتوى.
    expect(bytes.subarray(0, 3).toString("hex")).toBe("ffd8ff")
    return bytes
  }
  // شكل فاتح: الخلفية التي يرسمها التصدير تتبع الشكل.
  await pickTemplate(page, "المحراب العاجي")
  await page.mouse.move(0, 0)
  const plain = await download()
  await item(page, "name").click()
  const selected = await download()

  const result = await page.evaluate(async (files) => {
    const pixels = await Promise.all(files.map(async (base64) => {
      const image = new Image()
      image.src = `data:image/jpeg;base64,${base64}`
      await image.decode()
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height })
      const context = canvas.getContext("2d")!
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, image.width, image.height)
    }))
    let different = 0
    for (let i = 0; i < pixels[0].data.length; i += 4) if (Math.abs(pixels[0].data[i] - pixels[1].data[i]) > 40) different++
    return { width: pixels[0].width, height: pixels[0].height, different, corner: [...pixels[0].data.slice(0, 3)].every((channel) => channel > 215) }
  }, [plain.toString("base64"), selected.toString("base64")])
  expect(result).toEqual({ width: 2160, height: 2700, different: 0, corner: true })
  await page.waitForTimeout(500)
  expect(calls).toEqual({ archive: 0, stats: 0 })
})

test("بطاقة بلا اسم تطلبه بدل التحميل", async ({ page }) => {
  await openEditor(page)
  await openCard(page)
  await studio(page).getByRole("button", { name: "تحميل" }).click()
  await expect(studio(page).getByRole("alert")).toHaveText("اكتب اسم الفقيد أولاً.")
  await expect(studio(page).getByRole("textbox")).toBeVisible()
})

test("المخطوطة تُبدَّل برسمة أخرى أو بكتابة حرّة", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  await expect(item(page, "verse").locator("img")).toHaveAttribute("src", /\/1\.svg$/)
  await item(page, "verse").click()
  await studio(page).getByRole("button", { name: "كل نفس ذائقة الموت" }).click()
  await expect(item(page, "verse").locator("img")).toHaveAttribute("src", /\/5\.svg$/)
  await studio(page).getByRole("button", { name: "نفس مطمئنة" }).click()
  await expect(item(page, "verse")).toContainText("دَارِ الْبَقَاءِ")

  await studio(page).getByRole("button", { name: "كتابة حرّة" }).click()
  await expect(studio(page).getByRole("textbox")).toBeFocused()
  await page.keyboard.type("رحمك الله يا أبي")
  await expect(item(page, "verse")).toHaveText("رحمك الله يا أبي")
  await expect(item(page, "verse").locator("img")).toHaveCount(0)
})

test("نص حرّ يُضاف ويُسحب ويُحفظ ويُحذف بلا إزاحة غيره", async ({ page }) => {
  await openSavedObituary(page, DENSE_OBITUARY)
  await openCard(page)
  const nameBefore = await item(page, "name").boundingBox()
  await studio(page).getByRole("button", { name: "إضافة نص حر" }).click()
  await expect(studio(page).getByRole("textbox")).toBeFocused()
  await page.keyboard.type("الفاتحة")
  await expect(item(page, "extra-1")).toHaveText("الفاتحة")
  expect(await item(page, "name").boundingBox()).toEqual(nameBefore)

  await studio(page).getByRole("button", { name: "إضافة نص حر" }).click()
  await page.keyboard.type("نص ثانٍ")
  const [first, second] = [(await item(page, "extra-1").boundingBox())!, (await item(page, "extra-2").boundingBox())!]
  expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 1)

  await dragBy(page, "extra-1", -120, -60)
  const moved = (await item(page, "extra-1").boundingBox())!
  expect(moved.x - first.x).toBeCloseTo(-120, -1)
  await page.waitForTimeout(1500)
  await openEditor(page)
  await openCard(page)
  expect((await item(page, "extra-1").boundingBox())!.x).toBeCloseTo(moved.x, 0)

  await item(page, "extra-2").click()
  await studio(page).getByRole("button", { name: "حذف النص" }).click()
  await expect(item(page, "extra-2")).toHaveCount(0)
  await expect(item(page, "extra-1")).toHaveText("الفاتحة")
  await studio(page).getByRole("button", { name: "تراجع" }).click()
  await expect(item(page, "extra-2")).toHaveText("نص ثانٍ")
})
