import { TAXONOMY_VERSION, type Capabilities } from '../../shared/research';
import { ApiError, type Env, type PublicVideo } from './types';
import { hash, parseYouTube } from './providers';
import { wakeAI, wakeWork, type Services } from './jobs';
import { analyticsMode } from './analytics';
import { generateChannelSummary } from './summary';
const json = (body: unknown, status = 200, cookie?: string) => new Response(JSON.stringify(body), { status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(cookie ? { 'Set-Cookie': cookie } : {}) } });
async function hmac(value: string, secret: string) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
    return { key, bytes: new TextEncoder().encode(value) };
}
async function session(request: Request, secret: string, create: boolean) {
    const value = /(?:^|;\s*)yi_session=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
    if (value && /^[a-f0-9-]{36}\.\d{10}\.[a-f0-9]{64}$/.test(value)) {
        const [id, time, sig] = value.split('.');
        const { key, bytes } = await hmac(id + '.' + time, secret);
        const signature = new Uint8Array(sig.match(/../g)!.map(b => parseInt(b, 16)));
        if (Number(time) > Date.now() / 1000 - 7 * 86400 && Number(time) <= Date.now() / 1000 && await crypto.subtle.verify('HMAC', key, signature, bytes))
            return { actor: await hash(id + secret), cookie: undefined };
    }
    if (!create)
        throw new ApiError('session_required', 401);
    const valueBase = crypto.randomUUID() + '.' + Math.floor(Date.now() / 1000);
    const { key, bytes } = await hmac(valueBase, secret);
    const signature = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, bytes)), b => b.toString(16).padStart(2, '0')).join('');
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
    return { actor: await hash(valueBase.split('.')[0] + secret), cookie: `yi_session=${valueBase}.${signature}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secure}` };
}
async function readBody(request: Request) {
    if (!request.headers.get('content-type')?.startsWith('application/json'))
        throw new ApiError('json_required', 415);
    const reader = request.body?.getReader();
    let text = '', size = 0;
    if (reader) {
        const decoder = new TextDecoder();
        while (true) {
            const chunk = await reader.read();
            if (chunk.done)
                break;
            size += chunk.value.byteLength;
            if (size > 8192) {
                await reader.cancel();
                throw new ApiError('body_too_large', 413);
            }
            text += decoder.decode(chunk.value, { stream: true });
        }
        text += decoder.decode();
    }
    try {
        const b = JSON.parse(text);
        if (!b || typeof b !== 'object' || Array.isArray(b))
            throw Error();
        return b as Record<string, unknown>;
    }
    catch {
        throw new ApiError('invalid_json');
    }
}
export function capabilities(env: Env): Capabilities {
    const mode = analyticsMode(env);
    return { configured: !!(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY && env.SESSION_SECRET && env.APP_ORIGIN), youtube: !!env.YOUTUBE_API_KEY, ai: !!env.DEEPSEEK_API_KEY, analyticsEnabled: mode !== 'disabled', analyticsMode: mode };
}
export async function handle(request: Request, env: Env, s?: Services): Promise<Response> {
    let cookie: string | undefined;
    try {
        const url = new URL(request.url), path = url.pathname;
        if (request.method === 'GET' && path === '/api/capabilities')
            return json({ ...capabilities(env), databaseReady: s ? await s.store.ready() : false });
        if (!s || !capabilities(env).configured)
            throw new ApiError('backend_not_configured', 503);
        if (!['GET', 'POST'].includes(request.method))
            throw new ApiError('method_not_allowed', 405);
        if (request.method === 'POST' && request.headers.get('origin') !== env.APP_ORIGIN)
            throw new ApiError('origin_rejected', 403);
        const auth = await session(request, env.SESSION_SECRET, request.method === 'POST');
        cookie = auth.cookie;
        if (request.method === 'POST' && path === '/api/workspaces') {
            await readBody(request);
            return json({ workspace: await s.store.createWorkspace(auth.actor) }, 201, cookie);
        }
        const workspaceRoute = /^\/api\/workspaces\/([a-f0-9-]{36})\/(heartbeat|release)(?:\/(UC[\w-]{22}))?$/.exec(path);
        if (request.method === 'POST' && workspaceRoute) {
            await readBody(request);
            if (workspaceRoute[2] === 'heartbeat') {
                if (workspaceRoute[3])
                    throw new ApiError('not_found', 404);
                const workspace = await s.store.heartbeat(workspaceRoute[1], auth.actor);
                if (!workspace)
                    throw new ApiError('workspace_inactive', 409);
                await wakeWork(s);
                return json({ workspace }, 200, cookie);
            }
            if (!await s.store.releaseWorkspace(workspaceRoute[1], auth.actor, workspaceRoute[3]))
                throw new ApiError('workspace_not_found', 404);
            return json({ released: true }, 200, cookie);
        }
        const summaryMatch = /^\/api\/channels\/(UC[\w-]{22})\/summary$/.exec(path);
        if (request.method === 'POST' && summaryMatch) {
            if (!s.approved)
                throw new ApiError('analysis_disabled', 403);
            if (!s.aiConfigured)
                throw new ApiError('ai_not_configured', 503);
            if (!await s.store.hasAccess(summaryMatch[1], auth.actor))
                throw new ApiError('channel_not_found', 404);
            if (!await s.store.admit(auth.actor, await hash(env.SESSION_SECRET + (request.headers.get('CF-Connecting-IP') ?? 'local'))))
                throw new ApiError('rate_limited', 429);
            const body = await readBody(request), locale = body.locale === 'en' || body.locale === 'zh-Hant' ? body.locale : null;
            const target = body.target ?? 500;
            if (!locale)
                throw new ApiError('invalid_locale');
            if (target !== 500 && target !== 2000)
                throw new ApiError('invalid_target');
            return json(await generateChannelSummary(s.store, s.ai, summaryMatch[1], locale, target), 200, cookie);
        }
        const importMatch = /^\/api\/imports\/([a-f0-9-]{36})$/.exec(path);
        if (request.method === 'GET' && importMatch) {
            const job = await s.store.job(importMatch[1], auth.actor);
            if (!job)
                throw new ApiError('job_not_found', 404);
            return json({ job }, 200, cookie);
        }
        const channelMatch = /^\/api\/channels\/(UC[\w-]{22})\/(videos|refresh)$/.exec(path);
        if (request.method === 'POST' && (path === '/api/imports' || channelMatch?.[2] === 'refresh')) {
            if (!env.YOUTUBE_API_KEY)
                throw new ApiError('youtube_not_configured', 503);
            if (!await s.store.admit(auth.actor, await hash(env.SESSION_SECRET + (request.headers.get('CF-Connecting-IP') ?? 'local'))))
                throw new ApiError('rate_limited', 429);
            const body = await readBody(request), target = body.target ?? 500;
            if (target !== 500 && target !== 2000)
                throw new ApiError('invalid_target');
            if (typeof body.workspaceId !== 'string' || !/^[a-f0-9-]{36}$/.test(body.workspaceId))
                throw new ApiError('workspace_required');
            const workspace = await s.store.workspace(body.workspaceId, auth.actor);
            if (!workspace || workspace.released || Date.parse(workspace.expiresAt) <= Date.now())
                throw new ApiError('workspace_inactive', 409);
            const refresh = channelMatch?.[2] === 'refresh';
            if (refresh && !await s.store.hasAccess(channelMatch![1], auth.actor))
                throw new ApiError('channel_not_found', 404);
            const input = refresh ? 'https://youtube.com/channel/' + channelMatch![1] : body.url;
            if (typeof input !== 'string')
                throw new ApiError('invalid_url');
            parseYouTube(input);
            const channel = await s.youtube.resolve(input, async () => {
                const current = await s.store.workspace(workspace.id, auth.actor);
                if (!current || current.released || Date.parse(current.expiresAt) <= Date.now() || current.revision !== workspace.revision)
                    throw new ApiError('workspace_inactive', 409);
            });
            const prior = await s.store.channel(channel.id);
            if (!prior)
                await s.store.saveChannel({ data: channel, cursor: null, exhausted: false, imported: 0, updatedAt: channel.fetchedAt });
            else if (refresh)
                await s.store.saveChannel({ ...prior, data: channel });
            else
                await s.store.saveChannel({ ...prior, data: { ...prior.data, title: channel.title, handle: channel.handle, thumbnail: channel.thumbnail,
                        subscribers: channel.subscribers, views: channel.views, videoCount: channel.videoCount, fetchedAt: channel.fetchedAt } });
            const subscription = await s.store.subscribe(workspace.id, auth.actor, channel.id, target, workspace.revision);
            if (subscription !== 'ok')
                throw new ApiError(subscription === 'full' ? 'maxChannels' : 'workspace_inactive', subscription === 'full' ? 400 : 409);
            const staleCovered = prior && Date.parse(prior.updatedAt) < Date.now() - 86400000 && (prior.imported >= target || prior.exhausted);
            const job = await s.store.createJob(channel.id, target, refresh || staleCovered ? 'refresh' : 'import', auth.actor);
            if (job.status !== 'completed')
                await s.queue.send({ kind: 'import', id: job.id });
            else if (s.approved && s.aiConfigured)
                await wakeAI(s);
            return json({ job, channel }, 202, cookie);
        }
        if (request.method === 'GET' && channelMatch?.[2] === 'videos') {
            if (!await s.store.hasAccess(channelMatch[1], auth.actor))
                throw new ApiError('channel_not_found', 404);
            const channel = await s.store.channel(channelMatch[1]);
            if (!channel)
                throw new ApiError('channel_not_found', 404);
            const offset = Number(url.searchParams.get('offset') ?? 0), limit = Number(url.searchParams.get('limit') ?? 200), target = Number(url.searchParams.get('target') ?? 500);
            if (!Number.isInteger(offset) || offset < 0 || offset > 2000 || !Number.isInteger(limit) || limit < 1 || limit > 200 || ![500, 2000].includes(target))
                throw new ApiError('invalid_page');
            const total = Math.min(target, await s.store.count(channelMatch[1]));
            const videos = offset >= total ? [] : await s.store.videos(channelMatch[1], offset, Math.min(limit, total - offset));
            const records = s.approved ? await s.store.classRecords(videos.map(v => v.id)) : [];
            const enriched = videos.map(v => decorateRecord(v, s, records.find(r => r.videoId === v.id) ?? null));
            const workspaceId = url.searchParams.get('workspaceId') ?? undefined;
            if (workspaceId && (!/^[a-f0-9-]{36}$/.test(workspaceId) || !await s.store.workspace(workspaceId, auth.actor)))
                throw new ApiError('workspace_not_found', 404);
            return json({ channel: channel.data, videos: enriched, nextOffset: offset + videos.length < total ? offset + videos.length : null,
                total, hasOlder: !channel.exhausted || channel.imported > target, analyticsEnabled: s.approved,
                classified: enriched.filter(v => v.classification?.status === 'classified').length,
                workState: await s.store.workState(channelMatch[1], workspaceId, auth.actor, s.approved && s.aiConfigured) }, 200, cookie);
        }
        const videoMatch = /^\/api\/videos\/([\w-]{11})$/.exec(path);
        if (request.method === 'GET' && videoMatch) {
            const v = await s.store.video(videoMatch[1]);
            if (!v || !await s.store.hasAccess(v.channelId, auth.actor))
                throw new ApiError('video_unavailable', 404);
            return json({ video: await decorate(v, s) }, 200, cookie);
        }
        throw new ApiError('not_found', 404);
    }
    catch (error) {
        const e = error instanceof ApiError ? error : new ApiError('service_unavailable', 503, true);
        return json({ error: { code: e.code, retryable: e.retryable } }, e.status, cookie);
    }
}
async function decorate(video: PublicVideo, s: Services): Promise<PublicVideo> {
    const record = s.approved ? await s.store.classRecord(video.id) : null;
    return decorateRecord(video, s, record);
}
function decorateRecord(video: PublicVideo, s: Services, record: Awaited<ReturnType<Services['store']['classRecord']>>): PublicVideo {
    const classification = record?.hash === video.inputHash && record.data.version === TAXONOMY_VERSION ? record.data : {
        topic: 'unknown' as const, format: 'unknown' as const, reason: s.approved ? 'Awaiting classification.' : 'Analysis is switched off.', evidence: [], sources: [],
        status: s.approved ? 'pending' as const : 'disabled' as const, version: TAXONOMY_VERSION, model: s.model, updatedAt: video.fetchedAt,
    };
    return { ...video, classification };
}
