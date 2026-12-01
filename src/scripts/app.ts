import { initCatalog } from "./catalog";
import { initHeader, initReveal, initSpread, initTabs, initTheme } from "./ui";
import { initWave } from "./wave";

function boot(): void {
  initTheme();
  initHeader();
  initSpread();
  initReveal();
  initWave();
  initTabs();
  initCatalog();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
