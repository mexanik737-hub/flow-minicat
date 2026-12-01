#!/usr/bin/env node
/**
 * Скачивает woff2-подмножества Google Fonts (кириллица + латиница) в public/fonts
 * и генерирует src/styles/fonts.css. Нужен один раз (или при смене шрифтов).
 *
 * Запуск: node scripts/fetch-fonts.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const FAMILIES = [
  {
    css: "Cormorant+Garamond:ital,wght@0,300..700;1,300..700",
    dir: "cormorant-garamond",
  },
  {
    css: "Golos+Text:wght@400..600",
    dir: "golos-text",
  },
];

const KEEP_SUBSETS = ["cyrillic", "latin"];

const OUT_FONTS = path.join("public", "fonts");
const OUT_TS = path.join("src", "config", "fonts.generated.ts");

function blocksFromCss(css) {
  return css
    .split(/\/\*\s*([a-z-]+)\s*\*\//)
    .reduce((acc, chunk, index, all) => {
      if (index % 2 === 1) return acc; // имя подмножества
      const subset = all[index - 1] ?? "unknown";
      for (const match of chunk.matchAll(/@font-face\s*{([^}]+)}/g)) {
        acc.push({ subset, body: match[1] });
      }
      return acc;
    }, []);
}

const prop = (body, name) => {
  const match = body.match(new RegExp(`${name}:\\s*([^;]+);`));
  return match ? match[1].trim() : "";
};

async function main() {
  await mkdir(OUT_FONTS, { recursive: true });
  await mkdir(path.dirname(OUT_TS), { recursive: true });

  const faces = [];

  for (const family of FAMILIES) {
    const url = `https://fonts.googleapis.com/css2?family=${family.css}&display=swap`;
    const response = await fetch(url, { headers: { "user-agent": UA } });
    if (!response.ok) throw new Error(`${family.css}: HTTP ${response.status}`);
    const css = await response.text();

    for (const block of blocksFromCss(css)) {
      if (!KEEP_SUBSETS.includes(block.subset)) continue;
      const src = prop(block.body, "src");
      const file = src.match(/url\((https:[^)]+\.woff2)\)/)?.[1];
      if (!file) continue;

      const style = prop(block.body, "font-style") || "normal";
      const weight = prop(block.body, "font-weight") || "400";
      const range = prop(block.body, "unicode-range");
      const slug = `${family.dir}-${block.subset}-${style}-${weight.replace(/\s+/g, "")}`;
      const local = `fonts/${slug}.woff2`;

      const binary = await fetch(file, { headers: { "user-agent": UA } });
      if (!binary.ok) throw new Error(`${file}: HTTP ${binary.status}`);
      const buffer = Buffer.from(await binary.arrayBuffer());
      await writeFile(path.join("public", local), buffer);

      faces.push({
        family: family.dir === "cormorant-garamond" ? "Cormorant Garamond" : "Golos Text",
        local,
        style,
        weight,
        range,
        bytes: buffer.length,
      });
      console.log(`${local.padEnd(56)} ${(buffer.length / 1024).toFixed(1)} KB`);
    }
  }

  const ts = [
    "/* Сгенерировано scripts/fetch-fonts.mjs — не редактировать вручную. */",
    "/* Шрифты лежат локально: без внешних запросов и зависимости от доступности Google Fonts. */",
    "",
    "export interface FontFace {",
    "  family: string;",
    "  file: string;",
    "  style: string;",
    "  weight: string;",
    "  range?: string;",
    "}",
    "",
    "export const fontFaces: FontFace[] = [",
    ...faces.map(
      (face) =>
        `  { family: "${face.family}", file: "${path.basename(face.local)}", style: "${face.style}", weight: "${face.weight}"` +
        (face.range ? `, range: "${face.range}"` : "") +
        ` },`,
    ),
    "];",
    "",
  ].join("\n");

  await writeFile(OUT_TS, ts, "utf8");
  console.log(`\n${faces.length} файлов, конфиг шрифтов: ${OUT_TS}`);
}

main().catch((error) => {
  console.error("[fonts]", error.message);
  process.exitCode = 1;
});
