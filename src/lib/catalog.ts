/** Типы каталога и чистые функции, общие для сборки и клиента. */

export interface Variant {
  id: string;
  title: string;
  price: number | null;
  number: string;
  height: string;
  color: string;
  photo: string | null;
  active: boolean;
}

export interface Product {
  id: string;
  title: string;
  category: string;
  categorySlug: string;
  description: string;
  photo: string | null;
  photos: string[];
  popular: boolean;
  variants: Variant[];
  available: boolean;
  priceFrom: number | null;
  priceTo: number | null;
  variantCount: number;
  activeVariantCount: number;
}

export interface Category {
  slug: string;
  title: string;
  count: number;
  availableCount: number;
}

export interface Catalog {
  schemaVersion: number;
  generatedAt: string;
  source: { sheetId: string; sheets: { products: string; variants: string }; url: string };
  currency: string;
  categories: Category[];
  products: Product[];
  stats: {
    products: number;
    available: number;
    variants: number;
    withPhoto: number;
    variantsWithPhoto: number;
    priceMin: number | null;
    priceMax: number | null;
  };
}

const priceFormatter = new Intl.NumberFormat("ru-RU", {
  style: "currency",
  currency: "RUB",
  maximumFractionDigits: 0,
});

export function formatPrice(value: number | null | undefined): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "по запросу";
  return priceFormatter.format(value).replace(/\s/g, " ");
}

export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
  return many;
}

/** Нормализация для поиска: регистр, «ё», лишние пробелы. */
export function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Базовый путь хостинга: "/" или "/repo/". */
export const basePath = import.meta.env.BASE_URL.replace(/\/+$/, "");

/** Локальный путь фото превращаем в публичный с учётом base. */
export function assetUrl(photo: string | null | undefined): string | null {
  if (!photo) return null;
  if (/^https?:\/\//i.test(photo)) return photo;
  return `${basePath}/${photo.replace(/^\/+/, "")}`;
}

export function variantLabel(variant: Variant): string {
  return [variant.number, variant.height, variant.color].filter(Boolean).join(" · ");
}
