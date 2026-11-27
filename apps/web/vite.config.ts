import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// single source of truth for colours: src/theme.css
const themeCss = fs.readFileSync(new URL('./src/theme.css', import.meta.url), 'utf8');
const themeColor = themeCss.match(/--manifest-color:\s*(#[0-9a-fA-F]{3,8})/)?.[1] ?? '#123F7E';

// The API listens on 127.0.0.1 only (phones reach it through this proxy). xfwd passes the phone's IP so login rate limiting is per device.
const api = { '/api': { target: process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:4100', changeOrigin: false, xfwd: true } };

// Never ship hidden files or folders (tool state such as .remember) that happen to sit in public/.
const stripDotfiles = {
  name: 'strip-dotfiles',
  apply: 'build' as const,
  closeBundle() {
    const walk = (dir: string) => {
      for (const e of fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : []) {
        const p = path.join(dir, e.name);
        if (e.name.startsWith('.')) fs.rmSync(p, { recursive: true, force: true });
        else if (e.isDirectory()) walk(p);
      }
    };
    walk(path.resolve(fileURLToPath(new URL('./dist', import.meta.url))));
  },
};

export default defineConfig({
  // host: true = reachable from phones on the same Wi-Fi (LAN only, no tunnel)
  server: { host: true, port: 5180, strictPort: true, proxy: api },
  preview: { port: 5180, strictPort: true, proxy: api },
  plugins: [
    react(),
    stripDotfiles,
    { name: 'theme-color-meta', transformIndexHtml: (html: string) => html.replace('%THEME_COLOR%', themeColor) },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'The Blueprint Gym',
        short_name: 'Blueprint',
        description: 'Gym management for the owners of The Blueprint Gym',
        theme_color: themeColor,
        background_color: themeColor,
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['**/*.{js,css,html,png,jpg,svg,ttf}'],
        // only the 1080w login photo is precached; the larger HD variants are cached on first use
        globIgnores: ['**/login-hero-1600.jpg', '**/login-hero-2160.jpg'],
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.startsWith('/images/'), handler: 'CacheFirst', options: { cacheName: 'images', expiration: { maxEntries: 8 } } }],
      },
    }),
  ],
});
