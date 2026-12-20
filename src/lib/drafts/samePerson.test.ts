import { describe, expect, it } from "vitest"
import { isDifferentPerson } from "./samePerson"

describe("isDifferentPerson", () => {
  it.each([
    ["يوسف سالم نوري", "كمال اختبار درويش"],
    ["يوسف سالم نوري", "سامي سالم نوري"],
    ["محمد سالم نوري", "محمود سالم نوري"],
    ["يوسف سالم نوري", "سالم نوري"],
    ["محمد علي حسن", "محمد خالد درويش"],
    ["يوسف", "كمال درويش"],
  ])("«%s» ثم «%s»: شخصان", (a, b) => expect(isDifferentPerson(a, b)).toBe(true))

  it.each([
    ["يوسف سالم نوري", "يوسف سالم النوري"],
    ["يوسف", "يوسف سالم نوري"],
    ["يوس", "يوسف سالم"],
    ["أحمد علي", "احمد على حسن"],
    ["يوسف سالم", ""],
    ["", "يوسف سالم"],
  ])("«%s» ثم «%s»: الشخص نفسه", (a, b) => expect(isDifferentPerson(a, b)).toBe(false))
})
