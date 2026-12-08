import { useCallback, useEffect, useRef, useState } from 'react';
import type { Capabilities, ImportJob, VideoPage, WorkState } from '../../../shared/research';
import { TAXONOMY_VERSION, topicDefinitions, formatDefinitions, type PublicVideo } from '../../../shared/research';
import type { Channel, Video, Topic, Format } from './model';
import { WorkspaceSession, releaseOnLeave } from './workspace-session';
export class ResearchApiError extends Error {
    constructor(public code: string, public retryable = false) { super(code); }
}
export async function api<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    let response: Response;
    try {
        response = await fetch('/api/' + path, { method: body === undefined ? 'GET' : 'POST', credentials: 'same-origin', signal,
            headers: body === undefined ? {} : { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    }
    catch (e) {
        if (signal?.aborted)
            throw e;
        throw new ResearchApiError('network_error', true);
    }
    let data: unknown;
    try {
        data = await response.json();
    }
    catch {
        throw new ResearchApiError('backend_not_configured');
    }
    if (!response.ok) {
        const error = (data as {
            error?: {
                code: string;
                retryable: boolean;
            };
        }).error;
        throw new ResearchApiError(error?.code ?? 'service_unavailable', error?.retryable);
    }
    return data as T;
}
interface Override {
    topic: Topic;
    format: Format;
    version: string;
}
export const overridesKey = 'youtube-insider:classification-overrides:v1';
export function readOverrides(): Record<string, Override> {
    try {
        const data: unknown = JSON.parse(localStorage.getItem(overridesKey) ?? '{}');
        if (!data || typeof data !== 'object' || Array.isArray(data))
            return {};
        return Object.fromEntries(Object.entries(data).filter(([id, value]) => {
            const v = value as Partial<Override> | null;
            return /^[\w-]{11}$/.test(id) && v?.version === TAXONOMY_VERSION && typeof v.topic === 'string' && Object.hasOwn(topicDefinitions, v.topic) && typeof v.format === 'string' && Object.hasOwn(formatDefinitions, v.format);
        }));
    }
    catch {
        return {};
    }
}
function fromVideo(v: PublicVideo): Video { return { ...v, title: { en: v.title, 'zh-Hant': v.title }, topic: v.classification?.topic ?? 'unknown', format: v.classification?.format ?? 'unknown', source: 'youtube', titleStyle: 'unknown' }; }
export function useLiveResearch(enabled: boolean) {
    const [channels, setChannels] = useState<Channel[]>([]), [videos, setVideos] = useState<Video[]>([]);
    const [jobs, setJobs] = useState<Record<string, ImportJob>>({});
    const [caps, setCaps] = useState<Capabilities | null>(null), [error, setError] = useState('');
    const [busy, setBusy] = useState(false), [older, setOlder] = useState<Record<string, boolean>>({});
    const [overrides, setOverrides] = useState(readOverrides);
    const [workStates, setWorkStates] = useState<Record<string, WorkState>>({});
    const [dataStates, setDataStates] = useState<Record<string, 'ready' | 'error'>>({});
    const [workspaceReady, setWorkspaceReady] = useState(false);
    const [requestedTargets, setRequestedTargets] = useState<Record<string, number>>({});
    const [workspaceEpoch, setWorkspaceEpoch] = useState(0), [pollEpoch, setPollEpoch] = useState(0);
    const workspace = useRef<WorkspaceSession | null>(null);
    const restoreMembers = useRef<{
        id: string;
        target: number;
    }[]>([]);
    const targets = useRef<Record<string, number>>({});
    const pending = useRef(false), generation = useRef(0), adding = useRef(false);
    const load = useCallback(async (id: string, signal?: AbortSignal) => {
        const expectedGeneration = generation.current, all: Video[] = [];
        let offset: number | null = 0;
        try {
            while (offset !== null) {
                const workspaceId = workspace.current?.id;
                if (!workspaceId || workspace.current?.closed)
                    return false;
                const page: VideoPage = await api<VideoPage>(`channels/${id}/videos?offset=${offset}&limit=200&target=${targets.current[id] ?? 500}&workspaceId=${workspaceId}`, undefined, signal);
                if (expectedGeneration !== generation.current)
                    return false;
                all.push(...page.videos.map(fromVideo));
                offset = page.nextOffset;
                setOlder(current => ({ ...current, [id]: page.hasOlder }));
                if (page.workState)
                    setWorkStates(current => ({ ...current, [id]: page.workState! }));
            }
        }
        catch (error) {
            if (!signal?.aborted && expectedGeneration === generation.current) {
                setDataStates(current => current[id] === 'ready' ? current : { ...current, [id]: 'error' });
            }
            throw error;
        }
        if (expectedGeneration === generation.current) {
            setVideos(current => [...current.filter(v => v.channelId !== id), ...all]);
            setDataStates(current => current[id] === 'ready' ? current : { ...current, [id]: 'ready' });
        }
        return all.some(v => v.classification?.status === 'pending');
    }, []);
    useEffect(() => {
        if (!enabled)
            return;
        const controller = new AbortController();
        api<Capabilities>('capabilities', undefined, controller.signal).then(setCaps).catch(e => { if (!controller.signal.aborted)
            setError(e.code ?? 'network_error'); });
        return () => controller.abort();
    }, [enabled]);
    useEffect(() => {
        if (!enabled || !caps?.configured || caps.databaseReady === false)
            return;
        let active = true;
        const current = new WorkspaceSession(api, releaseOnLeave, result => { if (active && !current.closed)
            setJobs(jobs => ({ ...jobs, [result.channel.id]: result.job })); });
        workspace.current = current;
        const report = (e: unknown) => { if (active && !current.closed)
            setError((e as {
                code?: string;
            }).code ?? 'network_error'); };
        const heartbeat = () => void current.heartbeat().then(resumed => { if (active && resumed)
            setPollEpoch(n => n + 1); }).catch(report);
        queueMicrotask(() => {
            if (active)
                void (async () => {
                    await current.ensure();
                    if (!active)
                        return;
                    const members = restoreMembers.current;
                    restoreMembers.current = [];
                    for (const m of members) {
                        const result = await current.import('https://youtube.com/channel/' + m.id, m.target);
                        if (active)
                            setJobs(jobs => ({ ...jobs, [m.id]: result.job }));
                    }
                    if (active)
                        setWorkspaceReady(true);
                    if (active && members.length)
                        setPollEpoch(n => n + 1);
                })().catch(report);
        });
        const timer = window.setInterval(heartbeat, 15000);
        const leave = () => current.close(true);
        const visible = () => { if (!document.hidden)
            heartbeat(); };
        const restored = (event: PageTransitionEvent) => { if (event.persisted) {
            restoreMembers.current = current.snapshot();
            generation.current++;
            setWorkspaceReady(false);
            setWorkspaceEpoch(n => n + 1);
        } };
        window.addEventListener('pagehide', leave);
        window.addEventListener('online', heartbeat);
        document.addEventListener('visibilitychange', visible);
        window.addEventListener('pageshow', restored);
        return () => { active = false; window.clearInterval(timer); window.removeEventListener('pagehide', leave); window.removeEventListener('online', heartbeat); document.removeEventListener('visibilitychange', visible); window.removeEventListener('pageshow', restored); current.close(); if (workspace.current === current)
            workspace.current = null; };
    }, [enabled, caps?.configured, caps?.databaseReady, workspaceEpoch]);
    useEffect(() => {
        if (!enabled || !Object.keys(jobs).length)
            return;
        const controller = new AbortController();
        let active = true;
        const poll = async () => {
            if (pending.current)
                return;
            pending.current = true;
            try {
                let keepPolling = false;
                for (const job of Object.values(jobs)) {
                    const result = await api<{
                        job: ImportJob;
                    }>('imports/' + job.id, undefined, controller.signal);
                    if (!active)
                        return;
                    const awaitingLabels = await load(job.channelId, controller.signal);
                    if (active && JSON.stringify(result.job) !== JSON.stringify(job))
                        setJobs(current => ({ ...current, [job.channelId]: result.job }));
                    keepPolling ||= ['queued', 'running'].includes(result.job.status) || (!!awaitingLabels && !!caps?.ai && !!caps?.analyticsEnabled);
                }
                if (!keepPolling)
                    window.clearInterval(timer);
            }
            catch (e) {
                if (active)
                    setError(e instanceof ResearchApiError ? e.code : 'network_error');
            }
            finally {
                pending.current = false;
            }
        };
        const timer = window.setInterval(() => void poll(), 5000);
        void poll();
        return () => { active = false; controller.abort(); window.clearInterval(timer); };
    }, [enabled, jobs, load, caps?.ai, caps?.analyticsEnabled, pollEpoch]);
    const submit = async (url: string, target = 500, refreshId?: string) => {
        if (adding.current)
            return null;
        adding.current = true;
        setBusy(true);
        setError('');
        const expectedGeneration = generation.current;
        try {
            const current = workspace.current;
            if (!current)
                throw new ResearchApiError(caps?.databaseReady === false ? 'database_setup_required' : 'workspace_required');
            const result = await current.import(url, target, refreshId);
            if (generation.current !== expectedGeneration || workspace.current !== current)
                return null;
            targets.current[result.channel.id] = target;
            setRequestedTargets(current => ({ ...current, [result.channel.id]: target }));
            setChannels(current => {
                if (current.some(c => c.id === result.channel.id))
                    return current.map(c => c.id === result.channel.id ? { ...c, fetchedAt: result.channel.fetchedAt, subscribers: result.channel.subscribers } : c);
                return [...current, { id: result.channel.id, name: { en: result.channel.title, 'zh-Hant': result.channel.title }, handle: result.channel.handle,
                        initials: Array.from(result.channel.title).slice(0, 2).join(''), subscribers: result.channel.subscribers, thumbnail: result.channel.thumbnail,
                        fetchedAt: result.channel.fetchedAt, color: `var(--chart-${current.length + 1})` }];
            });
            setJobs(current => ({ ...current, [result.channel.id]: result.job }));
            return result.channel.id;
        }
        catch (e) {
            if (expectedGeneration === generation.current)
                setError((e as {
                    code?: string;
                }).code ?? 'network_error');
            return null;
        }
        finally {
            adding.current = false;
            setBusy(false);
        }
    };
    const save = (id: string, topic: Topic, format: Format) => {
        const next = { ...overrides, [id]: { topic, format, version: TAXONOMY_VERSION } };
        setOverrides(next);
        try {
            localStorage.setItem(overridesKey, JSON.stringify(next));
        }
        catch {
            setError('storage_unavailable');
        }
    };
    const loadDetail = async (id: string) => {
        try {
            const result = await api<{
                video: PublicVideo;
            }>('videos/' + id);
            setVideos(current => current.map(v => v.id === id ? fromVideo(result.video) : v));
        }
        catch (e) {
            setError(e instanceof ResearchApiError ? e.code : 'network_error');
        }
    };
    const restore = (id: string) => {
        const next = { ...overrides };
        delete next[id];
        setOverrides(next);
        try {
            localStorage.setItem(overridesKey, JSON.stringify(next));
        }
        catch {
            setError('storage_unavailable');
        }
    };
    const reset = () => { workspace.current?.close(); generation.current++; setWorkspaceReady(false); setWorkspaceEpoch(n => n + 1); setChannels([]); setVideos([]); setJobs({}); setWorkStates({}); setDataStates({}); targets.current = {}; setRequestedTargets({}); setOlder({}); setError(''); };
    const remove = (id: string) => { generation.current++; void workspace.current?.remove(id).catch(e => setError((e as {
        code?: string;
    }).code ?? 'network_error')); setChannels(current => current.filter(c => c.id !== id)); setVideos(current => current.filter(v => v.channelId !== id)); setJobs(current => { const next = { ...current }; delete next[id]; return next; }); setWorkStates(current => { const next = { ...current }; delete next[id]; return next; }); setDataStates(current => { const next = { ...current }; delete next[id]; return next; }); setRequestedTargets(current => { const next = { ...current }; delete next[id]; return next; }); delete targets.current[id]; };
    return { channels, videos: videos.map(v => overrides[v.id]?.version === TAXONOMY_VERSION ? { ...v, topic: overrides[v.id].topic, format: overrides[v.id].format } : v), jobs, requestedTargets, workStates, dataStates, workspaceReady: enabled && workspaceReady && !!caps?.configured && caps.databaseReady !== false, caps, error, busy, older, overrides, submit, save, restore, reset, remove, loadDetail };
}
