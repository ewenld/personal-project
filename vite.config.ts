/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// BASE_PATH is set by the GitHub Pages workflow (e.g. "/sommeil-9h/").
const base = process.env.BASE_PATH ?? '/';

// Version de test (VITE_APP_ENV=test, publiée sur …/test/ à chaque PR) : autre nom, icône « TEST »,
// installable à côté de la vraie app sur l'écran d'accueil. Voir docs/environnement-test.md.
const isTest = process.env.VITE_APP_ENV === 'test';
const appName = isTest ? 'Slip test' : 'Slip';
const icons = isTest ? 'test-icons/' : '';

export default defineConfig({
  base,
  plugins: [
    react(),
    {
      name: 'slip-test-html',
      transformIndexHtml(html) {
        if (!isTest) return html;
        return html
          .replace('<title>Slip</title>', '<title>Slip test</title>')
          .replace('content="Slip"', 'content="Slip test"')
          .replace(/(rel="apple-touch-icon" href="[^"]*)apple-touch-icon\.png/, '$1test-icons/apple-touch-icon.png');
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', `${icons}apple-touch-icon.png`],
      // Rappel du coucher : notifications push (public/push-sw.js).
      workbox: {
        importScripts: ['push-sw.js'],
        // La vraie app ne doit jamais répondre à la place de la version de test (…/test/), qui est « dans » son adresse.
        navigateFallbackDenylist: isTest ? [] : [new RegExp(`^${base}test/`)],
      },
      manifest: {
        ...(isTest ? { id: base } : {}),
        name: appName,
        short_name: appName,
        description: 'Prendre et garder l’habitude de dormir 9 h à heures régulières.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#140b26',
        theme_color: '#1b1460',
        icons: [
          { src: `${icons}icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${icons}icon-512.png`, sizes: '512x512', type: 'image/png' },
          { src: `${icons}icon-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    globals: true,
    environment: 'node',
  },
});
