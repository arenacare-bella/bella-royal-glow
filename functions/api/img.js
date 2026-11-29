export async function onRequest({ request, env }) {
  if (!env.BELLA_KV) return new Response("storage_not_configured", { status: 503 });
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[0-9a-f]{16}$/.test(id)) return new Response("not found", { status: 404 });
  const { value, metadata } = await env.BELLA_KV.getWithMetadata("img:" + id, "arrayBuffer");
  if (!value) return new Response("not found", { status: 404 });
  return new Response(value, { headers: { "content-type": (metadata && metadata.type) || "image/jpeg", "cache-control": "public, max-age=31536000, immutable" } });
}
