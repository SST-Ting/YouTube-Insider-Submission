import { Eye, Film, MessageCircle, ShieldCheck, ThumbsUp, UnfoldVertical } from 'lucide-react';
import { useCopy } from './copy';
import { median, quantile, type Video } from './model';

export function AnalysisSummary({ videos }: { videos: Video[] }) {
  const { t, number } = useCopy();
  const views = videos.map(video => video.views);
  const q1 = quantile(views, 0.25), q3 = quantile(views, 0.75);
  const complete = videos.filter(video => video.likes !== null && video.comments !== null).length;
  const range = q1 === null || q3 === null ? '—' : number(q1, true) + '–' + number(q3, true);
  const items = [
    { key: 'count', icon: Film, value: number(videos.length), hint: t('samples') },
    { key: 'summaryMedian', icon: Eye, value: number(median(views)), hint: t('views') },
    { key: 'summaryRange', icon: UnfoldVertical, value: range, hint: t('middleHalf') },
    { key: 'summaryLikes', icon: ThumbsUp, value: number(median(videos.map(video => video.likes))), hint: t('likes') },
    { key: 'summaryComments', icon: MessageCircle, value: number(median(videos.map(video => video.comments))), hint: t('comments') },
    { key: 'coverage', icon: ShieldCheck, value: complete + ' / ' + videos.length, hint: t('coverageHint') },
  ];
  return <div className="summary-metrics analysis-summary" aria-label={t('selectedScope')}>
    {items.map(({ key, icon: Icon, value, hint }) => <div key={key} title={key === 'summaryRange' ? t('middleHalf') + ': ' + number(q1) + '–' + number(q3) : hint}>
      <span><Icon aria-hidden="true" size={16} />{t(key)}</span>
      <strong data-testid={'summary-' + key}>{value}</strong>
      <p>{hint}</p>
    </div>)}
  </div>;
}
