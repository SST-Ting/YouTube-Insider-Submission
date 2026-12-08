import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronRight, Plus, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ResearchHeader } from '@/features/research/research-header';
import { AnalysisSummary } from '@/features/research/analysis-summary';
import { ChannelSummarySection } from '@/features/research/channel-summary';
import { ResearchFilters } from '@/features/research/filters';
import { Skeleton } from '@/components/ui/skeleton';
const AnalysisChart = lazy(() => import('@/features/research/analysis-chart').then(module => ({ default: module.AnalysisChart })));
import { VideoDetails, VideoResults } from '@/features/research/video-results';
import { useCopy } from '@/features/research/copy';
import { videos as seedVideos } from '@/features/research/fixtures';
import { useResearchEnvironment } from './environment';
import type { useLiveResearch } from './live-data';
import { LiveControls, LiveChannels } from './live-controls';
import { filterVideos, matchesSelection, identifyChannel, initialFilters, type Filters, type Format, type GroupBy, type GroupSelection, type Metric, type SecondaryGroup, type Topic } from '@/features/research/model';
import '@/features/research/research.css';

export function ResearchWorkspace({ live, onMode }: { live: ReturnType<typeof useLiveResearch>; onMode: (real: boolean) => void }) {
  const { channels, real, analyticsEnabled } = useResearchEnvironment();
  const { t, locale, number, groupLabel } = useCopy();
  const [demoVideos, setVideos] = useState(seedVideos); const videos = real ? live.videos : demoVideos; const [filters, setFilters] = useState(() => { const initial = initialFilters(real); return real ? { ...initial, channelIds: live.channels.map(channel => channel.id) } : initial; });
  const [group, setGroup] = useState<GroupBy>('format'); const [metric, setMetric] = useState<Metric>('views'); const [secondary, setSecondary] = useState<SecondaryGroup>('none'); const [selectedGroup, setSelectedGroup] = useState<GroupSelection | null>(null);
  const [query, setQuery] = useState(''); const [view, setView] = useState('cards'); const [sort, setSort] = useState('popular'); const [detailId, setDetailId] = useState<string | null>(null); const [notice, setNotice] = useState('');
  const trigger = useRef<HTMLElement | null>(null);
  const filtered = useMemo(() => filterVideos(videos, filters), [videos, filters]);
  const results = useMemo(() => filtered.filter(v => (!analyticsEnabled || matchesSelection(v, group, secondary, selectedGroup)) && v.title[locale].toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a, b) => sort === 'newest' ? b.publishedAt.localeCompare(a.publishedAt) : sort === 'longest' ? b.duration - a.duration : (b.views ?? -1) - (a.views ?? -1)), [filtered, selectedGroup, group, secondary, query, sort, locale, analyticsEnabled]);
  const selectedLabel = selectedGroup ? groupLabel(selectedGroup.primary, group) + (selectedGroup.secondary && secondary !== 'none' ? ' × ' + groupLabel(selectedGroup.secondary, secondary) : '') : null;
  function changeGrouping(value: GroupBy) {
    setGroup(value); setSelectedGroup(null);
    if (secondary === value) setSecondary('none');
    if (value === 'month') setMetric('count');
  }
  function changeSecondary(value: SecondaryGroup) { setSecondary(value === group ? 'none' : value); setSelectedGroup(null); }
  function applyPreset(key: string) {
    if (key === 'channelCompare') { if (group === 'channel') setGroup('format'); setSecondary('channel'); setSelectedGroup(null); return; }
    const presets: Record<string, { group: GroupBy; secondary: SecondaryGroup; metric: Metric }> = {
      overview: { group: 'format', secondary: 'none', metric: 'views' },
      topicFormat: { group: 'topic', secondary: 'format', metric: 'views' },
      formatLength: { group: 'format', secondary: 'duration', metric: 'views' },
      monthlyActivity: { group: 'month', secondary: 'format', metric: 'count' },
      weeklySchedule: { group: 'published', secondary: 'period', metric: 'views' },
    };
    const preset = presets[key]; if (!preset) return;
    setGroup(preset.group); setSecondary(preset.secondary); setMetric(preset.metric); setSelectedGroup(null);
  }
  const detail = videos.find(v => v.id === detailId);
  function changeFilters(value: Filters) { setFilters(value); setSelectedGroup(null); }
  function resetFilters() { setFilters({ ...initialFilters(real), channelIds: filters.channelIds }); setSelectedGroup(null); setQuery(''); }
  async function addChannel(url: string) { if (real) { if (channels.length >= 3) { setNotice('maxChannels'); return; } const id = await live.submit(url); if (id) setFilters(current => ({ ...current, channelIds: [...new Set([...current.channelIds, id])] })); return; } const channel = identifyChannel(url, channels); if (!channel) { setNotice('unavailable'); return; } if (filters.channelIds.includes(channel.id)) { setNotice('alreadyAdded'); return; } changeFilters({ ...filters, channelIds: [...filters.channelIds, channel.id] }); setNotice('added'); }
  function saveLabels(id: string, topic: Topic, format: Format) { if (real) { live.save(id, topic, format); setNotice('saved'); return; } setVideos(current => current.map(v => v.id === id ? { ...v, topic, format } : v)); setNotice('saved'); }
  function resetWorkspace() { if (real) live.reset(); setVideos(seedVideos); setFilters(initialFilters(real)); setSelectedGroup(null); setQuery(''); setGroup('format'); setMetric('views'); setSecondary('none'); setSort('popular'); setView('cards'); setNotice(''); }
  return <><a className="skip-link" href="#main-content">{locale === 'en' ? 'Skip to content' : '跳至主要內容'}</a><ResearchHeader real={real} busy={live.busy || (real && !live.workspaceReady)} onAdd={url => void addChannel(url)} />
    {notice && <div className="research-notice" role="status" aria-live="polite"><span>{t(notice)}</span><Button variant="ghost" size="icon-sm" aria-label={t('close')} onClick={() => setNotice('')}><X aria-hidden="true" /></Button></div>}
    <main id="main-content" className="research-main" tabIndex={-1}>
      <section className="workspace-intro"><div><div className="workspace-breadcrumb">YouTube Insider<ChevronRight aria-hidden="true" size={13} /><span>{t('workspace')}</span></div><h1>{t('tagline')}</h1><p>{t('intro')}</p></div><span className="demo-badge"><span />{t(real ? 'live' : 'demo')}</span></section>
      <LiveControls live={live} onMode={onMode} />
      <section className="channel-section" aria-labelledby="channel-title"><div className="section-heading"><div><h2 id="channel-title">{t('channels')}</h2>{!real && <p>{t('channelsHint')}</p>}</div><span className="quiet-label">{filters.channelIds.length} / 3</span></div><>{real ? <LiveChannels live={live} selected={filters.channelIds} onSelect={channelIds => changeFilters({ ...filters, channelIds })} onRemove={id => { live.remove(id); changeFilters({ ...filters, channelIds: filters.channelIds.filter(value => value !== id) }); }} /> : <ToggleGroup multiple value={filters.channelIds} onValueChange={channelIds => changeFilters({ ...filters, channelIds })} aria-label={t('channels')} className="channel-picker">{channels.map((channel, i) => { const selected = filters.channelIds.includes(channel.id); return <ToggleGroupItem key={channel.id} value={channel.id} className="channel-option" aria-label={channel.name[locale]}><span className={'channel-avatar avatar-' + channel.id}>{channel.initials}</span><span className="channel-option-info"><span className="channel-role">{t(i === 0 ? 'primary' : 'reference')}</span><strong>{channel.name[locale]}</strong><span>{number(channel.subscribers, true)} {t('subscribers')}</span></span><span className="channel-check">{selected ? <Check aria-hidden="true" size={15} /> : <Plus aria-hidden="true" size={15} />}</span></ToggleGroupItem>; })}</ToggleGroup>}</></section>
      {real && live.caps?.analyticsEnabled && live.caps.ai && <ChannelSummarySection live={live} channelIds={filters.channelIds} />}
      <ResearchFilters filters={filters} onChange={changeFilters} onReset={resetFilters} onError={() => setNotice('invalidDates')} />
      <div className="range-summary"><span><strong data-testid="filtered-count">{filtered.length}</strong> {t('matching')}<span className="summary-divider">·</span>{filters.channelIds.length} {t('channelCount')}</span><span>{filters.start} — {filters.end}<span className="summary-divider">·</span>HKT</span></div>
      {analyticsEnabled && <AnalysisSummary videos={filtered} />}
      {analyticsEnabled && <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <AnalysisChart videos={filtered} channelIds={filters.channelIds} range={filters} group={group} secondary={secondary} metric={metric} selected={selectedGroup}
          onGroup={changeGrouping} onSecondary={changeSecondary} onMetric={setMetric} onPreset={applyPreset}
          onSelect={selection => setSelectedGroup(current => current?.primary === selection.primary && current?.secondary === selection.secondary ? null : selection)} />
      </Suspense>}
      <VideoResults videos={results} group={selectedLabel} query={query} onQuery={setQuery} view={view} onView={setView} sort={sort} onSort={setSort} onClearGroup={() => setSelectedGroup(null)} onOpen={(v, el) => { trigger.current = el; setDetailId(v.id); if (real) void live.loadDetail(v.id); }} onReset={resetFilters} />
      <footer className="research-footer"><div><span className="footer-brand"><ArrowUpRight aria-hidden="true" size={16} />YouTube Insider</span><span>{t('footer')}</span><small>{t(real ? 'liveNote' : 'demoNote')}</small></div><Button variant="ghost" size="sm" onClick={resetWorkspace}><RotateCcw aria-hidden="true" data-icon="inline-start" />{t('resetDemo')}</Button></footer>
    </main>{detail && <VideoDetails key={detail.id} video={detail} trigger={trigger} onClose={() => setDetailId(null)} onSave={saveLabels} onRestore={real && live.overrides[detail.id] ? () => live.restore(detail.id) : undefined} />}</>;
}
