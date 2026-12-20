// يميّز تصحيح اسم الفقيد من كتابة نعوة شخص آخر فوق نعوة محفوظة (راجع useObituaryAutosave).

/** فروق إملائية لا تغيّر الاسم: التشكيل والتطويل والهمزات والألف المقصورة والتاء المربوطة. */
function nameWords(name: string): string[] {
  return name
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .split(/\s+/)
    .filter(Boolean)
}

/**
 * الاسم الأول هو الفاصل: «محمد» و«محمود» أخوان محتملان رغم تقارب الحروف، واسم الأب
 * يتكرّر في نعوة ابنه. الشك يُحسم لصالح الاحتفاظ بالنعوتين، فنسخة زائدة أهون من نعوة ضائعة.
 */
export function isDifferentPerson(previousName: string, nextName: string): boolean {
  const previous = nameWords(previousName)
  const next = nameWords(nextName)
  if (previous.length === 0 || next.length === 0) return false
  if (previous[0] !== next[0]) {
    // اسم لم تكتمل كتابته بعد («يوس» ثم «يوسف») ليس شخصاً آخر.
    return !(previous.length === 1 && next[0].startsWith(previous[0]))
  }
  // «محمد علي» و«محمد خالد»: الاسم الأول وحده شائع فلا يكفي.
  return previous.length > 1 && next.length > 1 && !previous.slice(1).some((word) => next.includes(word, 1))
}
