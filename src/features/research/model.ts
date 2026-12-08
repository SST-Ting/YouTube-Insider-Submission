export type Locale = 'en' | 'zh-Hant';
import { topicDefinitions, formatDefinitions, type RealTopic, type RealFormat, type Classification } from '../../../shared/research';
export type Topic = 'ai' | 'phones' | 'cameras' | 'workflow' | RealTopic;
export type Format = RealFormat;
export type GroupBy = 'topic' | 'format' | 'duration' | 'published' | 'month' | 'period' | 'age' | 'channel';
export type SecondaryGroup = GroupBy | 'none';
export type Metric = 'views' | 'likes' | 'comments' | 'count';
export interface GroupSelection {
    primary: string;
    secondary?: string;
}
export interface DateRange {
    start: string;
    end: string;
}
export const dimensions: GroupBy[] = ['topic', 'format', 'duration', 'published', 'month', 'period', 'age', 'channel'];
export interface Channel {
    id: string;
    name: Record<Locale, string>;
    handle: string;
    initials: string;
    subscribers: number | null;
    color: string;
    thumbnail?: string;
    fetchedAt?: string;
}
export interface Video {
    id: string;
    channelId: string;
    title: Record<Locale, string>;
    topic: Topic;
    format: Format;
    duration: number;
    publishedAt: string;
    views: number | null;
    likes: number | null;
    comments: number | null;
    thumbnail: string;
    titleStyle: 'list' | 'question' | 'howto' | 'comparison' | 'review' | 'unknown';
    source?: 'youtube';
    description?: string;
    categoryId?: string;
    fetchedAt?: string;
    classification?: Classification;
}
export interface Filters {
    channelIds: string[];
    start: string;
    end: string;
    topics: string[];
    formats: string[];
    durations: string[];
    periods: string[];
    ages: string[];
}
export const DEMO_DATE = '2026-11-01';
export const NOW = Date.parse(DEMO_DATE + 'T23:59:59+08:00');
export const realTopics = Object.keys(topicDefinitions) as RealTopic[];
export const realFormats = Object.keys(formatDefinitions) as RealFormat[];
export const todayHK = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
export function dateStart(end: string, months: number) { const date = new Date(end + 'T00:00:00Z'); const day = date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() - months); const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate(); date.setUTCDate(Math.min(day, last)); return date.toISOString().slice(0, 10); }
export const topics: ('ai' | 'phones' | 'cameras' | 'workflow')[] = ['ai', 'phones', 'cameras', 'workflow'];
export const formats: Format[] = ['tutorial', 'review', 'comparison', 'news'];
export const durationKeys = ['under3', '3to8', '8to15', '15to30', 'over30'];
export const periodKeys = ['night', 'morning', 'afternoon', 'evening'];
export const ageKeys = ['under30', '31to90', '91to180', 'over180'];
export const weekdayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export const initialFilters = (real = false): Filters => ({ channelIds: real ? [] : ['pixel'], start: dateStart(real ? todayHK() : DEMO_DATE, 6), end: real ? todayHK() : DEMO_DATE, topics: [], formats: [], durations: [], periods: [], ages: [] });
export function ageDays(v: Video) { return Math.floor(((v.source === 'youtube' ? Date.now() : NOW) - Date.parse(v.publishedAt)) / 86400000); }
export function durationKey(seconds: number) { return seconds < 180 ? 'under3' : seconds < 480 ? '3to8' : seconds < 900 ? '8to15' : seconds < 1800 ? '15to30' : 'over30'; }
export function hkParts(v: Video) { return new Date(Date.parse(v.publishedAt) + 8 * 3600000); }
export function hkDate(v: Video) { return hkParts(v).toISOString().slice(0, 10); }
export function periodKey(v: Video) { return periodKeys[Math.floor(hkParts(v).getUTCHours() / 6)]; }
export function ageKey(v: Video) { const age = ageDays(v); return age <= 30 ? 'under30' : age <= 90 ? '31to90' : age <= 180 ? '91to180' : 'over180'; }
export function filterVideos(videos: Video[], filters: Filters) {
    const match = (values: string[], value: string) => values.length === 0 || values.includes(value);
    return videos.filter(v => filters.channelIds.includes(v.channelId) && hkDate(v) >= filters.start && hkDate(v) <= filters.end && match(filters.topics, v.topic) && match(filters.formats, v.format) && match(filters.durations, durationKey(v.duration)) && match(filters.periods, periodKey(v)) && match(filters.ages, ageKey(v)));
}
export function groupKey(v: Video, group: GroupBy): string {
    switch (group) {
        case 'topic': return v.topic;
        case 'format': return v.format;
        case 'duration': return durationKey(v.duration);
        case 'published': return weekdayKeys[hkParts(v).getUTCDay()];
        case 'month': return hkDate(v).slice(0, 7);
        case 'period': return periodKey(v);
        case 'age': return ageKey(v);
        case 'channel': return v.channelId;
    }
}
export function quantile(values: (number | null)[], p: number) {
    const sorted = values.filter((v): v is number => v !== null).sort((a, b) => a - b);
    if (!sorted.length)
        return null;
    const position = (sorted.length - 1) * p, lower = Math.floor(position), fraction = position - lower;
    return sorted[lower] + (sorted[Math.min(lower + 1, sorted.length - 1)] - sorted[lower]) * fraction;
}
export function median(values: (number | null)[]) { return quantile(values, 0.5); }
export function metricValue(v: Video, metric: Metric) { return metric === 'count' ? 1 : v[metric]; }
export function summarize(videos: Video[], metric: Metric) {
    const values = videos.map(v => metricValue(v, metric));
    const validCount = values.filter(v => v !== null).length;
    return { count: videos.length, validCount, missingCount: videos.length - validCount,
        value: metric === 'count' ? videos.length : median(values),
        q1: metric === 'count' ? null : quantile(values, 0.25), q3: metric === 'count' ? null : quantile(values, 0.75) };
}
export type GroupStats = ReturnType<typeof summarize>;
export function orderedKeys(videos: Video[], group: GroupBy, range?: DateRange): string[] {
    if (group === 'topic')
        return videos.some(v => v.source === 'youtube') ? realTopics : topics;
    if (group === 'format')
        return videos.some(v => v.source === 'youtube') ? realFormats : formats;
    if (group === 'duration')
        return durationKeys;
    if (group === 'published')
        return weekdayKeys;
    if (group === 'period')
        return periodKeys;
    if (group === 'age')
        return ageKeys;
    if (group === 'month' && range) {
        const keys: string[] = [], date = new Date(range.start.slice(0, 7) + '-01T00:00:00Z');
        const end = range.end.slice(0, 7);
        while (date.toISOString().slice(0, 7) <= end) {
            keys.push(date.toISOString().slice(0, 7));
            date.setUTCMonth(date.getUTCMonth() + 1);
        }
        return keys;
    }
    return [...new Set(videos.map(v => groupKey(v, group)))].sort();
}
export function buildAnalysis(videos: Video[], primary: GroupBy, secondary: SecondaryGroup, metric: Metric, range?: DateRange) {
    const seriesKeys = secondary === 'none' ? [] : orderedKeys(videos, secondary);
    const rows = orderedKeys(videos, primary, range).map(key => {
        const members = videos.filter(v => groupKey(v, primary) === key);
        const cells = seriesKeys.map(seriesKey => ({ key: seriesKey, ...summarize(members.filter(v => secondary !== 'none' && groupKey(v, secondary) === seriesKey), metric) }));
        return { key, ...summarize(members, metric), cells };
    }).filter(row => row.count > 0 || primary === 'month');
    return { rows, seriesKeys };
}
export function matchesSelection(video: Video, primary: GroupBy, secondary: SecondaryGroup, selection: GroupSelection | null) {
    return !selection || (groupKey(video, primary) === selection.primary && (!selection.secondary || (secondary !== 'none' && groupKey(video, secondary) === selection.secondary)));
}
export function groups(videos: Video[], group: GroupBy, metric: Metric, channels: string[]) {
    return orderedKeys(videos, group).map(key => { const members = videos.filter(v => groupKey(v, group) === key); const stats = summarize(members, metric); return { key, ...stats, combined: stats.value, ...Object.fromEntries(channels.map(id => [id, summarize(members.filter(v => v.channelId === id), metric).value])) }; }).filter(g => g.count > 0);
}
export function durationText(seconds: number) { return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'); }
export function identifyChannel(input: string, channels: Channel[]) {
    try {
        const url = new URL(input.trim());
        if (!['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname) || url.protocol !== 'https:' || url.username || url.password)
            return null;
        return channels.find(c => url.pathname.replace(/\/$/, '').toLowerCase() === '/@' + c.handle.toLowerCase()) ?? null;
    }
    catch {
        return null;
    }
}
