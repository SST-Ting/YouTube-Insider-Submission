import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { handle, capabilities } from './app';
import { services, processTask, type Services } from './jobs';
import { SupabaseStore } from './store';
import { ApiError, type Env, type Queue, type Task } from './types';
export interface EdgeSettings {
    url: string;
    key: string;
    youtube: string;
    deepseek: string;
    session: string;
    origin: string;
    gateway: string;
    runner: string;
    analysisEnabled: string;
    model: string;
}
type QueueName = 'yi_imports' | 'yi_ai';
interface Delivery {
    id: number;
    attempts: number;
    task: Task;
}
export class DatabaseQueue implements Queue {
    constructor(private db: SupabaseClient, readonly name: QueueName) { }
    private async call(operation: string, args: Record<string, unknown> = {}) {
        const { data, error } = await this.db.rpc('yi_queue', { operation, queue: this.name, ...args });
        if (error)
            throw new ApiError('queue_unavailable', 503, true);
        return data;
    }
    async send(task: Task, options?: {
        delaySeconds?: number;
    }) {
        await this.call('send', { value: task, delay: options?.delaySeconds ?? 0 });
    }
    async read(): Promise<Delivery | null> { return this.call('read'); }
    async finish(id: number, failed = false) { await this.call(failed ? 'archive' : 'delete', { message_id: id }); }
    async retry(id: number) { await this.call('retry', { message_id: id, delay: 185 }); }
}
export function edgeServices(settings: EdgeSettings) {
    const db = createClient(settings.url, settings.key, { auth: { persistSession: false, autoRefreshToken: false } });
    const imports = new DatabaseQueue(db, 'yi_imports'), ai = new DatabaseQueue(db, 'yi_ai');
    const env: Env = { SUPABASE_URL: settings.url, SUPABASE_SERVICE_ROLE_KEY: settings.key,
        YOUTUBE_API_KEY: settings.youtube, DEEPSEEK_API_KEY: settings.deepseek, SESSION_SECRET: settings.session,
        APP_ORIGIN: settings.origin, AI_ANALYSIS_ENABLED: settings.analysisEnabled, DEEPSEEK_MODEL: settings.model,
        TASKS: imports, AI_TASKS: ai };
    return { env, s: services(env, new SupabaseStore(settings.url, settings.key)), imports, ai, db };
}
async function matches(actual: string | null, expected: string) {
    const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
    const [a, b] = await Promise.all([digest(actual ?? ''), digest(expected)]);
    let different = 0;
    for (let i = 0; i < a.length; i++)
        different |= a[i] ^ b[i];
    return expected.length >= 32 && different === 0;
}
const denied = () => Response.json({ error: { code: 'not_authorized', retryable: false } }, { status: 401 });
export async function edgeApi(request: Request, settings: EdgeSettings, revision: string, wake: (promise: Promise<unknown>) => void) {
    const url = new URL(request.url);
    const prefix = url.pathname.startsWith('/functions/v1/research-api/') ? '/functions/v1/research-api' : '/research-api';
    const path = url.pathname.slice(prefix.length);
    if (path === '/api/health' && request.method === 'GET') {
        const { env, s } = edgeServices(settings);
        return Response.json({ backend: 'supabase', revision, ...capabilities(env), databaseReady: await s.store.ready() }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (!await matches(request.headers.get('x-yi-gateway'), settings.gateway))
        return denied();
    if (!url.pathname.startsWith(prefix + '/api/'))
        return new Response(null, { status: 404 });
    url.pathname = url.pathname.slice(prefix.length);
    const { env, s, db } = edgeServices(settings);
    const response = await handle(new Request(url, request), env, s);
    if (request.method === 'POST' && response.ok) {
        wake(Promise.resolve(db.rpc('yi_wake', {})).then(({ error }) => { if (error)
            console.warn('queue_wake_failed'); }));
    }
    return response;
}
export async function consumeOne(queue: Pick<DatabaseQueue, 'read' | 'finish' | 'retry'>, s: Services) {
    const delivery = await queue.read();
    if (!delivery)
        return false;
    try {
        await processTask(delivery.task, s);
        await queue.finish(delivery.id);
    }
    catch (error) {
        const retry = error instanceof ApiError && error.retryable && delivery.attempts <= 3;
        const allowed = delivery.task.kind === 'import'
            ? await s.store.taskFailed(delivery.task, error instanceof ApiError ? error.code : 'edge_failed', retry) : retry;
        if (allowed)
            await queue.retry(delivery.id);
        else
            await queue.finish(delivery.id, true);
        console.warn(JSON.stringify({ code: error instanceof ApiError ? error.code : 'edge_failed', task: delivery.task.kind, attempt: delivery.attempts }));
    }
    return true;
}
export async function edgeJobs(request: Request, settings: EdgeSettings, wake: (promise: Promise<unknown>) => void) {
    if (request.method !== 'POST' || !await matches(request.headers.get('x-yi-runner'), settings.runner))
        return denied();
    const runtime = edgeServices(settings);
    const { data, error } = await runtime.db.rpc('yi_queue_maintenance');
    if (error)
        return Response.json({ error: 'queue_unavailable' }, { status: 503 });
    if (data) {
        await runtime.s.store.expire();
        for (const t of await runtime.s.store.recover())
            await (t.kind === 'import' ? runtime.imports : runtime.ai).send(t);
    }
    wake(drain(runtime));
    return Response.json({ accepted: true }, { status: 202 });
}
async function drain(runtime: ReturnType<typeof edgeServices>) {
    const start = Date.now();
    runtime.s.canContinue = () => Date.now() - start < 60000;
    const lane = async (queue: DatabaseQueue) => {
        while (runtime.s.canContinue!()) {
            if (!await consumeOne(queue, runtime.s))
                break;
        }
    };
    try {
        await Promise.all([lane(runtime.imports), ...Array.from({ length: 5 }, () => lane(runtime.ai))]);
    }
    catch {
        console.warn('queue_drain_interrupted');
    }
}
