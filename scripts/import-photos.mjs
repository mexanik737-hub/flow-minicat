#!/usr/bin/env node
/**
 * Импорт фото из локальной папки (например, скачанной из Google Drive) в public/photos.
 *
 * Правила:
 *   - ID товара берётся из имени файла `p<ID>-...` или из имени папки `p<ID>` / `<ID>`;
 *   - порядок — по последнему числу в имени (…-1, …-2, …), иначе по алфавиту;
 *   - результат: p<ID>-<n>.webp (полный, до 1600 px, WebP q82) и p<ID>-<n>-640.webp
 *     (640 px, q80); метаданные (EXIF/GPS/ICC) удаляются при перекодировании;
 *   - существующие файлы не перезаписываются без --force.
 *
 * Запуск:
 *   node scripts/import-photos.mjs --src "C:\photos" [--out public/photos] [--dry-run] [--force]
 */

import { existsSync, rmSync } from "node:fs";
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
};
const has = (name) => args.includes(name);

const SRC = arg("--src");
const OUT = arg("--out", path.join("public", "photos"));
const DRY = has("--dry-run");
const FORCE = has("--force");
const REPLACE = has("--replace");
const FULL_MAX = 1600;
const THUMB_MAX = 640;
const FULL_QUALITY = 82;
const THUMB_QUALITY = 80;
const IMAGE_EXT = /\.(webp|jpe?g|png)$/i;

if (!SRC) {
  console.error('Укажите папку: node scripts/import-photos.mjs --src "C:\\photos"');
  process.exit(1);
}

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (IMAGE_EXT.test(entry.name)) files.push(full);
  }
  return files;
}

function productId(file) {
  const base = path.basename(file);
  const byName = base.match(/^p(\d+)(?:[-_. ]|\.|$)/i);
  if (byName) return String(Number(byName[1]));
  const parts = path.relative(SRC, file).split(path.sep);
  for (let i = parts.length - 2; i >= 0; i -= 1) {
    const byFolder = parts[i].match(/^p?(\d+)$/i);
    if (byFolder) return String(Number(byFolder[1]));
  }
  return null;
}

function producedNames(items, id) {
  const used = new Set();
  const names = [];
  let index = 0;
  for (const item of items) {
    index += 1;
    let number = Number.isFinite(item.order) ? item.order : index;
    while (used.has(number)) number += 1;
    used.add(number);
    names.push(
    `p${id}-${number}.webp`,
    `p${id}-${number}-640.webp`,
    `p${id}-${number}-640.avif`,
  );
  }
  return names;
}

function orderNumber(file) {
  const base = path.basename(file).replace(IMAGE_EXT, "");
  const numbers = base.match(/\d+/g);
  return numbers ? Number(numbers[numbers.length - 1]) : Number.NaN;
}

(async () => {
  const files = (await walk(SRC)).sort((a, b) => a.localeCompare(b, "ru"));
  if (files.length === 0) throw new Error("в папке нет изображений webp/jpg/png");
  if (!DRY) await mkdir(OUT, { recursive: true });

  const byProduct = new Map();
  const skipped = [];
  for (const file of files) {
    const id = productId(file);
    if (!id) {
      skipped.push(path.relative(SRC, file));
      continue;
    }
    const order = orderNumber(file);
    if (!byProduct.has(id)) byProduct.set(id, []);
    byProduct.get(id).push({ file, order, base: path.basename(file) });
  }

  let created = 0;
  let copied = 0;
  let existing = 0;
  const summary = [];
  const manifest = {};

  for (const id of [...byProduct.keys()].sort((a, b) => Number(a) - Number(b))) {
    const items = byProduct.get(id).sort(
      (a, b) =>
        (Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER) -
          (Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER) ||
        a.base.localeCompare(b.base, "ru"),
    );
    const used = new Set();
    const produced = [];
    let index = 0;

    for (const item of items) {
      index += 1;
      let number = Number.isFinite(item.order) ? item.order : index;
      while (used.has(number)) number += 1;
      used.add(number);
      const base = `p${id}-${number}`;
      const fullFile = path.join(OUT, `${base}.webp`);
      const thumbFile = path.join(OUT, `${base}-640.webp`);
      produced.push(`${base}.webp`);

      if (!FORCE && (existsSync(fullFile) || existsSync(thumbFile))) {
        existing += 1;
        continue;
      }
      if (DRY) {
        summary.push(`${id}\t+${base}`);
        continue;
      }

      const image = sharp(item.file).rotate();
      const buffer = await image.clone()
        .resize({ width: FULL_MAX, height: FULL_MAX, fit: "inside", withoutEnlargement: true })
        .webp({ quality: FULL_QUALITY })
        .toBuffer();
      const thumb = await image.clone()
        .resize({ width: THUMB_MAX, height: THUMB_MAX, fit: "inside", withoutEnlargement: true })
        .webp({ quality: THUMB_QUALITY })
        .toBuffer();
      await writeFile(fullFile, buffer);
      await writeFile(thumbFile, thumb);
      await writeFile(thumbFile.replace(/\.webp$/i, ".avif"),
        await sharp(thumb).avif({ quality: 55, effort: 4 }).toBuffer());
      created += 1;
    }
    manifest[id] = produced;
    summary.push(`${id}\t${produced.length} фото\t${produced.slice(0, 4).join(", ")}${produced.length > 4 ? "…" : ""}`);
  }

  manifest.products = byProduct.size;
  if (REPLACE) {
    for (const id of byProduct.keys()) {
      const pattern = new RegExp("^p" + id + "[-_.]");
      const keep = new Set(producedNames(byProduct.get(id), id));
      for (const name of await readdir(OUT).catch(() => [])) {
        if (!pattern.test(name)) continue;
        if (keep.has(name)) continue;
        if (DRY) continue;
        rmSync(path.join(OUT, name), { force: true });
      }
    }
  }

  console.log(`[import] источников: ${files.length}, товаров: ${byProduct.size}`);
  console.log(summary.join("\n"));
  if (skipped.length) console.log(`[import] пропущено без ID: ${skipped.length}\n  ${skipped.slice(0, 20).join("\n  ")}`);
  console.log(
    `[import] создано: ${created}, уже было: ${existing}; full ≤${FULL_MAX}px q${FULL_QUALITY}, thumb ≤${THUMB_MAX}px q${THUMB_QUALITY}`,
  );
  if (DRY) console.log("[import] режим --dry-run: файлы не записаны");
})();
