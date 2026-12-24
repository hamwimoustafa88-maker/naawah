import { readFileSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"

const SOURCE = readFileSync("public/sw.js", "utf8")
const ORIGIN = "https://example.test"

type Listener = (event: Record<string, unknown>) => void

/** يشغّل sw.js في بيئة مصطنعة. caches غائبة = وضع Lockdown في iPhone. */
function startWorker(caches?: object) {
  const listeners: Record<string, Listener> = {}
  const self = {
    addEventListener: (type: string, listener: Listener) => (listeners[type] = listener),
    skipWaiting: vi.fn(),
    clients: { claim: vi.fn() },
    registration: { unregister: vi.fn(async () => true) },
    location: { origin: ORIGIN },
    ...(caches ? { caches } : {}),
  }
  const network = vi.fn(async () => new Response("من الشبكة"))
  new Function("self", "caches", "fetch", SOURCE)(self, caches, network)
  const navigate = () => {
    const respondWith = vi.fn<(response: Promise<Response>) => void>()
    listeners.fetch({ request: { method: "GET", url: `${ORIGIN}/create`, mode: "navigate", headers: new Headers() }, respondWith })
    return respondWith
  }
  return { listeners, self, navigate }
}

describe("sw.js", () => {
  it("بلا caches لا يعترض الصفحات، ويلغي تسجيل نفسه", async () => {
    const { listeners, self, navigate } = startWorker()
    listeners.install({ waitUntil: vi.fn() })
    expect(self.skipWaiting).toHaveBeenCalled()
    listeners.activate({ waitUntil: vi.fn() })
    expect(self.registration.unregister).toHaveBeenCalled()
    expect(navigate()).not.toHaveBeenCalled()
  })

  it.each([
    ["تعذّر فتحه", { open: async () => Promise.reject(new Error("ممنوع")) }],
    ["امتلأ", { open: async () => ({ put: async () => Promise.reject(new Error("ممتلئ")), match: async () => new Response("قديمة") }) }],
  ])("تخزين %s لا يمنع صفحة وصلت من الشبكة", async (_, caches) => {
    const respondWith = startWorker(caches).navigate()
    expect(await (await respondWith.mock.calls[0][0]).text()).toBe("من الشبكة")
  })
})
