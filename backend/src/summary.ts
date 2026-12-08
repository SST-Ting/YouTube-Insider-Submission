import { TAXONOMY_VERSION, type ChannelSummary } from '../../shared/research';
import { ApiError, type ClassRecord, type PublicVideo, type Store } from './types';
import type { DeepSeek } from './providers';

const PAGE = 200;
const SAMPLE_LIMIT = 80;

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
function topCounts(counts: Map<string, number>) {
  return [...counts].filter(([id]) => id !== 'unknown')
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6)
    .map(([id, count]) => ({ id, count }));
}
function monthsBetween(from: string, to: string) {
  const a = new Date(from), b = new Date(to);
  return Math.max(1, (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() + 1);
}

export async function generateChannelSummary(store: Store, ai: DeepSeek, channelId: string, locale: 'en' | 'zh-Hant', target: number): Promise<ChannelSummary> {
  const channel = await store.channel(channelId);
  if (!channel) throw new ApiError('channel_not_found', 404);
  const total = Math.min(await store.count(channelId), target);
  if (!total) throw new ApiError('summary_empty', 409);

  const videos: PublicVideo[] = [];
  for (let offset = 0; offset < total; offset += PAGE) videos.push(...await store.videos(channelId, offset, Math.min(PAGE, total - offset)));
  if (!videos.length) throw new ApiError('summary_empty', 409);

  const ids = videos.map(video => video.id), records: ClassRecord[] = [];
  for (let offset = 0; offset < ids.length; offset += PAGE) records.push(...await store.classRecords(ids.slice(offset, offset + PAGE)));
  const byId = new Map(records.map(record => [record.videoId, record]));
  const classification = (video: PublicVideo) => {
    const record = byId.get(video.id);
    return record && record.hash === video.inputHash && record.data.version === TAXONOMY_VERSION ? record.data : null;
  };

  const topics = new Map<string, number>(), formats = new Map<string, number>();
  let classified = 0, latestFetchedAt = '';
  for (const video of videos) {
    if (video.fetchedAt > latestFetchedAt) latestFetchedAt = video.fetchedAt;
    const data = classification(video);
    if (!data || !['classified', 'review'].includes(data.status)) continue;
    classified++;
    topics.set(data.topic, (topics.get(data.topic) ?? 0) + 1);
    formats.set(data.format, (formats.get(data.format) ?? 0) + 1);
  }

  const dates = videos.map(video => video.publishedAt).sort();
  const from = dates[0] ?? null, to = dates.at(-1) ?? null;
  const views = videos.map(video => video.views).filter((value): value is number => value !== null);
  const sampleCount = Math.min(SAMPLE_LIMIT, videos.length);
  const sample = sampleCount === videos.length ? videos
    : Array.from({ length: sampleCount }, (_, index) => videos[Math.round(index * (videos.length - 1) / Math.max(1, sampleCount - 1))]);

  const content = await ai.channelSummary({
    locale,
    channel: { title: channel.data.title, handle: channel.data.handle, subscribers: channel.data.subscribers, views: channel.data.views, videoCount: channel.data.videoCount },
    stats: {
      imported: videos.length, classified, sampled: sample.length, from, to, medianViews: median(views),
      uploadsPerMonth: from && to ? Math.round(videos.length / monthsBetween(from, to) * 10) / 10 : null,
      topics: topCounts(topics), formats: topCounts(formats),
    },
    topVideos: [...videos].filter(video => video.views !== null).sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 5)
      .map(video => ({ title: video.title.slice(0, 200), views: video.views, publishedAt: video.publishedAt })),
    sample: sample.map(video => {
      const data = classification(video);
      return { title: video.title.slice(0, 200), description: video.description.slice(0, 240), tags: video.tags.slice(0, 6).map(tag => tag.slice(0, 40)),
        topic: data?.topic ?? 'unknown', format: data?.format ?? 'unknown', views: video.views, publishedAt: video.publishedAt };
    }),
  });

  return { content, generatedAt: new Date().toISOString(), locale,
    source: { videoCount: videos.length, classifiedCount: classified, sampledCount: sample.length, latestFetchedAt: latestFetchedAt || null } };
}
