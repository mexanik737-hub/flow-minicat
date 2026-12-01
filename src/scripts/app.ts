import { initCatalog } from "./catalog";
import {
  initAccordion,
  initHeader,
  initMenu,
  initReveal,
  initSpread,
  initTabs,
  initTheme,
} from "./ui";
import { initWave } from "./wave";

function boot(): void {
  initTheme();
  initHeader();
  initMenu();
  initSpread();
  initReveal();
  initWave();
  initTabs();
  initAccordion();
  initCatalog();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
