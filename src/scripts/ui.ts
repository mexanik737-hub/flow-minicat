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

/** Длительность CSS-перехода одной буквы заголовка (см. `.spread span`). */
const SPREAD_LETTER_MS = 1250;
/** Насколько раньше «хвоста» каскада запускаем контент секции. */
const SEQUENCE_TAIL_MS = 320;

/**
 * Появление блоков. Заголовки секций собираются по буквам: пока заголовок
 * не проявился, содержимое секции не показываем даже при прокрутке.
 */
export function initReveal(): void {
  const items = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
  const sequences = [...document.querySelectorAll<HTMLElement>("[data-sequence]")];
  const spreads = [...document.querySelectorAll<HTMLElement>("[data-spread]")];
  if (items.length === 0) return;

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced || !("IntersectionObserver" in window)) {
    for (const item of items) item.classList.add("is-visible");
    for (const spread of spreads) spread.classList.add("is-ready");
    return;
  }

  const gated = new Set<HTMLElement>();
  for (const sequence of sequences) {
    for (const item of sequence.querySelectorAll<HTMLElement>(
      "[data-reveal]:not([data-reveal-immediate])",
    )) {
      gated.add(item);
    }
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

  whenConsentReady(() => {
    for (const item of items) {
      if (!gated.has(item)) observer.observe(item);
    }

    for (const sequence of sequences) {
      const spreadList = [...sequence.querySelectorAll<HTMLElement>("[data-spread]")];
      const inner = [...sequence.querySelectorAll<HTMLElement>("[data-reveal]")].filter((item) =>
        gated.has(item),
      );

      const reveal = (): void => {
        sequence.classList.add("is-sequence-ready");
        for (const item of inner) observer.observe(item);
      };

      if (spreadList.length === 0) {
        reveal();
        continue;
      }

      let lastDelay = 0;
      for (const spread of spreadList) {
        for (const letter of spread.querySelectorAll<HTMLElement>("span[style]")) {
          lastDelay = Math.max(lastDelay, Number.parseFloat(letter.style.transitionDelay) || 0);
        }
      }
      const total = Math.max(0, lastDelay + SPREAD_LETTER_MS - SEQUENCE_TAIL_MS);

      const spreadObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            spreadObserver.disconnect();
            for (const spread of spreadList) spread.classList.add("is-ready");
            window.setTimeout(reveal, total);
          }
        },
        { threshold: 0.2, rootMargin: "0px 0px -6% 0px" },
      );

      spreadObserver.observe(spreadList[0]);
    }
  });
}

/** Стрелки между шагами: ставим сразу после заголовка шага, на его уровне. */
export function initStepArrows(): void {
  const steps = [...document.querySelectorAll<HTMLElement>(".step")];
  if (steps.length < 2) return;

  const place = (): void => {
    for (const step of steps) {
      const arrow = step.querySelector<HTMLElement>(".step__arrow");
      const title = step.querySelector<HTMLElement>("h3");
      if (!arrow || !title) continue;
      if (getComputedStyle(arrow).display === "none") continue;

      const stepRect = step.getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      const next = step.nextElementSibling?.getBoundingClientRect();

      // h3 занимает всю колонку, поэтому правый край текста меряем по диапазону.
      const range = document.createRange();
      range.selectNodeContents(title);
      const textRects = [...range.getClientRects()];
      const textRight = textRects.length
        ? Math.max(...textRects.map((rect) => rect.right))
        : titleRect.right;

      const left = textRight - stepRect.left + 16;
      const end = (next ? next.left - stepRect.left : stepRect.width) - 10;
      const width = Math.max(48, end - left);
      const height = (width * 32) / 220;

      arrow.style.left = `${left}px`;
      arrow.style.width = `${width}px`;
      arrow.style.top = `${titleRect.top - stepRect.top + titleRect.height / 2 - height / 2}px`;
    }
  };

  const run = (): void => {
    window.requestAnimationFrame(place);
  };

  run();
  window.addEventListener("resize", run);
  document.fonts?.ready.then(run).catch(() => undefined);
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

/** Анимации входа запускаем только после согласия: иначе они проиграются за баннером. */
function whenConsentReady(callback: () => void): void {
  if (!document.documentElement.classList.contains("consent-pending")) {
    callback();
    return;
  }
  window.addEventListener("consent:accepted", callback, { once: true });
}

/** Экран согласия с cookie: контент под ним скрыт до нажатия «Принять». */
export function initConsent(): void {
  const root = document.documentElement;
  const banner = document.querySelector<HTMLElement>("[data-consent]");
  const accept = document.querySelector<HTMLButtonElement>("[data-consent-accept]");
  const main = document.querySelector<HTMLElement>("main");
  if (!banner || !accept) return;

  if (!root.classList.contains("consent-pending")) {
    banner.setAttribute("hidden", "");
    return;
  }

  main?.setAttribute("aria-hidden", "true");
  window.requestAnimationFrame(() => accept.focus({ preventScroll: true }));

  accept.addEventListener("click", () => {
    try {
      localStorage.setItem("consent", "1");
    } catch {
      /* приватный режим — согласие действует до конца сессии */
    }
    root.classList.remove("consent-pending");
    main?.removeAttribute("aria-hidden");
    banner.setAttribute("hidden", "");
    main?.setAttribute("tabindex", "-1");
    main?.focus({ preventScroll: true });
    window.dispatchEvent(new Event("consent:accepted"));
  });
}

/** Карта в контактах: сторонний iframe подключается только по клику. */
export function initMap(): void {
  const map = document.querySelector<HTMLElement>("[data-map]");
  const trigger = map?.querySelector<HTMLButtonElement>("[data-map-open]");
  if (!map || !trigger) return;

  trigger.addEventListener("click", () => {
    const lat = Number(map.dataset.mapLat);
    const lon = Number(map.dataset.mapLon);
    const query = map.dataset.mapQuery ?? "";

    const source =
      Number.isFinite(lat) && Number.isFinite(lon)
        ? `https://yandex.ru/map-widget/v1/?ll=${lon}%2C${lat}&z=17&pt=${lon},${lat},pm2rdm`
        : `https://yandex.ru/map-widget/v1/?text=${encodeURIComponent(query)}&z=16`;

    const iframe = document.createElement("iframe");
    iframe.src = source;
    iframe.loading = "lazy";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "no-referrer-when-downgrade";
    iframe.title = `Карта: ${query}`;

    map.classList.add("is-open");
    trigger.replaceWith(iframe);
  });
}

/** Кастомный селект сортировки: список в стиле сайта, клавиатура, закрытие по клику вне. */
export function initSort(): void {
  const root = document.querySelector<HTMLElement>("[data-sort-select]");
  if (!root) return;

  const button = root.querySelector<HTMLButtonElement>("[data-sort-button]");
  const list = root.querySelector<HTMLUListElement>("[data-sort-list]");
  const input = document.querySelector<HTMLInputElement>("[data-sort]");
  const label = root.querySelector<HTMLElement>("[data-sort-label]");
  if (!button || !list || !input || !label) return;

  const options = [...list.querySelectorAll<HTMLLIElement>('[role="option"]')];

  const isOpen = (): boolean => !list.hidden;

  const setActive = (index: number): void => {
    options.forEach((option, position) => option.classList.toggle("is-active", position === index));
    options[index]?.scrollIntoView({ block: "nearest" });
  };

  const open = (index = options.findIndex((option) => option.getAttribute("aria-selected") === "true")): void => {
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    setActive(Math.max(0, index));
    options[Math.max(0, index)]?.focus();
  };

  const close = (focusButton = false): void => {
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    options.forEach((option) => option.classList.remove("is-active"));
    if (focusButton) button.focus();
  };

  const select = (option: HTMLLIElement): void => {
    const value = option.dataset.value ?? "";
    for (const item of options) {
      item.setAttribute("aria-selected", String(item === option));
    }
    label.textContent = option.textContent?.trim() ?? "";
    input.value = value;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    close(true);
  };

  button.addEventListener("click", () => {
    if (isOpen()) close(true);
    else open();
  });

  button.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      open(event.key === "ArrowDown" ? 0 : options.length - 1);
    }
  });

  for (const [index, option] of options.entries()) {
    option.addEventListener("click", () => select(option));
    option.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        select(option);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const next = event.key === "ArrowDown" ? (index + 1) % options.length : (index - 1 + options.length) % options.length;
        setActive(next);
        options[next].focus();
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        const next = event.key === "Home" ? 0 : options.length - 1;
        setActive(next);
        options[next].focus();
      } else if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    });
  }

  document.addEventListener("click", (event) => {
    if (!isOpen()) return;
    const target = event.target as Node;
    if (!root.contains(target)) close();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen()) close(true);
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
