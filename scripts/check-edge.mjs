import { readFile } from 'node:fs/promises';
const backendOnly = process.argv.includes('--backend');
const base = backendOnly ? 'https://zbplsdavruqlmybfmcuk.supabase.co/functions/v1/research-api' : process.env.APP_URL || 'https://youtube-insider.pages.dev';
const { revision } = JSON.parse(await readFile('supabase/functions/_shared/revision.json', 'utf8'));
const health = await fetch(base + '/api/health', { signal: AbortSignal.timeout(60000) });
if (!health.ok)
    throw Error('Hosted backend health failed: ' + health.status);
const body = await health.json();
if (body.backend !== 'supabase' || body.revision !== revision)
    throw Error('Deploy the current Supabase Edge bundle with CLI or configure SUPABASE_ACCESS_TOKEN before publishing Pages.');
const capabilities = backendOnly ? body : await (await fetch(base + '/api/capabilities')).json();
if (!capabilities.configured || !capabilities.youtube || !capabilities.databaseReady)
    throw Error('Hosted API configuration/database not ready');
console.log('Hosted Supabase API is ready; source revision matches:', revision);
