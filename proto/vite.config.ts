// Builds the prototype as one HTML file (script and styles inside), for the « Prototype Slip » artifact.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const oneFile: Plugin = {
  name: 'one-file',
  enforce: 'post',
  generateBundle(_o, bundle) {
    const page = Object.values(bundle).find((f) => f.fileName.endsWith('.html'));
    if (page?.type !== 'asset') return;
    let html = String(page.source);
    for (const f of Object.values(bundle)) {
      if (f.type === 'chunk') {
        html = html.replace(/<script type="module"[^>]*><\/script>\s*/, '')
          .replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script>\n</body>`);
        delete bundle[f.fileName];
      } else if (f.fileName.endsWith('.css')) {
        html = html.replace(/<link rel="stylesheet"[^>]*href="[^"]*\.css"[^>]*>\s*/, '').replace('</head>', () => `<style>${String(f.source)}</style>\n</head>`);
        delete bundle[f.fileName];
      }
    }
    page.source = html;
  },
};

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: false,
  plugins: [react(), oneFile],
  define: {
    'import.meta.env.VITE_SUPABASE_URL': '""', // no server: everything stays in the browser
    'import.meta.env.VITE_SHOW_SIMULATION': '"true"',
    'import.meta.env.VITE_APP_ENV': '"test"', // its own storage prefix
  },
  build: { outDir: 'dist', emptyOutDir: true, modulePreload: false },
});
