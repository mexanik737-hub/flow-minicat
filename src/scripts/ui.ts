/** Светлая/тёмная тема: системная по умолчанию, ручной выбор запоминается. */
export function initTheme(): void {
  const root = document.documentElement;
  const toggle = document.querySelector<HTMLButtonElement>("[data-theme-toggle]");
  const media = window.matchMedia("(prefers-color-scheme: dark)");

  const effective = (): "light" | "dark" => {
    const explicit = root.dataset.theme;
    if (explicit === "dark" || explicit === "light") return explicit;
    return media.matches ? "dark" : "light";
  };

  const sync = (): void => {
    toggle?.setAttribute("aria-pressed", String(effective() === "dark"));
  };

  toggle?.addEventListener("click", () => {
    const next = effective() === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      /* приватный режим */
    }
    sync();
    window.dispatchEvent(new Event("themechange"));
  });

  media.addEventListener("change", sync);
  sync();
}

/** Тень у шапки после прокрутки. */
export function initHeader(): void {
  const header = document.querySelector<HTMLElement>("[data-header]");
  if (!header) return;

  const update = (): void => {
    header.classList.toggle("is-scrolled", window.scrollY > 8);
  };

  update();
  window.addEventListener("scroll", update, { passive: true });
}

/** Появление блоков при прокрутке. */
export function initReveal(): void {
  const items = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
  if (items.length === 0) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || !("IntersectionObserver" in window)) {
    for (const item of items) item.classList.add("is-visible");
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );

  for (const item of items) observer.observe(item);
}

/** Разрядка букв в заголовке hero. */
export function initSpread(): void {
  const target = document.querySelector<HTMLElement>("[data-spread]");
  if (!target) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => target.classList.add("is-ready"));
  });
}

/** Табы в блоке вопросов: клики, стрелки, Home/End. */
export function initTabs(): void {
  const list = document.querySelector<HTMLElement>('[role="tablist"]');
  if (!list) return;

  const tabs = [...list.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  if (tabs.length === 0) return;

  const select = (index: number): void => {
    tabs.forEach((tab, position) => {
      const selected = position === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute("aria-controls") ?? "");
      if (panel) panel.hidden = !selected;
    });
    tabs[index]?.focus();
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(index));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next =
        event.key === "ArrowRight"
          ? (index + 1) % tabs.length
          : event.key === "ArrowLeft"
            ? (index - 1 + tabs.length) % tabs.length
            : event.key === "Home"
              ? 0
              : tabs.length - 1;
      select(next);
    });
  });
}
