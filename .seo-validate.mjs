import fs from "node:fs";

const html = fs.readFileSync("dist/index.html", "utf8");
const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
console.log("jsonld blocks:", ld.length);
const data = JSON.parse(ld[0]);
console.log("graph types:", data["@graph"].map((x) => x["@type"]));
console.log("product count:", data["@graph"].find((x) => x["@type"] === "ItemList").itemListElement.length);
console.log("faq questions:", data["@graph"].find((x) => x["@type"] === "FAQPage").mainEntity.length);

const grab = (re) => (html.match(re) || [])[1] || null;
console.log("robots:", grab(/<meta name="robots" content="([^"]+)"/));
console.log("geo.position:", grab(/<meta name="geo\.position" content="([^"]+)"/));
console.log("og:image:type:", grab(/<meta property="og:image:type" content="([^"]+)"/));
console.log("twitter:image:alt:", !!grab(/<meta name="twitter:image:alt" content="([^"]+)"/));

const imgs = [...html.matchAll(/<img[^>]*>/g)].slice(0, 5).map((m) => {
  const tag = m[0];
  return {
    loading: (tag.match(/loading="(\w+)"/) || [])[1] || "-",
    fetchpriority: (tag.match(/fetchpriority="(\w+)"/) || [])[1] || "-",
    alt: (tag.match(/alt="([^"]*)"/) || [])[1] || "",
  };
});
console.log("first images:", imgs);

const nf = fs.readFileSync("dist/404.html", "utf8");
console.log("404 title:", (nf.match(/<title>([^<]+)<\/title>/) || [])[1]);
console.log("404 noindex:", /noindex/.test(nf));
console.log("404 has catalog link:", /href="\/"/.test(nf));

const sitemap = fs.readFileSync("dist/sitemap.xml", "utf8").replace(/\s+/g, " ");
console.log("sitemap:", sitemap.slice(0, 240));
