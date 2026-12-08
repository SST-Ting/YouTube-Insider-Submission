import { liveCopy } from './live-copy';
import { useResearchEnvironment } from './environment';
import { topicDefinitions, formatDefinitions } from '../../../shared/research';
import type { GroupBy } from './model';
import { useAppearance } from '@/core/appearance/appearance';
const en = {
  overview: 'Overview', currentView: 'Grouped by', customAnalysis: 'Custom analysis', hideCustom: 'Close settings',
  monthlyPerformanceNote: 'Lifetime statistics for videos published in each month, not historical view growth. Older videos have had more time to accumulate views.', month: 'Publish month', period: 'Publish time', age: 'Video age', channel: 'Channel', secondaryGroup: 'Then split by', none: 'No split', moreGroups: 'More groupings', chooseGrouping: 'More groupings…',
  analysisViews: 'Analysis views', topicFormat: 'Topic × Format', formatLength: 'Format × Length', monthlyActivity: 'Publishing activity', weeklySchedule: 'Weekly schedule',
  primaryGroup: 'Primary grouping', summaryRange: 'Typical view range', middleHalf: 'Middle 50% of videos', summaryComments: 'Median comments', coverage: 'Complete records', coverageHint: 'Videos with both likes and comments available',
  missing: 'missing', missingRecords: 'videos with unavailable statistics', available: 'available', smallSample: 'Small sample', smallSampleNote: 'Groups under 5 videos are flagged for exploration; this is not a statistical significance threshold.',
  distribution: 'Middle 50% range', crossHint: 'Select a cell to explore the exact intersection below.', monthlyNote: 'Uploads published within the selected dates, including partial months. This is publishing activity, not historical view growth.',
  scheduleNote: 'Publication timing shows association, not the best time to post. All time slots use Hong Kong time.', heatmapScale: 'Cell shading', lower: 'Lower', higher: 'Higher', sampleCount: 'Sample size', noVideos: 'No videos', dataQuality: 'Sample & data quality',
  crossAnalysis: 'Cross analysis', zeroMonth: 'No uploads this month', selectedScope: 'Current filtered collection',

  workspace: 'Channel research', tagline: 'Find the patterns behind your next idea.', intro: 'Explore topics, compare formats, and turn a little research into your next creative direction.', demo: 'Demo workspace', demoNote: 'Fictional channels · sample data · as of Nov 1, 2026',
  url: 'Paste a YouTube channel URL', add: 'Add channel', examples: 'Try a sample channel', language: 'Switch to Traditional Chinese', theme: 'Toggle color theme',
  channels: 'Your research channels', channelsHint: 'Select a channel to explore, or add a reference to compare.', primary: 'Your channel', reference: 'Reference channel', subscribers: 'subscribers', addReference: 'Add a reference', selected: 'Selected',
  filters: 'Filters', date: 'Published date', sixMonths: 'Last 6 months', threeMonths: 'Last 3 months', year: 'Last 12 months', custom: 'Custom dates', start: 'From', end: 'To', all: 'All', topic: 'Topic', format: 'Format', duration: 'Duration', published: 'Publish day', periods: 'Publish time', ages: 'Video age', more: 'More filters', reset: 'Reset filters', done: 'Done',
  ai: 'AI tools', phones: 'Smartphones', cameras: 'Cameras', workflow: 'Creative workflow', tutorial: 'Tutorial', review: 'Review', comparison: 'Comparison', news: 'News & explainers',
  under3: 'Under 3 min', '3to8': '3–8 min', '8to15': '8–15 min', '15to30': '15–30 min', over30: '30+ min', night: '00:00–05:59', morning: '06:00–11:59', afternoon: '12:00–17:59', evening: '18:00–23:59', under30: '0–30 days', '31to90': '31–90 days', '91to180': '91–180 days', over180: '181+ days',
  sun: 'Sunday', mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday',
  matching: 'matching videos', channelCount: 'channels selected', range: 'Published', summaryMedian: 'Median views', summaryLikes: 'Median likes', summaryFormats: 'Content formats',
  analysis: 'What works in this collection?', analysisHint: 'Compare typical performance, then explore the videos behind each group.', groupBy: 'Group by', metric: 'Metric', views: 'Views', likes: 'Likes', comments: 'Comments', combined: 'Combined', compare: 'By channel', median: 'Median', samples: 'videos', valid: 'with available data', chartHint: 'Select a group to explore its videos below.', ageNote: 'Lifetime totals, not equal-age performance. Published dates and sample sizes matter.',
  results: 'Explore the videos', resultsHint: 'A closer look at the content behind the numbers.', search: 'Search video titles', cards: 'Cards', table: 'Table', sort: 'Sort videos', newest: 'Newest first', popular: 'Most viewed', longest: 'Longest first', viewing: 'Viewing group', clearGroup: 'Clear group', details: 'Video details',
  empty: 'No videos in this view', emptyHint: 'Try a wider date range or remove a filter.', noChannel: 'Choose a channel to get started', noChannelHint: 'Select one of the sample channels above to begin your research.', noMetric: 'This metric is not available for this group.',
  classification: 'Content classification', evidence: 'Why these labels?', evidenceText: 'Sample classification based on the title and description. No video content was watched or analyzed.', edit: 'Edit labels', save: 'Save labels', cancel: 'Cancel', saved: 'Labels updated for this demo session.', titleStyle: 'Title style', list: 'Numbered list', question: 'Question', howto: 'How-to', notProvided: 'Not provided', sampleDetails: 'This is a fictional example. Statistics and classification are demonstration data.',
  unavailable: 'This prototype only includes the three sample channels. Choose a sample to explore.', alreadyAdded: 'This sample channel is already selected.', added: 'Sample channel added.', invalidDates: 'Choose a start date on or before the end date.', close: 'Close', resetDemo: 'Reset workspace', footer: 'A space to research. A direction to create.', count: 'Video count', referenceDate: 'Fixed demo date: Nov 1, 2026 · Hong Kong time', loadMore: 'Show more videos', showing: 'Showing', of: 'of', remove: 'Remove',
};
type Key = keyof typeof en;
const zh: Record<Key, string> = {
  overview: '總覽', currentView: '目前分組', customAnalysis: '自訂分析', hideCustom: '收起設定',
  monthlyPerformanceNote: '這是各月發布影片的累積統計，並非歷史觀看增長；較舊影片有更長時間累積觀看。', month: '發布月份', period: '發布時段', age: '影片年齡', channel: '頻道', secondaryGroup: '次要分組', none: '不細分', moreGroups: '更多分組', chooseGrouping: '更多分組…',
  analysisViews: '分析視角', topicFormat: '主題 × 形式', formatLength: '形式 × 長度', monthlyActivity: '發布活動', weeklySchedule: '每週發布安排',
  primaryGroup: '主要分組', summaryRange: '典型觀看範圍', middleHalf: '中間 50% 影片', summaryComments: '留言數中位數', coverage: '資料完整影片', coverageHint: '同時提供讚好數及留言數的影片',
  missing: '缺少', missingRecords: '部影片有統計未提供', available: '有提供', smallSample: '少量樣本', smallSampleNote: '少於 5 部影片的分組會標記供探索參考；這不是統計顯著性門檻。',
  distribution: '中間 50% 範圍', crossHint: '點選儲存格，查看同時符合兩個條件的影片。', monthlyNote: '按所選日期計算發布影片數，包含不足整月的月份。這是發布活動，並非歷史觀看增長。',
  scheduleNote: '發布時間僅呈現關聯，並不代表最佳發布時間；所有時段均為香港時間。', heatmapScale: '儲存格深淺', lower: '較低', higher: '較高', sampleCount: '樣本數', noVideos: '沒有影片', dataQuality: '樣本與資料完整度',
  crossAnalysis: '交叉分析', zeroMonth: '這個月沒有發布影片', selectedScope: '目前篩選範圍',

  workspace: '頻道研究', tagline: '從內容規律，找到下一個靈感。', intro: '探索主題、比較內容形式，讓每一次研究都成為下一步創作的方向。', demo: '示例工作區', demoNote: '虛構頻道・示例資料・截至 2026 年 11 月 1 日',
  url: '貼上 YouTube 頻道網址', add: '加入頻道', examples: '試用示例頻道', language: 'Switch to English', theme: '切換深淺色',
  channels: '你的研究頻道', channelsHint: '選擇頻道開始探索，或加入參考頻道一起比較。', primary: '主要頻道', reference: '參考頻道', subscribers: '位訂閱者', addReference: '加入參考', selected: '已選取',
  filters: '篩選', date: '發布日期', sixMonths: '最近 6 個月', threeMonths: '最近 3 個月', year: '最近 12 個月', custom: '自訂日期', start: '開始日期', end: '結束日期', all: '全部', topic: '內容主題', format: '內容形式', duration: '影片長度', published: '發布星期', periods: '發布時段', ages: '發布至今', more: '更多篩選', reset: '清除篩選', done: '完成',
  ai: 'AI 工具', phones: '智能手機', cameras: '攝影器材', workflow: '創作流程', tutorial: '教學', review: '評測', comparison: '比較', news: '新聞解說',
  under3: '少於 3 分鐘', '3to8': '3–8 分鐘', '8to15': '8–15 分鐘', '15to30': '15–30 分鐘', over30: '30 分鐘以上', night: '00:00–05:59', morning: '06:00–11:59', afternoon: '12:00–17:59', evening: '18:00–23:59', under30: '0–30 天', '31to90': '31–90 天', '91to180': '91–180 天', over180: '181 天以上',
  sun: '星期日', mon: '星期一', tue: '星期二', wed: '星期三', thu: '星期四', fri: '星期五', sat: '星期六',
  matching: '部符合條件的影片', channelCount: '個已選頻道', range: '發布範圍', summaryMedian: '觀看數中位數', summaryLikes: '讚好數中位數', summaryFormats: '種內容形式',
  analysis: '哪些內容，在這裡更有表現？', analysisHint: '比較各組的典型表現，再看看數字背後的影片。', groupBy: '分組方式', metric: '分析指標', views: '觀看數', likes: '讚好數', comments: '留言數', combined: '合併分析', compare: '按頻道比較', median: '中位數', samples: '部影片', valid: '部有提供資料', chartHint: '點選分組，探索下方的代表影片。', ageNote: '這是累積統計，並非相同發布天數的表現；請一併考慮發布日期與樣本數。',
  results: '探索影片', resultsHint: '從實際內容，理解每一個數字。', search: '搜尋影片標題', cards: '卡片', table: '表格', sort: '影片排序', newest: '最新發布', popular: '觀看數最高', longest: '影片最長', viewing: '正在查看分組', clearGroup: '清除分組', details: '影片詳情',
  empty: '這個範圍暫時沒有影片', emptyHint: '試試擴大日期範圍，或移除部分篩選條件。', noChannel: '選擇一個頻道，開始研究', noChannelHint: '點選上方的示例頻道，探索內容的不同可能。', noMetric: '這個分組未提供此項數據。',
  classification: '內容分類', evidence: '這些標籤從哪裡來？', evidenceText: '模擬根據標題及描述分類，未觀看或分析影片內容。', edit: '修改分類', save: '儲存分類', cancel: '取消', saved: '分類已於本次示例工作階段更新。', titleStyle: '標題表達方式', list: '數字清單', question: '問句', howto: '教學式', notProvided: '未提供', sampleDetails: '這是虛構示例，統計及分類皆為展示資料。',
  unavailable: '目前原型只提供三個示例頻道，請選擇示例繼續探索。', alreadyAdded: '這個示例頻道已加入研究。', added: '已加入示例頻道。', invalidDates: '開始日期不能晚於結束日期。', close: '關閉', resetDemo: '重設工作區', footer: '用研究找方向，讓靈感成為創作。', count: '影片數量', referenceDate: '固定示例日期：2026 年 11 月 1 日・香港時間', loadMore: '顯示更多影片', showing: '目前顯示', of: '／', remove: '移除',
};
export function useCopy() {
  const { locale } = useAppearance();
  const { channels, real } = useResearchEnvironment();
  const dictionary = locale === 'en' ? en : zh;
  const t = (key: string) => {
    const definition = (topicDefinitions as Record<string, readonly string[]>)[key] ?? (formatDefinitions as Record<string, readonly string[]>)[key];
    if (real && key === 'saved') return liveCopy[locale].localLabels;
    return (liveCopy[locale] as Record<string, string>)[key] ?? dictionary[key as Key] ?? definition?.[locale === 'en' ? 0 : 1] ?? key;
  };
  const number = (n: number | null, compact = false) => n === null ? '—' : new Intl.NumberFormat(locale, { notation: compact ? 'compact' : 'standard', maximumFractionDigits: compact ? 1 : 0 }).format(n);
  const groupLabel = (key: string, dimension: GroupBy, compact = false) => {
    if (dimension === 'channel') return channels.find(c => c.id === key)?.name[locale] ?? key;
    if (dimension === 'month') return new Intl.DateTimeFormat(locale, { month: compact ? 'short' : 'long', year: compact ? '2-digit' : 'numeric', timeZone: 'UTC' }).format(new Date(key + '-01T00:00:00Z'));
    if (compact && locale === 'en' && dimension === 'published') return t(key).slice(0, 3);
    if (compact && dimension === 'period') return { night: '00–06', morning: '06–12', afternoon: '12–18', evening: '18–24' }[key as 'night'] ?? t(key);
    return t(key);
  };
  const legendLabel = (key: string, dimension: GroupBy) => {
    const shortFormats: Record<string, readonly [string, string]> = {
      news: ['News', '新聞解說'], interview: ['Interview', '訪談'],
      vlog: ['Vlog / Documentary', 'Vlog／紀錄'], gameplay: ['Gameplay', '遊戲實況'],
      performance: ['Performance', '表演娛樂'], unknown: ['Other / Pending', '其他／待確認'],
    };
    const short = dimension === 'format' ? shortFormats[key] : undefined;
    return short ? short[locale === 'en' ? 0 : 1] : groupLabel(key, dimension);
  };
  return { locale, t, number, groupLabel, legendLabel };
}
