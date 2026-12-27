// "Install app" button. Android and desktop browsers have an install prompt, iPhones need two taps by hand.
import { h, modal } from "./dom.js";

let prompt = null;
let refresh = () => {};

window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; refresh(); });
window.addEventListener("appinstalled", () => { prompt = null; refresh(); });

const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isInstalled = () => navigator.standalone === true || matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches;
export const onInstallChange = (callback) => { refresh = callback; };

export async function install() {
  if (prompt) {
    const current = prompt;
    prompt = null; // a prompt can only be used once
    await current.prompt();
    return;
  }
  const steps = isIos
    ? ["Open this page in Safari.", "Tap the Share button (the square with an arrow).", "Choose “Add to Home Screen”, then “Add”."]
    : ["Open the browser menu (three dots).", "Choose “Install app” or “Add to Home screen”.", "Confirm. The game then opens like any other app."];
  modal("Install the app", [h("ol.steps", steps.map((s) => h("li", s))), h("p.muted", "Once installed it also works without internet.")]);
}
