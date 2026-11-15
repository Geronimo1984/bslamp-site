// Страницы услуг. Первый экран — кадр склада картинкой, поверх него подгружается живая 3D-сцена.
// Переходы между страницами услуг — без перезагрузки: склад остаётся живым, камера перелетает
// к локации новой услуги, меняется только текст (адрес, заголовок, описание и «назад» — как у обычных страниц).
// 3D грузим, только если оно не испортит впечатление: есть WebGL, не «уменьшить движение», не режим экономии трафика.
import './styles.css';
import { initPlates } from './plates.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
const SECTION_OF = ['hero', 'services', 'cases', 'process', 'about', 'order']; // локация → раздел «живого склада»
const isServicePath = (href) => /^\/[a-z0-9-]+\/$/.test(href || '');

let scene = null;
let live = null;
let station = Number(document.body.dataset.station || 0);

function canRun3D() {
  if (reduced || navigator.connection?.saveData) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

// склад отвечает своей локации: ТСД сканирует, таблички горят, табло отгрузки заполнено
function wakeLocation() {
  if (!live) return;
  live.setSection(SECTION_OF[station]);
  if (station === 1) live.focusSlot(6);
  if (station === 3) live.setShip(6);
}

async function start3D() {
  const canvas = document.getElementById('scene');
  const { createScene } = await import('./scene.js');
  scene = createScene(canvas, { mobile });
  scene.setTheme(theme);
  // камера сразу в кадре услуги — ровно как на картинке-заглушке, без двоения при смене
  scene.jumpTo(station / (scene.stations - 1));
  const { initLive } = await import('./live.js');
  live = initLive(scene, { lang: 'ru', reduced });
  wakeLocation();
  await scene.ready;
  document.body.classList.add('svc-3d');
  setTimeout(() => document.querySelector('.svc-shot')?.remove(), 1000);
}

if (canRun3D()) {
  const go = () => start3D().catch((e) => console.warn('3D отключено:', e));
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 800 });
  else setTimeout(go, 300);
}

// ---------- объёмные плашки (страницы с классом fx3d) ----------
const plates = initPlates({
  reduced,
  mobile,
  onScrollProgress: (p) => {
    if (!scene || !document.body.classList.contains('fx3d')) return;
    scene.setDolly(p * 1.6); // по мере чтения камера медленно идёт вглубь
    scene.setLookOffset(0, -p * 0.4, 0);
  },
});

// ---------- переходы между страницами услуг без перезагрузки ----------
const cache = new Map(); // адрес → HTML страницы (скачиваем заранее при наведении)
function fetchPage(href) {
  if (!cache.has(href)) cache.set(href, fetch(href).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))));
  return cache.get(href);
}

let navigating = false;
async function goTo(href, push) {
  if (navigating) return;
  navigating = true;
  try {
    const doc = new DOMParser().parseFromString(await fetchPage(href), 'text/html');
    const nextMain = doc.querySelector('main');
    if (!nextMain || !doc.body.classList.contains('svc-page')) throw new Error('не страница услуги');
    const main = document.querySelector('main');
    // текст уходит, камера летит к новой локации, текст новой услуги проявляется на месте
    main.classList.add('svc-leave');
    station = Number(doc.body.dataset.station || 0);
    if (scene) {
      scene.setDolly(0);
      scene.setLookOffset(0, 0, 0);
      scene.flyTo(station / (scene.stations - 1));
      wakeLocation();
    }
    await new Promise((r) => setTimeout(r, 220));
    main.replaceWith(nextMain);
    nextMain.classList.add('svc-enter');
    document.title = doc.title;
    for (const sel of ['meta[name="description"]', 'link[rel="canonical"]', 'meta[property="og:url"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:image"]']) {
      const cur = document.head.querySelector(sel);
      const nxt = doc.head.querySelector(sel);
      if (cur && nxt) cur.replaceWith(nxt.cloneNode(true));
    }
    document.head.querySelectorAll('script[type="application/ld+json"]').forEach((e) => e.remove());
    doc.head.querySelectorAll('script[type="application/ld+json"]').forEach((e) => document.head.append(e.cloneNode(true)));
    document.body.classList.toggle('fx3d', doc.body.classList.contains('fx3d'));
    document.body.dataset.station = station;
    if (!scene) {
      // 3D ещё не загрузилось — меняем кадр-картинку
      const shot = document.querySelector('.svc-shot');
      const img = doc.querySelector('.svc-shot + script')?.textContent.match(/'(\/img\/[^']+)'/)?.[1];
      if (shot && img) shot.src = `${img}${theme === 'dark' ? '-dark' : ''}.webp`;
    }
    if (push) history.pushState({ svc: true }, '', href);
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    document.documentElement.style.scrollBehavior = '';
    plates.refresh();
    requestAnimationFrame(() => requestAnimationFrame(() => nextMain.classList.remove('svc-enter'))); // два кадра — чтобы браузер успел применить стартовое положение
  } catch (e) {
    location.href = href; // что-то пошло не так — обычный переход
  } finally {
    navigating = false;
  }
}

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a');
  const href = a?.getAttribute('href');
  if (!isServicePath(href) || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
  e.preventDefault();
  if (href === location.pathname) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  goTo(href, true);
});
addEventListener('popstate', () => {
  if (isServicePath(location.pathname)) goTo(location.pathname, false);
});
history.replaceState({ svc: true }, '', location.href);

// заранее скачиваем страницу при наведении/касании — переход начинается мгновенно
const warm = (a) => { const href = a?.getAttribute?.('href'); if (isServicePath(href)) fetchPage(href).catch(() => {}); };
addEventListener('pointerover', (e) => warm(e.target.closest?.('a')), { passive: true });
addEventListener('touchstart', (e) => warm(e.target.closest?.('a')), { passive: true });
