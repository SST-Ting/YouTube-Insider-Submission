interface Context { request: Request; env: { SUPABASE_FUNCTION_URL?: string; RESEARCH_GATEWAY_SECRET?: string } }
export async function onRequest({ request, env }: Context) {
  if (!env.SUPABASE_FUNCTION_URL || !env.RESEARCH_GATEWAY_SECRET) return Response.json({ error: { code: 'backend_not_configured', retryable: false } }, { status: 503 });
  const source = new URL(request.url), target = new URL(env.SUPABASE_FUNCTION_URL);
  if (target.protocol !== 'https:' || !target.hostname.endsWith('.supabase.co')) return new Response(null, { status: 503 });
  if (!['GET', 'POST'].includes(request.method)) return new Response(null, { status: 405 });
  if (request.method === 'POST' && request.headers.get('origin') !== source.origin) return new Response(null, { status: 403 });
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > 8192) return new Response(null, { status: 413 });
  target.pathname = target.pathname.replace(/\/$/, '') + source.pathname;
  target.search = source.search;
  const headers = new Headers();
  for (const name of ['cookie', 'content-type', 'origin', 'cf-connecting-ip']) {
    const value = request.headers.get(name); if (value) headers.set(name, value);
  }
  headers.set('x-yi-gateway', env.RESEARCH_GATEWAY_SECRET);
  try {
    return await fetch(target, { method: request.method, headers, body: request.method === 'POST' ? request.body : undefined,
      redirect: 'manual', signal: AbortSignal.timeout(60_000) });
  } catch {
    return Response.json({ error: { code: 'backend_unavailable', retryable: true } }, { status: 502 });
  }
}
