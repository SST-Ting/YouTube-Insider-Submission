import type { Plugin } from 'vite';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { project } from '../src/core/config/project.ts';

export function pwaPlugin(enabled: boolean, id: string): Plugin {
  let base = '/'; let publicDir = '';
  return {
    name: 'project-static-pwa', apply: 'build',
    configResolved(config) { base = config.base; publicDir = config.publicDir; },
    transformIndexHtml() {
      return enabled ? [{ tag: 'link', attrs: { rel: 'manifest', href: `${base}manifest.webmanifest` }, injectTo: 'head' }] : [];
    },
    generateBundle(_options, bundle) {
      if (!enabled) return;
      const manifest = { id: base, name: project.name, short_name: project.shortName, start_url: base, scope: base,
        display: 'standalone', theme_color: project.themeColor, background_color: project.backgroundColor,
        icons: [{ src: `${base}icons/icon-192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: `${base}icons/icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: `${base}icons/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) });
      const publicFiles = readdirSync(publicDir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
        .map(entry => relative(publicDir, resolve(entry.parentPath, entry.name)).replaceAll('\\', '/'));
      const files = [...new Set([...Object.keys(bundle), ...publicFiles, 'manifest.webmanifest'])].filter(file => !file.endsWith('.map'));
      const version = createHash('sha256').update(JSON.stringify(files)).update(process.env.PWA_BUILD_VERSION ?? new Date().toISOString()).digest('hex').slice(0, 12);
      const source = readFileSync(resolve('scripts/service-worker.template.js'), 'utf8')
        .replace('__CONFIG__', JSON.stringify({ prefix: `${id}:${base}:static:`, version, urls: files.map(file => `${base}${file}`), offline: `${base}offline.html`, base }));
      this.emitFile({ type: 'asset', fileName: `sw-${id}.js`, source });
    },
  };
}
