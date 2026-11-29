// Bella store data API. GET: public. PUT: needs the admin password.
// Needs: KV binding BELLA_KV and secret/variable ADMIN_PASSWORD in the Pages project.
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });

async function sha(s) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function passwordOk(given, real) {
  if (!given || !real) return false;
  const a = await sha(given), b = await sha(real);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 10000000 ? n : null;
};
const imageOk = (v) => typeof v === "string" && (v.startsWith("/") || v.startsWith("https://")) && v.length < 500;

function cleanProduct(p, i) {
  const price = num(p && p.price);
  if (price === null) return null;
  const old = p.oldPrice === "" || p.oldPrice == null ? 0 : num(p.oldPrice);
  if (old === null) return null;
  const out = {
    id: str(p.id, 40) || "p" + (i + 1),
    name: str(p.name, 200),
    price,
    weight: str(p.weight, 40),
    image: imageOk(p.image) ? p.image : "/bella-model.jpg",
    description: str(p.description, 1500),
  };
  if (old > 0) out.oldPrice = old;
  return out;
}
function cleanOffer(o, i) {
  const price = num(o && o.price);
  if (price === null) return null;
  const old = o.oldPrice === "" || o.oldPrice == null ? 0 : num(o.oldPrice);
  if (old === null) return null;
  const out = {
    id: str(o.id, 40) || "o" + (i + 1),
    title: str(o.title, 120),
    subtitle: str(o.subtitle, 200),
    price,
    badge: str(o.badge, 120),
  };
  if (old > 0) out.oldPrice = old;
  return out;
}

function cleanMap(m, valueOk, maxEntries) {
  const out = {};
  if (!m || typeof m !== "object" || Array.isArray(m)) return out;
  let n = 0;
  for (const [k, v] of Object.entries(m)) {
    if (n >= maxEntries) break;
    if (typeof k !== "string" || k.length === 0 || k.length > 600) continue;
    if (typeof v !== "string" || v.length === 0 || v.length > 2000 || !valueOk(v)) continue;
    out[k] = v;
    n++;
  }
  return out;
}
const urlOk = (v) => v.length < 600 && /^(\/|#|https:\/\/|tel:|mailto:)/i.test(v);
const imgOk = (v) => v.length < 600 && /^(\/|https:\/\/)/i.test(v);

function cleanList(arr, fields, max) {
  if (!Array.isArray(arr)) return undefined;
  return arr.slice(0, max).map((it) => {
    const o = {};
    for (const [k, len] of fields) o[k] = str(it && it[k], len);
    return o;
  }).filter((o) => Object.values(o).some((v) => v.trim() !== ""));
}
const SECTION_IDS = ["offers", "benefits", "why", "details", "reviews", "faq", "order", "contact"];
function cleanExtras(e) {
  const out = {};
  if (!e || typeof e !== "object") return out;
  const lists = { benefits: [["t", 120], ["d", 300]], why: [["t", 120], ["d", 300]], reviews: [["n", 80], ["c", 600], ["i", 4]], faq: [["q", 300], ["a", 1500]], trust: [["t", 120]] };
  for (const [k, f] of Object.entries(lists)) {
    const v = cleanList(e[k], f, 40);
    if (v !== undefined) out[k] = v;
  }
  out.hidden = Array.isArray(e.hidden) ? e.hidden.filter((x) => SECTION_IDS.includes(x)) : [];
  return out;
}

export async function onRequest({ request, env }) {
  if (!env.BELLA_KV) return reply({ error: "storage_not_configured" }, 503);
  if (request.method === "GET") {
    const raw = await env.BELLA_KV.get("store");
    return new Response(raw || "{}", { headers: JSON_HEADERS });
  }
  if (request.method === "PUT" || request.method === "POST") {
    if (!(await passwordOk(request.headers.get("x-admin-password"), env.ADMIN_PASSWORD))) {
      await new Promise((r) => setTimeout(r, 600));
      return reply({ error: "wrong_password" }, 401);
    }
    let body;
    try { body = await request.json(); } catch { return reply({ error: "bad_json" }, 400); }
    if (!Array.isArray(body.products) || !Array.isArray(body.offers) || body.products.length < 1 || body.products.length > 20 || body.offers.length > 12) {
      return reply({ error: "bad_shape" }, 400);
    }
    const products = body.products.map(cleanProduct);
    const offers = body.offers.map(cleanOffer);
    if (products.includes(null) || offers.includes(null)) return reply({ error: "bad_price" }, 400);
    const texts = cleanMap(body.texts, () => true, 500);
    const images = cleanMap(body.images, imgOk, 60);
    const links = cleanMap(body.links, urlOk, 60);
    const meta = { title: str(body.meta && body.meta.title, 200), description: str(body.meta && body.meta.description, 500) };
    await env.BELLA_KV.put("store", JSON.stringify({ products, offers, texts, images, links, meta, extras: cleanExtras(body.extras), savedAt: new Date().toISOString() }));
    return reply({ ok: true });
  }
  return reply({ error: "method_not_allowed" }, 405);
}
