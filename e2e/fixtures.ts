import { test as base, expect, type Locator, type Page } from "@playwright/test"

export const PUBLIC_ID = "test-public-id-1234567890"

export interface ApiCalls {
  archive: number
  stats: number
}

/** كل اختبار يعترض نقاط الكتابة والخدمة الخارجية، فلا يغادر الجهاز أي طلب. */
export const test = base.extend<{ calls: ApiCalls; newVisitor: boolean }>({
  /** زائر جديد لم يقرّر بعد في شريط الموافقة على التحليلات. */
  newVisitor: [false, { option: true }],
  calls: [
    async ({ page, newVisitor }, use) => {
      const calls: ApiCalls = { archive: 0, stats: 0 }
      await page.route("**/api/archive", (route) => {
        calls.archive++
        return route.fulfill({ json: { ok: true, publicId: PUBLIC_ID } })
      })
      await page.route("**/api/stats/increment", (route) => {
        calls.stats++
        return route.fulfill({ json: { ok: true } })
      })
      await page.route("https://ipapi.co/**", (route) => route.fulfill({ json: {} }))
      await page.route(/googletagmanager\.com|google-analytics\.com/, (route) => route.abort())
      if (!newVisitor) await page.addInitScript(() => localStorage.setItem("analytics-consent", "denied"))
      await use(calls)
    },
    { auto: true },
  ],
})

export { expect }

export async function openEditor(page: Page) {
  await page.goto("/create")
  await page.waitForLoadState("networkidle")
  // استعادة المسودة تعيد تركيب المحرر بعد الترطيب، فالكتابة قبلها تضيع.
  await page.waitForTimeout(400)
}

export const canvas = (page: Page) => page.locator("#obituary-canvas")
export const nameInput = (page: Page) => page.locator('input[placeholder="محمود محمد شهاب"]:visible')
export const prayerInput = (page: Page) => page.locator('input[placeholder="مسجد الشهداء"]:visible')

/** بطاقة فئة قرابة بترتيبها الظاهر: الوالدين، أرملته، ولده، ابنته، شقيقه، شقيقته. */
export function relativeCard(page: Page, index: number): Locator {
  return page.locator('button[aria-label="حذف فئة القرابة"]:visible').nth(index).locator("xpath=ancestor::*[.//input][1]")
}

export function fieldAfterLabel(page: Page, label: string): Locator {
  return page.locator(`label:visible:text-is("${label}")`).locator("xpath=following::input[1]")
}

export async function fillCompleteObituary(page: Page, name = "محمود اختبار شهاب") {
  await nameInput(page).fill(name)
  await prayerInput(page).fill("مسجد الاختبار")
}

/** رسالة عائلة مختلقة بالشكل الذي يصل عبر واتساب. */
export const PASTED_MESSAGE = `إنّا لله وإنّا إليه راجعون
انتقل إلى رحمة الله تعالى
المرحوم الحاج سامر اختبار النجار
زوجته: هدى علي درويش
أولاده: خالد ووليد
يصلى على جثمانه بعد صلاة العصر في مسجد الرحمة ويوارى الثرى في جبانة الاختبار
تقبل التعازي قبل الدفن وبعده في منزل الفقيد
للاستفسار: 70123456`

const person = (name: string, extra: object = {}) => ({ id: name, name, isDeceased: false, gender: "male", ...extra })
const group = (categoryKey: string, ...members: ReturnType<typeof person>[]) => ({ id: categoryKey, categoryKey, members })

/** نعوة كثيفة مختلقة بترتيب فئات قديم: عدلاؤه قبل أخواله. */
export const DENSE_OBITUARY = {
  deceased: {
    gender: "male", name: "يوسف اختبار نوري", honorific: "الحاج", deathDateISO: "2026-12-19", hijriOffsetDays: 0, country: "لبنان",
    hasBasmala: true, hasInnaLillah: true, quranVerseId: "fajr-27-30", showDeathInfo: true, deathPlaceNote: "بيروت فجر يوم السبت بعد صلاة الفجر",
  },
  funeral: {
    prayerLocation: "مسجد الاختبار (الجامعة العربية)", prayerTimeNote: "العصر", burialDateISO: "2026-12-19", burialLocation: "جبانة الاختبار",
    printFooterEnabled: true, condolencesShared: true, condolencesGeneral: "تُقبل التعازي قبل الدفن وبعده في منزل الفقيد",
    condolencesMenDetails: { venue: "مسجد الاختبار", hallName: "القاعة الكبرى", timeNote: "بعد صلاة العصر" }, condolencesWomenDetails: {},
  },
  relatives: [
    group("parents", person("سالم عمر نوري", { isDeceased: true }), person("هناء الساحلي", { gender: "female" })),
    group("wives", person("مريم غسان سنابل", { gender: "female" })),
    group("daughters", person("ليا", { gender: "female" }), person("ماريا", { gender: "female" })),
    group("brothers", person("فادي", { spouseName: "رولا العوني" }), person("وليد", { spouseName: "ريم جابر" }), person("فراس")),
    group("sisters", person("رانية نوري", { gender: "female" })),
    group("co_inlaws", person("ربيع كرم", { spouseName: "غنى سنابل" }), person("مصطفى الحلبي", { spouseName: "سارة سنابل" })),
    group("aunts_paternal", person("سهام", { gender: "female", spouseName: "حسن عياش" })),
    group("uncles_maternal", person("غازي"), person("فيصل"), person("فاروق"), person("هلال"), person("نبيه"), person("طلال")),
    group("aunts_maternal", person("منى الساحلي", { gender: "female", spouseName: "عاصم بدران" })),
  ],
  format: { numerals: "western", months: "levantine", dateOrder: "gregorian-first" },
  templateId: "olive-calm",
}

/** يفتح المحرر على نعوة محفوظة مسبقاً في المتصفح، كما يعود إليها مستخدم سابق. */
export async function openSavedObituary(page: Page, data: object) {
  await page.goto("/about")
  await page.evaluate(async (saved) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("naawah-obituaries", 1)
      request.onupgradeneeded = () => request.result.createObjectStore("obituaries", { keyPath: "id" })
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const transaction = db.transaction("obituaries", "readwrite")
    transaction.objectStore("obituaries").put({ id: "saved-test", data: saved, lastUsedAt: Date.now() })
    await new Promise((resolve) => (transaction.oncomplete = resolve))
    db.close()
  }, data)
  await openEditor(page)
}

/** مقاسات صفحة النعوة كما استقر عليها الملء التلقائي. */
export function pageFit(canvasLocator: Locator) {
  return canvasLocator.evaluate((page) => {
    const content = page.children[1] as HTMLElement
    const blocks = Array.from(content.firstElementChild!.children) as HTMLElement[]
    const [beforeLast, last] = blocks.slice(-2)
    return {
      fontPx: parseFloat(content.style.fontSize),
      overflowPx: content.scrollHeight - page.clientHeight,
      freePx: last.offsetTop - beforeLast.offsetTop - beforeLast.offsetHeight,
    }
  })
}
