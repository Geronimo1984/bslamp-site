// Разметка страницы услуги — чистая функция (используется генератором pages.mjs, работает и в Node).
// Первый экран: кадр склада картинкой (сразу) + живая 3D-сцена поверх (подгружается, см. service-main.js).
// Ниже — текст для поиска на читаемых карточках в стиле сайта, частые вопросы, кейс, призыв к заявке.
import { esc, legalLine } from './markup.js';
import { bslHtml } from './bsl.js';
import { TEXT, CONTACTS, RATE_FROM, BRAND, LEGAL } from './content.js';
import { SERVICES } from './services.js';
import { PRODUCTS } from './products.js';

const SITE = 'https://bslamp.ru';

function jsonLd(s, caseItem) {
  const url = `${SITE}/${s.slug}/`;
  return [
    s.product ? {
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: s.crumb,
      description: s.description,
      url,
      image: `${SITE}${s.og}`,
      applicationCategory: 'BusinessApplication',
      operatingSystem: '1С:Предприятие 8.3, Windows',
      publisher: { '@type': 'ProfessionalService', name: BRAND, url: `${SITE}/` },
    } : {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: s.crumb,
      description: s.description,
      url,
      image: `${SITE}${s.shot}`,
      areaServed: { '@type': 'Country', name: 'Россия' },
      provider: { '@type': 'ProfessionalService', name: BRAND, url: `${SITE}/`, telephone: '+7-995-079-37-64' },
      offers: { '@type': 'Offer', priceCurrency: 'RUB', price: String(RATE_FROM), description: `от ${RATE_FROM} ₽/час` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: s.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Главная', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Услуги и готовые решения', item: `${SITE}/#services` },
        { '@type': 'ListItem', position: 3, name: s.crumb, item: url },
      ],
    },
  ].map((o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`).join('\n  ') + (caseItem ? '' : '');
}

const BULB = `<svg class="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5a8 8 0 0 0-4.8 14.4c.8.6 1.3 1.5 1.3 2.5V23h7v-1.1c0-1 .5-1.9 1.3-2.5A8 8 0 0 0 16 5z" fill="#ffd400"/><g fill="#1f1d19"><rect x="12.5" y="10" width="1.2" height="8"/><rect x="14.6" y="10" width=".7" height="8"/><rect x="16.2" y="10" width="1.8" height="8"/><rect x="18.6" y="10" width=".7" height="8"/></g><rect x="12.5" y="24.5" width="7" height="2.5" rx="1" fill="#e5332a"/></svg>`;

export function servicePageHtml(s) {
  const t = TEXT.ru;
  const caseItem = t.cases.items.find((c) => c.title === s.caseRef);
  const L = t.cases.labels;
  // перелинковка: остальные услуги — внизу страницы (людям удобно, поисковикам понятна структура сайта)
  const links = (list) => `<ul>${list.map((o) => `<li><a href="/${o.slug}/">${esc(o.crumb)}<span aria-hidden="true">→</span></a></li>`).join('')}</ul>`;
  const others = SERVICES.filter((o) => o.slug !== s.slug);
  const solutions = PRODUCTS.filter((o) => o.slug !== s.slug);
  const orderHref = s.orderKind ? `/?kind=${encodeURIComponent(s.orderKind)}` : '/#order'; // в заявке сразу выбран вид работ
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(s.title)}</title>
  <meta name="description" content="${esc(s.description)}">
  <meta name="theme-color" content="#1b1b1e">
  <link rel="canonical" href="${SITE}/${s.slug}/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${BRAND}">
  <meta property="og:locale" content="ru_RU">
  <meta property="og:url" content="${SITE}/${s.slug}/">
  <meta property="og:title" content="${esc(s.h1)}">
  <meta property="og:description" content="${esc(s.description)}">
  <meta property="og:image" content="${SITE}${s.og ?? s.shot}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" href="/favicon.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <script>
    // кадр склада под тему: днём — дневной, в тёмной теме — вечерний (золотой час); качаем сразу, первым
    (function () {
      var dark = document.documentElement.dataset.theme === 'dark';
      var l = document.createElement('link');
      l.rel = 'preload'; l.as = 'image'; l.type = 'image/webp'; l.setAttribute('fetchpriority', 'high');
      l.href = '${s.shot.replace('.jpg', '')}' + (dark ? '-dark' : '') + '.webp';
      document.head.appendChild(l);
    })();
  </script>
  <!-- переходы между страницами сайта: плавная смена вместо белой вспышки; соседние страницы услуг
       браузер скачивает заранее при наведении (только HTML, без запуска 3D — текущая страница не тормозит) -->
  <script type="speculationrules">{"prefetch":[{"where":{"href_matches":"/*/"},"eagerness":"moderate"}]}</script>
  <script>try { if (localStorage.getItem('theme') !== 'light') document.documentElement.dataset.theme = 'dark'; } catch (e) { document.documentElement.dataset.theme = 'dark'; }</script>
  ${jsonLd(s, caseItem)}
  <link rel="preload" href="/fonts/unbounded-cyrillic-500-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/fonts/inter-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/fonts/fonts.css">
</head>
<body class="svc-page${s.fx === 'flat' ? '' : ' fx3d'}" data-station="${s.station}">
  <img class="svc-shot" alt="" aria-hidden="true" decoding="sync" fetchpriority="high">
  <script>document.querySelector('.svc-shot').src = '${s.shot.replace('.jpg', '')}' + (document.documentElement.dataset.theme === 'dark' ? '-dark' : '') + '.webp';</script>
  <canvas id="scene" aria-hidden="true"></canvas>
  <div class="svc-shade" aria-hidden="true"></div>

  <header class="top">
    <a class="brand" href="/" aria-label="${BRAND} — на главную">${BULB}<span class="brand-name">BSL<b>amp</b></span><span class="brand-tag">разработка 1С</span></a>
    <nav class="nav">
      <a href="/#services">${t.nav.services}</a><a href="/#cases">${t.nav.cases}</a><a href="/#process">${t.nav.process}</a><a href="/#about">${t.nav.about}</a>
    </nav>
    <div class="top-actions"><a class="btn btn-y btn-sm" href="${orderHref}">${t.nav.order}</a></div>
  </header>

  <main>
    <section class="svc-hero">
      <nav class="crumbs" aria-label="Навигация"><a href="/">Главная</a><span>›</span><a href="/#services">Услуги и готовые решения</a><span>›</span><span aria-current="page">${esc(s.crumb)}</span></nav>
      <p class="kicker">${esc(s.kicker)}</p>
      <h1>${esc(s.h1)}</h1>
      <p class="lead">${esc(s.lead)}</p>
      <div class="cta">
        <a class="btn btn-y" href="${orderHref}">${t.hero.cta}</a>
        <a class="btn btn-ghost" href="${s.shots ? '#svc-shots' : caseItem ? '#svc-case' : '/#cases'}">${s.shots ? 'Как выглядит' : t.hero.cta2}</a>
      </div>
      <p class="svc-rate"><b>${esc(s.rate ?? t.services.rate)}</b> · ${esc(s.rateNote ?? 'удалённо по всей России')}</p>
    </section>

    <div class="svc-body">
      ${s.sections.map((sec) => `
      <section class="svc-card">
        <h2>${esc(sec.title)}</h2>
        ${sec.list ? `<ul class="svc-points">${sec.list.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ul>` : ''}
        ${sec.steps ? `<ol class="svc-steps">${sec.steps.map(([h, p]) => `<li><h3>${esc(h)}</h3><p>${esc(p)}</p></li>`).join('')}</ol>` : ''}
      </section>`).join('')}

      ${s.shots ? `
      <section class="svc-card svc-shots" id="svc-shots">
        <h2>Как выглядит</h2>
        ${s.shots.map((p) => `<figure><a href="${p.src}.webp" target="_blank" rel="noopener" title="Открыть крупно"><img src="${p.src}.webp" width="${p.w}" height="${p.h}" alt="${esc(p.alt)}" loading="lazy" decoding="async"></a><figcaption>${esc(p.text)}</figcaption></figure>`).join('')}
        <p class="svc-shots-note">Данные на снимках тестовые. Нажмите на снимок, чтобы открыть крупно.</p>
      </section>` : ''}

      ${caseItem ? `
      <section class="svc-card svc-case" id="svc-case">
        <h2>Кейс: ${esc(caseItem.title)}</h2>
        <div class="w1c">
          <header class="w1c-bar"><span class="w1c-logo" aria-hidden="true"></span><b>${esc(caseItem.title)}</b>${caseItem.sticker ? `<em class="ch-sticker">${esc(caseItem.sticker)}</em>` : ''}</header>
          <div class="svc-case-body">
            <p class="ch-meta">${esc(caseItem.who)} · ${esc(caseItem.config)}</p>
            <dl class="ch-rows">
              <dt>${esc(L.task)}</dt><dd>${esc(caseItem.task)}</dd>
              <dt>${esc(L.solution)}</dt><dd>${esc(caseItem.solution)}</dd>
              <dt>${esc(L.result)}</dt><dd class="ch-result">${esc(caseItem.result)}</dd>
            </dl>
            ${s.code ? `<pre class="w1c-code bsl">${bslHtml(s.code, false)}</pre>` : ''}
          </div>
        </div>
      </section>` : ''}

      <section class="svc-card">
        <h2>Сколько стоит</h2>
        <p class="svc-price">${esc(s.price)}</p>
      </section>

      <section class="svc-card svc-faq">
        <h2>Частые вопросы</h2>
        ${s.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
      </section>

      <section class="svc-final">
        <h2>${esc(s.finalTitle ?? t.order.title)}</h2>
        ${s.finalText ? `<p>${esc(s.finalText)}</p>` : ''}
        <div class="cta">
          <a class="btn btn-y" href="${orderHref}">${t.hero.cta}</a>
          <a class="btn btn-ghost" href="https://t.me/${CONTACTS.telegram}" target="_blank" rel="noopener">Telegram @${CONTACTS.telegram}</a>
        </div>
      </section>
      <nav class="svc-card svc-others" aria-label="${s.product ? 'Услуги' : 'Другие услуги'}">
        <h2>${s.product ? 'Услуги' : 'Другие услуги'}</h2>
        ${links(others)}
        ${solutions.length ? `<h2 class="svc-others-next">Готовые решения</h2>${links(solutions)}` : ''}
      </nav>
    </div>
  </main>

  <footer class="foot svc-foot">
    <span>© ${new Date().getFullYear()} ${BRAND} · ${esc(t.footer.performer)} — ${esc(legalLine('ru'))} · <a href="${LEGAL.privacy}">${esc(t.footer.privacy)}</a> · <a href="/">На главную</a></span>
    <a href="${CONTACTS.phoneHref}">${esc(CONTACTS.phone)}</a>
  </footer>
  <script type="module" src="/src/service-main.js"></script>
</body>
</html>
`;
}
