import { initBackdrop } from "./backdrop";
import { initCatalog } from "./catalog";
import {
  initAccordion,
  initHeader,
  initMap,
  initMenu,
  initReveal,
  initSort,
  initStepArrows,
  initTabs,
  initTheme,
} from "./ui";

function boot(): void {
  initTheme();
  initHeader();
  initMenu();
  initReveal();
  initStepArrows();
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
