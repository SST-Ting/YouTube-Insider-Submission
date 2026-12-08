import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { TAXONOMY_VERSION, topicDefinitions, formatDefinitions } from '../../shared/research';
import { ApiError, type Store, type ChannelRecord, type PublicVideo, type ImportJob, type ClassRecord, type LeaseJob, type Task, type Workspace, type ClassClaim, type WorkState } from './types';

export class SupabaseStore implements Store {
  private db: SupabaseClient;
  constructor(url: string, key: string) {
    this.db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  }
  private check<T>(r: { data: T; error: unknown }): T { if (r.error) { if ((r.error as {message?:string}).message==='workspace_limit') throw new ApiError('workspace_limit',429); throw new ApiError('database_unavailable', 503, true); } return r.data; }
  async ready() { const result = await this.db.rpc('yi_lifecycle_ready'); return !result.error && result.data===true; }
  private async workspaceCall(operation: string, actor: string, workspace?: string, channel?: string, requested?: number, revision?: number) {
    return this.check(await this.db.rpc('yi_workspace',{operation,actor,...(workspace?{workspace}:{}),...(channel?{channel}:{}),...(requested?{requested}:{}),...(revision!==undefined?{expected_revision:revision}:{})}));
  }
  async createWorkspace(actor: string): Promise<Workspace> { return this.workspaceCall('create',actor); }
  async workspace(id: string, actor: string): Promise<Workspace|null> { return this.workspaceCall('read',actor,id); }
  async heartbeat(id: string, actor: string): Promise<Workspace|null> { return this.workspaceCall('heartbeat',actor,id); }
  async releaseWorkspace(id: string, actor: string, channel?: string) { return !!await this.workspaceCall('release',actor,id,channel); }
  async subscribe(id: string, actor: string, channel: string, target: number, revision?: number): Promise<'ok'|'full'|'inactive'> { return await this.workspaceCall('subscribe',actor,id,channel,target,revision) ?? 'inactive'; }
  async demand(channel: string): Promise<number> { return this.check(await this.db.rpc('yi_demand',{channel})); }
  async wanted(video: string): Promise<boolean> { return this.check(await this.db.rpc('yi_video_wanted',{video})); }
  async claimNextClass(): Promise<ClassClaim|null> { return this.check(await this.db.rpc('yi_next_class')); }
  async releaseClass(video: string, lease: string) { this.check(await this.db.rpc('yi_release_class',{video,claim:lease})); }
  async workState(channel: string, workspace?: string, actor?: string, ai=true): Promise<WorkState> { return this.check(await this.db.rpc('yi_work_state',{channel,ai,...(workspace?{workspace,actor}:{})})); }
  async channel(id: string): Promise<ChannelRecord | null> {
    const r = this.check(await this.db.from('yi_channels').select('*').eq('id', id).gt('expires_at', new Date().toISOString()).maybeSingle());
    return r ? { data: r.payload, cursor: r.cursor, pending: r.pending_ids, exhausted: r.exhausted, imported: r.imported, updatedAt: r.updated_at } : null;
  }
  async saveChannel(r: ChannelRecord) {
    this.check(await this.db.from('yi_channels').upsert({ id: r.data.id, payload: r.data, cursor: r.cursor, pending_ids: r.pending ?? [], exhausted: r.exhausted, imported: r.imported, updated_at: r.updatedAt, expires_at: expiry(r.data.fetchedAt) }));
  }
  async video(id: string): Promise<PublicVideo | null> {
    const r = this.check(await this.db.from('yi_videos').select('payload').eq('id', id).gt('expires_at', new Date().toISOString()).maybeSingle());
    return r?.payload ?? null;
  }
  async videos(id: string, offset: number, limit: number): Promise<PublicVideo[]> {
    const rows = this.check(await this.db.from('yi_videos').select('payload').eq('channel_id', id).gt('expires_at', new Date().toISOString()).order('published_at', { ascending: false }).order('id').range(offset, offset + limit - 1));
    return (rows ?? []).map(r => r.payload);
  }
  async staleVideos(id: string, before: string, target=2000): Promise<PublicVideo[]> { return this.check(await this.db.rpc('yi_refresh_page',{channel:id,before_time:before,requested:target})); }
  async count(id: string) {
    const r = await this.db.from('yi_videos').select('id', { count: 'exact', head: true }).eq('channel_id', id).gt('expires_at', new Date().toISOString()); this.check(r); return r.count ?? 0;
  }
  async saveVideos(videos: PublicVideo[]) {
    if (!videos.length) return;
    this.check(await this.db.from('yi_videos').upsert(videos.map(v => ({ id: v.id, channel_id: v.channelId, published_at: v.publishedAt, payload: v, input_hash: v.inputHash, fetched_at: v.fetchedAt, expires_at: expiry(v.fetchedAt) }))));
  }
  async removeVideos(ids: string[]) { if (ids.length) this.check(await this.db.from('yi_videos').delete().in('id', ids)); }
  async createJob(channelId: string, target: number, kind: 'import' | 'refresh', session: string): Promise<ImportJob> {
    return this.check(await this.db.rpc('yi_create_job', { channel: channelId, requested: target, operation: kind, actor: session })) as ImportJob;
  }
  async job(id: string, session?: string): Promise<ImportJob | null> {
    if (session) {
      const access = this.check(await this.db.from('yi_job_access').select('job_id').eq('job_id', id).eq('session_hash', session).maybeSingle());
      if (!access) return null;
    }
    const r = this.check(await this.db.from('yi_jobs').select('payload').eq('id', id).maybeSingle()); return r?.payload ?? null;
  }
  async hasAccess(channelId: string, session: string) {
    const r = this.check(await this.db.rpc('yi_has_access', { channel: channelId, actor: session })); return r === true;
  }
  async claimJob(id: string): Promise<LeaseJob | null> {
    return this.check(await this.db.rpc('yi_claim_job', { job: id })) as LeaseJob | null;
  }
  async finishStep(job: LeaseJob, patch: Partial<ImportJob>) { this.check(await this.db.rpc('yi_finish_job_step', { job: job.id, lease: job.lease, patch })); }
  async requeue(id: string) { this.check(await this.db.rpc('yi_requeue', { job: id })); }
  async taskFailed(task: Task, code: string, retryable: boolean) { return this.check(await this.db.rpc('yi_task_failure', { task_kind: task.kind, task_id: task.id, reason: code, can_retry: retryable })) === true; }
  async admit(session: string, ip: string) { return this.check(await this.db.rpc('yi_admit', { actor: session, address: ip })) === true; }
  async classRecord(id: string): Promise<ClassRecord | null> {
    const r = this.check(await this.db.from('yi_classifications').select('payload').eq('video_id', id).gt('expires_at', new Date().toISOString()).maybeSingle()); return r?.payload ?? null;
  }
  async classRecords(ids: string[]): Promise<ClassRecord[]> {
    if (!ids.length) return [];
    const rows = this.check(await this.db.from('yi_classifications').select('payload').in('video_id', ids).gt('expires_at', new Date().toISOString()));
    return (rows ?? []).map(r => r.payload).filter((p): p is ClassRecord => p !== null);
  }
  async failClass(id: string, code: string) { this.check(await this.db.rpc('yi_fail_class', { video: id, reason: code })); }
  async ensureTaxonomy() { this.check(await this.db.from('yi_taxonomy').upsert({ version: TAXONOMY_VERSION, payload: { topics: topicDefinitions, formats: formatDefinitions } }, { onConflict: 'version', ignoreDuplicates: true })); }
  async claimClass(id: string, inputHash: string) { return this.check(await this.db.rpc('yi_claim_class', { video: id, input_hash: inputHash })) as string | null; }
  async saveClass(record: ClassRecord, lease: string) { this.check(await this.db.rpc('yi_save_class', { video: record.videoId, claim: lease, value: record })); }
  async usage(provider: string, operation: string, input = 0, output = 0) { this.check(await this.db.rpc('yi_usage', { provider_name: provider, operation_name: operation, input_count: input, output_count: output })); }
  async recover(): Promise<Task[]> { return this.check(await this.db.rpc('yi_recover')) as Task[]; }
  async expire() { this.check(await this.db.rpc('yi_expire')); }
}
function expiry(date: string) { return new Date(Date.parse(date) + 29 * 86400000).toISOString(); }
