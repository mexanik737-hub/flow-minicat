#!/usr/bin/env node
/**
 * Синхронизация витрины с Google Sheets.
 *
 * Читает публичные листы «Товары» и «Вариации» через gviz CSV, нормализует данные
 * и записывает src/data/catalog.json — единственный источник данных для сборки.
 *
 * Запуск:  npm run sync            (сеть)
 *          node scripts/sync-sheets.mjs --offline   (использовать существующий catalog.json)
 *
 * Переменные окружения: SHEET_ID (по умолчанию — таблица магазина).
 */
import { existsSync, readdirSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const SHEET_ID =
  process.env.SHEET_ID || "1iE1Jximu5xEHjvTHOm5ydXW36CM3JPptTBXiaBnRLTo";
const SHEETS = { products: "Товары", variants: "Вариации" };
const OUT_FILE = path.join("src", "data", "catalog.json");
const PHOTOS_DIR = path.join("public", "photos");
const PHOTO_EXT = /\.(webp|jpe?g|png)$/i;
const OFFLINE = process.argv.includes("--offline");
const IF_MISSING = process.argv.includes("--if-missing");

const log = (...args) => console.log("[sync]", ...args);

/* ------------------------------- CSV ------------------------------- */

/** Минимальный RFC4180-парсер: кавычки, экранированные кавычки, переводы строк. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((row) => row.some((cell) => cell.trim() !== ""));
}

/* ----------------------------- helpers ----------------------------- */

const clean = (value) =>
  String(value ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function parseNumber(value) {
  const raw = clean(value)
    .replace(/[₽\s]/g, "")
    .replace(",", ".");
  if (raw === "") return null;
  const num = Number(raw);
  return Number.isFinite(num) ? num : null;
}

function parseBool(value) {
  const raw = clean(value).toLowerCase();
  return ["true", "1", "да", "yes", "истина", "y"].includes(raw);
}

const TRANSLIT = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh", з: "z",
  и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
  с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "c", ч: "ch", ш: "sh", щ: "sch",
  ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya",
};

function slugify(value) {
  return clean(value)
    .toLowerCase()
    .split("")
    .map((char) => TRANSLIT[char] ?? char)
    .join("")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "category";
}

/** Путь к фото: внешний URL как есть, локальный — без ведущего слэша. */
function normalizePhoto(value) {
  const raw = clean(value);
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.replace(/^\/+/, "");
}

/**
 * Главное фото хранится в полном размере.
 * Для плитки каталога берём облегчённый сосед `<имя>-640.webp`, если он есть в репозитории.
 */
function cardPhotoVariant(photo) {
  if (!photo || /^https?:\/\//i.test(photo) || !PHOTO_EXT.test(photo)) return null;
  const candidate = photo.replace(PHOTO_EXT, "-640.webp");
  return existsSync(path.join("public", candidate)) ? candidate : null;
}

/* --------------------- фото из файлов public/photos --------------------- */

/** Облегчённая версия: <имя без расширения>-640.webp. */
function thumbName(file) {
  return file.replace(PHOTO_EXT, "-640.webp");
}

/**
 * Индекс фото по имени файла. Основной формат — `p<ID>-<номер>.webp|jpg|png`
 * (p1-1, p1-2, …, p10-7). Старые имена `p<ID>-<текст>-<номер>` поддерживаются
 * для совместимости. Файлы `-640.webp`/`-640.avif` и нераспознанные пропускаются.
 */
function scanPhotoFiles(dir = PHOTOS_DIR) {
  const result = new Map();
  if (!existsSync(dir)) return result;
  for (const file of readdirSync(dir)) {
    if (!PHOTO_EXT.test(file) || /-640\.(webp|jpe?g|png|avif)$/i.test(file)) continue;
    const match =
      file.match(/^p(\d+)-(\d+)\.(webp|jpe?g|png)$/i) ||
      file.match(/^p(\d+)(.*)\.(webp|jpe?g|png)$/i);
    if (!match) continue;
    const id = String(Number(match[1]));
    if (!result.has(id)) result.set(id, []);
    result.get(id).push(file);
  }
  const byNumber = (file) => {
    const numbers = file.match(/\d+/g);
    return numbers ? Number(numbers[numbers.length - 1]) : Number.MAX_SAFE_INTEGER;
  };
  for (const [id, files] of result) {
    files.sort((a, b) => byNumber(a) - byNumber(b) || a.localeCompare(b));
    result.set(id, files.map((file) => `photos/${file}`));
  }
  return result;
}

/** Догенерирует облегчённые версии -640.webp и -640.avif, если их нет. */
async function ensureThumbs(files) {
  const unique = [...new Set(files)];
  const missing = unique.filter((file) => {
    return !existsSync(path.join(PHOTOS_DIR, thumbName(file))) ||
      !existsSync(path.join(PHOTOS_DIR, thumbName(file).replace(/\.webp$/i, ".avif")));
  });
  if (!missing.length) return 0;
  let sharp;
  try {
    ({ default: sharp } = await import("sharp"));
  } catch {
    log("sharp не установлен — 640-версии не сгенерированы");
    return 0;
  }
  let created = 0;
  for (const file of missing) {
    const source = path.join(PHOTOS_DIR, file);
    const thumb = path.join(PHOTOS_DIR, thumbName(file));
    try {
      if (!existsSync(thumb)) {
        const buffer = await sharp(source)
          .rotate()
          .resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        await writeFile(thumb, buffer);
        await writeFile(thumb.replace(/\.webp$/i, ".avif"),
          await sharp(buffer).avif({ quality: 55, effort: 4 }).toBuffer());
        created += 1;
      } else if (!existsSync(thumb.replace(/\.webp$/i, ".avif"))) {
        await writeFile(thumb.replace(/\.webp$/i, ".avif"),
          await sharp(thumb).avif({ quality: 55, effort: 4 }).toBuffer());
        created += 1;
      }
    } catch (error) {
      log(`не удалось сделать 640 для ${file}: ${error.message}`);
    }
  }
  return created;
}

/** Число из подписи вариации: «15 шт.» → 15, «40 см» → 40. */
function leadingNumber(value) {
  const match = clean(value).match(/\d+(?:[.,]\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : Number.POSITIVE_INFINITY;
}

/* ------------------------------ sheets ----------------------------- */

async function fetchSheet(name, attempt = 1) {
  const url =
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv` +
    `&sheet=${encodeURIComponent(name)}`;
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(30_000),
      headers: { "user-agent": "flower-shop-catalog/1.0 (+static build)" },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    if (/^\s*<!doctype html/i.test(text) || /google-site-verification/i.test(text)) {
      throw new Error("таблица недоступна без авторизации (получен HTML)");
    }
    return parseCsv(text);
  } catch (error) {
    if (attempt < 3) {
      await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
      return fetchSheet(name, attempt + 1);
    }
    throw new Error(`лист «${name}»: ${error.message}`);
  }
}

/**
 * Превращает матрицу в записи по заголовку; при несовпадении заголовков — по позиции.
 * Необязательные колонки (например, photo_url для вариаций) читаются по имени, если они есть.
 */
function toRecords(rows, requiredHeaders, label, optionalHeaders = []) {
  const [headerRow, ...body] = rows;
  const header = headerRow.map((cell) => clean(cell).toLowerCase());
  const byName = requiredHeaders.every((name) => header.includes(name));

  const records = body.map((row) => {
    const record = {};
    requiredHeaders.forEach((name, index) => {
      const column = byName ? header.indexOf(name) : index;
      record[name] = column >= 0 ? row[column] ?? "" : "";
    });
    optionalHeaders.forEach((name) => {
      const column = header.indexOf(name);
      record[name] = column >= 0 ? row[column] ?? "" : "";
    });
    return record;
  });

  if (!byName) {
    log(`лист «${label}»: заголовки не совпали, читаю по порядку колонок`);
  }
  const missingOptional = optionalHeaders.filter((name) => !header.includes(name));
  if (missingOptional.length) {
    log(`лист «${label}»: нет колонок ${missingOptional.join(", ")} — считаю пустыми`);
  }
  return records.filter((record) =>
    Object.values(record).some((value) => clean(value) !== ""),
  );
}

/* ---------------------------- transform ---------------------------- */

function buildCatalog(productsRecords, variantsRecords, discoveredPhotos = new Map()) {
  const variantRows = variantsRecords.map((record) => ({
    productId: clean(record.product_id).replace(/\.0+$/, ""),
    title: clean(record.title),
    price: parseNumber(record.price),
    number: clean(record.number),
    height: clean(record.height),
    color: clean(record.color),
    active: parseBool(record.is_active),
    photo: normalizePhoto(record.photo_url),
  }));

  const seen = new Set();
  const duplicates = [];
  const variants = variantRows.filter((variant) => {
    const key = [variant.productId, variant.number, variant.height, variant.color, variant.price].join("|");
    if (seen.has(key)) {
      duplicates.push({ productId: variant.productId, ...variant });
      return false;
    }
    seen.add(key);
    return true;
  });

  const byProduct = new Map();
  for (const variant of variants) {
    if (!byProduct.has(variant.productId)) byProduct.set(variant.productId, []);
    byProduct.get(variant.productId).push(variant);
  }

  const categories = new Map();
  const products = [];

  for (const record of productsRecords) {
    const id = clean(record.product_id).replace(/\.0+$/, "");
    if (!id) continue;

    const category = clean(record.category) || "Без категории";
    const productVariants = (byProduct.get(id) ?? []).sort(
      (a, b) =>
        leadingNumber(a.number) - leadingNumber(b.number) ||
        leadingNumber(a.height) - leadingNumber(b.height) ||
        (a.price ?? 0) - (b.price ?? 0),
    );

    const activePrices = productVariants
      .filter((variant) => variant.active && typeof variant.price === "number")
      .map((variant) => variant.price);

    const categorySlug = slugify(category);
    if (!categories.has(categorySlug)) {
      categories.set(categorySlug, { slug: categorySlug, title: category, key: category });
    }

    // Фото и порядок — только из папки public/photos (по имени p<ID>-...).
    const galleryPhotos = discoveredPhotos.get(id) ?? [];
    const photos = [];
    for (const item of galleryPhotos) {
      const normalized = normalizePhoto(item);
      if (normalized && !photos.includes(normalized)) photos.push(normalized);
    }
    const mainPhoto = photos[0] ?? null;
    const photo = (mainPhoto ? cardPhotoVariant(mainPhoto) : null) ?? mainPhoto;

    products.push({
      id,
      title: clean(record.title) || `Товар ${id}`,
      category,
      categorySlug,
      description: clean(record.description),
      photo,
      photos,
      popular: parseBool(record.is_popular),
      variants: productVariants.map((variant, index) => ({
        id: `${id}-${index}`,
        title: variant.title || clean(record.title),
        price: variant.price,
        number: variant.number,
        height: variant.height,
        color: variant.color,
        photo: variant.photo,
        active: variant.active,
      })),
      available: activePrices.length > 0,
      priceFrom: activePrices.length ? Math.min(...activePrices) : null,
      priceTo: activePrices.length ? Math.max(...activePrices) : null,
      variantCount: productVariants.length,
      activeVariantCount: activePrices.length,
    });
  }

  const categoryList = [...categories.values()].map(({ slug, title, key }) => {
    const items = products.filter((product) => product.category === key);
    return {
      slug,
      title,
      count: items.length,
    };
  });

  const activePrices = products
    .filter((product) => product.priceFrom !== null)
    .map((product) => product.priceFrom);

  const catalog = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    source: {
      sheetId: SHEET_ID,
      sheets: SHEETS,
      url: `https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`,
    },
    currency: "RUB",
    categories: categoryList,
    products: products.sort((a, b) => Number(a.id) - Number(b.id)),
    stats: {
      products: products.length,
      available: products.filter((product) => product.available).length,
      variants: variants.length,
      withPhoto: products.filter((product) => product.photo).length,
      variantsWithPhoto: variants.filter((variant) => variant.photo).length,
      priceMin: activePrices.length ? Math.min(...activePrices) : null,
      priceMax: activePrices.length ? Math.max(...activePrices) : null,
    },
  };

  const report = {
    generatedAt: catalog.generatedAt,
    duplicates: duplicates.map((item) => `${item.productId}: ${item.number} ${item.height} — ${item.price} ₽`),
    productsWithoutActive: products
      .filter((product) => !product.available)
      .map((product) => `${product.id}. ${product.title}`),
    productsWithoutPhoto: products
      .filter((product) => !product.photo)
      .map((product) => `${product.id}. ${product.title}`),
    emptyDescriptions: products
      .filter((product) => !product.description)
      .map((product) => `${product.id}. ${product.title}`),
    categoryEqualsProduct: products
      .filter((product) => product.category === product.title)
      .map((product) => `${product.id}. ${product.title}`),
    badPrices: variants
      .filter((variant) => variant.price === null || variant.price <= 0)
      .map((variant) => `${variant.productId}: «${variant.number} / ${variant.height}» → ${variant.price}`),
    singleProductCategories: categoryList
      .filter((category) => category.count <= 1)
      .map((category) => category.title),
  };

  return { catalog, report };
}

/* ------------------------------- main ------------------------------ */

async function readExisting() {
  try {
    return JSON.parse(await readFile(OUT_FILE, "utf8"));
  } catch {
    return null;
  }
}

async function main() {
  if (IF_MISSING && existsSync(OUT_FILE)) {
    log(`${OUT_FILE} уже есть — синхронизация не нужна`);
    return;
  }
  if (OFFLINE) {
    const existing = await readExisting();
    if (!existing) throw new Error("нет catalog.json для offline-сборки");
    log(`offline: использую ${OUT_FILE} (${existing.stats?.products ?? "?"} товаров)`);
    return;
  }

  let productsRows;
  let variantsRows;
  try {
    [productsRows, variantsRows] = await Promise.all([
      fetchSheet(SHEETS.products),
      fetchSheet(SHEETS.variants),
    ]);
  } catch (error) {
    const existing = await readExisting();
    if (existing) {
      log(`ВНИМАНИЕ: ${error.message}`);
      log(`сеть недоступна — собираю на существующем снапшоте от ${existing.generatedAt}`);
      return;
    }
    throw error;
  }

  const productsRecords = toRecords(
    productsRows,
    ["product_id", "title", "category", "description", "is_popular"],
    SHEETS.products,
  );
  const variantsRecords = toRecords(
    variantsRows,
    ["product_id", "title", "price", "number", "height", "color", "is_active"],
    SHEETS.variants,
    ["photo_url"],
  );

  if (productsRecords.length === 0) throw new Error("лист «Товары» пуст");

  const discoveredPhotos = scanPhotoFiles();
  const filesToThumb = [];
  for (const list of discoveredPhotos.values()) {
    for (const item of list) filesToThumb.push(item.replace(/^photos\//, ""));
  }
  const createdThumbs = await ensureThumbs(filesToThumb);
  if (createdThumbs) log(`640-версий сгенерировано: ${createdThumbs}`);
  log(`файлов фото найдено: ${new Set(filesToThumb).size}, товаров с фото по имени: ${discoveredPhotos.size}`);

  const { catalog, report } = buildCatalog(productsRecords, variantsRecords, discoveredPhotos);

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

  log(`товаров: ${catalog.stats.products}, из них доступно: ${catalog.stats.available}`);
  log(`вариаций: ${catalog.stats.variants}, с фото: ${catalog.stats.withPhoto}`);
  if (report.duplicates.length) log(`дубликаты вариаций удалены: ${report.duplicates.length}`);
  if (report.badPrices.length) log(`проверьте цены: ${report.badPrices.length}`);
  if (report.productsWithoutActive.length) log(`без активных вариаций: ${report.productsWithoutActive.length}`);
  log(`записано: ${OUT_FILE}`);
}

main().catch((error) => {
  console.error("[sync] ОШИБКА:", error.message);
  process.exitCode = 1;
});
