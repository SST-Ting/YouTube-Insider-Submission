import type { Workspace, ImportResponse } from '../../../shared/research';
type Transport = <T>(path: string, body?: unknown) => Promise<T>;
type Leave = (path: string) => void;
const inactive = () => Object.assign(new Error('workspace_inactive'), { code: 'workspace_inactive' });
export class WorkspaceSession {
    private current: Workspace | null = null;
    private creating: Promise<Workspace> | null = null;
    private pendingReleases = new Set<string>();
    private ticking: Promise<boolean> | null = null;
    private revision = 0;
    private members = new Map<string, number>();
    private leaving = false;
    closed = false;
    constructor(private request: Transport, private leave: Leave, private restored?: (result: ImportResponse) => void) { }
    get id() { return this.current?.id; }
    async ensure(): Promise<Workspace> {
        if (this.closed)
            throw inactive();
        if (this.current)
            return this.current;
        if (!this.creating)
            this.creating = this.request<{
                workspace: Workspace;
            }>('workspaces', {}).then(({ workspace }) => {
                if (this.closed) {
                    this.release(workspace.id);
                    throw inactive();
                }
                this.current = workspace;
                return workspace;
            }).finally(() => { this.creating = null; });
        return this.creating;
    }
    private async flushReleases() {
        if (!this.current)
            return;
        for (const id of this.pendingReleases) {
            await this.request(`workspaces/${this.current.id}/release/${id}`, {});
            this.pendingReleases.delete(id);
        }
    }
    heartbeat(): Promise<boolean> {
        if (this.closed)
            return Promise.resolve(false);
        if (!this.ticking)
            this.ticking = this.renew().finally(() => { this.ticking = null; });
        return this.ticking;
    }
    private async renew(): Promise<boolean> {
        try {
            const w = await this.ensure();
            await this.flushReleases();
            if (this.closed)
                return false;
            const expired = Date.parse(w.expiresAt) <= Date.now();
            const result = await this.request<{
                workspace: Workspace;
            }>(`workspaces/${w.id}/heartbeat`, {});
            if (!this.closed)
                this.current = result.workspace;
            return expired;
        }
        catch (error) {
            const code = (error as {
                code?: string;
            }).code;
            if (this.closed)
                return false;
            if (code !== 'workspace_inactive' && code !== 'workspace_not_found')
                throw error;
            this.current = null;
            this.pendingReleases.clear();
            const next = await this.ensure();
            for (const [id, target] of this.members) {
                if (this.closed)
                    return false;
                const result = await this.request<ImportResponse>('imports', { url: 'https://youtube.com/channel/' + id, target, workspaceId: next.id });
                if (!this.closed && this.members.has(id))
                    this.restored?.(result);
            }
            return true;
        }
    }
    async import(url: string, target: number, refreshId?: string) {
        const revision = this.revision;
        let w = await this.ensure();
        await this.flushReleases();
        if (this.closed || revision !== this.revision)
            throw inactive();
        if (Date.parse(w.expiresAt) <= Date.now()) {
            await this.heartbeat();
            w = await this.ensure();
        }
        const result = await this.request<ImportResponse>(refreshId ? `channels/${refreshId}/refresh` : 'imports', { url, target, workspaceId: w.id });
        if (this.closed || revision !== this.revision)
            throw inactive();
        this.members.set(result.channel.id, target);
        return result;
    }
    async remove(id: string) {
        this.revision++;
        this.members.delete(id);
        this.pendingReleases.add(id);
        await this.flushReleases();
    }
    private release(id: string) {
        const path = `workspaces/${id}/release`;
        if (this.leaving)
            this.leave(path);
        else
            void this.request(path, {}).catch(() => this.leave(path));
    }
    close(leaving = false) {
        if (this.closed)
            return;
        this.closed = true;
        this.leaving = leaving;
        if (this.current)
            this.release(this.current.id);
    }
    snapshot() { return [...this.members].map(([id, target]) => ({ id, target })); }
}
export function releaseOnLeave(path: string) {
    const url = '/api/' + path, body = JSON.stringify({});
    if (navigator.sendBeacon?.(url, new Blob([body], { type: 'application/json' })))
        return;
    void fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, credentials: 'same-origin', keepalive: true }).catch(() => undefined);
}
