import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
let status;
try {
    status = JSON.parse(execFileSync('supabase', ['status', '--output', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000 }));
}
catch {
    console.error('Local Supabase is not ready. Start Docker, then run npm run db:start. No remote database was contacted.');
    process.exit(1);
}
const url = status.API_URL ?? status.api_url, key = status.SERVICE_ROLE_KEY ?? status.service_role_key;
if (!url || !key || !['127.0.0.1', 'localhost'].includes(new URL(url).hostname))
    throw Error('Expected local Supabase credentials');
const file = 'backend/.dev.vars';
let text = readFileSync(existsSync(file) ? file : 'backend/.dev.vars.example', 'utf8');
for (const [name, value] of Object.entries({ SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, SESSION_SECRET: randomBytes(32).toString('hex') })) {
    if (name === 'SESSION_SECRET' && /^SESSION_SECRET=.+$/m.test(text))
        continue;
    text = text.replace(new RegExp('^' + name + '=.*$', 'm'), name + '=' + value);
}
writeFileSync(file, text, { mode: 0o600 });
const probe = execFileSync('supabase', ['db', 'query', '--local', "select to_regclass('public.yi_channels') as existing", '--output-format', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000 });
if (!probe.includes('yi_channels'))
    execFileSync('supabase', ['db', 'query', '--local', '--file', 'supabase/schemas/00_research.sql'], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 30000 });
const lifecycle = execFileSync('supabase', ['db', 'query', '--local', "select to_regclass('public.yi_workspaces') as existing", '--output-format', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 20000 });
if (!lifecycle.includes('yi_workspaces'))
    execFileSync('supabase', ['db', 'query', '--local', '--file', 'supabase/schemas/01_workspace_lifecycle.sql'], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 30000 });
console.log('Local-only backend environment prepared. Secret values were not printed. Fill YouTube/DeepSeek keys in backend/.dev.vars, then run npm run dev:api.');
