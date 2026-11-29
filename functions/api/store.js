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
const priceNum = (v) => {
  if (v === "" || v == null) return null;
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};
const imageOk = (v) => typeof v === "string" && (v.startsWith("/") || v.startsWith("https://")) && v.length < 500;

function cleanProduct(p, i) {
  const price = priceNum(p && p.price);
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
  const price = priceNum(o && o.price);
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
  if (o.h) out.h = true;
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
const imgOk = (v) => v === "none" || (v.length < 600 && /^(\/|https:\/\/)/i.test(v));

function cleanList(arr, fields, max) {
  if (!Array.isArray(arr)) return undefined;
  return arr.slice(0, max).map((it) => {
    const o = {};
    for (const [k, len] of fields) o[k] = str(it && it[k], len);
    return o;
  }).filter((o) => Object.values(o).some((v) => v.trim() !== ""));
}
const SECTION_IDS = ["offers", "benefits", "why", "details", "reviews", "faq", "order", "contact", "hero", "trust", "header", "footer", "float", "sticky"];
function cleanExtras(e) {
  const out = {};
  if (!e || typeof e !== "object") return out;
  const lists = { benefits: [["t", 120], ["d", 300], ["h", 1]], why: [["t", 120], ["d", 300], ["h", 1]], reviews: [["n", 80], ["c", 600], ["i", 4], ["h", 1]], faq: [["q", 300], ["a", 1500], ["h", 1]], trust: [["t", 120], ["h", 1]] };
  for (const [k, f] of Object.entries(lists)) {
    const v = cleanList(e[k], f, 40);
    if (v !== undefined) out[k] = v;
  }
  out.hidden = Array.isArray(e.hidden) ? e.hidden.filter((x) => SECTION_IDS.includes(x)) : [];
  return out;
}


const hex = (v) => (typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : "");
const pick = (v, list) => (list.includes(v) ? v : "");
const FONT_KEYS = ["cairo", "tajawal", "almarai", "amiri", "playfair", "cormorant", "poppins", "montserrat", "lora", "jost", "changa", "reemkufi"];
const MOVABLE = ["hero", "trust", "offers", "benefits", "why", "details", "reviews", "faq", "order", "contact"];
const BLOCK_TYPES = ["text", "image", "gallery", "banner", "cards", "faq", "button", "spacer", "html"];
const FIELD_TYPES = ["text", "tel", "email", "number", "textarea", "select"];
function cleanBlocks(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const b of arr.slice(0, 20)) {
    if (!b || typeof b !== "object") continue;
    let id = str(b.id, 24).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const link = typeof b.btnLink === "string" && urlOk(b.btnLink) ? b.btnLink : "";
    const img = typeof b.image === "string" && imgOk(b.image) ? b.image : "";
    out.push({
      h: !!b.h, id, type: BLOCK_TYPES.includes(b.type) ? b.type : "text",
      title: str(b.title, 200), text: str(b.text, 3000), image: img,
      btnText: str(b.btnText, 80), btnLink: link,
      bg: hex(b.bg), color: hex(b.color),
      align: pick(b.align, ["right", "center", "left"]) || "center",
      html: str(b.html, 6000),
      width: Math.min(100, Math.max(20, Math.round(Number(b.width)) || 100)),
      round: pick(b.round, ["square", "mid", "round", "circle"]) || "mid",
      pad: pick(b.pad, ["s", "m", "l"]) || "m",
      cols: pick(String(b.cols), ["1", "2", "3"]) || "2",
      items: (Array.isArray(b.items) ? b.items.slice(0, 30) : []).map((it) => ({
        t: str(it && it.t, 200), d: str(it && it.d, 1500), q: str(it && it.q, 300), a: str(it && it.a, 1500),
        image: typeof (it && it.image) === "string" && imgOk(it.image) ? it.image : "", h: !!(it && it.h),
      })),
    });
  }
  return out;
}
function cleanFields(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, 12).map((f) => ({
    label: str(f && f.label, 80), type: FIELD_TYPES.includes(f && f.type) ? f.type : "text",
    options: str(f && f.options, 500), required: !!(f && f.required), placeholder: str(f && f.placeholder, 80), h: !!(f && f.h),
  })).filter((f) => f.label.trim() !== "");
}
function cleanDesign(d, blockIds) {
  const out = { colors: {}, fonts: {}, sectionBg: {} };
  if (!d || typeof d !== "object") return out;
  for (const k of ["primary", "primary2", "btnBg", "btnBg2", "btnText", "bg", "text", "gold", "cardBg"]) out.colors[k] = hex(d.colors && d.colors[k]);
  out.fonts.heading = pick(d.fonts && d.fonts.heading, FONT_KEYS);
  out.fonts.body = pick(d.fonts && d.fonts.body, FONT_KEYS);
  const sc = Number(d.scale);
  out.scale = Number.isFinite(sc) && sc >= 80 && sc <= 130 ? Math.round(sc) : 100;
  out.btn = pick(d.btn, ["pill", "round", "square"]);
  out.cardRadius = pick(d.cardRadius, ["square", "mid", "round"]);
  out.shadow = pick(d.shadow, ["none", "soft", "strong"]);
  out.border = pick(d.border, ["off", "on"]);
  const ok = new Set([...MOVABLE, ...blockIds.map((i) => "b:" + i)]);
  const lay = Array.isArray(d.layout) ? d.layout.filter((k) => typeof k === "string" && ok.has(k)) : [];
  out.layout = [...new Set(lay)];
  if (d.sectionBg && typeof d.sectionBg === "object") {
    for (const [k, v] of Object.entries(d.sectionBg)) if (ok.has(k) && hex(v)) out.sectionBg[k] = hex(v);
  }
  out.customCss = str(d.customCss, 8000).replace(/<\/?\s*style/gi, "").replace(/<\s*script/gi, "");
  return out;
}

export async function onRequest({ request, env }) {
  if (!env.BELLA_KV) return reply({ error: "storage_not_configured" }, 503);
  if (request.method === "GET") {
    const raw = await env.BELLA_KV.get("store");
    return new Response(raw || "{}", { headers: JSON_HEADERS });
  }
  if (request.method === "DELETE") {
    if (!(await passwordOk(request.headers.get("x-admin-password"), env.ADMIN_PASSWORD))) {
      await new Promise((r) => setTimeout(r, 600));
      return reply({ error: "wrong_password" }, 401);
    }
    await env.BELLA_KV.delete("store");
    return reply({ ok: true });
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
    const blocks = cleanBlocks(body.blocks);
    try {
  await env.BELLA_KV.put("store", JSON.stringify({ products, offers, texts, images, links, meta, extras: cleanExtras(body.extras), blocks, formFields: cleanFields(body.formFields), design: cleanDesign(body.design, blocks.map((b) => b.id)), savedAt: new Date().toISOString() }));
    } catch (e) { return reply({ error: "kv_write_failed", detail: String((e && e.message) || e).slice(0, 200) }, 503); }
    return reply({ ok: true });
  }
  return reply({ error: "method_not_allowed" }, 405);
}
