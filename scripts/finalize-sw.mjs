import fs from "node:fs";

const file = "dist/sw.js";
if (!fs.existsSync(file)) {
  throw new Error("dist/sw.js не найден — сначала соберите сайт");
}

const version = process.env.GITHUB_SHA || `${Date.now()}`;
const text = fs.readFileSync(file, "utf8");
if (!text.includes("__BUILD_VERSION__")) {
  throw new Error("в sw.js нет плейсхолдера __BUILD_VERSION__");
}
fs.writeFileSync(file, text.replaceAll("__BUILD_VERSION__", version), "utf8");
console.log(`[sw] версия кеша: ${version}`);
