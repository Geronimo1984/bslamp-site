import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { SERVICES } from './src/services.js';

// base — корень домена bslamp.ru (GitHub Pages со своим доменом)
// Несколько страниц: главная + страницы услуг (<slug>/index.html пишет pages.mjs)
export default defineConfig({
  base: '/',
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        ...Object.fromEntries(SERVICES.map((s) => [s.slug, resolve(__dirname, `${s.slug}/index.html`)])),
      },
    },
  },
  // разработка: редактор ракурсов лежит в общей папке tools/ (симлинк scripts/editor.js)
  server: { fs: { allow: ['..'] } },
});
