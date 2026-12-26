// Сборка страницы: разметка из content.js, язык, анимации скролла, 3D-сцена.
import './styles.css';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TEXT } from './content.js';
import { appMarkup, esc } from './markup.js';
import { typeBsl } from './bsl.js';
import { chapterSupported, initChapters } from './chapter.js';
import { initSnap } from './snap.js';
import { initOrder, docNumber } from './order.js';

gsap.registerPlugin(ScrollTrigger);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
// Секции по порядку и кадр камеры для каждой: пауза держит тот же кадр, что и секция после неё
const SECTIONS = ['hero', 'p-forklift', 'services', 'p-tsd', 'cases', 'p-truck', 'process', 'p-server', 'about', 'order'];
const SECTION_KEY = [0, 1, 1, 2, 2, 3, 3, 4, 4, 5];
const KEY_COUNT = 6;
// смещение взгляда камеры в главах на узком экране (метры): x — вбок, y — вниз (объекты поднимаются в кадре)
const CH_LOOK = { services: [1.4, -0.3, 0], cases: [-0.2, 0.15, 0], process: [-0.65, 0.55, 0] }; // выставлено ею в панели 15.11
// сдвиг самой камеры в главах на узком экране (метры): x — вбок, y — выше, z — вперёд/назад
const CH_CAM = { services: [-1.1, 0, 0], cases: [0.25, 0, 0], process: [1.05, -1.25, 0.2] }; // выставлено ею в панели 15.11
const narrow = matchMedia('(max-width: 1020px)').matches;

let lang = pickLang();
let theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'; // по умолчанию тёмная (index.html)
let scene = null;
let world = null; // режим «мир»: стенды в 3D (компьютер); на телефоне — главы
// «мир» — главный вид на компьютере (решение 05.12); ?flat=1 — прежние главы (для сравнения)
// 05.12: «мир» и на телефоне — те же стенды (узкие), кадры от её ракурсов
const WORLD_WANTED = !reduced && !new URLSearchParams(location.search).has('flat');
let live = null; // «живой склад»: события в 3D по разделу, который читают
let chapters = null; // главы с закреплённым экраном (компьютер с 3D): услуги, кейсы, этапы

function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'ru') return q;
  try { return localStorage.getItem('lang') || 'ru'; } catch { return 'ru'; }
}

function render() {
  const t = TEXT[lang];
  document.documentElement.lang = lang;
  document.title = t.meta.title;
  document.querySelector('meta[name="description"]').setAttribute('content', t.meta.description);
  const today = new Date().toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB');
  const number = docNumber();

  const app = document.getElementById('app');
  app.innerHTML = appMarkup(t, lang, { number, today });

  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => {
    lang = lang === 'ru' ? 'en' : 'ru';
    try { localStorage.setItem('lang', lang); } catch { /* приватный режим */ }
    ScrollTrigger.getAll().forEach((st) => st.kill());
    const y = scrollY;
    document.documentElement.classList.remove('menu-open');
    render();
    live?.setLang(lang); // надписи на табло склада — тоже на новом языке
    scrollTo(0, y);
  }));

  document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => applyTheme(theme === 'dark' ? 'light' : 'dark', true)));

  // ссылка «3D-модели» в подвале раскрывает список авторов (лицензия CC BY)
  const creditsLink = document.querySelector('.credits-link');
  creditsLink.addEventListener('click', (e) => {
    e.preventDefault();
    const list = document.getElementById('credits');
    list.hidden = !list.hidden;
    creditsLink.setAttribute('aria-expanded', String(!list.hidden));
  });

  const menuBtn = document.querySelector('.menu-btn');
  const menu = document.getElementById('nav-mobile');
  // мобильное меню на весь экран; пока открыто — страница под ним не прокручивается
  const setMenu = (open) => {
    menu.classList.toggle('open', open);
    document.documentElement.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  };
  window.__setMenu = setMenu;
  menuBtn.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  if (!render.bound) {
    render.bound = true;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__setMenu(false); });
  }

  chapters = chapterSupported({ scene, reduced }) ? initChapters(t, () => live) : null;
  // в режиме глав экраны-паузы («Всё на своих местах» и т. п.) — пустые кадры между главами: убираем их из прокрутки
  document.body.classList.toggle('chapters-on', !!chapters);
  // пошаговая прокрутка: колесо — сразу перелёт к следующей точке (только вместе с главами, один раз)
  // ошибка в пошаговой прокрутке не должна обрывать запуск сайта (кнопки, заявка, кейсы подключаются ниже)
  if (chapters && !render.snap && !WORLD_WANTED) {
    try { render.snap = initSnap({ chapterIds: Object.keys(chapters) }); } catch (err) { console.warn('Пошаговая прокрутка выключена:', err); }
  }
  if (!render.links) {
    render.links = true;
    initLinks();
  }
  // панель настройки кадров и окон глав (только в разработке: адрес с ?tune=1)
  if (import.meta.env.DEV && chapters && new URLSearchParams(location.search).has('tune') && !render.tune) {
    render.tune = true;
    import('./tune.js').then(({ initTune }) => initTune({ CH_LOOK, CH_CAM, chapters, update: onScroll }));
  }
  initCases(t);
  initMagnet();
  typeBsl(document.getElementById('bsl'), lang, reduced);
  initOrder(document.querySelector('.order'), t.order, lang);
  animate();
  if (world) {
    world.refresh({ t, lang, chapters });
    // подписи мини-карты и подсказки — на новом языке
    const names = [lang === 'ru' ? 'Вход' : 'Entrance', t.nav.services, t.nav.cases, t.nav.process, t.nav.about, t.nav.order];
    document.querySelectorAll('.wm-dot').forEach((d, i) => { d.setAttribute('aria-label', names[i]); d.querySelector('.wm-label').textContent = names[i]; });
    const hint = document.getElementById('world-hint');
    if (hint) hint.lastChild.textContent = hintText();
    syncSheet();
  }
}

// ---------- режим «мир»: интерфейс поверх сцены (мини-карта, подсказка, заставка, карточка на телефоне) ----------
const WORLD_IDS = ['hero', 'services', 'cases', 'process', 'about', 'order'];
let sheetId = null;

const hintText = () => (mobile ? (lang === 'ru' ? 'Свайп вверх — дальше' : 'Swipe up to continue') : (lang === 'ru' ? 'Листайте — едем по складу' : 'Scroll to move through the warehouse'));

function worldChrome() {
  const t = TEXT[lang];
  const names = [lang === 'ru' ? 'Вход' : 'Entrance', t.nav.services, t.nav.cases, t.nav.process, t.nav.about, t.nav.order];
  document.body.insertAdjacentHTML('beforeend', `
    <div id="world-css" aria-hidden="false"></div>
    <nav id="world-map" aria-label="${lang === 'ru' ? 'Карта склада' : 'Warehouse map'}">
      ${names.map((n, i) => `<button type="button" class="wm-dot" aria-label="${esc(n)}"><span class="wm-label">${n}</span></button>`).join('')}
    </nav>
    <div id="world-hint" aria-hidden="true"><span class="wh-mouse"></span>${hintText()}</div>
    <aside id="world-sheet" class="world-sheet" aria-live="polite"></aside>`);
  // заставка «мира» (#world-splash) не нужна: на главной уже есть заставка с лампочкой (#boot)
}

// на телефоне форма заявки выезжает снизу карточкой (секция «Заявка» целиком, с контактами); остальное — на стендах
function syncSheet(id = sheetId) {
  if (!mobile || !world) return;
  const sheet = document.getElementById('world-sheet');
  const back = sheet.querySelector('section');
  if (back) document.querySelector('main').append(back);
  sheetId = id;
  // 05.12: форма заявки теперь на стенде и на телефоне — карточка снизу не открывается
  const sec = false && document.getElementById(id);
  document.body.classList.toggle('sheet-open', !!sec);
  if (!sec) { sheet.classList.remove('open'); return; }
  // в карточке нет прокрутки страницы — анимации «по скроллу» показываем сразу
  sec.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
  gsap.killTweensOf(sec.querySelectorAll('.ch'));
  gsap.set(sec.querySelectorAll('.ch'), { opacity: 1, yPercent: 0 });
  sheet.append(sec);
  sheet.scrollTop = 0;
  sheet.classList.add('open');
  if (id === 'process') startConsole();
}

// «Оставить заявку» на страницах услуг и продуктов ведёт на /?kind=…, внешние ссылки — на /#order:
// открываем сразу форму (обычный старт — с первого экрана)
function openOrderFromLink() {
  if (!window.__openOrder && !new URLSearchParams(location.search).has('kind')) return;
  if (world) scene.ready.then(() => world.goTo('order')); // склад догрузился — тогда и летим
  else goToSection('order');
}

async function initWorldMode() {
  if (!scene || reduced) return;
  worldChrome();
  const { initWorld } = await import('./world.js');
  world = initWorld(scene, { t: TEXT[lang], lang, chapters, typeBsl, reduced, mobile });
  // высота шапки — для обрезки слоя стендов (стенд рядом с камерой иначе рисуется поверх шапки)
  const topH = () => document.documentElement.style.setProperty('--top-h', `${document.querySelector('.top')?.offsetHeight ?? 0}px`);
  topH();
  addEventListener('resize', topH);
  document.addEventListener('world:location', (e) => syncSheet(e.detail.id));
  syncSheet('hero');
}

function animate() {
  if (scene) bindCamera();

  if (reduced) {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
    initConsole();
    return;
  }

  // буквы заголовков выезжают по одной
  document.querySelectorAll('.hero h1 .line > span, .sec-head h2, .pause-text').forEach(splitChars);
  gsap.from('.hero h1 .ch', { yPercent: 45, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.018, delay: 0.1 });
  document.querySelectorAll('.sec-head h2, .pause-text').forEach((el) => {
    gsap.from(el.querySelectorAll('.ch'), {
      yPercent: 45, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.014,
      scrollTrigger: { trigger: el, start: 'top 85%', once: true },
    });
  });
  gsap.from('.hero .kicker, .hero .lead, .hero .cta', { opacity: 0, y: 24, duration: 0.9, stagger: 0.1, delay: 0.5 });

  document.querySelectorAll('.reveal').forEach((el) => {
    ScrollTrigger.create({ trigger: el, start: 'top 88%', once: true, onEnter: () => el.classList.add('in') });
  });

  initConsole();
}

// Разбить текст на слова и буквы (для анимации «по одной»); вложенные элементы (жёлтый маркер) сохраняются
function splitChars(el) {
  if (el.dataset.split) return;
  el.dataset.split = '1';
  el.setAttribute('aria-label', el.textContent.trim());
  const walk = (node) => {
    [...node.childNodes].forEach((n) => {
      if (n.nodeType === 1) { walk(n); return; }
      if (n.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(' '); return; }
        const w = document.createElement('span');
        w.className = 'w';
        w.setAttribute('aria-hidden', 'true');
        [...part].forEach((ch) => {
          const c = document.createElement('span');
          c.className = 'ch';
          c.textContent = ch;
          w.append(c);
        });
        frag.append(w);
      });
      n.replaceWith(frag);
    });
  };
  walk(el);
}

// Магнитные кнопки: тянутся за курсором, отпускают с пружинкой
function initMagnet() {
  if (reduced || !matchMedia('(pointer: fine)').matches) return;
  document.querySelectorAll('.btn').forEach((b) => {
    b.addEventListener('pointermove', (e) => {
      const r = b.getBoundingClientRect();
      gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.4, duration: 0.3, ease: 'power2.out' });
    });
    b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.4)' }));
  });
}

// Кейсы: журнал слева, открытый кейс в окне «Такси» справа; стрелки ‹ › листают
function initCases(t) {
  const items = t.cases.items;
  const L = t.cases.labels;
  const view = document.getElementById('case-view');
  const rows = [...document.querySelectorAll('.journal-row')];
  let cur = 0;
  const show = (i) => {
    cur = (i + items.length) % items.length;
    const c = items[cur];
    rows.forEach((r, k) => { r.classList.toggle('on', k === cur); r.setAttribute('aria-selected', String(k === cur)); });
    view.innerHTML = `
      <span class="sticker" aria-hidden="true">${c.sticker}</span>
      <div class="win">
        <div class="win-title">
          <span class="win-nav">
            <button type="button" data-step="-1" aria-label="${esc(L.prev)}">‹</button>
            <button type="button" data-step="1" aria-label="${esc(L.next)}">›</button>
            <i class="star" aria-hidden="true">☆</i>
          </span>
          <span class="win-title-text">${L.case} ${String(cur + 1).padStart(2, '0')}: ${c.title}</span>
          <span class="win-ctl" aria-hidden="true"><i>⋮</i><i>▢</i><i>×</i></span>
        </div>
        <div class="win-cmd case-cmd">
          <button type="button" class="cmd" data-step="-1">‹ ${L.back}</button>
          <button type="button" class="cmd cmd-main" data-step="1">${L.fwd} ›</button>
          <span class="case-count">${cur + 1} ${L.of} ${items.length}</span>
        </div>
        <div class="win-body">
          <div class="kv"><span>${L.industry}:</span><b>${c.who}</b></div>
          <div class="kv"><span>${L.config}:</span><b>${c.config}</b></div>
          <div class="case-part"><span class="lbl">${L.task}</span><p>${c.task}</p></div>
          <div class="case-part"><span class="lbl">${L.solution}</span><p>${c.solution}</p></div>
          <div class="case-part result"><span class="lbl">${L.result}</span><p>${c.result}</p></div>
        </div>
      </div>`;
    view.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => show(cur + Number(b.dataset.step))));
    if (!reduced) {
      gsap.fromTo(view.querySelector('.win'), { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out' });
      // наклейка «прилепляется» с лёгким отскоком
      gsap.fromTo(view.querySelector('.sticker'), { scale: 0.4, rotate: -24, opacity: 0 }, { scale: 1, rotate: -7, opacity: 1, duration: 0.55, delay: 0.15, ease: 'back.out(2.2)' });
    }
    // на телефоне журнал — горизонтальная лента: подкручиваем только её, не страницу
    const list = rows[cur].parentElement;
    if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: rows[cur].offsetLeft - 16, behavior: reduced ? 'auto' : 'smooth' });
  };
  rows.forEach((r) => r.addEventListener('click', () => show(Number(r.dataset.case))));
  view.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(cur - 1);
    if (e.key === 'ArrowRight') show(cur + 1);
  });
  show(0);
}

let startConsole = () => {};
// Консоль запросов: текст запроса печатается, строки результата появляются по одной
function initConsole() {
  const q = document.getElementById('console-query');
  const text = q.dataset.text;
  const rows = document.querySelectorAll('.cr-row');
  const paint = (n) => {
    q.innerHTML = esc(text.slice(0, n)).replace(/^(ВЫБРАТЬ|ИЗ|ГДЕ|SELECT|FROM|WHERE)/gm, '<span class="q-kw">$1</span>');
  };
  if (reduced) {
    paint(text.length);
    rows.forEach((r) => r.classList.add('in'));
    return;
  }
  paint(0);
  let started = false;
  startConsole = () => {
    if (started) return;
    started = true;
    let n = 0;
    const timer = setInterval(() => {
      n += 2;
      paint(n);
      if (n >= text.length) {
        clearInterval(timer);
        rows.forEach((r, i) => setTimeout(() => r.classList.add('in'), 200 + i * 160));
      }
    }, 30);
  };
  ScrollTrigger.create({ trigger: '.console', start: 'top 70%', once: true, onEnter: startConsole });
}

// Камера: доля пути между кадрами по положению секций; у каждого кадра — «задержка»
let tops = [];
function measure() {
  tops = SECTIONS.map((id) => document.getElementById(id).offsetTop);
}
function onScroll() {
  if (world) return; // в режиме «мир» камерой управляют шаги, не прокрутка
  const mid = scrollY + innerHeight * 0.5;
  let i = 0;
  while (i < tops.length - 2 && mid >= tops[i + 1]) i++;
  const span = tops[i + 1] - tops[i] || 1;
  const frac = Math.min(1, Math.max(0, (mid - tops[i]) / span));
  let f = Math.min(1, Math.max(0, (frac - 0.45) / 0.55));
  let dolly = 0;
  // главы (услуги, кейсы, этапы): шаги держат кадр, камера медленно наезжает; перелёт — в конце главы
  const ch = chapters?.[SECTIONS[i]]?.state(scrollY);
  if (ch) f = ch.flight;
  // «О нас»: камера стоит у серверной, пока блок не досмотрен до конца; перелёт к заявке — только после
  if (SECTIONS[i] === 'about') {
    const about = document.getElementById('about');
    const held = about.offsetTop + about.offsetHeight - innerHeight + 24; // нижняя точка остановки блока
    const go = Math.max(held + 1, document.getElementById('order').offsetTop - 24);
    f = Math.min(1, Math.max(0, (scrollY - held) / (go - held)));
  }
  const eased = f * f * (3 - 2 * f);
  if (ch) dolly = ch.dolly * (1 - eased) ** 2; // наезд уходит быстрее, чем камера улетает, — без отката назад в конце перелёта
  const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  live?.setSection(atEnd ? SECTIONS[SECTIONS.length - 1] : SECTIONS[mid >= tops[i + 1] ? i + 1 : i]);
  const key = SECTION_KEY[i] + (SECTION_KEY[i + 1] - SECTION_KEY[i]) * eased;
  scene.setProgress(atEnd ? 1 : key / (KEY_COUNT - 1));
  scene.setDolly(dolly);
  // телефон: в главе окно занимает низ экрана — смещаем взгляд, чтобы таблички/ТСД/табло были в верхней части кадра
  const off = ch && narrow ? (CH_LOOK[SECTIONS[i]] ?? [0, 0, 0]) : [0, 0, 0];
  scene.setLookOffset(...off.map((v) => v * (1 - eased)));
  const camOff = ch && narrow ? (CH_CAM[SECTIONS[i]] ?? [0, 0, 0]) : [0, 0, 0];
  scene.setCamOffset(...camOff.map((v) => v * (1 - eased)));
}
let cameraBound = false;
function bindCamera() {
  measure();
  onScroll();
  if (cameraBound) return;
  cameraBound = true;
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', () => { measure(); onScroll(); });
  document.fonts?.ready.then(() => { measure(); onScroll(); });
}

// Курсор-сканер ТСД: красная линия и скобки, на ссылках «пикает» штрихкодом
function initCursor() {
  if (reduced) return;
  const fine = matchMedia('(pointer: fine)');
  // мышь может появиться позже (планшет с мышью, смена режима) — тогда включаем курсор без перезагрузки
  if (!fine.matches) {
    fine.addEventListener('change', () => { if (fine.matches) initCursor(); }, { once: true });
    return;
  }
  if (initCursor.done) return;
  initCursor.done = true;
  const cur = document.getElementById('cursor');
  cur.classList.add('on');
  let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; });
  const label = cur.querySelector('.cur-label');
  addEventListener('pointerover', (e) => {
    const tip = e.target.closest('[data-cursor]');
    cur.classList.toggle('labeled', !!tip);
    if (tip) label.textContent = tip.dataset.cursor;
    cur.classList.toggle('hot', !tip && !!e.target.closest('a, button, select, input, textarea, .win'));
  });
  // при прокрутке под курсором оказывается другое — подпись «Открыть» снимаем
  addEventListener('scroll', () => cur.classList.remove('labeled'), { passive: true });
  const loop = () => {
    cx += (x - cx) * 0.25;
    cy += (y - cy) * 0.25;
    cur.style.transform = `translate(${cx}px, ${cy}px)`;
    requestAnimationFrame(loop);
  };
  loop();
}

// Тема: тёмная по умолчанию; выбор хранится в браузере посетителя
function applyTheme(name, save) {
  theme = name;
  if (name === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', name === 'dark' ? '#1b1b1e' : '#f3efe6');
  scene?.setTheme(name);
  if (save) {
    try { localStorage.setItem('theme', name); } catch { /* приватный режим */ }
  }
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

async function initScene() {
  if (reduced || !hasWebGL()) {
    document.body.classList.add('no3d');
    return;
  }
  try {
    const { createScene } = await import('./scene.js');
    scene = createScene(document.getElementById('scene'), { mobile });
    document.body.classList.add('has3d');
  } catch (e) {
    console.warn('3D отключено:', e);
    document.body.classList.add('no3d');
  }
}

// Ссылки внутри сайта (#cases, #order, «Наверх»…): перелёт к точке раздела, а не прыжок браузера.
// Каждый переход пишется в историю — кнопка «назад» возвращает к прошлому разделу (браузерное
// восстановление прокрутки выключено в index.html, поэтому «назад» ведём сами)
function goToSection(id) {
  if (render.snap?.goTo(id)) return;
  if (!id || id === 'hero') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}
function initLinks() {
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a || a.classList.contains('credits-link')) return;
    const id = a.getAttribute('href').slice(1);
    if (id && !document.getElementById(id)) return;
    e.preventDefault();
    if (location.hash !== `#${id}`) history.pushState(null, '', id === 'hero' ? location.pathname + location.search : `#${id}`);
    goToSection(id);
  });
  addEventListener('popstate', () => goToSection(location.hash.slice(1)));
}

// заставка: прогресс загрузки моделей, убирается, когда склад готов (или через 10 с, чтобы сайт не завис)
function initBoot() {
  const boot = document.getElementById('boot');
  if (!boot) return () => {};
  let done = false;
  let ready = false;
  // анимация «идеи» доигрывается до конца, даже если склад уже готов; при повторном заходе за сессию — без ожидания
  let seen = false;
  try { seen = sessionStorage.getItem('boot-seen') === '1'; sessionStorage.setItem('boot-seen', '1'); } catch (e) {}
  const MIN = (reduced || seen) ? 0 : 2200;
  const finish = () => {
    if (done) return;
    done = true;
    boot.classList.add('off'); // свет лампы заливает экран, заставка тает
    setTimeout(() => boot.remove(), 750);
  };
  const hide = () => {
    if (ready) return;
    ready = true;
    setTimeout(finish, Math.max(0, MIN - performance.now())); // отсчёт от начала загрузки страницы — анимация стартует сразу из HTML
  };
  setTimeout(finish, 10000); // медленный интернет: сайт открывается в любом случае
  return hide;
}
const hideBoot = initBoot();

initScene().then(async () => {
  // старт всегда с первого экрана (см. index.html); без 'instant' — его понимают не все браузеры
  document.documentElement.style.scrollBehavior = 'auto';
  window.scrollTo(0, 0);
  document.documentElement.style.scrollBehavior = '';
  if (!scene) hideBoot();
  else scene.ready.then(hideBoot);
  applyTheme(theme, false);
  render();
  initCursor();
  if (!scene) { openOrderFromLink(); return; }
  const { initLive } = await import('./live.js');
  live = initLive(scene, { lang, reduced });
  onScroll();
  // await initWorldMode(); // режим «мир» отклонён 14.11 (метка world-proto)
  // 05.12 «мир» вернули: на компьютере сайт — стенды на складе
  if (WORLD_WANTED) await initWorldMode();
  openOrderFromLink();
  // разработка: адрес с ?stands=1 — сразу открыть панель «Стенды» (расстановка стендов и кадров в редакторе)
  if (import.meta.env.DEV && world && new URLSearchParams(location.search).has('stands')) {
    scene.ready.then(() => fetch(`/scripts/world-panel.js?${Date.now()}`).then((r) => r.text()).then((src) => (0, eval)(src)));
  }
});
