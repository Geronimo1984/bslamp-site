// Генератор страниц услуг: для каждой услуги из src/services.js пишет <slug>/index.html (вход для Vite)
// и обновляет public/sitemap.xml. Запуск: `npm run pages` (входит в build).
import { mkdirSync, writeFileSync } from 'node:fs';
import { SERVICES } from './src/services.js';
import { servicePageHtml } from './src/servicePage.js';

const today = new Date().toISOString().slice(0, 10);
for (const s of SERVICES) {
  mkdirSync(s.slug, { recursive: true });
  writeFileSync(`${s.slug}/index.html`, servicePageHtml(s));
  console.log(`pages: ${s.slug}/index.html`);
}
const urls = [{ loc: 'https://bslamp.ru/', pr: '1.0' }, ...SERVICES.map((s) => ({ loc: `https://bslamp.ru/${s.slug}/`, pr: '0.8' }))];
writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>${u.pr}</priority></url>`).join('\n')}
</urlset>
`);
