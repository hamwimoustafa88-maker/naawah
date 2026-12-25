// كيف يُضاف الموقع إلى شاشة الهاتف في هذا المتصفح.

export interface InstallEvent extends Event {
  prompt: () => Promise<unknown>
}

export const INSTALL_EVENT = "naawah-install-ready"

/** قبل الترطيب: المتصفح قد يطلق الحدث قبل أن يحمَّل React، ولا يعيده. */
export const INSTALL_CAPTURE_SCRIPT = `
addEventListener("beforeinstallprompt", function (e) {
  if (!matchMedia("(pointer: coarse)").matches) return;
  e.preventDefault();
  window.naawahInstall = e;
  dispatchEvent(new Event("${INSTALL_EVENT}"));
});
`

/** prompt: نافذة تثبيت جاهزة. ios: خطوات يدوية. ios-in-app: داخل واتساب أو فيسبوك، فلا بد من Safari أولاً. */
export type InstallMode = "prompt" | "ios" | "ios-in-app"

interface InstallWindow {
  naawahInstall?: unknown
  matchMedia: (query: string) => { matches: boolean }
  navigator: { userAgent: string; platform?: string; maxTouchPoints?: number; standalone?: boolean }
}

export function installMode(win: InstallWindow): InstallMode | null {
  const { userAgent, platform, maxTouchPoints = 0, standalone } = win.navigator
  if (standalone || win.matchMedia("(display-mode: standalone)").matches) return null
  // iPad يعرّف نفسه كجهاز Mac، ويميّزه اللمس.
  if (/iPhone|iPad|iPod/.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) {
    // المتصفحات الحقيقية على iPhone كلها تذكر Safari، ونوافذ التطبيقات الداخلية لا تذكره أو تذكر اسم التطبيق.
    return !/Safari\//.test(userAgent) || /FBAN|FBAV|Instagram|WhatsApp|Line\//.test(userAgent) ? "ios-in-app" : "ios"
  }
  return win.naawahInstall ? "prompt" : null
}
