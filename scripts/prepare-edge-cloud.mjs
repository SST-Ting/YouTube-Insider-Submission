import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const ref = 'zbplsdavruqlmybfmcuk';
if (readFileSync('supabase/.temp/project-ref', 'utf8').trim() !== ref)
    throw Error('Unexpected linked Supabase project');
const vars = Object.fromEntries(readFileSync('backend/.dev.vars', 'utf8').split(/\r?\n/).filter(l => /^\w+=/.test(l)).map(l => {
    const i = l.indexOf('=');
    const value = l.slice(i + 1).trim();
    return [l.slice(0, i), value.startsWith('"') ? JSON.parse(value) : value.replace(/^'|'$/g, '')];
}));
mkdirSync('artifacts', { recursive: true });
const secretsPath = 'artifacts/edge-production.env';
let secrets;
try {
    secrets = Object.fromEntries(readFileSync(secretsPath, 'utf8').trim().split('\n').map(l => { const i = l.indexOf('='); return [l.slice(0, i), JSON.parse(l.slice(i + 1))]; }));
}
catch {
    secrets = { YOUTUBE_API_KEY: vars.YOUTUBE_API_KEY, DEEPSEEK_API_KEY: vars.DEEPSEEK_API_KEY,
        RESEARCH_SERVICE_KEY: vars.SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET: randomBytes(48).toString('hex'),
        RESEARCH_GATEWAY_SECRET: randomBytes(48).toString('hex'), RESEARCH_RUNNER_SECRET: randomBytes(48).toString('hex'),
        APP_ORIGIN: 'https://youtube-insider.pages.dev', AI_ANALYSIS_ENABLED: 'true', DEEPSEEK_MODEL: vars.DEEPSEEK_MODEL || 'deepseek-flash' };
}
delete secrets.ANALYTICS_APPROVED;
delete secrets.LOCAL_ANALYTICS_TESTING;
secrets.AI_ANALYSIS_ENABLED = 'true';
for (const key of ['YOUTUBE_API_KEY', 'DEEPSEEK_API_KEY', 'RESEARCH_SERVICE_KEY'])
    if (!secrets[key])
        throw Error('Missing local ' + key);
writeFileSync(secretsPath, Object.entries(secrets).map(([k, v]) => k + '=' + JSON.stringify(v)).join('\n') + '\n', { mode: 0o600 });
const quote = s => "'" + s.replaceAll("'", "''") + "'";
const vault = Object.entries({ yi_jobs_url: `https://${ref}.supabase.co/functions/v1/research-jobs`, yi_runner_secret: secrets.RESEARCH_RUNNER_SECRET }).map(([name, value]) => `do $$ declare existing uuid; begin select id into existing from vault.secrets where name=${quote(name)}; if existing is null then perform vault.create_secret(${quote(value)},${quote(name)});else perform vault.update_secret(existing,${quote(value)},${quote(name)});end if;end $$;`).join('\n');
writeFileSync('artifacts/edge-vault.sql', 'begin;\n' + vault + '\ncommit;\n', { mode: 0o600 });
console.log('Production secrets prepared in ignored operator files. No secret values printed.');
if (process.argv.includes('--upload')) {
    execFileSync('supabase', ['secrets', 'set', '--env-file', secretsPath, '--project-ref', ref], { stdio: ['ignore', 'pipe', 'pipe'] });
    execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'pages', 'secret', 'put', 'RESEARCH_GATEWAY_SECRET', '--project-name', 'youtube-insider'], { input: secrets.RESEARCH_GATEWAY_SECRET + '\n', stdio: ['pipe', 'pipe', 'pipe'] });
    execFileSync('supabase', ['db', 'query', '--linked', '--file', 'artifacts/edge-vault.sql', '--output-format', 'json'], { stdio: ['ignore', 'pipe', 'pipe'] });
    console.log('Supabase runtime secrets, Vault runner credential and Pages gateway secret configured.');
}
