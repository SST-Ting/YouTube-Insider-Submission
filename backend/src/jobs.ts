import { TAXONOMY_VERSION, type RealTopic, type RealFormat } from '../../shared/research';
import { ApiError, type Store, type Queue, type Task, type ClassRecord, type Env, type ClassClaim } from './types';
import { YouTube, DeepSeek } from './providers';
import { analyticsMode } from './analytics';
export interface Services {
    store: Store;
    queue: Queue;
    aiQueue?: Queue;
    youtube: YouTube;
    ai: DeepSeek;
    approved: boolean;
    model: string;
    aiConfigured: boolean;
    canContinue?: () => boolean;
}
class Paused extends Error {
}
export const wakeAI = (s: Services, delaySeconds = 0) => (s.aiQueue ?? s.queue).send({ kind: 'ai-dispatch', id: 'scheduler' }, delaySeconds ? { delaySeconds } : undefined);
export async function wakeWork(s: Services) { for (const task of await s.store.recover())
    await (task.kind === 'import' ? s.queue : s.aiQueue ?? s.queue).send(task); }
export async function processTask(task: Task, s: Services) {
    if (task.kind === 'classify' || task.kind === 'classify-page') {
        if (s.approved && s.aiConfigured)
            await wakeAI(s);
        return;
    }
    if (task.kind === 'ai-dispatch') {
        if (!s.approved || !s.aiConfigured)
            return;
        const claim = await s.store.claimNextClass();
        if (!claim)
            return;
        try {
            await classify(claim, s);
        }
        catch (error) {
            if (!(error instanceof Paused)) {
                const e = error instanceof ApiError ? error : new ApiError('classification_failed', 502, true);
                if (await s.store.taskFailed({ kind: 'classify', id: claim.videoId }, e.code, e.retryable))
                    await wakeAI(s, 185);
            }
        }
        finally {
            await s.store.releaseClass(claim.videoId, claim.lease);
            await wakeAI(s);
        }
        return;
    }
    const existing = await s.store.job(task.id);
    if (!existing || !await s.store.demand(existing.channelId))
        return;
    const job = await s.store.claimJob(task.id);
    if (!job)
        return;
    try {
        const channel = await s.store.channel(job.channelId);
        if (!channel)
            throw new ApiError('channel_expired', 404);
        const target = await s.store.demand(job.channelId);
        if (!target)
            throw new Paused();
        const before = await s.store.count(job.channelId);
        if (job.kind === 'import' && (before >= target || channel.exhausted)) {
            await s.store.finishStep(job, { status: 'completed', processed: before, error: null, retryable: false });
            if (s.approved && s.aiConfigured)
                await wakeAI(s);
            return;
        }
        if (!await s.store.demand(job.channelId))
            throw new Paused();
        const page = job.kind === 'refresh'
            ? { ids: (await s.store.staleVideos(job.channelId, job.createdAt, target)).map(v => v.id), next: null }
            : channel.pending?.length ? { ids: channel.pending, next: channel.cursor } : await s.youtube.page(channel.data.uploadsId, job.cursor);
        if (job.kind === 'import')
            await s.store.saveChannel({ ...channel, pending: page.ids, cursor: page.next });
        const permittedTarget = await s.store.demand(job.channelId);
        if (!permittedTarget)
            throw new Paused();
        if (job.kind === 'import' && before >= permittedTarget) {
            await s.store.finishStep(job, { status: 'completed', processed: before, error: null, retryable: false });
            if (s.approved && s.aiConfigured)
                await wakeAI(s);
            return;
        }
        if (job.kind === 'refresh')
            page.ids = (await s.store.staleVideos(job.channelId, job.createdAt, permittedTarget)).map(v => v.id);
        const incoming = await s.youtube.videos(page.ids);
        const matching = incoming.filter(v => v.channelId === job.channelId);
        const currentTarget = await s.store.demand(job.channelId) || target;
        const videos = job.kind === 'import' ? matching.slice(0, Math.max(0, currentTarget - before)) : matching;
        const pending = job.kind === 'import' ? matching.slice(videos.length).map(v => v.id) : [];
        await s.store.saveVideos(videos);
        if (job.kind === 'refresh')
            await s.store.removeVideos(page.ids.filter(id => !videos.some(v => v.id === id)));
        if (s.approved && s.aiConfigured) {
            await s.store.ensureTaxonomy();
            await wakeAI(s);
        }
        const imported = await s.store.count(job.channelId);
        const processed = job.kind === 'import' ? imported : job.processed + page.ids.length;
        const exhausted = job.kind === 'import' ? !page.next && !pending.length : channel.exhausted;
        if (job.kind === 'import') {
            await s.store.saveChannel({ ...channel, cursor: page.next, pending, exhausted, imported, updatedAt: new Date().toISOString() });
        }
        const complete = job.kind === 'import' ? exhausted || processed >= currentTarget : !page.ids.length || processed >= Math.min(currentTarget, before);
        if (job.kind === 'refresh' && complete)
            await s.store.saveChannel({ ...channel, imported, updatedAt: new Date().toISOString() });
        await s.store.finishStep(job, { status: complete ? 'completed' : 'queued', processed,
            skipped: job.skipped + page.ids.length - matching.length, cursor: page.next, error: null, retryable: false });
        if (await s.store.demand(job.channelId))
            await s.queue.send(task);
    }
    catch (error) {
        if (error instanceof Paused) {
            await s.store.finishStep(job, { status: 'queued', error: null, retryable: false });
            return;
        }
        const e = error instanceof ApiError ? error : new ApiError('import_failed', 502, true);
        await s.store.finishStep(job, { status: 'failed', error: e.code, retryable: e.retryable });
        throw e;
    }
}
async function classify(claim: ClassClaim, s: Services) {
    const id = claim.videoId, lease = claim.lease;
    const requireDemand = async () => { if (s.canContinue?.() === false || !await s.store.wanted(id))
        throw new Paused(); };
    await requireDemand();
    await s.store.ensureTaxonomy();
    const video = await s.store.video(id);
    if (!video)
        return;
    let record: ClassRecord = await s.store.classRecord(id) ?? { videoId: id, hash: video.inputHash, pipeline: {}, data: {
            topic: 'unknown', format: 'unknown', reason: '', evidence: [], status: 'pending', version: TAXONOMY_VERSION,
            model: s.model, sources: [], updatedAt: new Date().toISOString(),
        } };
    if (record.hash !== video.inputHash || record.data.version !== TAXONOMY_VERSION)
        record = { ...record, hash: video.inputHash, pipeline: {}, data: { ...record.data, status: 'pending', version: TAXONOMY_VERSION } };
    const p = record.pipeline;
    const checkpoint = async () => { record.data.updatedAt = new Date().toISOString(); await s.store.saveClass(record, lease); };
    try {
        if (!p.initial) {
            await requireDemand();
            p.initial = await s.ai.classify(video, []);
            await checkpoint();
        }
        if (p.initial.needsResearch) {
            if (!p.searchDone) {
                await requireDemand();
                try {
                    p.sources = await s.ai.search(video);
                }
                catch {
                    p.sources = [];
                }
                p.searchDone = true;
                await checkpoint();
            }
            for (let i = 0; i < Math.min(2, p.sources?.length ?? 0); i++) {
                const source = p.sources![i];
                if (p.fetchDone?.includes(source.url))
                    continue;
                await requireDemand();
                try {
                    p.sources![i] = await s.ai.fetch(source);
                }
                catch { }
                p.fetchDone = [...(p.fetchDone ?? []), source.url];
                await checkpoint();
            }
            if (p.sources?.length && !p.final) {
                await requireDemand();
                p.final = await s.ai.classify(video, p.sources);
                await checkpoint();
            }
        }
        const result = p.final ?? p.initial;
        record.data = { topic: result.needsResearch ? 'unknown' : result.topic as RealTopic,
            format: result.needsResearch ? 'unknown' : result.format as RealFormat,
            reason: result.reason, evidence: result.evidence, status: result.needsResearch ? 'review' : 'classified',
            version: TAXONOMY_VERSION, model: s.model, sources: p.sources ?? [], updatedAt: new Date().toISOString() };
        await checkpoint();
    }
    catch (error) {
        if (error instanceof Paused)
            throw error;
        const e = error instanceof ApiError ? error : new ApiError('classification_failed', 502, true);
        if (!e.retryable) {
            record.data.status = 'review';
            record.data.reason = e.code;
            await checkpoint();
        }
        throw e;
    }
}
export function services(env: Env, store: Store): Services {
    return { store, queue: env.TASKS, aiQueue: env.AI_TASKS, youtube: new YouTube(env.YOUTUBE_API_KEY, store),
        ai: new DeepSeek(env.DEEPSEEK_API_KEY, env.DEEPSEEK_MODEL || 'deepseek-flash', store),
        approved: analyticsMode(env) !== 'disabled', model: env.DEEPSEEK_MODEL || 'deepseek-flash', aiConfigured: !!env.DEEPSEEK_API_KEY };
}
