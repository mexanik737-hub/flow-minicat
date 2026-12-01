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

/** Мобильное меню: кнопка-бургер, закрытие по ссылке, Escape и клику вне. */
export function initMenu(): void {
  const toggle = document.querySelector<HTMLButtonElement>("[data-menu-toggle]");
  const menu = document.querySelector<HTMLElement>("[data-menu]");
  if (!toggle || !menu) return;

  const setOpen = (open: boolean): void => {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Закрыть меню" : "Открыть меню");
    menu.hidden = !open;
  };

  toggle.addEventListener("click", () => {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  for (const link of menu.querySelectorAll("[data-menu-link]")) {
    link.addEventListener("click", () => setOpen(false));
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });

  document.addEventListener("click", (event) => {
    if (menu.hidden) return;
    const target = event.target as Node;
    if (!menu.contains(target) && !toggle.contains(target)) setOpen(false);
  });

  window
    .matchMedia("(min-width: 901px)")
    .addEventListener("change", (event) => {
      if (event.matches) setOpen(false);
    });
}

/** Аккордеон вопросов: плавное раскрытие, как в референсе faq-tabs. */
export function initAccordion(): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>(".faq__q")];
  if (buttons.length === 0) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  for (const button of buttons) {
    const panel = document.getElementById(button.getAttribute("aria-controls") ?? "");
    if (!panel) continue;

    button.addEventListener("click", () => {
      if (button.getAttribute("aria-expanded") === "true") {
        collapse(button, panel, reduced.matches);
      } else {
        expand(button, panel, reduced.matches);
      }
    });
  }
}

function expand(button: HTMLButtonElement, panel: HTMLElement, reduced: boolean): void {
  button.setAttribute("aria-expanded", "true");
  panel.hidden = false;
  panel.classList.add("is-open");

  if (reduced) return;

  const height = panel.scrollHeight;
  panel.animate(
    [
      { height: "0px", opacity: 0.25 },
      { height: `${height}px`, opacity: 1 },
    ],
    { duration: 320, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}

function collapse(button: HTMLButtonElement, panel: HTMLElement, reduced: boolean): void {
  button.setAttribute("aria-expanded", "false");

  if (reduced) {
    panel.classList.remove("is-open");
    panel.hidden = true;
    return;
  }

  const height = panel.scrollHeight;
  const animation = panel.animate(
    [
      { height: `${height}px`, opacity: 1 },
      { height: "0px", opacity: 0 },
    ],
    { duration: 240, easing: "cubic-bezier(0.4, 0, 1, 1)" },
  );

  animation.onfinish = () => {
    panel.classList.remove("is-open");
    panel.hidden = true;
  };
}

/** Карта в контактах: сторонний iframe подключается только по клику. */
export function initMap(): void {
  const map = document.querySelector<HTMLElement>("[data-map]");
  const trigger = map?.querySelector<HTMLButtonElement>("[data-map-open]");
  if (!map || !trigger) return;

  trigger.addEventListener("click", () => {
    const query = map.dataset.mapQuery ?? "";
    if (!query) return;

    const iframe = document.createElement("iframe");
    iframe.src = `https://yandex.ru/map-widget/v1/?text=${encodeURIComponent(query)}&z=16`;
    iframe.loading = "lazy";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "no-referrer-when-downgrade";
    iframe.title = `Карта: ${query}`;

    map.classList.add("is-open");
    trigger.replaceWith(iframe);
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
