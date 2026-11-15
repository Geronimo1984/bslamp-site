import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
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
  plugins: [
    {
      // только в разработке: сохранить снимок 3D-кадра (POST /__shot?name=tsd-1c, тело — JPEG) в public/img
      name: 'save-shot',
      apply: 'serve',
      configureServer(server) {
        server.middlewares.use('/__shot', (req, res) => {
          const name = new URL(req.url, 'http://x').searchParams.get('name')?.replace(/[^a-z0-9-]/g, '');
          const chunks = [];
          req.on('data', (c) => chunks.push(c));
          req.on('end', () => {
            mkdirSync(resolve(__dirname, 'public/img'), { recursive: true }); // от папки проекта, а не от папки запуска сервера
            writeFileSync(resolve(__dirname, `public/img/${name}.jpg`), Buffer.concat(chunks));
            res.end('ok');
          });
        });
      },
    },
  ],
});
