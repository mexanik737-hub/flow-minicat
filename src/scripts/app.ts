import { initBackdrop } from "./backdrop";
import { initCatalog } from "./catalog";
import {
  initAccordion,
  initHeader,
  initMap,
  initMenu,
  initReveal,
  initSort,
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
  initSort();
  initMap();
  initCatalog();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
