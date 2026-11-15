// Страница услуги: первый экран — кадр склада картинкой, поверх него подгружается живая 3D-сцена,
// и камера влетает в локацию услуги (ТСД, рампа, серверная…). Текст ниже читается без 3D.
// 3D грузим, только если оно не испортит впечатление: есть WebGL, не «уменьшить движение», не режим экономии трафика.
import './styles.css';

const station = Number(document.body.dataset.station || 0);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

function canRun3D() {
  if (reduced || navigator.connection?.saveData) return false;
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

async function start3D() {
  const canvas = document.getElementById('scene');
  const { createScene } = await import('./scene.js');
  const scene = createScene(canvas, { mobile });
  scene.setTheme(theme);
  // камера сразу в кадре услуги — ровно как на картинке-заглушке: при смене картинки на живую сцену
  // ничего не «двоится» (перелёт от входа давал два разных силуэта склада одновременно)
  scene.jumpTo(station / (scene.stations - 1));
  const { initLive } = await import('./live.js');
  const live = initLive(scene, { lang: 'ru', reduced });
  const ids = ['hero', 'services', 'cases', 'process', 'about', 'order'];
  const sec = ids[station];
  live.setSection(sec);
  if (station === 1) live.focusSlot(6); // стеллаж: все таблички горят
  if (station === 3) live.setShip(6);
  await scene.ready;
  document.body.classList.add('svc-3d'); // живая сцена проявляется поверх такого же кадра-картинки
  setTimeout(() => document.querySelector('.svc-shot')?.remove(), 1000); // картинка больше не нужна
}

if (canRun3D()) {
  // после того как страница с текстом отрисовалась — чтобы чтение начиналось мгновенно
  const go = () => start3D().catch((e) => console.warn('3D отключено:', e));
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 800 });
  else setTimeout(go, 300);
}

// Safari и другие без speculation rules: при наведении/касании ссылки на другую страницу услуги
// заранее скачиваем её HTML и кадр — переход открывается почти мгновенно
const warmed = new Set();
function warm(a) {
  const href = a?.getAttribute?.('href');
  if (!href || !/^\/[a-z0-9-]+\/$/.test(href) || warmed.has(href)) return;
  warmed.add(href);
  for (const [url, as] of [[href, 'document'], [`/img${href.slice(0, -1)}${theme === 'dark' ? '-dark' : ''}.webp`, 'image']]) {
    const l = document.createElement('link');
    l.rel = 'prefetch';
    l.href = url;
    l.as = as;
    document.head.append(l);
  }
}
addEventListener('pointerover', (e) => warm(e.target.closest?.('a')), { passive: true });
addEventListener('touchstart', (e) => warm(e.target.closest?.('a')), { passive: true });
