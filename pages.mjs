// Генератор страниц услуг и продуктов: для каждой записи из src/services.js и src/products.js пишет <slug>/index.html (вход для Vite)
// и обновляет public/sitemap.xml. Запуск: `npm run pages` (входит в build).
import { mkdirSync, writeFileSync } from 'node:fs';
import { SERVICES } from './src/services.js';
import { PRODUCTS } from './src/products.js';
import { servicePageHtml } from './src/servicePage.js';

const today = new Date().toISOString().slice(0, 10);
const PAGES = [...SERVICES, ...PRODUCTS];
for (const s of PAGES) {
  mkdirSync(s.slug, { recursive: true });
  writeFileSync(`${s.slug}/index.html`, servicePageHtml(s));
  console.log(`pages: ${s.slug}/index.html`);
}
const urls = [{ loc: 'https://bslamp.ru/', pr: '1.0' }, ...PAGES.map((s) => ({ loc: `https://bslamp.ru/${s.slug}/`, pr: '0.8' }))];
writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>${u.pr}</priority></url>`).join('\n')}
</urlset>
`);
