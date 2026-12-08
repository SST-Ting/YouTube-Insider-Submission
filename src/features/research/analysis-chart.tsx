import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, CalendarDays, Grid2X2, Layers, SlidersHorizontal } from 'lucide-react';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Choice } from './filters';
import { useCopy } from './copy';
import { buildAnalysis, dimensions, type GroupBy, type Metric, type SecondaryGroup } from './model';
import { useResearchEnvironment } from './environment';
import { CrossAnalysis, type AnalysisProps } from './cross-analysis';

const presets = [
  { key: 'overview', icon: BarChart3 },
  { key: 'topicFormat', icon: Grid2X2 }, { key: 'formatLength', icon: Layers },
  { key: 'monthlyActivity', icon: BarChart3 }, { key: 'weeklySchedule', icon: CalendarDays },
];

export function AnalysisChart({ videos, channelIds, range, group, secondary, metric, selected, onGroup, onSecondary, onMetric, onSelect, onPreset }: AnalysisProps) {
  const { t, number, groupLabel, legendLabel } = useCopy();
  const { channels } = useResearchEnvironment();
  const [customMode, setCustomMode] = useState(false);
  const analysis = useMemo(() => buildAnalysis(videos, group, secondary, metric, range), [videos, group, secondary, metric, range]);
  const matrix = secondary !== 'none' && secondary !== 'channel' && group !== 'month';
  const series = secondary === 'none'
    ? [{ dataKey: 'combined', key: undefined, label: metric === 'count' ? t('count') : t('median'), color: 'var(--chart-1)' }]
    : analysis.seriesKeys.map((key, index) => ({ dataKey: 'series_' + index, key, label: groupLabel(key, secondary), color: secondary === 'channel' ? channels.find(channel => channel.id === key)?.color ?? 'var(--chart-1)' : 'var(--chart-' + (index % 5 + 1) + ')' }));
  const chartData = analysis.rows.map(row => ({ ...row, combined: row.value, ...Object.fromEntries(row.cells.map((cell, index) => ['series_' + index, cell.value])) }));
  const selectedPreset = group === 'format' && secondary === 'none' && metric === 'views' ? 'overview' : group === 'topic' && secondary === 'format' && metric === 'views' ? 'topicFormat' : group === 'format' && secondary === 'duration' && metric === 'views' ? 'formatLength' : group === 'month' && secondary === 'format' && metric === 'count' ? 'monthlyActivity' : group === 'published' && secondary === 'period' && metric === 'views' ? 'weeklySchedule' : '';
  const customActive = customMode || !selectedPreset;
  const stacked = group === 'month' && metric === 'count' && secondary !== 'none';

  return <section className="analysis-panel" aria-labelledby="analysis-title">
    <div className="section-heading"><div><div className="eyebrow"><BarChart3 aria-hidden="true" size={14} />{t('analysis')}</div><h2 id="analysis-title">{t('analysisHint')}</h2></div>
      <ToggleGroup value={[secondary === 'channel' ? 'compare' : 'combined']} onValueChange={values => {
        if (!values.length) return;
        if (values[0] === 'compare') onPreset('channelCompare');
        else onSecondary('none');
      }} aria-label={t('compare')} className="view-toggle"><ToggleGroupItem value="combined">{t('combined')}</ToggleGroupItem><ToggleGroupItem value="compare">{t('compare')}</ToggleGroupItem></ToggleGroup>
    </div>
    <ToggleGroup aria-label={t('analysisViews')} value={[customActive ? 'custom' : selectedPreset]} onValueChange={values => {
      if (!values.length) return;
      if (values[0] === 'custom') setCustomMode(true);
      else { onPreset(values[0]); setCustomMode(false); }
    }} className="analysis-presets">
      {presets.map(({ key, icon: Icon }) => <ToggleGroupItem key={key} value={key}><Icon aria-hidden="true" data-icon="inline-start" /><span>{t(key)}</span></ToggleGroupItem>)}
      <ToggleGroupItem value="custom" aria-expanded={customActive} aria-controls="custom-analysis-controls"><SlidersHorizontal aria-hidden="true" data-icon="inline-start" /><span>{t('customAnalysis')}</span></ToggleGroupItem>
    </ToggleGroup>
    <div className="analysis-view-summary">
      <p><span>{t('currentView')}</span><strong>{t(group)}{secondary !== 'none' && ' × ' + t(secondary)}</strong><span>·</span><span>{t(metric)}{metric !== 'count' && ' · ' + t('median')}</span></p>
    </div>
    {customActive && <div id="custom-analysis-controls" className="custom-analysis-controls">
      <div><span className="control-caption">{t('groupBy')}</span><Choice label={t('groupBy')} value={group} options={dimensions.map(value => ({ value, label: t(value) }))} onChange={value => onGroup(value as GroupBy)} /></div>
      <div><span className="control-caption">{t('secondaryGroup')}</span><Choice label={t('secondaryGroup')} value={secondary} options={[{ value: 'none', label: t('none') }, ...dimensions.filter(value => value !== group).map(value => ({ value, label: t(value) }))]} onChange={value => onSecondary(value as SecondaryGroup)} /></div>
      <div><span className="control-caption">{t('metric')}</span><Choice label={t('metric')} value={metric} options={['views', 'likes', 'comments', 'count'].map(key => ({ value: key, label: t(key) + (key === 'count' ? '' : ' · ' + t('median')) }))} onChange={value => onMetric(value as Metric)} /></div>
    </div>}
    {videos.length ? <>
      {matrix ? <CrossAnalysis analysis={analysis} group={group} secondary={secondary} metric={metric} selected={selected} onSelect={onSelect} /> : <>
        <div className="chart-legend">{series.map(item => {
          const fullLabel = secondary === 'none' ? t(metric) + (metric === 'count' ? '' : ' · ' + t('median')) : item.label;
          return <span key={item.dataKey} className="legend-item" title={fullLabel} aria-label={fullLabel}><i className={secondary === 'none' ? 'combined-dot' : undefined} style={{ background: item.color }} /><span className="legend-label">{secondary !== 'none' && item.key ? legendLabel(item.key,secondary) : fullLabel}</span></span>;
        })}<span className="chart-unit">{videos.length} {t('samples')}</span></div>
        <div className="research-chart" role="img" aria-label={t(metric) + ' · ' + t(group)}><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData} margin={{ top: 12, right: 6, left: -18, bottom: 6 }} barCategoryGap="32%">
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
          <XAxis dataKey="key" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickFormatter={key => groupLabel(String(key), group, true)} interval={group === 'month' ? 'preserveStartEnd' : 0} height={36} />
          <YAxis tickFormatter={value => number(value, true)} allowDecimals={metric !== 'count'} axisLine={false} tickLine={false} tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }} width={68} />
          <Tooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} content={({ active, payload }) => {
            const row = payload?.[0]?.payload as typeof chartData[number] | undefined;
            if (!active || !row) return null;
            const entries = payload?.flatMap(item => {
              const itemSeries = series.find(value => value.dataKey === item.dataKey);
              const stats = itemSeries?.key ? row.cells.find(cell => cell.key === itemSeries.key) : row;
              return !stats || stats.value === null || stats.value === 0 ? [] : [{ item, itemSeries, stats }];
            });
            if (!entries?.length) return null;
            return <div className="analysis-tooltip"><strong>{groupLabel(row.key, group)}</strong>{entries.map(({ item, itemSeries, stats }) => {
              return <div key={String(item.dataKey)}><span>{itemSeries?.label}: <b>{number(stats.value)}</b></span><small>{t('sampleCount')}: {stats.count} · {stats.validCount} {t('available')}{stats.missingCount ? ' · ' + stats.missingCount + ' ' + t('missing') : ''}</small>{stats.q1 !== null && <small>{t('distribution')}: {number(stats.q1)}–{number(stats.q3)}</small>}</div>;
            })}</div>;
          }} />
          {series.map(item => <Bar key={item.dataKey} dataKey={item.dataKey} name={item.label} fill={item.color} radius={stacked ? 0 : [5, 5, 0, 0]} stackId={stacked ? 'uploads' : undefined} maxBarSize={76} isAnimationActive={false} onClick={(_, index) => onSelect({ primary: chartData[index].key, secondary: item.key })} cursor="pointer" />)}
        </BarChart></ResponsiveContainer></div>
        <div className="group-samples">{analysis.rows.map(row => <button key={row.key} type="button" disabled={row.count === 0} aria-pressed={selected?.primary === row.key && !selected.secondary} className="group-sample" onClick={() => onSelect({ primary: row.key })} title={row.count === 0 ? t('zeroMonth') : t('sampleCount') + ': ' + row.count + (row.q1 !== null ? '\n' + t('distribution') + ': ' + number(row.q1) + '–' + number(row.q3) : '')}>
          <span>{groupLabel(row.key, group, true)}</span><span className="group-value">{number(row.value, true)}</span>{row.value === null && <span>{t('notProvided')}</span>}
        </button>)}</div>
      </>}
    </> : <Empty className="chart-empty"><EmptyHeader><EmptyMedia><BarChart3 aria-hidden="true" size={34} /></EmptyMedia><EmptyTitle>{t(channelIds.length ? 'empty' : 'noChannel')}</EmptyTitle><EmptyDescription>{t(channelIds.length ? 'emptyHint' : 'noChannelHint')}</EmptyDescription></EmptyHeader></Empty>}
  </section>;
}
