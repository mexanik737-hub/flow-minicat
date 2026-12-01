import { defineConfig } from "astro/config";

/**
 * Конфигурация не зависит от хостинга:
 * SITE_URL   — публичный адрес (для canonical, OG, sitemap);
 * BASE_PATH  — подкаталог при размещении в project pages ("/repo"), "/" при своём домене.
 */
const site = (process.env.SITE_URL || "https://example.com").trim();

function normalizeBase(value) {
  const raw = (value || "/").trim();
  if (!raw || raw === "/") return "/";
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withSlash.replace(/\/+$/, "");
}

export default defineConfig({
  site,
  base: normalizeBase(process.env.BASE_PATH),
  output: "static",
  compressHTML: true,
  trailingSlash: "ignore",
  devToolbar: { enabled: false },
  build: {
    assets: "_assets",
  },
});
