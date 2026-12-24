import { describe, expect, it } from "vitest"
import { createEditKey, decryptText, draftIdOf, encryptText, isEditKey } from "./draftCrypto"
import { DRAFT_ID_PATTERN } from "./limits"

describe("draftCrypto", () => {
  it("يفكّ ما شفّره بالمفتاح نفسه، ولا يظهر النص في المشفّر", async () => {
    const key = createEditKey()
    const encrypted = await encryptText("نعوة اختبار name", key)
    expect(Buffer.from(encrypted).toString("latin1")).not.toContain("name")
    expect(await decryptText(encrypted, key)).toBe("نعوة اختبار name")
  })

  it("يرفض مفتاحاً آخر ومحتوى تغيّر", async () => {
    const key = createEditKey()
    const encrypted = await encryptText("نعوة", key)
    await expect(decryptText(encrypted, createEditKey())).rejects.toThrow()
    encrypted[encrypted.length - 1] ^= 1
    await expect(decryptText(encrypted, key)).rejects.toThrow()
  })

  it("المعرّف ثابت للمفتاح ولا يساويه", async () => {
    const key = createEditKey()
    expect(isEditKey(key)).toBe(true)
    expect(await draftIdOf(key)).toBe(await draftIdOf(key))
    expect(await draftIdOf(key)).not.toBe(key)
    expect(await draftIdOf(key)).toMatch(DRAFT_ID_PATTERN)
  })
})
