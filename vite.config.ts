import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { loadEnv } from 'vite';
import { pwaPlugin } from './scripts/pwa-plugin.ts';
import { project } from './src/core/config/project.ts';
import { fileURLToPath } from 'node:url';
export default defineConfig(({ mode }) => {
    const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
    const native = env.VITE_NATIVE === 'true';
    const pwa = !native && (env.VITE_PWA === 'true' || (env.VITE_PWA !== 'false' && env.VITE_LAYOUT_PRESET === 'mobile-first'));
    const base = native ? '/' : env.VITE_BASE_PATH || '/';
    if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(base))
        throw new Error('VITE_BASE_PATH must be an absolute path ending in /');
    const id = env.VITE_PROJECT_ID || project.id;
    if (!/^[a-z][a-z0-9-]*$/.test(id))
        throw new Error('Invalid project ID');
    const apiTarget = env.VITE_API_PROXY_TARGET || 'https://youtube-insider.pages.dev';
    const localApi = apiTarget.startsWith('http://127.0.0.1') || apiTarget.startsWith('http://localhost');
    const apiOrigin = env.VITE_API_ORIGIN || (localApi ? 'http://127.0.0.1:5173' : apiTarget);
    return {
        base,
        server: { proxy: { '/api': { target: apiTarget, changeOrigin: true, headers: { Origin: apiOrigin, Referer: apiOrigin + '/' } } } },
        define: { __PWA_ENABLED__: JSON.stringify(pwa), __NATIVE__: JSON.stringify(native) },
        plugins: [react(), tailwindcss(), pwaPlugin(pwa, id)],
        resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) }, dedupe: ['react', 'react-dom'] },
        optimizeDeps: {
            entries: ['index.html', 'src/**/*.{ts,tsx}'],
            include: ['react', 'react-dom/client', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-day-picker/locale'],
        },
    };
});
