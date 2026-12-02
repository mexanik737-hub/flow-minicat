const base = "https://zelflower.ru";
const html = await (await fetch(base + "/", { signal: AbortSignal.timeout(20000) })).text();

const cssMatch = html.match(/href="(\/_assets\/[^"]+\.css)"/);
const cssPath = cssMatch ? cssMatch[1] : null;
if (cssPath) {
  const cssBuf = await fetch(base + cssPath, { signal: AbortSignal.timeout(20000) });
  const bytes = (await cssBuf.arrayBuffer()).byteLength;
  console.log("css file:", cssPath, "| bytes:", bytes, "| KB:", Math.round(bytes / 1024));
}

const og = await fetch(base + "/og.jpg", { signal: AbortSignal.timeout(20000) });
console.log("og.jpg bytes:", (await og.arrayBuffer()).byteLength);

const text = html
  .replace(/<script[\s\S]*?<\/script>/g, " ")
  .replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&[a-z#0-9]+;/g, " ")
  .replace(/\s+/g, " ");
console.log("html text length:", text.length);

const words = ["Зеленоград", "цветы", "букет", "доставка", "самовывоз", "оплата", "цена", "роза", "тюльпан", "срезка", "флорист", "магазин", "заказ", "ежедневно", "09:00", "20:00", "Георгиевский", "телефон", "купить"];
for (const w of words) {
  const n = (text.toLowerCase().match(new RegExp(w.toLowerCase(), "g")) || []).length;
  if (n) console.log("  ", w, n);
}

console.log("sitemap:", (await (await fetch(base + "/sitemap.xml")).text()).trim());
console.log("robots:", (await (await fetch(base + "/robots.txt")).text()).trim());
