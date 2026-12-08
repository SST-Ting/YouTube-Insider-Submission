import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
const paths = [...(await readdir('backend/src')).filter(p => p.endsWith('.ts') && !p.endsWith('.test.ts') && p !== 'test-store.ts').map(p => 'backend/src/' + p), 'shared/research.ts', 'scripts/build-edge.mjs', 'supabase/functions/research-api/index.ts', 'supabase/functions/research-jobs/index.ts', ...['00_research','01_workspace_lifecycle','02_supabase_queues'].map(p => 'supabase/schemas/' + p + '.sql')].sort();
const hash = createHash('sha256');
for (const path of paths) hash.update(path).update((await readFile(path, 'utf8')).replaceAll('\r\n', '\n'));
const revision = hash.digest('hex');
await mkdir('supabase/functions/_shared', { recursive: true });
await build({ stdin: { contents: `export {edgeApi,edgeJobs} from './backend/src/supabase-runtime.ts';
export const revision=${JSON.stringify(revision)};
export function settings(){const get=(k)=>Deno.env.get(k)||'';return {url:get('SUPABASE_URL'),key:get('RESEARCH_SERVICE_KEY')||get('SUPABASE_SERVICE_ROLE_KEY'),youtube:get('YOUTUBE_API_KEY'),deepseek:get('DEEPSEEK_API_KEY'),session:get('SESSION_SECRET'),origin:get('APP_ORIGIN'),gateway:get('RESEARCH_GATEWAY_SECRET'),runner:get('RESEARCH_RUNNER_SECRET'),analysisEnabled:get('AI_ANALYSIS_ENABLED')||'true',model:get('DEEPSEEK_MODEL')||'deepseek-flash'};}`,
  resolveDir: process.cwd(), loader: 'ts' }, bundle: true, platform: 'neutral', format: 'esm', target: 'es2022', outfile: 'supabase/functions/_shared/research.js',
  external: ['npm:@supabase/supabase-js@2.112.4'], plugins: [{ name: 'deno-supabase', setup(b) { b.onResolve({ filter: /^@supabase\/supabase-js$/ }, () => ({ path: 'npm:@supabase/supabase-js@2.112.4', external: true })); } }] });
await writeFile('supabase/functions/_shared/revision.json', JSON.stringify({ revision }) + '\n');
console.log('Supabase Edge bundle ready:', revision);
