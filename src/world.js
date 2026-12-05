// Режим «мир» (компьютер с 3D): блоки сайта — стенды внутри склада (CSS3D: настоящий HTML в пространстве сцены).
// Колесо / стрелки / шапка / мини-карта: шаг за шагом — сначала пункты на стенде, потом перелёт к следующему стенду.
// Окна «Услуги», «Кейсы», «Как работаем» — те же окна BSLamp, что в главах (переезжают на стенды вместе с шагами);
// «О нас» и «Заявка» (форма + контакты) — тоже сами блоки страницы, перенесённые на стенды.
// Плоская версия сайта остаётся в разметке: для поисковиков, телефона и как запасной вариант без 3D.
// Расстановка стендов и кадры камеры — в worldLayout.js (её значения из редактора, панель — scripts/world-panel.js).
import { CSS3DRenderer, CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js';
import { STANDS, SHOTS, MOBILE_STANDS, MOBILE_SHOTS } from './worldLayout.js';

export const WORLD_IDS = ['hero', 'services', 'cases', 'process', 'about', 'order'];
const STAND_NAMES = { hero: 'Вход', 'hero-code': 'Вход: код', services: 'Услуги', cases: 'Кейсы', process: 'Как работаем', about: 'О нас', order: 'Заявка' };

function heroHTML(t) {
  return `
    <div class="stand-board stand-hero">
      <p class="kicker">${t.hero.kicker}</p>
      <h1>${t.hero.title.map((l, i) => `<span${i === 1 ? ' class="mark"' : ''}>${l}</span>`).join('<br>')}</h1>
      <p class="lead">${t.hero.lead}</p>
      <div class="cta">
        <a class="btn btn-y" href="#order">${t.hero.cta}</a>
        <a class="btn btn-ghost" href="#cases">${t.hero.cta2}</a>
      </div>
    </div>`;
}

function codeHTML(lang) {
  return `
    <div class="stand-monitor">
      <div class="code-head"><span></span><span></span><span></span><em>${lang === 'ru' ? 'МодульОбъекта.bsl' : 'ObjectModule.bsl'}</em></div>
      <pre class="bsl" id="world-bsl"></pre>
    </div>`;
}

// Телефон: стенды на тех же местах, но HTML на них — по-телефонному узкий (MOBILE_PX), а ширина стенда в метрах
// уменьшается во столько же раз — размер текста в пространстве тот же, стенд просто уже и выше.
const MOBILE_PX = 360;
// «О нас» длинный: шире — ниже, текст на экране крупнее
const MOBILE_PX_BY_ID = { about: 440, order: 440 };

export function initWorld(scene3d, { t, lang, chapters, typeBsl, reduced, mobile = false }) {
  const { THREE, camera } = scene3d;
  document.body.classList.add('world');
  document.body.classList.toggle('world-m', mobile);

  // ---------- слой CSS3D поверх WebGL ----------
  const layer = document.getElementById('world-css');
  const css = new CSS3DRenderer({ element: layer });
  const cssScene = new THREE.Scene();
  scene3d.onResize((w, h) => css.setSize(w, h));

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.5, metalness: 0.5 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xffd400 });
  let stands = [];
  // разработка: расстановка из панели «Стенды» (ещё не перенесена в worldLayout.js) — из памяти браузера.
  // У телефона своя расстановка и свои кадры (ключ 'world-layout-m')
  const LAYOUT_KEY = mobile ? 'world-layout-m' : 'world-layout';
  // разработка, телефон: старые значения «Заявки» (стенд был только с заголовком) — сбросить один раз, форма теперь на стенде
  if (import.meta.env.DEV && mobile) {
    try {
      const d = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}');
      if (!d.orderForm) {
        delete d.stands?.order;
        delete d.shots?.order;
        d.orderForm = 1;
        localStorage.setItem(LAYOUT_KEY, JSON.stringify(d));
      }
    } catch {}
  }
  const devLayout = () => {
    if (!import.meta.env.DEV) return {};
    try { return JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}'); } catch { return {}; }
  };

  // Стенд: рама в WebGL (её двигают в редакторе — она главная) + HTML в CSS3D, который каждый кадр встаёт по раме
  function buildStand(id, content) {
    const saved = devLayout().stands?.[id];
    let cfg = STANDS[id];
    if (mobile) {
      // телефон: узкий HTML, а место/поворот/размер — её телефонные (MOBILE_STANDS), пока их нет — как на компьютере
      const px = MOBILE_PX_BY_ID[id] ?? MOBILE_PX;
      cfg = { ...cfg, px, width: (cfg.width * px) / cfg.px, ...MOBILE_STANDS[id] };
    }
    if (saved) cfg = { ...cfg, ...saved };
    const el = document.createElement('div');
    el.className = `stand stand-${id}`;
    el.style.width = `${cfg.px}px`;
    if (typeof content === 'string') el.innerHTML = content;
    else el.append(content);
    const k = cfg.width / cfg.px; // метров на пиксель
    const obj = new CSS3DObject(el);
    cssScene.add(obj);
    // рама — один предмет (корпус), подсветка и тросы — его дети: в редакторе выбирается и таскается целиком
    const group = new THREE.Mesh(new THREE.BufferGeometry(), frameMat.clone()); // свой материал: рама гаснет вместе со стендом
    group.material.transparent = true;
    group.name = `Стенд «${STAND_NAMES[id]}»`;
    group.userData.standId = id;
    group.position.set(...cfg.pos);
    group.rotation.y = cfg.rotY;
    group.scale.setScalar(cfg.scale);
    scene3d.scene.add(group);
    // тросы — отдельно от рамы (иначе рама с тросами до потолка «слишком большая» и редактор её не выбирает)
    const cables = new THREE.Group();
    scene3d.scene.add(cables);
    const s = { id, cfg, el, obj, group, cables, k, hM: 0, hPx: 0 };
    stands.push(s);
    layer.append(el); // в слое CSS3D: высоту содержимого можно мерить
    fitFrame(s);
    return s;
  }

  // рама по высоте содержимого: тёмный корпус, жёлтая подсветка снизу, тросы к потолку (~7.9 м).
  // Пересобирается, если высота HTML изменилась (другой шаг окна, ширина экрана, язык)
  function fitFrame(s) {
    const hPx = s.el.offsetHeight || s.cfg.px * 0.56;
    // телефон: узкий стенд выше — не даём ему уйти в пол или в потолок (центр сдвигается по высоте, место — её)
    if (mobile) {
      const half = (hPx * s.k * s.group.scale.x) / 2 + 0.12;
      s.group.position.y = Math.min(Math.max(s.group.position.y, half + 0.1), Math.max(half + 0.1, 7.7 - half));
    }
    // тросы зависят и от высоты стенда над полом, и от размера — их тоже пересчитываем, когда стенд двигают в редакторе
    const key = `${Math.round(hPx / 2)}|${s.group.position.y.toFixed(2)}|${s.group.scale.x.toFixed(3)}`;
    if (key === s.key) return;
    s.key = key;
    s.hPx = hPx;
    const { cfg, group } = s;
    const hM = (s.hM = hPx * s.k);
    group.children.slice().forEach((c) => { group.remove(c); c.geometry.dispose(); });
    group.geometry.dispose();
    group.geometry = new THREE.BoxGeometry(cfg.width + 0.16, hM + 0.16, 0.08).translate(0, 0, -0.05);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(cfg.width + 0.16, 0.04, 0.09), lightMat);
    strip.position.set(0, -hM / 2 - 0.1, -0.04);
    group.add(strip);
    s.cables.children.slice().forEach((c) => { s.cables.remove(c); c.geometry.dispose(); });
    const sc = group.scale.x;
    const cableLen = Math.max(0, 7.9 - (group.position.y + (hM / 2) * sc)) / sc;
    if (cableLen > 0.2) {
      for (const dx of [-cfg.width * 0.38, cfg.width * 0.38]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.02, cableLen, 0.02), group.material);
        c.position.set(dx, hM / 2 + cableLen / 2, -0.05);
        c.raycast = () => {}; // трос не ловит нажатий в редакторе
        s.cables.add(c);
      }
    }
  }

  // HTML стенда встаёт по раме: положение, поворот, размер
  function syncStand(s) {
    s.obj.position.copy(s.group.position);
    s.obj.quaternion.copy(s.group.quaternion);
    s.obj.scale.setScalar(s.k * s.group.scale.x);
    s.cables.position.copy(s.group.position);
    s.cables.quaternion.copy(s.group.quaternion);
    s.cables.scale.copy(s.group.scale);
  }

  // блок страницы переезжает на стенд целиком (с обработчиками: форма, кнопки)
  function boardWith(cls, ...nodes) {
    const board = document.createElement('div');
    board.className = `stand-board ${cls}`;
    nodes.filter(Boolean).forEach((n) => board.append(n));
    return board;
  }

  function buildAll() {
    stands.forEach((s) => { cssScene.remove(s.obj); scene3d.scene.remove(s.group, s.cables); s.el.remove(); });
    stands = [];
    buildStand('hero', heroHTML(t));
    // на телефоне монитор с кодом в узкий кадр «Входа» не попадает — его нет
    if (!mobile) {
      const code = buildStand('hero-code', codeHTML(lang));
      typeBsl(code.el.querySelector('.bsl'), lang, reduced);
    }
    for (const id of ['services', 'cases', 'process']) {
      const ch = chapters?.[id];
      if (!ch?.win) continue;
      buildStand(id, ch.win);
      ch.refresh();
      ch.show(0); // на стенде всегда виден пункт — и издалека, и в редакторе

    }
    const about = document.querySelector('main #about .about');
    if (about) buildStand('about', boardWith('stand-about', about));
    const title = document.querySelector('main #order .final-title');
    const wrap = document.querySelector('main #order .order-wrap');
    // форма и контакты — на стенде и на телефоне (расстановку и кадр «Заявки» она ставит сама)
    if (wrap) buildStand('order', boardWith('stand-order', title?.cloneNode(true), wrap));
    stands.forEach(syncStand);
  }
  buildAll();

  // ---------- кадр камеры у стенда ----------
  // null в SHOTS — стенд целиком в кадре, строго напротив, с запасом по краям
  function autoShot(s) {
    const fov = 42;
    const aspect = innerWidth / innerHeight;
    const sc = s.group.scale.x;
    const w = (s.cfg.width + 0.4) * sc;
    const h = (s.hM + 0.5) * sc;
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const dist = Math.max(h / 2 / tanV, w / 2 / (tanV * aspect)) * 1.18; // запас: сверху шапка сайта
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(s.group.quaternion);
    const c = s.group.position;
    return { pos: c.clone().addScaledVector(n, dist).toArray(), look: c.toArray(), fov };
  }
  const standOf = (id) => stands.find((s) => s.id === id);
  // телефон: камера смотрит на стенд с того же направления, что в её кадре для компьютера,
  // но с такого расстояния, чтобы узкий стенд занял ширину экрана (под шапкой; на «Заявке» — над карточкой с формой)
  function mobileShot(id, base) {
    const s = standOf(id);
    if (!s) return base;
    const fov = 50;
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const aspect = innerWidth / innerHeight;
    const sc = s.group.scale.x;
    const w = (s.cfg.width + 0.24) * sc;
    const h = (s.hM + 0.24) * sc;
    const sheet = false; // карточки снизу больше нет: форма на стенде
    const usable = sheet ? 0.36 : 0.84; // доля высоты экрана под стенд
    const dist = Math.max(h / (2 * tanV * usable), w / (2 * tanV * aspect)) * 1.14; // запас: повёрнутый стенд ближним краем крупнее
    const c = s.group.position.clone();
    const dir = base ? new THREE.Vector3().fromArray(base.pos).sub(new THREE.Vector3().fromArray(base.look)).normalize() : new THREE.Vector3(0, 0, 1).applyQuaternion(s.group.quaternion);
    // «Заявка»: её кадр сверху, над стеллажами — на телефоне камера ближе и упиралась бы в них; смотрим с высоты стенда
    if (sheet) { dir.y = 0; dir.normalize(); }
    const pos = c.clone().addScaledVector(dir, dist);
    // сдвиг стенда по экрану: + ниже центра (сверху шапка), − выше (на «Заявке» снизу форма)
    const look = c.clone();
    look.y += dist * tanV * (sheet ? -0.48 : 0.08);
    return { pos: pos.toArray(), look: look.toArray(), fov };
  }
  // в разработке — кадры, только что сохранённые в панели «Стенды» (ещё не перенесены в worldLayout.js)
  // Телефоны разной ширины: её кадр ставился в окне шире телефона — если стенд не влезает по ширине экрана,
  // камера отъезжает назад по её же направлению и чуть смещается к стенду (наименьшая поправка, ракурс её)
  const fitCam = new THREE.PerspectiveCamera();
  function fitToScreen(id, sh) {
    const s = standOf(id);
    if (!s || !sh) return sh;
    const pos = new THREE.Vector3().fromArray(sh.pos);
    const look = new THREE.Vector3().fromArray(sh.look);
    const back = pos.clone().sub(look).normalize();
    s.group.updateMatrixWorld(true); // при первом кадре сцена ещё не обновляла матрицы
    const c = s.group.position;
    const hw = s.cfg.width / 2 + 0.08;
    const hh = s.hM / 2 + 0.08;
    const corners = [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]].map(([x, y]) => new THREE.Vector3(x, y, 0).applyMatrix4(s.group.matrixWorld));
    fitCam.fov = sh.fov ?? 50;
    fitCam.aspect = innerWidth / innerHeight;
    fitCam.updateProjectionMatrix();
    const v = new THREE.Vector3();
    for (let i = 0; i < 60; i++) {
      fitCam.position.copy(pos);
      fitCam.lookAt(look);
      fitCam.updateMatrixWorld();
      let minX = 1;
      let maxX = -1;
      for (const p of corners) { v.copy(p).project(fitCam); minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x); }
      if (minX >= -0.96 && maxX <= 0.96) break;
      // стенд уехал вбок — сдвиг к нему; не влезает по ширине — назад
      const side = new THREE.Vector3().setFromMatrixColumn(fitCam.matrixWorld, 0);
      const shift = ((minX + maxX) / 2) * pos.distanceTo(c) * 0.25;
      pos.addScaledVector(side, shift);
      look.addScaledVector(side, shift);
      if (maxX - minX > 1.92) pos.addScaledVector(back, 0.12);
    }
    return { pos: pos.toArray(), look: look.toArray(), fov: sh.fov };
  }
  // телефон: её телефонный кадр (MOBILE_SHOTS); пока его нет — считается сам от кадра для компьютера
  const devShot = (id) => import.meta.env.DEV && (window.__worldPreviewShots?.[id] || devLayout().shots?.[id]);
  const deskShot = (id) => SHOTS[id] || (standOf(id) ? autoShot(standOf(id)) : null);
  const shotFor = (id) => devShot(id) || (mobile ? (MOBILE_SHOTS[id] ? (id === 'order' ? MOBILE_SHOTS[id] : fitToScreen(id, MOBILE_SHOTS[id])) /* заявка — её кадр как есть */ : mobileShot(id, deskShot(id))) : deskShot(id));

  // каждый кадр: стенды встают по рамам и рисуются той же камерой; стенд рядом с камерой гаснет
  const tmp = new THREE.Vector3();
  let frameNo = 0;
  let editCam = null;
  let editLoc = null; // какую локацию сейчас расставляют в редакторе // открыт редактор сцены — стенды рисуются его камерой (scripts/world-panel.js)
  function renderCss(cam) {
    frameNo++;
    for (const s of stands) {
      syncStand(s);
      if (frameNo % 20 === 0) fitFrame(s);
      // HTML-стенды склад закрыть не может (CSS3D рисуется поверх WebGL) — дальние просвечивали бы сквозь стеллажи.
      // Поэтому виден только стенд текущей локации (на «Входе» — с монитором кода), остальные плавно гаснут.
      // В редакторе — стенд той локации, которую расставляют (кнопки панели «Стенды»).
      const loc = s.id === 'hero-code' ? 'hero' : s.id;
      const want = (editCam ? (!editLoc || loc === editLoc) : loc === curId) ? 1 : 0;
      s.vis = (s.vis ?? want) + (want - (s.vis ?? want)) * 0.12;
      if (Math.abs(s.vis - want) < 0.01) s.vis = want;
      s.group.visible = s.cables.visible = s.vis > 0.02;
      s.group.material.opacity = s.vis;
      s.group.material.depthWrite = s.vis > 0.98;
      s.el.style.visibility = s.vis > 0.02 ? '' : 'hidden';
      const d = tmp.copy(s.group.position).distanceTo(cam.position);
      const o = Math.min(1, Math.max(0, (d - 1.2) / 1.2)) * s.vis;
      s.el.style.opacity = o.toFixed(2);
      s.el.style.pointerEvents = o > 0.6 ? 'auto' : 'none';
    }
    css.render(cssScene, cam);
  }
  scene3d.onFrame((_, cam) => { if (!editCam) renderCss(cam); });

  // ---------- шаги: пункты на стенде, затем следующий стенд ----------
  const steps = [];
  // Телефон, «Заявка»: первый кадр — её (стенд издалека). Дальше свайп — камера подъезжает к форме
  // (форма во всю ширину экрана, видна верхняя часть), следующие свайпы — камера едет вниз по форме, как прокрутка,
  // до контактов внизу стенда
  function orderPan() {
    const s = standOf('order');
    const base = shotFor('order');
    if (!mobile || !s || !base) return null;
    const fov = base.fov ?? 50;
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const aspect = innerWidth / innerHeight;
    const sc = s.group.scale.x;
    const w = (s.cfg.width + 0.16) * sc;
    const h = (s.hM + 0.16) * sc;
    const dist = (w / 2 / (tanV * aspect)) * 1.06; // форма во всю ширину, чуть с запасом
    const half = dist * tanV; // полвысоты кадра у стенда, м
    const c = s.group.position;
    const firstY = c.y + h / 2 - half * 0.82; // верх стенда — под шапкой сайта
    const lastY = c.y - h / 2 + half * 0.85; // низ стенда — у нижнего края экрана
    const n = lastY < firstY ? Math.ceil((firstY - lastY) / (half * 1.1)) : 0;
    // смотрим с её стороны, но ровно, без наклона — текст формы не искажается
    const dir = new THREE.Vector3().fromArray(base.pos).sub(new THREE.Vector3().fromArray(base.look));
    dir.y = 0;
    dir.normalize();
    return { base, n, firstY, lastY, dist, dir, fov };
  }
  // k = 0 — её кадр; 1… — у формы, сверху вниз
  function orderShot(k) {
    const pan = orderPan();
    if (!pan || k === 0) return shotFor('order');
    const j = Math.min(k - 1, pan.n);
    const c = standOf('order').group.position;
    const y = pan.n ? pan.firstY - ((pan.firstY - pan.lastY) * j) / pan.n : (pan.firstY + pan.lastY) / 2;
    const look = new THREE.Vector3(c.x, y, c.z);
    const pos = look.clone().addScaledVector(pan.dir, pan.dist);
    return { pos: pos.toArray(), look: look.toArray(), fov: pan.fov };
  }

  function buildSteps() {
    steps.length = 0;
    for (const id of WORLD_IDS) {
      const pan = id === 'order' ? orderPan() : null;
      const n = pan ? pan.n + 2 : chapters?.[id]?.count ?? 1;
      for (let k = 0; k < n; k++) steps.push({ id, k });
    }
  }
  buildSteps();
  let index = 0;
  let lockedUntil = 0;
  let curId = null;
  const dots = () => document.querySelectorAll('.wm-dot');
  const hint = () => document.getElementById('world-hint');
  function go(i, { instant = false } = {}) {
    index = Math.max(0, Math.min(steps.length - 1, i));
    const { id, k } = steps[index];
    chapters?.[id]?.show(k);
    if (id !== curId) {
      curId = id;
      const sh = mobile && id === 'order' ? orderShot(k) : shotFor(id);
      if (sh) scene3d.flyShot(sh, instant ? 0 : 1300);
      lockedUntil = performance.now() + (instant ? 0 : 1100);
      document.dispatchEvent(new CustomEvent('world:location', { detail: { id } }));
    } else if (mobile && id === 'order') {
      scene3d.flyShot(orderShot(k), 700); // прокрутка формы: камера едет вниз по стенду
      lockedUntil = performance.now() + 650;
    } else {
      lockedUntil = performance.now() + 450; // шаг внутри стенда — быстрее
    }
    const loc = WORLD_IDS.indexOf(id);
    dots().forEach((d, n) => d.classList.toggle('on', n === loc));
    if (index > 0) hint()?.classList.add('gone');
  }
  const goTo = (id) => { const i = steps.findIndex((s) => s.id === id); if (i >= 0) go(i); };
  const step = (dir) => { if (performance.now() >= lockedUntil) go(index + dir); };

  let wheelAcc = 0;
  addEventListener('wheel', (e) => {
    if (editCam || e.target?.closest?.('#fc, #wp-panel, .nav-mobile, .scrollable, textarea')) return;
    e.preventDefault();
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) > 40) { step(Math.sign(wheelAcc)); wheelAcc = 0; }
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (editCam || e.target?.closest?.('input, textarea, select, button')) return; // на форме заявки стрелки и пробел — для формы
    if (['ArrowDown', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); step(1); }
    if (['ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); step(-1); }
  });
  // ссылки-якоря (#cases, #order…) ведут к стендам, а не прокручивают страницу
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    if (!WORLD_IDS.includes(id)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    goTo(id);
  }, true);
  // телефон: свайп вверх — дальше, вниз — назад (в карточке с формой — обычная прокрутка карточки)
  let touchY = null;
  const inSheet = (e) => e.target?.closest?.('#world-sheet, .nav-mobile, .scrollable, #fc, #wp-panel');
  addEventListener('touchstart', (e) => { touchY = inSheet(e) ? null : e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', (e) => { if (touchY != null && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('touchend', (e) => {
    if (touchY == null) return;
    const dy = touchY - e.changedTouches[0].clientY;
    touchY = null;
    if (Math.abs(dy) > 40) step(Math.sign(dy));
  });
  document.addEventListener('click', (e) => {
    const d = e.target.closest?.('.wm-dot');
    if (d) goTo(WORLD_IDS[[...dots()].indexOf(d)]);
  });
  go(0, { instant: true });

  const api = {
    refresh(next) { t = next.t; lang = next.lang; chapters = next.chapters; buildAll(); buildSteps(); curId = null; go(Math.min(index, steps.length - 1), { instant: true }); },
    go,
    goTo,
    // для панели расстановки (только разработка)
    stands: () => stands,
    shotFor,
    mobile,
    setEditCam(cam, loc = null) { editCam = cam; editLoc = loc; if (!cam) curId = null; },
    renderCss,
    current: () => steps[index]?.id,
  };
  if (import.meta.env.DEV) window.__world = api;
  return api;
}
