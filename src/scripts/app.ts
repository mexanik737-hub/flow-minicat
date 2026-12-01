import { initBackdrop } from "./backdrop";
import { initCatalog } from "./catalog";
import {
  initAccordion,
  initHeader,
  initMap,
  initMenu,
  initReveal,
  initSpread,
  initTabs,
  initTheme,
} from "./ui";

function boot(): void {
  initTheme();
  initHeader();
  initMenu();
  initSpread();
  initReveal();
  initBackdrop();
  initTabs();
  initAccordion();
  initMap();
  initCatalog();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
