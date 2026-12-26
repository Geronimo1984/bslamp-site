import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { SERVICES } from './src/services.js';
import { PRODUCTS } from './src/products.js';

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
        ...Object.fromEntries([...SERVICES, ...PRODUCTS].map((s) => [s.slug, resolve(__dirname, `${s.slug}/index.html`)])),
      },
    },
  },
  // разработка: редактор ракурсов лежит в общей папке tools/ (симлинк scripts/editor.js)
  // правки инструментов разработки (scripts/, tools/) не перезагружают открытую страницу — иначе теряется
  // несохранённая расстановка в редакторе (05.12 так пропали её кадры стендов)
  server: { fs: { allow: ['..'] }, watch: { ignored: ['**/scripts/**', '**/tools/**'] } },
  plugins: [
    {
      // только в разработке: сохранить снимок 3D-кадра (POST /__shot?name=tsd-1c, тело — JPEG) в public/img
      name: 'save-shot',
      apply: 'serve',
      configureServer(server) {
        // расстановка стендов из панели «Стенды» (scripts/world-panel.js) — в файл, чтобы её можно было перенести в код;
        // папка scripts/ не отслеживается, запись не перезагружает страницу
        server.middlewares.use('/__world-layout', (req, res) => {
          const chunks = [];
          req.on('data', (c) => chunks.push(c));
          req.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf8');
            try { JSON.parse(body); } catch { res.statusCode = 400; res.end('bad json'); return; }
            // ?m=1 — расстановка для телефона
            const mobileLayout = new URL(req.url, 'http://x').searchParams.has('m');
            writeFileSync(resolve(__dirname, mobileLayout ? 'scripts/world-layout-mobile.json' : 'scripts/world-layout.json'), body);
            res.end('ok');
          });
        });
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
