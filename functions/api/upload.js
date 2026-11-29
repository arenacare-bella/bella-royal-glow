// Image upload (admin only). Stores the image in KV. Public read via /api/img?id=...
const H = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const reply = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });
async function sha(s) { return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))); }
async function pwOk(given, real) {
  if (!given || !real) return false;
  const a = await sha(given), b = await sha(real);
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
export async function onRequest({ request, env }) {
  if (!env.BELLA_KV) return reply({ error: "storage_not_configured" }, 503);
  if (request.method !== "POST" && request.method !== "PUT") return reply({ error: "method_not_allowed" }, 405);
  if (!(await pwOk(request.headers.get("x-admin-password"), env.ADMIN_PASSWORD))) {
    await new Promise((r) => setTimeout(r, 600));
    return reply({ error: "wrong_password" }, 401);
  }
  const type = (request.headers.get("content-type") || "").split(";")[0].trim();
  if (!["image/jpeg", "image/png", "image/webp"].includes(type)) return reply({ error: "bad_type" }, 415);
  const buf = await request.arrayBuffer();
  if (buf.byteLength < 100 || buf.byteLength > 2_500_000) return reply({ error: "bad_size" }, 413);
  const id = Array.from(crypto.getRandomValues(new Uint8Array(8))).map((x) => x.toString(16).padStart(2, "0")).join("");
  await env.BELLA_KV.put("img:" + id, buf, { metadata: { type } });
  return reply({ ok: true, url: "/api/img?id=" + id });
}
