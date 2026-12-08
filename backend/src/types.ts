import type { ImportJob, PublicChannel, PublicVideo, Classification, Source } from '../../shared/research';
import type { Workspace, WorkState } from '../../shared/research';
export type { Workspace, WorkState };
export type { ImportJob, PublicChannel, PublicVideo, Classification, Source };
export interface Task { kind: 'import' | 'classify' | 'classify-page' | 'ai-dispatch'; id: string; offset?: number; target?: number }
export interface ClassClaim { videoId: string; channelId: string; lease: string }
export interface Queue { send(task: Task, options?: { delaySeconds?: number }): Promise<void>; sendBatch?(tasks: { body: Task }[]): Promise<void> }
export interface Env {
  SUPABASE_URL: string; SUPABASE_SERVICE_ROLE_KEY: string;
  YOUTUBE_API_KEY: string; DEEPSEEK_API_KEY: string; SESSION_SECRET: string;
  APP_ORIGIN: string; AI_ANALYSIS_ENABLED?: string; DEEPSEEK_MODEL?: string;
  TASKS: Queue;
  AI_TASKS?: Queue;
}
export interface ChannelRecord { data: PublicChannel; cursor: string | null; pending?: string[]; exhausted: boolean; imported: number; updatedAt: string }
export interface ClassRecord { videoId: string; hash: string; data: Classification; pipeline: Pipeline; lease?: string }
export interface Pipeline { initial?: ModelResult; searchDone?: boolean; fetchDone?: string[]; sources?: Source[]; final?: ModelResult }
export interface ModelResult { topic: string; format: string; reason: string; evidence: string[]; needsResearch: boolean }
export interface LeaseJob extends ImportJob { lease: string }
export interface Store {
  createWorkspace(actor: string): Promise<Workspace>;
  workspace(id: string, actor: string): Promise<Workspace | null>;
  heartbeat(id: string, actor: string): Promise<Workspace | null>;
  releaseWorkspace(id: string, actor: string, channel?: string): Promise<boolean>;
  subscribe(id: string, actor: string, channel: string, target: number, revision?: number): Promise<'ok' | 'full' | 'inactive'>;
  demand(channel: string): Promise<number>;
  wanted(video: string): Promise<boolean>;
  claimNextClass(): Promise<ClassClaim | null>;
  releaseClass(video: string, lease: string): Promise<void>;
  workState(channel: string, workspace?: string, actor?: string, ai?: boolean): Promise<WorkState>;
  ready(): Promise<boolean>;
  channel(id: string): Promise<ChannelRecord | null>;
  saveChannel(record: ChannelRecord): Promise<void>;
  video(id: string): Promise<PublicVideo | null>;
  videos(id: string, offset: number, limit: number): Promise<PublicVideo[]>;
  staleVideos(id: string, before: string, target?: number): Promise<PublicVideo[]>;
  count(id: string): Promise<number>;
  saveVideos(videos: PublicVideo[]): Promise<void>;
  removeVideos(ids: string[]): Promise<void>;
  createJob(channelId: string, target: number, kind: 'import' | 'refresh', session: string): Promise<ImportJob>;
  job(id: string, session?: string): Promise<ImportJob | null>;
  hasAccess(channelId: string, session: string): Promise<boolean>;
  claimJob(id: string): Promise<LeaseJob | null>;
  finishStep(job: LeaseJob, patch: Partial<ImportJob>): Promise<void>;
  requeue(id: string): Promise<void>;
  taskFailed(task: Task, code: string, retryable: boolean): Promise<boolean>;
  admit(session: string, ip: string): Promise<boolean>;
  classRecord(id: string): Promise<ClassRecord | null>;
  classRecords(ids: string[]): Promise<ClassRecord[]>;
  failClass(id: string, code: string): Promise<void>;
  ensureTaxonomy(): Promise<void>;
  claimClass(id: string, hash: string): Promise<string | null>;
  saveClass(record: ClassRecord, lease: string): Promise<void>;
  usage(provider: string, operation: string, input?: number, output?: number): Promise<void>;
  recover(): Promise<Task[]>;
  expire(): Promise<void>;
}
export class ApiError extends Error {
  constructor(public code: string, public status = 400, public retryable = false) { super(code); }
}
export type Http = typeof fetch;
