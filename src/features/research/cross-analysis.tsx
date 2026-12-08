import { useCopy } from './copy';
import type { DateRange, GroupBy, GroupSelection, Metric, SecondaryGroup } from './model';
import { buildAnalysis, type Video } from './model';
type Analysis = ReturnType<typeof buildAnalysis>;
interface Props {
    analysis: Analysis;
    group: GroupBy;
    secondary: Exclude<SecondaryGroup, 'none'>;
    metric: Metric;
    selected: GroupSelection | null;
    onSelect: (value: GroupSelection) => void;
}
export function CrossAnalysis({ analysis, group, secondary, metric, selected, onSelect }: Props) {
    const { t, number, groupLabel } = useCopy();
    const values = analysis.rows.flatMap(row => row.cells.map(cell => cell.value ?? 0));
    const maximum = Math.max(...values, 1);
    return <div className="cross-analysis">
    <div className="matrix-caption"><span>{t(group)} × {t(secondary)}</span><span>{t(metric)}{metric !== 'count' && ' · ' + t('median')}</span></div>
    <div className="matrix-scroll" role="region" aria-label={t('crossAnalysis')} tabIndex={0}>
      <table className="analysis-matrix">
        <caption className="sr-only">{t(group)} × {t(secondary)} · {t(metric)}</caption>
        <thead><tr><th scope="col">{t(group)} / {t(secondary)}</th>{analysis.seriesKeys.map(key => <th scope="col" key={key}>{groupLabel(key, secondary)}</th>)}</tr></thead>
        <tbody>{analysis.rows.map(row => <tr key={row.key}>
          <th scope="row">{groupLabel(row.key, group)}<small>{row.count} {t('samples')}</small></th>
          {row.cells.map(cell => {
                const label = groupLabel(row.key, group) + ' × ' + groupLabel(cell.key, secondary);
                const intensity = cell.value === null ? 0 : 4 + 23 * cell.value / maximum;
                const active = selected?.primary === row.key && selected.secondary === cell.key;
                return <td key={cell.key}><button type="button" disabled={cell.count === 0} aria-pressed={active} aria-label={label + ': ' + number(cell.value) + ', ' + cell.count + ' ' + t('samples')} title={label + '\n' + t('sampleCount') + ': ' + cell.count + '\n' + t('available') + ': ' + cell.validCount + '\n' + t('missing') + ': ' + cell.missingCount + (cell.q1 !== null ? '\n' + t('distribution') + ': ' + number(cell.q1) + '–' + number(cell.q3) : '')} style={{ background: cell.count ? 'color-mix(in srgb, var(--chart-1) ' + intensity + '%, var(--card))' : undefined }} onClick={() => onSelect({ primary: row.key, secondary: cell.key })}>
              <span className="matrix-value">{cell.count ? number(cell.value, true) : '—'}</span>
            </button></td>;
            })}
        </tr>)}</tbody>
      </table>
    </div>
    <div className="matrix-scale"><span>{t('heatmapScale')}</span><span>{t('lower')}</span><i /><span>{t('higher')}</span></div>
  </div>;
}
export interface AnalysisProps {
    videos: Video[];
    channelIds: string[];
    range: DateRange;
    group: GroupBy;
    secondary: SecondaryGroup;
    metric: Metric;
    selected: GroupSelection | null;
    onGroup: (value: GroupBy) => void;
    onSecondary: (value: SecondaryGroup) => void;
    onMetric: (value: Metric) => void;
    onSelect: (value: GroupSelection) => void;
    onPreset: (preset: string) => void;
}
