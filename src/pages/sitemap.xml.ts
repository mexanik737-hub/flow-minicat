import type { APIRoute } from "astro";

export const prerender = true;

/**
 * Карта сайта: витрина одностраничная, поэтому в ней один канонический URL.
 * Адрес берётся из `site` (SITE_URL) и BASE_URL, чтобы файл работал и на
 * подкаталоге, и на своём домене. lastmod — дата сборки.
 */
export const GET: APIRoute = ({ site, url }) => {
  const origin = site ?? url.origin;
  const loc = new URL(import.meta.env.BASE_URL, origin).href;
  const lastmod = new Date().toISOString();

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`,
    "</urlset>",
    "",
  ].join("\n");

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
