import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { ChannelSummary } from '../../../shared/research';
import { useCopy } from './copy';
import { useResearchEnvironment } from './environment';
import { api, ResearchApiError, type useLiveResearch } from './live-data';
type Live = ReturnType<typeof useLiveResearch>;
const storageKey = 'youtube-insider:channel-summaries:v1';
const knownErrors = new Set(['ai_not_configured', 'ai_unavailable', 'ai_balance_required', 'analysis_disabled', 'rate_limited', 'network_error', 'service_unavailable', 'session_required', 'summary_empty']);
function summaryKey(channelId: string, locale: string) { return channelId + ':' + locale; }
function isChannelSummary(value: unknown): value is ChannelSummary {
    const summary = value as ChannelSummary | null;
    return !!summary && typeof summary.generatedAt === 'string'
        && !!summary.content && ['overview', 'contentFocus', 'publishing', 'standOut'].every(key => typeof (summary.content as unknown as Record<string, unknown>)[key] === 'string')
        && !!summary.source && typeof summary.source.videoCount === 'number'
        && (summary.source.latestFetchedAt === null || typeof summary.source.latestFetchedAt === 'string');
}
function readSummaries(): Record<string, ChannelSummary> {
    try {
        const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
        if (!raw || typeof raw !== 'object' || Array.isArray(raw))
            return {};
        return Object.fromEntries(Object.entries(raw).filter(([, value]) => isChannelSummary(value))) as Record<string, ChannelSummary>;
    }
    catch {
        return {};
    }
}
function storeSummaries(value: Record<string, ChannelSummary>) {
    try {
        localStorage.setItem(storageKey, JSON.stringify(value));
    }
    catch { }
}
interface Status {
    state: 'idle' | 'generating' | 'error';
    error?: string;
}
function SummaryLoading({ label }: {
    label: string;
}) {
    return <div className="summary-loading">
    <div className="summary-loading-stage">
      <div className="summary-ai-loader" aria-hidden="true">
        <span className="summary-orbit"><i /><i /><i /></span>
        <Sparkles size={20}/>
      </div>
      <div className="summary-lines" aria-hidden="true">
        <Skeleton className="summary-skeleton w-3/4"/>
        <Skeleton className="summary-skeleton w-full"/>
        <Skeleton className="summary-skeleton w-5/6"/>
      </div>
    </div>
    <p role="status">{label}<span className="summary-dots" aria-hidden="true"><i /><i /><i /></span></p>
  </div>;
}
export function ChannelSummarySection({ live, channelIds }: {
    live: Live;
    channelIds: string[];
}) {
    const { t, locale, number } = useCopy();
    const { real } = useResearchEnvironment();
    const channels = useMemo(() => live.channels.filter(channel => channelIds.includes(channel.id)), [live.channels, channelIds]);
    const [activeId, setActiveId] = useState('');
    const [summaries, setSummaries] = useState<Record<string, ChannelSummary>>(readSummaries);
    const [statuses, setStatuses] = useState<Record<string, Status>>({});
    const active = channels.find(channel => channel.id === activeId) ?? channels[0];
    const activeChannel = active?.id ?? '';
    const requestKey = active ? summaryKey(active.id, locale) : '';
    const videos = useMemo(() => activeChannel ? live.videos.filter(video => video.channelId === activeChannel) : [], [live.videos, activeChannel]);
    const dataState = activeChannel ? live.dataStates[activeChannel] : undefined;
    const processed = videos.filter(video => ['classified', 'review'].includes(video.classification?.status ?? '')).length;
    const pending = videos.length - processed;
    const stored = requestKey ? summaries[requestKey] : undefined;
    const latestFetchedAt = videos.reduce((latest, video) => { const value = video.fetchedAt ?? ''; return value > latest ? value : latest; }, '');
    const stale = !!stored && dataState === 'ready' && (stored.source.videoCount !== videos.length || (stored.source.latestFetchedAt ?? '') !== latestFetchedAt);
    const status: Status = (requestKey ? statuses[requestKey] : undefined) ?? { state: 'idle' };
    const enabled = real && !!live.caps?.ai && !!live.caps?.analyticsEnabled;
    const loading = dataState === undefined, dataFailed = dataState === 'error';
    const readyToGenerate = enabled && !!active && dataState === 'ready' && videos.length > 0 && pending === 0;
    const generating = status.state === 'generating' || (status.state === 'idle' && readyToGenerate && (!stored || stale));
    const topicChips = useMemo(() => {
        const counts = new Map<string, number>();
        for (const video of videos) {
            const topic = video.classification?.topic;
            if (topic && topic !== 'unknown')
                counts.set(topic, (counts.get(topic) ?? 0) + 1);
        }
        return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4);
    }, [videos]);
    const inFlight = useRef(new Set<string>());
    const attempted = useRef(new Set<string>());
    const generate = useCallback(async (channelId: string) => {
        const key = summaryKey(channelId, locale);
        if (inFlight.current.has(key))
            return;
        inFlight.current.add(key);
        setStatuses(current => ({ ...current, [key]: { state: 'generating' } }));
        try {
            const result = await api<ChannelSummary>('channels/' + channelId + '/summary', { locale, target: live.requestedTargets[channelId] ?? 500 });
            if (!isChannelSummary(result))
                throw new ResearchApiError('summary_failed');
            setSummaries(current => { const next = { ...current, [key]: result }; storeSummaries(next); return next; });
            setStatuses(current => ({ ...current, [key]: { state: 'idle' } }));
        }
        catch (error) {
            const code = error instanceof ResearchApiError ? error.code : 'summary_failed';
            setStatuses(current => ({ ...current, [key]: { state: 'error', error: code } }));
        }
        finally {
            inFlight.current.delete(key);
        }
    }, [locale, live.requestedTargets]);
    const autoKey = readyToGenerate ? requestKey + '|' + videos.length + '|' + latestFetchedAt : '';
    useEffect(() => {
        if (!autoKey || !activeChannel)
            return;
        if (stored && !stale)
            return;
        if (attempted.current.has(autoKey))
            return;
        attempted.current.add(autoKey);
        void generate(activeChannel);
    }, [autoKey, activeChannel, stored, stale, generate]);
    if (!enabled || !active)
        return null;
    return <section className="channel-summary" aria-labelledby="channel-summary-title">
    <div className="section-heading summary-heading">
      <div><h2 id="channel-summary-title">{t('summaryTitle')} <Badge variant="secondary">{t('summaryAi')}</Badge></h2><p>{t('summarySubtitle')}</p></div>
    </div>
    {channels.length > 1 && <ToggleGroup value={[active.id]} onValueChange={values => { if (values.length)
            setActiveId(values[0]); }} aria-label={t('summaryTitle')} className="channel-summary-tabs">
      {channels.map(channel => <ToggleGroupItem key={channel.id} value={channel.id} aria-label={t('summaryTitle') + ': ' + channel.name[locale]}>{channel.name[locale]}</ToggleGroupItem>)}
    </ToggleGroup>}
    <div className="channel-summary-body" aria-live="polite">
      {status.state === 'error' && <div className="summary-error" role="alert">
        <p>{t(status.error && knownErrors.has(status.error) ? status.error : 'summaryError')}</p>
        <Button size="sm" variant="outline" onClick={() => void generate(active.id)}><RefreshCw data-icon="inline-start" aria-hidden="true"/>{t('summaryRetry')}</Button>
      </div>}
      {dataFailed ? <div className="summary-error"><p>{t('savedResultsUnavailable')}</p></div>
            : loading ? <SummaryLoading label={t('summaryLoading')}/>
                : stored ? <>
          {stale && <p className="summary-stale" role="status">{generating && <Sparkles className="summary-stale-spark" size={14} aria-hidden="true"/>}{t(generating ? 'summaryUpdating' : 'summaryStale')}</p>}
          <div className="summary-text">
            <p className="summary-overview">{stored.content.overview}</p>
            <dl>{([['summaryFocus', stored.content.contentFocus], ['summaryPublishing', stored.content.publishing], ['summaryStandOut', stored.content.standOut]] as const).map(([key, value]) => <div key={key}><dt>{t(key)}</dt><dd>{value}</dd></div>)}</dl>
          </div>
          {topicChips.length > 0 && <div className="summary-chips"><span>{t('summaryTopics')}</span>{topicChips.map(([topic, count]) => <Badge key={topic} variant="outline">{t(topic)} · {number(count)}</Badge>)}</div>}
        </>
                    : generating ? <SummaryLoading label={t('summaryGenerating')}/>
                        : status.state === 'error' ? null
                            : videos.length === 0 ? <p className="summary-note">{t('summaryWaiting')}</p>
                                : pending > 0 ? <p className="summary-note">{t('summaryPending')}</p>
                                    : <p className="summary-note">{t('summaryIdle')}</p>}
    </div>
  </section>;
}
