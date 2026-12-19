import catalogData from "../data/catalog.json";
import { assetUrl, formatPrice, plural } from "../lib/catalog";
import type { Catalog, Product, Variant } from "../lib/catalog";

const catalog = catalogData as Catalog;
const productsById = new Map(catalog.products.map((product) => [product.id, product]));
const categoryRank = new Map(catalog.categories.map((category, index) => [category.slug, index]));

type SortKey = "category" | "popular" | "price-asc" | "price-desc" | "title";

interface Filters {
  query: string;
  category: string;
  sort: SortKey;
  popularOnly: boolean;
  showUnavailable: boolean;
}

const state: Filters = {
  query: "",
  category: "all",
  sort: "category",
  popularOnly: false,
  showUnavailable: true,
};

const qs = <T extends Element>(selector: string, root: ParentNode = document): T | null =>
  root.querySelector<T>(selector);
const qsa = <T extends Element>(selector: string, root: ParentNode = document): T[] =>
  [...root.querySelectorAll<T>(selector)];

export function initCatalog(): void {
  const grid = qs<HTMLElement>("[data-grid]");
  if (!grid) return;

  const cards = qsa<HTMLElement>("[data-product]", grid);
  const empty = qs<HTMLElement>("[data-empty]", grid);
  const resultCount = qs<HTMLOutputElement>("[data-result-count]");
  const searchInput = qs<HTMLInputElement>("[data-search-input]");
  const clearButton = qs<HTMLButtonElement>("[data-search-clear]");
  const sortSelect = qs<HTMLInputElement>("[data-sort]");
  const popularToggle = qs<HTMLInputElement>("[data-popular-toggle]");
  const unavailableToggle = qs<HTMLInputElement>("[data-unavailable-toggle]");
  const chips = qsa<HTMLButtonElement>(".chips [data-category]");
  const resetButton = qs<HTMLButtonElement>("[data-reset]");

  readUrl();

  const apply = (): void => {
    const query = state.query.trim().toLowerCase();
    const visible: HTMLElement[] = [];

    for (const card of cards) {
      const matches =
        (state.showUnavailable || card.dataset.available === "1") &&
        (state.category === "all" || card.dataset.category === state.category) &&
        (!state.popularOnly || card.dataset.popular === "1") &&
        (!query || (card.dataset.search ?? "").includes(query));

      card.hidden = !matches;
      if (matches) visible.push(card);
    }

    const sorted = sortCards(visible, state.sort);
    const fragment = document.createDocumentFragment();
    for (const card of sorted) fragment.append(card);
    if (empty) fragment.append(empty);
    grid.append(fragment);

    const total = cards.length;
    if (resultCount) {
      resultCount.textContent = `${sorted.length} из ${total} ${plural(total, "позиция", "позиции", "позиций")}`;
    }
    if (empty) empty.hidden = sorted.length > 0;

    for (const chip of chips) {
      chip.setAttribute("aria-pressed", String(chip.dataset.category === state.category));
    }
    if (searchInput) searchInput.value = state.query;
    if (clearButton) clearButton.classList.toggle("is-visible", state.query.length > 0);
    if (sortSelect) sortSelect.value = state.sort;
    if (popularToggle) popularToggle.checked = state.popularOnly;
    if (unavailableToggle) unavailableToggle.checked = state.showUnavailable;

    writeUrl();
  };

  let debounce = 0;
  searchInput?.addEventListener("input", () => {
    window.clearTimeout(debounce);
    debounce = window.setTimeout(() => {
      state.query = searchInput.value.slice(0, 120);
      apply();
    }, 140);
  });

  clearButton?.addEventListener("click", () => {
    state.query = "";
    apply();
    searchInput?.focus();
  });

  sortSelect?.addEventListener("change", () => {
    state.sort = sortSelect.value as SortKey;
    apply();
  });

  popularToggle?.addEventListener("change", () => {
    state.popularOnly = popularToggle.checked;
    apply();
  });

  unavailableToggle?.addEventListener("change", () => {
    state.showUnavailable = unavailableToggle.checked;
    apply();
  });

  for (const chip of chips) {
    chip.addEventListener("click", () => {
      const value = chip.dataset.category ?? "all";
      state.category = state.category === value ? "all" : value;
      apply();
    });
  }

  resetButton?.addEventListener("click", () => {
    state.query = "";
    state.category = "all";
    state.popularOnly = false;
    state.showUnavailable = true;
    state.sort = "popular";
    apply();
  });

  // Тёмная кнопка на карточке: открыть детали товара.
  grid.addEventListener("click", (event) => {
    const trigger = (event.target as HTMLElement).closest<HTMLElement>("[data-open]");
    if (!trigger) return;
    const id = trigger.dataset.open;
    if (id) openProduct(id);
  });

  apply();
  initDialog();
}

function sortCards(cards: HTMLElement[], key: SortKey): HTMLElement[] {
  const price = (card: HTMLElement): number => Number(card.dataset.price ?? 0);
  const title = (card: HTMLElement): string => card.dataset.title ?? "";

  return [...cards].sort((a, b) => {
    switch (key) {
      case "category": {
        const rank =
          (categoryRank.get(a.dataset.category ?? "") ?? Number.MAX_SAFE_INTEGER) -
          (categoryRank.get(b.dataset.category ?? "") ?? Number.MAX_SAFE_INTEGER);
        const popular = Number(b.dataset.popular ?? 0) - Number(a.dataset.popular ?? 0);
        return rank || popular || Number(a.dataset.id ?? 0) - Number(b.dataset.id ?? 0);
      }
      case "price-asc":
        return (price(a) || Number.MAX_SAFE_INTEGER) - (price(b) || Number.MAX_SAFE_INTEGER);
      case "price-desc":
        return price(b) - price(a);
      case "title":
        return title(a).localeCompare(title(b), "ru");
      default: {
        const popular = Number(b.dataset.popular ?? 0) - Number(a.dataset.popular ?? 0);
        return popular || Number(a.dataset.id ?? 0) - Number(b.dataset.id ?? 0);
      }
    }
  });
}

/* ------------------------------- диалог -------------------------------- */

let dialog: HTMLDialogElement | null = null;
let currentProduct: Product | null = null;
let selection: { number: string; height: string; color: string } = { number: "", height: "", color: "" };
let scrollBeforeOpen = { x: 0, y: 0 };
let gallery: string[] = [];
let galleryIndex = 0;

/** Длительность анимации закрытия карточки (см. `.pdp.is-closing .pdp__card`). */
const PDP_CLOSE_MS = 300;

function closePdp(): void {
  if (!dialog || !dialog.open || dialog.classList.contains("is-closing")) return;
  dialog.classList.add("is-closing");
  window.setTimeout(() => {
    if (!dialog) return;
    dialog.classList.remove("is-closing");
    dialog.close();
  }, PDP_CLOSE_MS);
}

function initDialog(): void {
  dialog = qs<HTMLDialogElement>("#product-dialog");
  if (!dialog) return;

  qs<HTMLButtonElement>("[data-pdp-close]", dialog)?.addEventListener("click", closePdp);

  dialog.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    if (target === dialog || target.hasAttribute("data-pdp-scrim")) closePdp();
  });

  const mediaEl = qs<HTMLElement>("[data-pdp-media]", dialog);
  mediaEl?.addEventListener("click", (event) => {
    if (!dialog?.open || gallery.length < 2) return;
    const target = event.target as HTMLElement;
    if (target.closest(".pdp__thumbs, .pdp__nav-btn, .pdp__counter")) return;
    const rect = mediaEl.getBoundingClientRect();
    const x = event.clientX - rect.left;
    if (x < rect.width * 0.35) stepGallery(-1);
    else if (x > rect.width * 0.65) stepGallery(1);
  });

  document.addEventListener("keydown", (event) => {
    if (!dialog?.open) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      stepGallery(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      stepGallery(1);
    }
  });

  dialog.addEventListener("close", () => {
    document.documentElement.classList.remove("dialog-open");
    dialog?.classList.remove("is-closing");
    currentProduct = null;
    // Возврат фокуса браузер делает сам и может подскроллить страницу — возвращаем позицию.
    const restore = (): void => window.scrollTo(scrollBeforeOpen.x, scrollBeforeOpen.y);
    restore();
    window.requestAnimationFrame(restore);
  });

  // Escape: не закрываем мгновенно, а проигрываем ту же анимацию.
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closePdp();
  });
}

function openProduct(id: string): void {
  const product = productsById.get(id);
  if (!product || !dialog) return;

  currentProduct = product;
  const variants = product.variants.filter((variant) => variant.active);
  const pool = variants.length > 0 ? variants : product.variants;
  const first = pool[0];

  selection = { number: first?.number ?? "", height: first?.height ?? "", color: first?.color ?? "" };
  galleryIndex = 0;

  renderDialog(pool);

  // Chrome сбрасывает прокрутку документа при showModal(): запоминаем позицию и возвращаем её.
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  scrollBeforeOpen = { x: scrollX, y: scrollY };
  const rootStyle = document.documentElement.style;
  const previousBehavior = rootStyle.scrollBehavior;
  rootStyle.scrollBehavior = "auto";

  dialog.classList.remove("is-closing");
  dialog.showModal();
  document.documentElement.classList.add("dialog-open");
  window.scrollTo(scrollX, scrollY);
  window.requestAnimationFrame(() => {
    rootStyle.scrollBehavior = previousBehavior;
  });

  qs<HTMLButtonElement>("[data-pdp-close]", dialog)?.focus({ preventScroll: true });
}

function renderDialog(pool: Variant[]): void {
  if (!dialog || !currentProduct) return;
  const product = currentProduct;

  const titleEl = qs<HTMLElement>("[data-pdp-title]", dialog);
  const categoryEl = qs<HTMLElement>("[data-pdp-category]", dialog);
  const descEl = qs<HTMLElement>("[data-pdp-desc]", dialog);
  const optionsEl = qs<HTMLElement>("[data-pdp-options]", dialog);
  const priceEl = qs<HTMLElement>("[data-pdp-price]", dialog);
  const priceNote = qs<HTMLElement>("[data-pdp-price-note]", dialog);

  if (titleEl) titleEl.textContent = product.title;
  if (categoryEl) categoryEl.textContent = product.category;
  if (descEl) {
    descEl.textContent =
      product.description ||
      "Описание уточняйте по телефону — расскажем о сорте, стойкости и составе букета.";
  }

  const numbers = unique(pool.map((variant) => variant.number));
  if (!numbers.includes(selection.number)) selection.number = numbers[0] ?? "";
  const heights = unique(
    pool.filter((variant) => !selection.number || variant.number === selection.number).map((variant) => variant.height),
  );
  if (!heights.includes(selection.height)) selection.height = heights[0] ?? "";
  const colors = unique(
    pool
      .filter(
        (variant) =>
          (!selection.number || variant.number === selection.number) &&
          (!selection.height || variant.height === selection.height),
      )
      .map((variant) => variant.color),
  );
  if (!colors.includes(selection.color)) selection.color = colors[0] ?? "";

  if (optionsEl && !product.available) {
    optionsEl.innerHTML =
      '<p class="pdp__hint">Позиция временно недоступна. Позвоните — подскажем, когда появится, или подберём замену.</p>';
  } else if (optionsEl) {
    optionsEl.replaceChildren(buildOptions({ numbers, heights, colors, pool }));

    // Резервируем высоту под вторую строку вариантов, чтобы диалог не «прыгал»
    // при переключении количества, когда набор высот меняется.
    const allHeights = unique(pool.map((variant) => variant.height).filter(Boolean));
    dialog.classList.toggle("pdp--reserve", allHeights.length > 1);
  }

  const variant = pickVariant(pool);
  if (priceEl) {
    priceEl.textContent =
      product.available && variant?.price ? formatPrice(variant.price) : "по запросу";
  }
  if (priceNote) {
    priceNote.textContent = variant && product.available ? "за позицию" : "";
  }

  gallery = galleryFor(product, variant);
  if (galleryIndex >= gallery.length) galleryIndex = 0;
  updateMedia(product, gallery);
}

function galleryFor(product: Product, variant: Variant | null): string[] {
  const photos: string[] = [];
  const sources = product.photos.length ? [variant?.photo ?? null, ...product.photos] : [variant?.photo ?? null, product.photo];
  for (const source of sources) {
    if (source && !photos.includes(source)) photos.push(source);
  }
  return photos;
}

function formatNumber(value: string): string {
  return /^\d+$/.test(value) ? `${value} шт.` : value;
}

function formatHeight(value: string): string {
  return /^\d+$/.test(value) ? `${value} см` : value;
}

function colorsFor(pool: Variant[], number: string, height: string): string[] {
  return unique(
    pool
      .filter((variant) => (!number || variant.number === number) && (!height || variant.height === height))
      .map((variant) => variant.color),
  );
}

function buildOptions(input: { numbers: string[]; heights: string[]; colors: string[]; pool: Variant[] }): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = "pdp__options";

  const rows: HTMLElement[] = [];
  const numericNumbers = input.numbers.some((value) => /^\d+$/.test(value));

  if (input.numbers.length > 0) {
    rows.push(
      createOptionRow({
        label: numericNumbers ? "Количество" : "Размер",
        values: input.numbers,
        selected: selection.number,
        display: formatNumber,
        pool: input.pool,
        onPick: (value) => {
          selection.number = value;
          const allowed = unique(
            input.pool
              .filter((variant) => variant.number === value)
              .map((variant) => variant.height),
          );
          if (!allowed.includes(selection.height)) selection.height = allowed[0] ?? "";
          const allowedColors = colorsFor(input.pool, value, selection.height);
          if (!allowedColors.includes(selection.color)) selection.color = allowedColors[0] ?? "";
        },
      }),
    );
  }

  if (input.heights.length > 0) {
    rows.push(
      createOptionRow({
        label: "Высота",
        values: input.heights,
        selected: selection.height,
        display: formatHeight,
        pool: input.pool,
        onPick: (value) => {
          selection.height = value;
          const allowedColors = colorsFor(input.pool, selection.number, value);
          if (!allowedColors.includes(selection.color)) selection.color = allowedColors[0] ?? "";
        },
      }),
    );
  }

  if (input.colors.length > 0) {
    rows.push(
      createOptionRow({
        label: "Сорт / Вариант",
        values: input.colors,
        selected: selection.color,
        pool: input.pool,
        onPick: (value) => {
          selection.color = value;
        },
      }),
    );
  }

  wrapper.append(...rows);
  return wrapper;
}

interface OptionRow {
  label: string;
  values: string[];
  selected: string;
  display?: (value: string) => string;
  pool: Variant[];
  onPick: (value: string) => void;
}

/** Одна строка «метка — значение»: и для чипов, и для единственного значения. */
function createOptionRow({ label, values, selected, display, pool, onPick }: OptionRow): HTMLElement {
  const row = document.createElement("div");
  row.className = "pdp__row";
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", label);

  const labelEl = document.createElement("span");
  labelEl.className = "pdp__label";
  labelEl.textContent = label;
  row.append(labelEl);

  if (values.length === 1) {
    const value = document.createElement("span");
    value.className = "pdp__static-value";
    value.textContent = display ? display(values[0]) : values[0];
    row.append(value);
    return row;
  }

  const list = document.createElement("div");
  list.className = "pdp__opts";

  for (const value of values) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "opt";
    button.textContent = display ? display(value) : value;
    button.setAttribute("aria-pressed", String(value === selected));
    button.addEventListener("click", () => {
      onPick(value);
      if (currentProduct) renderDialog(pool);
    });
    list.append(button);
  }

  row.append(list);
  return row;
}

function pickVariant(pool: Variant[]): Variant | null {
  return (
    pool.find(
      (variant) =>
        variant.number === selection.number &&
        variant.height === selection.height &&
        (variant.color ?? "") === selection.color,
    ) ??
    pool.find((variant) => variant.number === selection.number && (variant.color ?? "") === selection.color) ??
    pool.find((variant) => variant.number === selection.number) ??
    pool[0] ??
    null
  );
}

function stepGallery(delta: number): void {
  if (!dialog?.open || gallery.length < 2) return;
  galleryIndex = (galleryIndex + delta + gallery.length) % gallery.length;
  if (currentProduct) updateMedia(currentProduct, gallery);
}

function updateMedia(product: Product, photos: string[]): void {
  if (!dialog) return;
  const media = qs<HTMLElement>("[data-pdp-media]", dialog);
  const card = qs<HTMLElement>(`[data-product][data-id="${product.id}"]`);
  if (!media) return;

  const source = photos[galleryIndex] ?? null;
  media.replaceChildren();
  media.classList.toggle("has-gallery", photos.length > 1);

  if (source) {
    const img = document.createElement("img");
    img.src = assetUrl(source) ?? "";
    img.alt = product.title;
    img.decoding = "async";
    media.append(img);
  } else {
    const placeholder = qs<HTMLElement>(".placeholder", card ?? document);
    if (placeholder) {
      media.append(placeholder.cloneNode(true));
    } else {
      const fallback = document.createElement("div");
      fallback.className = "placeholder";
      media.append(fallback);
    }
  }

  if (photos.length > 1) {
    const counter = document.createElement("span");
    counter.className = "pdp__counter";
    counter.textContent = `${galleryIndex + 1} / ${photos.length}`;
    counter.setAttribute("aria-label", `Фото ${galleryIndex + 1} из ${photos.length}`);
    counter.setAttribute("aria-live", "polite");
    media.append(counter);
    media.append(buildThumbs(product, photos));

    const nav = document.createElement("div");
    nav.className = "pdp__nav";
    const chevrons = [
      { delta: -1, className: "pdp__nav-btn--prev", label: "Предыдущее фото", path: "M15 18l-6-6 6-6" },
      { delta: 1, className: "pdp__nav-btn--next", label: "Следующее фото", path: "M9 18l6-6-6-6" },
    ];
    for (const item of chevrons) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `pdp__nav-btn ${item.className}`;
      button.setAttribute("aria-label", item.label);
      button.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${item.path}"/></svg>`;
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        stepGallery(item.delta);
      });
      nav.append(button);
    }
    media.append(nav);
  }
}

/** Миниатюры грузим облегчённой версией -640.webp, с откатом на полное фото. */
function thumbUrl(photo: string): string {
  const url = assetUrl(photo) ?? "";
  if (/^https?:/i.test(url) || !/\.(webp|jpe?g|png)$/i.test(url)) return url;
  return url.replace(/\.(webp|jpe?g|png)$/i, "-640.webp");
}

/** AVIF-версия миниатюры (если файл сгенерирован при импорте/сборке). */
function thumbAvifUrl(photo: string): string {
  const url = thumbUrl(photo);
  if (/^https?:/i.test(url) || !/\.webp$/i.test(url)) return "";
  return url.replace(/\.webp$/i, ".avif");
}

function buildThumbs(product: Product, photos: string[]): HTMLElement {
  const list = document.createElement("div");
  list.className = "pdp__thumbs";

  for (const [index, photo] of photos.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pdp__thumb";
    button.setAttribute("aria-label", `Фото ${index + 1}`);
    button.setAttribute("aria-pressed", String(index === galleryIndex));

    const img = document.createElement("img");
    const full = assetUrl(photo) ?? "";
    img.src = thumbUrl(photo);
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", () => {
      if (full && img.src !== full) img.src = full;
    });

    const avif = thumbAvifUrl(photo);
    if (avif) {
      const picture = document.createElement("picture");
      const source = document.createElement("source");
      source.srcset = avif;
      source.type = "image/avif";
      picture.append(source, img);
      button.append(picture);
    } else {
      button.append(img);
    }

    button.addEventListener("click", () => {
      galleryIndex = index;
      updateMedia(product, photos);
    });

    list.append(button);
  }

  return list;
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

/* -------------------------------- URL ---------------------------------- */

function readUrl(): void {
  const params = new URLSearchParams(window.location.search);
  const query = (params.get("q") ?? "").slice(0, 120);
  const category = params.get("cat") ?? "all";
  state.query = query;
  state.category = category;
  if (params.get("popular") === "1") state.popularOnly = true;
  state.showUnavailable = params.get("hide") !== "1";
  if (params.get("all") === "1") state.showUnavailable = true;
}

function writeUrl(): void {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.category !== "all") params.set("cat", state.category);
  if (state.popularOnly) params.set("popular", "1");
  if (!state.showUnavailable) params.set("hide", "1");
  const search = params.toString();
  const url = `${window.location.pathname}${search ? `?${search}` : ""}`;
  window.history.replaceState(null, "", url);
}
