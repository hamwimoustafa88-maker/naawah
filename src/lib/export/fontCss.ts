// وضع Lockdown في iPhone يمنع خطوط الموقع في الصفحة ويسمح بها داخل صورة SVG التي ترسمها
// html-to-image: المعاينة بخط الهاتف والملف بخط الموقع الأعرض، فتخرج الأسماء عن أسطرها (عطل
// حقيقي). لذا لا يُضمَّن في الملف خط لا تعرضه المعاينة، فيخرج مطابقاً لها.

/** بلا مسافات عمداً: المسافة من ملف الحروف اللاتينية، وقد يصل وحده فيبدو الخط العربي معروضاً. */
const SAMPLE = "المرحومالحاجمحمودشهابوعمومأهالي"

const familyName = (value: string) => value.trim().replace(/["']/g, "")

function fontFaces(): CSSFontFaceRule[] {
  return [...document.styleSheets].flatMap((sheet) => {
    try {
      return [...sheet.cssRules].filter((rule): rule is CSSFontFaceRule => rule instanceof CSSFontFaceRule)
    } catch {
      // ملف أنماط من موقع آخر (إضافة متصفح مثلاً) لا تُقرأ قواعده.
      return []
    }
  })
}

const isWebFont = (rule: CSSFontFaceRule) => rule.style.getPropertyValue("src").includes("url(")

/** الخط معروض فعلاً إن غيّر عرض النص عن الخط البديل، مهما كان هذا البديل. */
async function isShown(family: string, weight: string): Promise<boolean> {
  const font = `${weight} 40px "${family}"`
  try {
    await document.fonts.load(font, SAMPLE)
  } catch {
    // خط ممنوع، أو هاتف بلا واجهة الخطوط: القياس أدناه يحسم.
  }
  const context = document.createElement("canvas").getContext("2d")
  if (!context) return true
  const widthOf = (value: string) => {
    context.font = value
    return context.measureText(SAMPLE).width
  }
  return ["monospace", "serif"].some((fallback) => widthOf(`${font}, ${fallback}`) !== widthOf(`${weight} 40px ${fallback}`))
}

/** undefined = كل الخطوط معروضة، فتضمّنها المكتبة بنفسها كالمعتاد. */
export async function fontEmbedCSSFor(node: HTMLElement): Promise<string | undefined> {
  const faces = fontFaces()
  const webFamilies = new Set(faces.filter(isWebFont).map((rule) => familyName(rule.style.fontFamily)))
  const used = new Map<string, { family: string; weight: string }>()
  for (const element of [node, ...node.querySelectorAll<HTMLElement>("*")]) {
    const style = getComputedStyle(element)
    const family = familyName(style.fontFamily.split(",")[0])
    if (webFamilies.has(family)) used.set(`${family}|${style.fontWeight}`, { family, weight: style.fontWeight })
  }
  const checked = await Promise.all([...used.values()].map(async (font) => ({ ...font, shown: await isShown(font.family, font.weight) })))
  if (checked.every((font) => font.shown)) return undefined
  const isShownFace = (css: string) => {
    const family = familyName(/font-family:\s*([^;]+)/.exec(css)?.[1] ?? "")
    const [min, max = min] = (/font-weight:\s*([^;]+)/.exec(css)?.[1] ?? "400").split(/\s+/).map((w) => Number(w) || (w === "bold" ? 700 : 400))
    const fonts = checked.filter((font) => font.family === family)
    return fonts.every((font) => font.shown) || fonts.some((font) => font.shown && Number(font.weight) >= min && Number(font.weight) <= max)
  }

  // الخطوط البديلة المحلية ("Tajawal Fallback") لها مقاسات معدَّلة، والمكتبة لا تنقلها.
  const local = faces.filter((rule) => !isWebFont(rule)).map((rule) => rule.cssText)
  if (checked.every((font) => !font.shown)) return local.join("\n")
  const { getFontEmbedCSS } = await import("html-to-image")
  const embedded = (await getFontEmbedCSS(node)).match(/@font-face\s*\{[^}]*\}/g) ?? []
  // السماكة الممنوعة تبقى معرَّفة بلا ملف، كما هي في الصفحة: حذفها يرسم النص العادي بالسماكة الأخرى.
  const withoutFile = (css: string) => css.replace(/src:\s*url\([^)]*\)[^;}]*/, 'src: local("")')
  return [...local, ...embedded.map((css) => (isShownFace(css) ? css : withoutFile(css)))].join("\n")
}
