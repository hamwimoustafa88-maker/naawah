// نسخة مؤقتة من صفحة النعوة بأسطر مثبّتة، يلتقطها التصدير بدل الصفحة الظاهرة.
//
// html-to-image ترسم الصفحة داخل صورة SVG بعرض كل عنصر كما كان بالبكسل، لكن بعض الهواتف تقيس
// الحروف هناك بفرق طفيف عن الشاشة. يكفي جزء من البكسل ليلتفّ نص صندوقٍ على مقاسه، فيتداخل مع
// ما تحته (عطل حقيقي: أسماء الأقارب فوق بعضها في الملف والمعاينة سليمة). لذا يُكتب كل سطر
// هنا كما ظهر في المعاينة بـ<br> صريح مع منع أي التفاف آخر.

/** أصغر فرق بين مركزي كلمتين يعني سطراً جديداً، نسبةً لارتفاع السطر. */
const NEW_LINE_RATIO = 0.5

const centerOf = (rect: DOMRect) => (rect.top + rect.bottom) / 2

function blockOf(node: Node): HTMLElement | null {
  let el = node.parentElement
  while (el && getComputedStyle(el).display === "inline") el = el.parentElement
  return el
}

/** مواضع الكلمات التي تبدأ سطراً جديداً، أو null إن انكسرت كلمة من داخلها فلا يمكن تثبيتها. */
function lineStarts(texts: Text[], newLineDelta: number): { text: Text; offset: number }[] | null {
  const starts: { text: Text; offset: number }[] = []
  const range = document.createRange()
  let lineCenter: number | null = null
  for (const text of texts) {
    // \s تشمل المسافة غير القابلة للكسر، وهي جزء من الكلمة هنا.
    for (const match of text.data.matchAll(/[^ \t\n\r]+/g)) {
      range.setStart(text, match.index)
      range.setEnd(text, match.index + match[0].length)
      const centers = [...range.getClientRects()].filter((r) => r.width > 0).map(centerOf)
      if (centers.length === 0) continue
      if (Math.max(...centers) - Math.min(...centers) > newLineDelta) return null
      if (lineCenter !== null && Math.abs(centers[0] - lineCenter) > newLineDelta) starts.push({ text, offset: match.index })
      lineCenter = centers[0]
    }
  }
  return starts
}

function freezeLines(root: HTMLElement) {
  const scale = root.getBoundingClientRect().width / root.offsetWidth || 1
  const textsByBlock = new Map<HTMLElement, Text[]>()
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const text = walker.currentNode as Text
    const block = text.data.trim() && !text.parentElement?.closest("svg") ? blockOf(text) : null
    if (block) textsByBlock.set(block, [...(textsByBlock.get(block) ?? []), text])
  }

  // القياس كله قبل أول تعديل: كل <br> يُضاف يعيد تخطيط الصفحة.
  const blocks = [...textsByBlock].map(([block, texts]) => {
    const style = getComputedStyle(block)
    // مقياس العنصر نفسه لا الصفحة: نص صُغّر في البطاقة أسطره متقاربة، فتُحسب سطراً واحداً.
    const blockScale = block.getBoundingClientRect().width / block.offsetWidth || scale
    const lineHeight = (parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2) * blockScale
    // السطر المضبوط من الحافتين (قالب الصحيفة) يملأ عرضه بمسافاته، ومنع الالتفاف يلغي ضبطه.
    const starts = style.textAlign === "justify" ? null : lineStarts(texts, lineHeight * NEW_LINE_RATIO)
    // ما لا يُثبَّت يُكتب له أسلوبه صراحةً، وإلا ورث منع الالتفاف من صف الفئات حوله.
    return { block, starts: starts ?? [], whiteSpace: starts ? "nowrap" : style.whiteSpace, width: style.width }
  })
  const separators = [...root.querySelectorAll<HTMLElement>("[data-group-separator]")].map((separator) => {
    const [previous, next] = [separator.previousElementSibling, separator.nextElementSibling].map((el) => el?.getBoundingClientRect())
    const row = separator.parentElement!
    return { separator, row, rowWidth: getComputedStyle(row).width, endsRow: !!previous && !!next && next.top >= previous.bottom - 2 * scale }
  })

  for (const { block, starts, whiteSpace, width } of blocks) {
    // من الآخر إلى الأول: إدراج سطر لا يغيّر مواضع ما قبله في النص نفسه.
    for (const { text, offset } of starts.reverse()) {
      const rest = offset > 0 ? text.splitText(offset) : text
      rest.before(document.createElement("br"))
    }
    block.style.whiteSpace = whiteSpace
    // صندوق على مقاس محتواه (إطار الاسم) يضيق حين يصير التفاف نصه أسطراً صريحة.
    block.style.width = width
  }
  for (const { separator, row, rowWidth, endsRow } of separators) {
    row.style.whiteSpace = "nowrap"
    row.style.width = rowWidth
    if (endsRow) separator.replaceWith(document.createElement("br"))
  }
}

/** ينفّذ capture على نسخة من الصفحة بأسطر المعاينة نفسها، ثم يزيلها. */
export async function withFrozenCopy<T>(page: HTMLElement, capture: (copy: HTMLElement) => Promise<T>): Promise<T> {
  // بجانب الأصل كي ترث خطوطه ومتغيّراته، وفوقه تماماً كي لا تزيد مساحة التمرير.
  const holder = document.createElement("div")
  holder.setAttribute("aria-hidden", "true")
  holder.style.cssText = "position:absolute;top:0;left:0;clip-path:inset(100%);pointer-events:none"
  const copy = page.cloneNode(true) as HTMLElement
  copy.removeAttribute("id")
  holder.append(copy)
  page.after(holder)
  try {
    await Promise.all([...copy.querySelectorAll("img")].map((img) => img.decode().catch(() => {})))
    freezeLines(copy)
    return await capture(copy)
  } finally {
    holder.remove()
  }
}
