// تخزين نعوات رابط التعديل. الخادم يحفظ محتوى مشفّراً لا يقدر على قراءته، ومعرفة المعرّف
// (٢٥٦ بت لا تُخمَّن) هي إذن القراءة والكتابة. بعكس /api/archive تُعاد الأخطاء برموزها
// الحقيقية، لأن المستخدم يعتمد على وصول تعديله قبل مغادرة الجهاز.

import { HOUR_MS, hashedClientIp, isSameOriginRequest } from "@/lib/api/requestGuard"
import { prisma } from "@/lib/prisma"
import { DRAFT_ID_PATTERN, DRAFT_LIFETIME_DAYS, MAX_DRAFT_BYTES, VERSION_HEADER } from "@/lib/sync/limits"

export const runtime = "nodejs"

const MAX_NEW_DRAFTS_PER_HOUR = 20
const NO_STORE = { "Cache-Control": "no-store" }

type DraftContext = { params: Promise<{ id: string }> }

const empty = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { ...NO_STORE, ...headers } })

function failed(error: unknown) {
  console.error("فشل تخزين نعوة رابط التعديل:", error)
  return empty(503)
}

/** ‎?after=<version>‎ يعيد 204 إن لم يتغيّر شيء بعدها، فلا تُنزَّل النعوة بصورتها مع كل فحص. */
export async function GET(request: Request, { params }: DraftContext) {
  const { id } = await params
  if (!DRAFT_ID_PATTERN.test(id)) return empty(404)
  try {
    const current = await prisma.sharedDraft.findUnique({ where: { id }, select: { version: true } })
    if (!current) return empty(404)
    if (String(current.version) === new URL(request.url).searchParams.get("after")) return empty(204)
    const draft = await prisma.sharedDraft.findUnique({ where: { id }, select: { version: true, ciphertext: true } })
    if (!draft) return empty(404)
    return new Response(draft.ciphertext, {
      headers: { ...NO_STORE, "Content-Type": "application/octet-stream", [VERSION_HEADER]: String(draft.version) },
    })
  } catch (error) {
    return failed(error)
  }
}

/** رأس الإصدار هو ما بُني عليه التعديل (0 = نعوة جديدة). 409 تعني أن جهازاً آخر سبقه. */
export async function PUT(request: Request, { params }: DraftContext) {
  const { id } = await params
  const baseVersion = Number(request.headers.get(VERSION_HEADER) ?? NaN)
  if (!isSameOriginRequest(request.headers)) return empty(403)
  if (!DRAFT_ID_PATTERN.test(id) || !Number.isInteger(baseVersion) || baseVersion < 0) return empty(400)
  if (Number(request.headers.get("content-length") ?? 0) > MAX_DRAFT_BYTES) return empty(413)

  const ciphertext = new Uint8Array(await request.arrayBuffer())
  if (ciphertext.length === 0) return empty(400)
  if (ciphertext.length > MAX_DRAFT_BYTES) return empty(413)

  try {
    if (baseVersion > 0) {
      const { count } = await prisma.sharedDraft.updateMany({
        where: { id, version: baseVersion },
        data: { ciphertext, version: { increment: 1 } },
      })
      if (count > 0) return empty(204, { [VERSION_HEADER]: String(baseVersion + 1) })
      return empty((await prisma.sharedDraft.count({ where: { id } })) > 0 ? 409 : 404)
    }

    const ipHash = hashedClientIp(request.headers)
    if (ipHash) {
      const recent = await prisma.sharedDraft.count({ where: { ipHash, createdAt: { gte: new Date(Date.now() - HOUR_MS) } } })
      if (recent >= MAX_NEW_DRAFTS_PER_HOUR) return empty(429)
    }
    await prisma.sharedDraft.deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - DRAFT_LIFETIME_DAYS * 24 * HOUR_MS) } } })
    const { count } = await prisma.sharedDraft.createMany({ data: [{ id, ciphertext, ipHash }], skipDuplicates: true })
    return count > 0 ? empty(204, { [VERSION_HEADER]: "1" }) : empty(409)
  } catch (error) {
    return failed(error)
  }
}

export async function DELETE(request: Request, { params }: DraftContext) {
  const { id } = await params
  if (!isSameOriginRequest(request.headers)) return empty(403)
  if (!DRAFT_ID_PATTERN.test(id)) return empty(404)
  try {
    await prisma.sharedDraft.deleteMany({ where: { id } })
    return empty(204)
  } catch (error) {
    return failed(error)
  }
}
