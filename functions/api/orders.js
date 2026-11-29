// Orders. POST: public (customers). GET / DELETE: admin password.
const H = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
async function sha(s) { return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }
async function pwOk(given, real) {
  if (!given || !real) return false;
  const a = await sha(given), b = await sha(real);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const str = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
export async function onRequest({ request, env }) {
  if (!env.BELLA_KV) return reply({ error: "storage_not_configured" }, 503);
  if (request.method === "POST") {
    const origin = request.headers.get("origin");
    if (origin && new URL(origin).host !== new URL(request.url).host) return reply({ error: "forbidden" }, 403);
    const raw = await request.text();
    if (raw.length > 6000) return reply({ error: "too_big" }, 413);
    let b; try { b = JSON.parse(raw); } catch { return reply({ error: "bad_json" }, 400); }
    const o = {
      number: str(b.number, 40), name: str(b.name, 120), phone: str(b.phone, 40), governorate: str(b.governorate, 60),
      city: str(b.city, 120), address: str(b.address, 400), offer: str(b.offer, 160), quantity: str(String(b.quantity ?? ""), 10),
      notes: str(b.notes, 600), total: str(String(b.total ?? ""), 20),
      extra: (Array.isArray(b.extra) ? b.extra.slice(0, 12) : []).map((x) => ({ l: str(x && x.l, 80), v: str(x && x.v, 600) })),
      at: new Date().toISOString(),
    };
    if (!o.name && !o.phone) return reply({ error: "empty" }, 400);
    const key = "order:" + String(9999999999999 - Date.now()).padStart(13, "0") + "-" + Math.random().toString(36).slice(2, 7);
    await env.BELLA_KV.put(key, JSON.stringify(o));
    return reply({ ok: true });
  }
  if (!(await pwOk(request.headers.get("x-admin-password"), env.ADMIN_PASSWORD))) {
    await new Promise((r) => setTimeout(r, 600));
    return reply({ error: "wrong_password" }, 401);
  }
  if (request.method === "GET") {
    const l = await env.BELLA_KV.list({ prefix: "order:", limit: 40 });
    const items = await Promise.all(l.keys.map(async (k) => { const v = await env.BELLA_KV.get(k.name); try { return { key: k.name, ...JSON.parse(v) }; } catch { return null; } }));
    return reply({ orders: items.filter(Boolean), more: !l.list_complete });
  }
  if (request.method === "DELETE") {
    const key = new URL(request.url).searchParams.get("key") || "";
    if (!/^order:\d{13}-[a-z0-9]{1,6}$/.test(key)) return reply({ error: "bad_key" }, 400);
    await env.BELLA_KV.delete(key);
    return reply({ ok: true });
  }
  return reply({ error: "method_not_allowed" }, 405);
}
