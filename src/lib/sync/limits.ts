// حدود مشتركة بين المتصفح والخادم لنعوة رابط التعديل.

/** حجم النعوة المشفّرة. الصورة الأكبر تُصغَّر قبل الإرسال (draftPayload.ts). */
export const MAX_DRAFT_BYTES = 2 * 1024 * 1024
/** مدة بقاء نعوة لم تُعدَّل على الخادم. */
export const DRAFT_LIFETIME_DAYS = 90
export const DRAFT_ID_PATTERN = /^[\w-]{43}$/
export const VERSION_HEADER = "x-draft-version"
