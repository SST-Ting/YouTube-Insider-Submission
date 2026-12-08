export const TAXONOMY_VERSION = 'content-v1';
export const topicDefinitions = {
  technology: ['Technology', '科技', 'Computing, AI, devices and digital tools'],
  gaming: ['Gaming', '遊戲', 'Video games and gaming culture'],
  education: ['Education', '教育', 'Learning, language and study'],
  science: ['Science', '科學', 'Scientific research and explanations'],
  business: ['Business & finance', '商業財經', 'Business, careers, economics and finance'],
  health: ['Health & fitness', '健康運動', 'Health, exercise and fitness instruction'],
  food: ['Food', '美食', 'Cooking, food and dining'],
  travel: ['Travel', '旅遊', 'Travel, destinations and tourism'],
  lifestyle: ['Lifestyle', '生活', 'Everyday life, home and personal routines'],
  beauty: ['Beauty & fashion', '美容時尚', 'Beauty, fashion and styling'],
  arts: ['Arts & music', '藝術音樂', 'Music, visual arts and creative performance'],
  entertainment: ['Entertainment', '娛樂', 'Comedy, film, popular culture and entertainment'],
  currentAffairs: ['News & current affairs', '新聞時事', 'Public news, sports events and current affairs'],
  unknown: ['Other / pending review', '其他／待確認', 'Insufficient evidence or no suitable topic'],
} as const;
export const formatDefinitions = {
  tutorial: ['Tutorial', '教學', 'Step-by-step instruction'],
  review: ['Review', '評測', 'Evaluation of a product or experience'],
  comparison: ['Comparison', '比較', 'Direct comparison of alternatives'],
  news: ['News & explainers', '新聞解說', 'Reporting or explaining developments'],
  interview: ['Interview & discussion', '訪談對談', 'Interview, podcast or discussion'],
  vlog: ['Vlog & documentary', 'Vlog／紀錄', 'Personal diary or documentary narrative'],
  gameplay: ['Gameplay & streaming', '遊戲實況', 'Recorded gameplay or gaming stream'],
  performance: ['Performance & entertainment', '表演娛樂', 'Music, performance, comedy or entertainment piece'],
  unknown: ['Other / pending review', '其他／待確認', 'Insufficient evidence or no suitable format'],
} as const;
export type RealTopic = keyof typeof topicDefinitions;
export type RealFormat = keyof typeof formatDefinitions;
export interface Source { url: string; title: string; summary: string; fetchedAt: string }
export interface Classification {
  topic: RealTopic; format: RealFormat; reason: string; evidence: string[];
  status: 'pending' | 'classified' | 'review' | 'disabled';
  version: string; model: string; sources: Source[]; updatedAt: string;
}
export interface PublicChannel {
  id: string; title: string; handle: string; thumbnail: string; subscribers: number | null;
  views: number | null; videoCount: number | null; uploadsId: string; fetchedAt: string;
}
export interface PublicVideo {
  id: string; channelId: string; title: string; description: string; tags: string[]; categoryId: string;
  publishedAt: string; duration: number; thumbnail: string; views: number | null;
  likes: number | null; comments: number | null; fetchedAt: string; inputHash: string;
  classification?: Classification;
}
export interface ImportJob {
  id: string; channelId: string; target: number; kind: 'import' | 'refresh';
  status: 'queued' | 'running' | 'completed' | 'failed';
  processed: number; skipped: number; cursor: string | null; error: string | null;
  retryable: boolean; createdAt: string; updatedAt: string;
}
export interface ImportResponse { job: ImportJob; channel: PublicChannel }
export interface Workspace { id: string; expiresAt: string; released: boolean; revision: number }
export type WorkState = 'waiting' | 'importing' | 'analysing' | 'completed' | 'paused' | 'failed';
export interface VideoPage {
  channel: PublicChannel; videos: PublicVideo[]; nextOffset: number | null;
  total: number; hasOlder: boolean; analyticsEnabled: boolean; classified: number;
  workState?: WorkState;
}
export interface Capabilities { configured: boolean; databaseReady?: boolean; youtube: boolean; ai: boolean; analyticsEnabled: boolean; analyticsMode?: 'enabled' | 'disabled' }
export interface ChannelSummaryContent { overview: string; contentFocus: string; publishing: string; standOut: string }
export interface ChannelSummarySource { videoCount: number; classifiedCount: number; sampledCount: number; latestFetchedAt: string | null }
export interface ChannelSummary { content: ChannelSummaryContent; generatedAt: string; locale: 'en' | 'zh-Hant'; source: ChannelSummarySource }
