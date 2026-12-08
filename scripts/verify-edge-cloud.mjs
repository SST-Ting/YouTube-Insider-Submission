import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const secrets = Object.fromEntries(readFileSync('artifacts/edge-production.env', 'utf8').trim().split('\n').map(l => { const i = l.indexOf('='); return [l.slice(0, i), JSON.parse(l.slice(i + 1))]; }));
const hosted = process.argv.includes('--hosted');
const base = hosted ? 'https://youtube-insider.pages.dev' : 'https://zbplsdavruqlmybfmcuk.supabase.co/functions/v1/research-api';
let cookie = '';
let workspace;
const report = { hosted, checks: [] };
async function request(path, body, { foreign = false, raw = false } = {}) {
    const headers = { 'origin': secrets.APP_ORIGIN, ...(!hosted ? { 'x-yi-gateway': secrets.RESEARCH_GATEWAY_SECRET } : {}), ...(!foreign && cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : {}) };
    const response = await fetch(base + '/api/' + path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(60000) });
    const sessionCookie = response.headers.getSetCookie().find(c => c.startsWith('yi_session='));
    if (!foreign && sessionCookie)
        cookie = sessionCookie.split(';')[0];
    if (raw)
        return response;
    const data = await response.json();
    if (!response.ok)
        throw Error(path + ' ' + response.status + ' ' + JSON.stringify(data));
    return data;
}
try {
    const caps = await request('capabilities');
    assert(caps.configured && caps.databaseReady && caps.youtube);
    assert.equal(caps.analyticsMode, 'enabled');
    assert(caps.analyticsEnabled && caps.ai);
    report.checks.push('Cloud settings and database ready; AI classification and derived analysis enabled');
    workspace = (await request('workspaces', {})).workspace;
    assert(cookie.includes('yi_session='));
    const imported = await request('imports', { workspaceId: workspace.id, url: 'https://www.youtube.com/@debugtuboshu', target: 500 });
    let videos = await request('channels/' + imported.channel.id + '/videos?workspaceId=' + workspace.id);
    assert(videos.total > 0);
    report.cached = { channel: imported.channel.title, total: videos.total };
    assert.equal((await request('workspaces/' + workspace.id + '/heartbeat', {}, { foreign: true, raw: true })).status, 409);
    report.checks.push('Signed anonymous cookie and cross-user workspace isolation');
    await request('videos/' + videos.videos[0].id);
    report.checks.push('Cached real videos and details available');
    if (!hosted) {
        const fresh = await request('imports', { workspaceId: workspace.id, url: 'https://www.youtube.com/@Computerphile', target: 500 });
        const deadline = Date.now() + 120000;
        let job;
        while (Date.now() < deadline) {
            await request('workspaces/' + workspace.id + '/heartbeat', {});
            job = (await request('imports/' + fresh.job.id)).job;
            console.log('Cloud queue import:', job.status, job.processed);
            if (job.processed > 0)
                break;
            if (job.status === 'failed')
                throw Error('Cloud job failed: ' + job.error);
            await new Promise(r => setTimeout(r, 5000));
        }
        assert(job.processed > 0, 'Queue must import actual YouTube videos');
        report.fresh = { channel: fresh.channel.title, processed: job.processed };
        report.checks.push('Supabase queue consumed by Edge Function and saved real YouTube data');
        if (process.argv.includes('--ai')) {
            const aiDeadline = Date.now() + 180000;
            let labels = [];
            while (Date.now() < aiDeadline) {
                await request('workspaces/' + workspace.id + '/heartbeat', {});
                const page = await request('channels/' + fresh.channel.id + '/videos?workspaceId=' + workspace.id);
                labels = page.videos.filter(v => ['classified', 'review'].includes(v.classification?.status));
                console.log('Cloud AI completed:', labels.length);
                if (labels.length)
                    break;
                await new Promise(r => setTimeout(r, 5000));
            }
            assert(labels.length > 0, 'Cloud Edge AI must persist a result');
            report.ai = { completed: labels.length, status: labels[0].classification.status, topic: labels[0].classification.topic, format: labels[0].classification.format };
            report.checks.push('Real Edge AI classification persisted and returned through API');
        }
    }
    await request('workspaces/' + workspace.id + '/release', {});
    assert.equal((await request('workspaces/' + workspace.id + '/heartbeat', {}, { raw: true })).status, 409);
    videos = await request('channels/' + imported.channel.id + '/videos?workspaceId=' + workspace.id);
    assert.equal(videos.workState, 'paused');
    report.checks.push('Release pauses workspace and rejects late heartbeat while retaining cache');
    console.log(JSON.stringify(report));
    writeFileSync('artifacts/edge-' + (hosted ? 'hosted' : 'cloud') + '-acceptance.json', JSON.stringify(report, null, 2));
}
finally {
    if (workspace)
        await request('workspaces/' + workspace.id + '/release', {}).catch(() => { });
}
