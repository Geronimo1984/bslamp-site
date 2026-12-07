// 3D-склад из примитивов: стеллажи → ТСД → грузовик логиста → серверная.
// Камера летит по сплайну; положение на сплайне задаёт скролл (setProgress).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { loadModels } from './models.js';
import { TSD_LAYOUT, TSD_ORDER_POS } from './layout.js';
import { addBackdrop } from './backdrop.js';

const YELLOW = 0xffd400;
const RED = 0xe5332a;
const BG = 0xe9e3d6; // дневной склад: тёплая светлая дымка, в тон фону сайта

// Две темы склада: день (светлая тема сайта) и вечер (тёмная). Ссылки на свет и материалы — в LOOK.
const THEMES = {
  light: { keyColor: 0xfff4e0, keyPos: [8, 16, 10], fillColor: 0xe8eefc, bg: 0xe9e3d6, fog: 0.021, exposure: 1.0, hemi: [0xfffaf0, 0xb8ad98, 1.3], key: 1.9, fill: 0.5, points: 1, strip: 0xffffff,
    floor: 0xbcb8b0, wall: 0xdedad2, grid: [0xa6a299, 0xb0aca3], dock: 0xbdb5a5, deck: 0x8d8a83, bloom: 0.18, particles: [0xffffff, 0.9] },
  // вечер «золотой час»: низкое тёплое солнце бьёт сквозь левые окна, тени уходят в сине-сиреневый, дымка тёплая
  dark: { bg: 0x4a3a35, fog: 0.018, exposure: 1.45, hemi: [0xffc896, 0x463f5e, 1.3], key: 2.4, fill: 0.55, points: 2.4, strip: 0xffe2b0,
    keyColor: 0xff9f4a, keyPos: [-26, 7, 4], fillColor: 0x8f93d8,
    floor: 0x5a514c, wall: 0x4a403d, grid: [0x6e604c, 0x5a4f42], dock: 0x5e5552, deck: 0x6a625c, bloom: 0.5, particles: [0xffffff, 0.7] },
};
const LOOK = {};

// Станции камеры: по одной на секцию страницы (порядок = порядок секций)
const STATIONS = [ // кадры выставлены в редакторе 14.11.2026
  { pos: [1.7, 6.1, 15.8], look: [1.14, 5.292, 12.966], fov: 39.5 },    // первый экран
  { pos: [0.4, 2.3, 7], look: [0.313, 2.208, 4.003], fov: 50 },         // услуги — проход между стеллажами
  { pos: [-0.3, 3.9, -1.0], look: [-0.2, 2.9, -4.8], via: true },          // промежуточная: над погрузчиком
  { pos: [-1.31, 2.78, -3.572], look: [-0.563, 2.294, -6.436], fov: 50 }, // кейсы — ТСД
  { pos: [-1.5, 2.8, -15.5], look: [-3.34, 2.142, -17.776], fov: 50 },  // этапы — погрузка в грузовик
  { pos: [4.591, 2.2, -30.929], look: [7.493, 1.634, -31.434], fov: 50 }, // о нас — серверная
  { pos: [0, 7, -2], look: [-0.065, 5.379, -4.524], fov: 50 },          // заявка
];

export function createScene(canvas, { mobile }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio, mobile ? 1 : 1.25); // телефон 1×, компьютер ≤1,25× — на Retina разница не видна, а пикселей в 1,4 раза меньше
  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(BG, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  // тени только на компьютере: стиль 3D & Hyperrealism (28.11.2026) — без теней склад выглядел плоским
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(BG);
  scene.fog = new THREE.FogExp2(BG, 0.032);

  // Угол обзора: у станции свой (fov) или общий; на телефоне шире в той же пропорции
  const BASE_FOV = 50;
  const fovScale = mobile ? 62 / 50 : 1;
  // Точки пути: кадры секций + промежуточные (via) — облёт предметов; прогресс скролла считается по кадрам
  const KEYS = STATIONS.filter((s) => !s.via);
  const keyIdx = STATIONS.map((s, i) => (s.via ? -1 : i)).filter((i) => i >= 0);
  const stationFov = KEYS.map((s) => (s.fov ?? BASE_FOV) * fovScale);
  const camera = new THREE.PerspectiveCamera(stationFov[0], 1, 0.1, 120);
  // Разработка: сцена доступна редактору ракурсов (tools/scene-constructor/editor.js)
  if (import.meta.env.DEV) window.__room = { scene, camera, THREE, stations: KEYS, path: STATIONS, renderer }; // renderer — для снимков кадров страниц услуг

  addLights(scene);
  addFloor(scene);
  const shelves = addShelves(scene, mobile);
  const tsd = addTSD(scene);
  const truck = addTruck(scene);
  const servers = addServerRoom(scene);
  // Модели грузятся сразу (сайт прикрыт заставкой, пока склад не готов — без «проявления» текстур на глазах).
  // ready — когда модели на месте, шейдеры собраны и текстуры загружены в видеокарту
  const modelsLoaded = loadModels(scene, { boxes: shelves.boxes, tsd, tsdRotY: Math.PI, truck: truck.group, racks: servers.racks, leds: servers.leds });
  let resolveReady;
  const ready = new Promise((r) => { resolveReady = r; });
  const barcodes = addBarcodeParticles(scene, mobile ? 90 : 260);
  const backdrop = addBackdrop(scene, { mobile }); // окна, фермы, доки, надписи, колонны, мелочи

  // Сплайны пути камеры и точки взгляда
  const posCurve = new THREE.CatmullRomCurve3(STATIONS.map((s) => new THREE.Vector3(...s.pos)), false, 'centripetal');
  const lookCurve = new THREE.CatmullRomCurve3(STATIONS.map((s) => new THREE.Vector3(...s.look)), false, 'centripetal');

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.18, 0.4, 0.97) // днём свечение едва заметно;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let useBloom = false; // свечение — только вечером (тёмная тема) и не на телефоне: днём его не видно, а стоит дорого
  let bloomAllowed = !mobile;

  let target = 0;
  let fly = null; // перелёт между локациями на страницах услуг (flyTo)
  // наезд камеры, пока читают раздел: метры вдоль взгляда (0 — кадр как выставлен в редакторе)
  let dollyTarget = 0;
  let dolly = 0;
  const dollyDir = new THREE.Vector3();
  // сдвиг точки взгляда (телефон: окно главы внизу — взгляд ниже и вбок, чтобы нужное было в верхней части кадра)
  const lookOffTarget = new THREE.Vector3();
  const lookOff = new THREE.Vector3();
  // сдвиг самой камеры (вбок / выше / вперёд) — для настройки кадров глав на телефоне
  const camOffTarget = new THREE.Vector3();
  const camOff = new THREE.Vector3();
  let current = 0;
  let baseExposure = 1.0;
  let exposureK = 1; // множитель яркости — для заставки «включается свет»
  const frameHooks = [];
  const resizeHooks = [];
  const mouse = new THREE.Vector2();
  const mouseTarget = new THREE.Vector2();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  // режим «мир»: камера летит по кадрам стендов (pos/look/fov), а не по пути главной; shot — текущий перелёт
  let shot = null;
  const shotBase = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: BASE_FOV };

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    resizeHooks.forEach((f) => f(w, h));
  }
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return; // на телефоне камерой двигает наклон, а не касание
    // мышь задаёт цель, камера доезжает до неё плавно (раньше — рывком, при быстром движении «отскакивала»)
    mouseTarget.set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
  });

  // Телефон: наклон двигает камеру, как будто склад снимают с рук. Нулевое положение — то, как держат телефон
  // в начале; движение сглажено. iPhone спрашивает разрешение на датчик при первом касании экрана
  const tilt = new THREE.Vector2();
  let tiltBase = null;
  let tiltOn = false;
  function onTilt(e) {
    if (e.beta == null || e.gamma == null) return;
    if (!tiltBase) tiltBase = { b: e.beta, g: e.gamma };
    const clamp = (v) => Math.max(-0.5, Math.min(0.5, v));
    tilt.set(clamp((e.gamma - tiltBase.g) / 40), clamp((e.beta - tiltBase.b) / 40));
    tiltOn = true;
  }
  // Разрешение на датчик не спрашиваем: iPhone показывает пугающий системный запрос. Где датчик доступен
  // без вопросов (Android) — камера следует за наклоном; на iPhone — камера сама слегка «дышит», как с рук
  let handheld = false;
  if (mobile) {
    if ('DeviceOrientationEvent' in window && typeof DeviceOrientationEvent.requestPermission !== 'function') {
      addEventListener('deviceorientation', onTilt);
    } else {
      handheld = true;
      tiltOn = true;
    }
  }

  // Автоснижение качества, если кадры не успевают
  let frames = 0;
  let fpsStart = performance.now();
  let degraded = false;
  function watchFps(now) {
    frames++;
    if (degraded || now - fpsStart < 2500) return;
    const fps = (frames * 1000) / (now - fpsStart);
    frames = 0;
    fpsStart = now;
    if (fps < 40) {
      degraded = true;
      useBloom = false;
      bloomAllowed = false;
      pixelRatio = 1;
      renderer.setPixelRatio(pixelRatio);
      resize();
    }
  }

  const clock = new THREE.Clock();
  let running = true;
  // Камера стоит и мышь не двигается — рисуем через кадр (30 кадров/с): индикаторы и частицы так же плавные,
  // а видеокарта работает вдвое меньше. В движении — каждый кадр
  let lastInput = 0;
  let skip = false;
  window.addEventListener('pointermove', () => { lastInput = performance.now(); }, { passive: true });
  window.addEventListener('scroll', () => { lastInput = performance.now(); }, { passive: true });
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const settled = !(shot && !shot.done) && !fly && Math.abs(target - current) < 1e-4 && Math.abs(dollyTarget - dolly) < 1e-3
      && lookOff.distanceToSquared(lookOffTarget) < 1e-6 && camOff.distanceToSquared(camOffTarget) < 1e-6
      && now - lastInput > 400 && (tiltOn || mouse.distanceToSquared(mouseTarget) < 1e-5);
    if (settled && (skip = !skip)) { frames++; return; }
    const t = clock.getElapsedTime();
    if (fly) {
      // плавный перелёт по пути камеры: мягкий старт и мягкая посадка (без рывка экспоненты)
      const k = Math.min(1, (now - fly.t0) / fly.dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      current = fly.from + (fly.to - fly.from) * e;
      if (k >= 1) { current = target = fly.to; fly = null; }
    } else {
      current += (target - current) * 0.06;
    }

    const u = THREE.MathUtils.clamp(current, 0, 1);
    const k = u * (KEYS.length - 1);
    const i0 = Math.min(Math.floor(k), KEYS.length - 2);
    let shotFov = null;
    if (shot) {
      // перелёт к кадру стенда: мягкий старт и посадка, посередине камера чуть поднимается над стеллажами
      const q = shot.dur > 0 ? Math.min(1, (now - shot.t0) / shot.dur) : 1;
      const e = q < 0.5 ? 4 * q * q * q : 1 - (-2 * q + 2) ** 3 / 2;
      camPos.lerpVectors(shot.from.pos, shot.to.pos, e);
      camPos.y += Math.sin(Math.PI * e) * shot.lift;
      camLook.lerpVectors(shot.from.look, shot.to.look, e);
      shotFov = THREE.MathUtils.lerp(shot.from.fov, shot.to.fov, e);
      shotBase.pos.copy(camPos);
      shotBase.look.copy(camLook);
      shotBase.fov = shotFov;
      shot.done = q >= 1;
    } else {
      // доля между кадрами → параметр кривой; getPoint(i/(n-1)) попадает точно в точку i
      const pt = THREE.MathUtils.lerp(keyIdx[i0], keyIdx[i0 + 1], k - i0) / (STATIONS.length - 1);
      posCurve.getPoint(pt, camPos);
      lookCurve.getPoint(pt, camLook);
    }
    dolly += (dollyTarget - dolly) * 0.06;
    // наезд сдвигает и камеру, и точку взгляда — иначе, проехав точку взгляда, камера развернулась бы назад
    if (Math.abs(dolly) > 0.001) {
      dollyDir.subVectors(camLook, camPos).normalize().multiplyScalar(dolly);
      camPos.add(dollyDir);
      camLook.add(dollyDir);
    }
    lookOff.lerp(lookOffTarget, 0.06);
    camLook.add(lookOff);
    camOff.lerp(camOffTarget, 0.06);
    camPos.add(camOff);
    camLook.add(camOff);
    if (tiltOn) {
      // сглаженный наклон + лёгкое «дыхание» рук — камера живая, но не дёрганая
      const before = mouse.x + mouse.y;
      // без датчика — медленный плавный дрейф, будто камеру держат в руках
      if (handheld) tilt.set(Math.sin(t * 0.37) * 0.09 + Math.sin(t * 0.83) * 0.04, Math.sin(t * 0.29 + 2) * 0.06 + Math.sin(t * 0.71) * 0.03);
      mouse.lerp(tilt, 0.08);
      mouse.x += Math.sin(t * 1.3) * 0.004;
      mouse.y += Math.sin(t * 1.7 + 1) * 0.003;
      if (Math.abs(mouse.x + mouse.y - before) > 0.002) lastInput = now;
    }
    else mouse.lerp(mouseTarget, 0.045);
    camPos.x += mouse.x * 0.6;
    camPos.y -= mouse.y * 0.35;
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const fov = shotFov ?? THREE.MathUtils.lerp(stationFov[i0], stationFov[i0 + 1], k - i0);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    tsd.update(t);
    truck.update(t);
    servers.update(t);
    barcodes.update(t);
    backdrop.update(t);

    renderer.toneMappingExposure = baseExposure * exposureK;
    if (useBloom) composer.render();
    else renderer.render(scene, camera);
    frameHooks.forEach((f) => f(t, camera));
    watchFps(now);
  }
  requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', () => {
    running = !document.hidden;
    if (running) {
      clock.getDelta();
      requestAnimationFrame(frame);
    }
  });

  // Смена темы: день ↔ вечер, без перезагрузки сцены
  function setTheme(name) {
    const th = THEMES[name] ?? THEMES.light;
    scene.background.setHex(th.bg);
    scene.fog.color.setHex(th.bg);
    scene.fog.density = th.fog;
    renderer.setClearColor(th.bg, 1);
    baseExposure = th.exposure;
    LOOK.hemi.color.setHex(th.hemi[0]);
    LOOK.hemi.groundColor.setHex(th.hemi[1]);
    LOOK.hemi.intensity = th.hemi[2];
    LOOK.key.intensity = th.key;
    LOOK.key.color.setHex(th.keyColor);
    LOOK.key.position.set(...th.keyPos);
    LOOK.fill.intensity = th.fill;
    LOOK.fill.color.setHex(th.fillColor);
    LOOK.points.forEach(([light, base]) => { light.intensity = base * th.points; });
    LOOK.strip.color.setHex(th.strip);
    LOOK.floor.color.setHex(th.floor);
    LOOK.wall.color.setHex(th.wall);
    LOOK.dock.color.setHex(th.dock);
    LOOK.deck.color.setHex(th.deck);
    LOOK.particles.color.setHex(th.particles[0]);
    LOOK.particles.opacity = th.particles[1];
    LOOK.particles.blending = name === 'dark' ? THREE.AdditiveBlending : THREE.NormalBlending;
    LOOK.particles.needsUpdate = true;
    // сетку пола проще пересоздать: её цвета зашиты в вершины
    const old = LOOK.grid;
    LOOK.grid = new THREE.GridHelper(90, 45, ...th.grid);
    LOOK.grid.position.y = 0.005;
    scene.remove(old);
    old.geometry.dispose();
    scene.add(LOOK.grid);
    bloom.strength = th.bloom;
    useBloom = bloomAllowed && name === 'dark';
    backdrop.setTheme(name);
  }

  // склад готов: модели загружены → текстуры в видеокарту, шейдеры собраны заранее, затем пара кадров
  modelsLoaded.then(() => {
    scene.traverse((o) => {
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach((m) => ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => m[k] && renderer.initTexture(m[k])));
    });
    enableShadows(scene, LOOK.key, mobile); // после загрузки моделей — тени отбрасывают и они
    renderer.compile(scene, camera);
    requestAnimationFrame(() => requestAnimationFrame(() => resolveReady()));
  });

  return {
    ready,
    setTheme,
    stations: KEYS.length,
    keys: KEYS, // кадры локаций (pos/look/fov) — чтобы табло в «живом складе» смотрели в кадр
    setProgress(p) { target = p; },
    jumpTo(p) { target = p; current = p; fly = null; }, // сразу в кадр, без перелёта (страницы услуг: живая сцена совпадает с кадром-картинкой)
    // перелёт к локации за заданное время (дальние — дольше), по тому же пути, что и на главной
    flyTo(p, dur = 900 + Math.abs(p - current) * 2600) { target = p; fly = { from: current, to: p, t0: performance.now(), dur }; },
    setDolly(d) { dollyTarget = d; },
    setLookOffset(x, y, z) { lookOffTarget.set(x, y, z); },
    setCamOffset(x, y, z) { camOffTarget.set(x, y, z); },
    curve: posCurve, // путь камеры — чтобы ставить предметы переднего плана рядом с ним, но не на нём
    // режим «мир»: перелёт к кадру { pos, look, fov }; dur = 0 — сразу в кадр. Первый вызов стартует с текущего ракурса
    flyShot(to, dur = 1400) {
      const from = shot
        ? { pos: shotBase.pos.clone(), look: shotBase.look.clone(), fov: shotBase.fov }
        : { pos: camPos.clone(), look: camLook.clone(), fov: camera.fov };
      const dest = { pos: new THREE.Vector3(...to.pos), look: new THREE.Vector3(...to.look), fov: to.fov ?? BASE_FOV };
      // дальний перелёт — выше дуга и дольше путь
      const dist = from.pos.distanceTo(dest.pos);
      shot = { from, to: dest, t0: performance.now(), dur: dur && Math.min(2600, dur + dist * 45), lift: Math.min(1.6, dist * 0.06), done: false };
    },
    // для режима «мир»: стенды рисуются той же камерой; ТСД и рендерер — для переднего плана «Заявки»
    camera,
    renderer,
    tsd: tsd.group,
    scene,
    THREE,
    onFrame(f) { frameHooks.push(f); },
    onResize(f) { resizeHooks.push(f); f(window.innerWidth, window.innerHeight); },
    setExposure(k) { exposureK = k; },
    isMoving() { return Math.abs(target - current) > 0.002; },
  };
}

// ---------- свет и пол ----------

function addLights(scene) {
  // Днём: рассеянный свет из окон + мягкое солнце; цветные точечные — слабые акценты
  const hemi = new THREE.HemisphereLight(0xfffaf0, 0xb8ad98, 1.6);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4e0, 1.6);
  key.position.set(8, 16, 10);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xe8eefc, 0.5);
  fill.position.set(-10, 8, -20);
  scene.add(fill);
  const warm = new THREE.PointLight(YELLOW, 6, 14, 1.6);
  warm.position.set(0, 4.5, -4);
  scene.add(warm);
  const dockLamp = new THREE.PointLight(0xfff0d0, 8, 14, 1.5);
  dockLamp.position.set(-6, 5, -24);
  scene.add(dockLamp);
  const cold = new THREE.PointLight(0x9cc2ff, 8, 14, 1.4);
  cold.position.set(10, 3.5, -29);
  scene.add(cold);
  Object.assign(LOOK, { hemi, key, fill, points: [[warm, 6], [dockLamp, 8], [cold, 8]] });

  // Световые полосы под потолком вдоль прохода
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  LOOK.strip = stripMat;
  for (let z = 4; z > -18; z -= 4.5) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 3), stripMat);
    strip.position.set(0, 5.2, z);
    scene.add(strip);
  }
}

function addFloor(scene) {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({ color: 0xcfc8ba, roughness: 0.9, metalness: 0.0 }) // светлый бетон
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  LOOK.floor = floor.material;

  const grid = new THREE.GridHelper(90, 45, 0xb3aa96, 0xbfb7a5);
  grid.position.y = 0.005;
  scene.add(grid);
  LOOK.grid = grid;

  // Стены и потолок склада — чтобы за кадром не было «неба»
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2dccf, roughness: 0.95 });
  LOOK.wall = wallMat;
  const walls = [
    [[60, 8, 0.3], [0, 4, -38]],
    [[0.3, 8, 60], [-17, 4, -10]],
    [[0.3, 8, 60], [17, 4, -10]],
    [[60, 0.3, 60], [0, 8, -10]],
  ];
  for (const [size, pos] of walls) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(...size), wallMat);
    w.position.set(...pos);
    scene.add(w);
  }

  // Жёлтая разметка прохода
  const lineMat = new THREE.MeshBasicMaterial({ color: YELLOW });
  for (const x of [-1.6, 1.6]) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 26), lineMat);
    line.rotation.x = -Math.PI / 2;
    line.position.set(x, 0.01, -7);
    scene.add(line);
  }
}

// ---------- стеллажи с коробками ----------

function addShelves(scene, mobile) {
  // стойки — графит, балки — приглушённая терракота: жёлтый в кадре остаётся только у того, на что надо смотреть
  const uprightMat = new THREE.MeshStandardMaterial({ color: 0x3d4046, roughness: 0.45, metalness: 0.5 });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0xc0623f, roughness: 0.55, metalness: 0.3 });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.8 }); // сетчатый настил стеллажа
  LOOK.deck = deckMat;

  const bayLen = 2.4;
  const levels = [0.15, 1.45, 2.75, 4.05];
  const bays = [];
  // два ряда у прохода + внешние ряды, чтобы склад не обрывался в пустоту
  for (const x of [-3.2, 3.2, -7.6, 7.6]) {
    for (let z = 4; z > -14; z -= bayLen) bays.push({ x, z });
  }

  const upright = new THREE.BoxGeometry(0.09, 4.4, 0.09);
  const beam = new THREE.BoxGeometry(0.07, 0.12, bayLen);
  const deck = new THREE.BoxGeometry(1.1, 0.04, bayLen);

  const uprights = new THREE.InstancedMesh(upright, uprightMat, bays.length * 4 + 4);
  const beams = new THREE.InstancedMesh(beam, beamMat, bays.length * levels.length * 2);
  const decks = new THREE.InstancedMesh(deck, deckMat, bays.length * levels.length);
  const m = new THREE.Matrix4();
  let ui = 0, bi = 0, di = 0;
  for (const b of bays) {
    for (const dx of [-0.55, 0.55]) {
      for (const dz of [0, -bayLen]) {
        m.makeTranslation(b.x + dx, 2.2, b.z + dz);
        if (ui < uprights.count) uprights.setMatrixAt(ui++, m);
      }
    }
    for (const y of levels) {
      for (const dx of [-0.55, 0.55]) {
        m.makeTranslation(b.x + dx, y + 0.06, b.z - bayLen / 2);
        beams.setMatrixAt(bi++, m);
      }
      m.makeTranslation(b.x, y + 0.12, b.z - bayLen / 2);
      decks.setMatrixAt(di++, m);
    }
  }
  uprights.count = ui;
  scene.add(uprights, beams, decks);

  // Коробки: случайное заполнение полок
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const boxMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const maxBoxes = mobile ? 220 : 440;
  const boxes = new THREE.InstancedMesh(boxGeo, boxMat, maxBoxes);
  const color = new THREE.Color();
  const palette = [0xffffff, 0xf3e6d2, 0xe8d4b4, 0xffffff, 0xd9c09a]; // оттенки поверх текстуры картона
  const rnd = mulberry32(7);
  let n = 0;
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (const b of bays) {
    for (const y of levels) {
      let z = b.z - 0.15;
      while (z > b.z - bayLen + 0.4 && n < maxBoxes) {
        if (rnd() < 0.18) { z -= 0.6; continue; }
        const w = 0.45 + rnd() * 0.35;
        const h = 0.35 + rnd() * 0.6;
        const d = 0.4 + rnd() * 0.3;
        s.set(w, h, d);
        p.set(b.x + (rnd() - 0.5) * 0.2, y + 0.14 + h / 2, z - d / 2);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (rnd() - 0.5) * 0.15);
        m.compose(p, q, s);
        boxes.setMatrixAt(n, m);
        boxes.setColorAt(n, color.setHex(palette[Math.floor(rnd() * palette.length)]));
        n++;
        z -= d + 0.08;
      }
    }
  }
  boxes.count = n;
  scene.add(boxes);

  // мягкие «контактные» тени на полу вдоль рядов — дешёвая замена настоящим теням, даёт стеллажам вес
  const shadowTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 8;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.25, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 8);
    return new THREE.CanvasTexture(c);
  })();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.28, depthWrite: false, color: 0x2a2620 });
  LOOK.contactShadow = shadowMat;
  for (const x of [-3.2, 3.2, -7.6, 7.6]) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 18.6), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.set(x, 0.012, 4 - 18 / 2 - 0.6);
    scene.add(sh);
  }
  return { boxes };
}

// ---------- ТСД со сканирующим лучом ----------

function addTSD(scene) {
  const group = new THREE.Group();
  group.name = 'ТСД-сцена';
  group.position.set(...TSD_LAYOUT.pos); // место и размер выставлены в редакторе
  const prim = new THREE.Group(); // корпус из фигур — прячется, когда загрузится модель
  group.add(prim);

  const body = new THREE.Mesh(
    new RoundedBoxGeometry(0.62, 1.25, 0.16, 4, 0.06),
    new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.45, metalness: 0.4 })
  );
  prim.add(body);

  const grip = new THREE.Mesh(
    new RoundedBoxGeometry(0.66, 0.5, 0.2, 3, 0.05),
    new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.6 })
  );
  grip.position.set(0, -0.42, -0.01);
  prim.add(grip);

  // Экран приглушён (color), чтобы bloom его не засвечивал
  const screenTex = new THREE.CanvasTexture(drawTsdScreen());
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshBasicMaterial({ map: screenTex, color: 0x9c9c9c }));
  screen.position.set(0, 0.2, 0.082);
  prim.add(screen);

  // Кнопки клавиатуры
  const keyMat = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.6 });
  const keyGeo = new THREE.BoxGeometry(0.1, 0.05, 0.02);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const k = new THREE.Mesh(keyGeo, keyMat);
      k.position.set(-0.14 + c * 0.14, -0.2 - r * 0.075, 0.085);
      prim.add(k);
    }
  }

  // Красный лазер сканера: из верхнего торца вперёд к коробке
  const beamMat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.03, 1.6, 8, 1, true), beamMat);
  beam.rotation.x = Math.PI / 2;
  beam.position.set(0, 0.64, -0.8);
  group.add(beam);
  const fanMat = new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false });
  const fan = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.02), fanMat);
  fan.position.set(0, 0.64, -1.6);
  group.add(fan);

  // Коробка со штрихкодом, которую сканируем
  const labelTex = new THREE.CanvasTexture(drawBarcode(256, 128, '#111', '#f4f1e8'));
  labelTex.colorSpace = THREE.SRGBColorSpace;
  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.7, 0.7),
    [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial(i === 4 ? { map: labelTex } : { color: 0xa8794a, roughness: 0.9 }))
  );
  crate.name = 'Коробка со штрихкодом';
  crate.position.set(0.8, 1.15, -10.6);
  scene.add(crate);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.9), new THREE.MeshStandardMaterial({ color: 0x8e6438, roughness: 0.9 }));
  base.name = 'Подставка под коробку';
  base.position.set(0.8, 0.4, -10.6);
  scene.add(base);

  scene.add(group);
  return {
    group,
    prim,
    update(t) {
      // место по полу: 0 — обычное (TSD_LAYOUT), 1 — кадр «Заявка» (TSD_ORDER_POS); долю ставит world.js.
      // Двигаем только пока доля меняется — в редакторе ТСД можно таскать руками
      const mix = group.userData.orderMix ?? 0;
      if (mix !== group.userData.mixApplied) {
        group.userData.mixApplied = mix;
        group.position.x = THREE.MathUtils.lerp(TSD_LAYOUT.pos[0], TSD_ORDER_POS[0], mix);
        group.position.z = THREE.MathUtils.lerp(TSD_LAYOUT.pos[2], TSD_ORDER_POS[2], mix);
      }
      group.rotation.y = TSD_LAYOUT.rotY + Math.sin(t * 0.6) * 0.12;
      group.position.y = TSD_LAYOUT.pos[1] + Math.sin(t * 1.1) * 0.06;
      group.rotation.x = 0.06;
      const pulse = 0.55 + Math.abs(Math.sin(t * 3.2)) * 0.45;
      beamMat.opacity = 0.85 * pulse;
      fan.scale.x = 0.6 + Math.sin(t * 6) * 0.4;
      fanMat.opacity = 0.35 * pulse;
    },
  };
}

function drawTsdScreen() {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 400;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f6f1';
  g.fillRect(0, 0, 320, 400);
  g.fillStyle = '#ffd400';
  g.fillRect(0, 0, 320, 54);
  g.fillStyle = '#1d1d1d';
  g.font = '600 26px Inter, Arial, sans-serif';
  g.fillText('Приёмка', 16, 36);
  g.font = '18px Inter, Arial, sans-serif';
  const rows = [['Кабель ВВГ 3×2,5', '120 м'], ['Автомат 16А', '48 шт'], ['Розетка двойная', '96 шт'], ['Щит ЩРН-12', '6 шт']];
  rows.forEach(([name, qty], i) => {
    const y = 92 + i * 52;
    g.fillStyle = i === 1 ? '#fff3b0' : '#ffffff';
    g.fillRect(10, y - 30, 300, 44);
    g.fillStyle = '#1d1d1d';
    g.fillText(name, 20, y);
    g.fillStyle = '#6b6b6b';
    g.fillText(qty, 240, y);
  });
  g.fillStyle = '#e5332a';
  g.fillRect(10, 320, 300, 56);
  g.fillStyle = '#fff';
  g.font = '600 22px Inter, Arial, sans-serif';
  g.fillText('Сканируйте штрихкод', 30, 356);
  return c;
}

function drawBarcode(w, h, fg, bg) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  const rnd = mulberry32(42);
  let x = w * 0.08;
  while (x < w * 0.92) {
    const bw = 1 + Math.floor(rnd() * 4) * (w / 256);
    g.fillRect(x, h * 0.12, bw, h * 0.66);
    x += bw + 1 + Math.floor(rnd() * 3) * (w / 256);
  }
  g.font = `${Math.round(h * 0.14)}px JetBrains Mono, monospace`;
  g.fillText('4 607001 771234', w * 0.18, h * 0.93);
  return c;
}

// ---------- грузовик логиста у рампы ----------

function addTruck(scene) {
  const truck = new THREE.Group();
  truck.position.set(-7.6, 0, -23.5);
  truck.rotation.y = 0.5;

  const cargo = new THREE.Mesh(
    new RoundedBoxGeometry(2.3, 2.4, 5.2, 2, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xe9e6dd, roughness: 0.6 })
  );
  cargo.position.set(0, 1.75, 0);
  truck.add(cargo);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.28, 5.22), new THREE.MeshStandardMaterial({ color: YELLOW, roughness: 0.5 }));
  stripe.position.set(0, 1.2, 0);
  truck.add(stripe);

  const cab = new THREE.Mesh(
    new RoundedBoxGeometry(2.2, 1.9, 1.8, 3, 0.18),
    new THREE.MeshStandardMaterial({ color: RED, roughness: 0.4, metalness: 0.2 })
  );
  cab.position.set(0, 1.45, 3.55);
  truck.add(cab);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshStandardMaterial({ color: 0x1a2430, roughness: 0.1, metalness: 0.8 }));
  glass.position.set(0, 1.85, 4.46);
  truck.add(glass);

  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });
  for (const x of [-0.75, 0.75]) {
    const hl = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), lightMat);
    hl.position.set(x, 0.85, 4.46);
    truck.add(hl);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 20);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111114, roughness: 0.8 });
  for (const z of [-1.6, 0.4, 3.6]) {
    for (const x of [-1.05, 1.05]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, 0.45, z);
      truck.add(w);
    }
  }

  // Рампа и ворота склада
  const dock = new THREE.Mesh(new THREE.BoxGeometry(6, 1.1, 2.5), new THREE.MeshStandardMaterial({ color: 0xbdb5a5, roughness: 0.9 })); // бетонная рампа
  LOOK.dock = dock.material;
  dock.position.set(-6.2, 0.55, -26.8);
  dock.rotation.y = 0.5;
  scene.add(dock);
  const gateMat = new THREE.MeshBasicMaterial({ color: YELLOW });
  for (const dx of [-1.6, 1.6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.4, 0.12), gateMat);
    post.position.set(-6.2 + dx * Math.cos(0.5), 2.8, -26.8 - dx * Math.sin(0.5) - 0.9);
    scene.add(post);
  }

  // Палеты на погрузке
  const palletMat = new THREE.MeshStandardMaterial({ color: 0xa8794a, roughness: 0.9 });
  [[-4.6, -21.2], [-4.1, -19.8], [-5.4, -20.2]].forEach(([x, z], i) => {
    const h = 0.45 + i * 0.12; // груз на паллете: по размеру паллеты, стоит на ней
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.62, h, 0.5), palletMat);
    p.name = `Груз на паллете ${i + 1}`;
    p.position.set(x, 0.12 + h / 2, z);
    scene.add(p);
  });

  scene.add(truck);
  return {
    group: truck,
    update(t) {
      truck.position.y = Math.sin(t * 18) * 0.008; // двигатель работает
    },
  };
}

// ---------- серверная с мигающими индикаторами ----------

function addServerRoom(scene) {
  const room = new THREE.Group();
  room.position.set(10.5, 0, -31.5);
  room.rotation.y = -0.55;

  const rackMat = new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.5, metalness: 0.6 });
  const rackGeo = new RoundedBoxGeometry(0.9, 2.6, 1.1, 2, 0.04);
  const racks = [];
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(rackGeo, rackMat);
    r.position.set(-2.4 + i * 1.2, 1.3, 0);
    room.add(r);
    racks.push(r);
  }

  // Индикаторы: инстансы с покадровой сменой цвета
  const ledGeo = new THREE.BoxGeometry(0.05, 0.03, 0.01);
  const ledMat = new THREE.MeshBasicMaterial();
  const perRack = 28;
  const leds = new THREE.InstancedMesh(ledGeo, ledMat, racks.length * perRack);
  const m = new THREE.Matrix4();
  const rnd = mulberry32(3);
  const phases = [];
  let n = 0;
  racks.forEach((r) => {
    for (let k = 0; k < perRack; k++) {
      const row = Math.floor(k / 2);
      m.makeTranslation(r.position.x - 0.3 + (k % 2) * 0.12, 0.25 + row * 0.17, 0.56);
      leds.setMatrixAt(n, m);
      leds.setColorAt(n, new THREE.Color(YELLOW));
      phases.push({ speed: 1 + rnd() * 5, offset: rnd() * 10, red: rnd() < 0.18 });
      n++;
    }
  });
  room.add(leds);

  // Подсвеченный «фальшпол»
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.2), new THREE.MeshBasicMaterial({ color: 0x2b5cff, transparent: true, opacity: 0.08 }));
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.02, 1.4);
  room.add(glow);

  scene.add(room);
  const c = new THREE.Color();
  return {
    racks,
    leds,
    update(t) {
      for (let i = 0; i < phases.length; i++) {
        const ph = phases[i];
        const on = Math.sin(t * ph.speed + ph.offset) > 0.2;
        c.setHex(ph.red ? RED : YELLOW).multiplyScalar(on ? 2.2 : 0.15);
        leds.setColorAt(i, c);
      }
      leds.instanceColor.needsUpdate = true;
    },
  };
}

// ---------- частицы-штрихкоды ----------

function addBarcodeParticles(scene, count) {
  const tex = new THREE.CanvasTexture(drawBarcode(64, 64, '#ffffff', 'rgba(0,0,0,0)'));
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const rnd = mulberry32(11);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (rnd() - 0.5) * 34;
    pos[i * 3 + 1] = rnd() * 9;
    pos[i * 3 + 2] = 10 - rnd() * 46;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  // цвета фирменные: красные (акцент сайта) и жёлтые (как кнопки), примерно 2 к 1
  const col = new Float32Array(count * 3);
  const red = new THREE.Color(0xd8352a);
  const yellow = new THREE.Color(0xf5b800);
  for (let i = 0; i < count; i++) (rnd() < 0.65 ? red : yellow).toArray(col, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.46, map: tex, color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.9,
    depthWrite: false, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  LOOK.particles = mat;
  scene.add(points);
  return {
    update(t) {
      const a = geo.attributes.position.array;
      for (let i = 0; i < count; i++) {
        a[i * 3 + 1] += 0.004 + (i % 5) * 0.0008;
        if (a[i * 3 + 1] > 9) a[i * 3 + 1] = 0;
      }
      geo.attributes.position.needsUpdate = true;
      points.rotation.y = Math.sin(t * 0.05) * 0.05;
    },
  };
}

// Детерминированный генератор: склад выглядит одинаково при каждой загрузке
function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- тени ----------
// Мягкие тени от основного света («солнце» из окон): стеллажи, коробки, погрузчик, грузовик ложатся на пол и друг на друга.
// Светящиеся и прозрачные (полосы света, лучи ТСД, подсветки) тень не отбрасывают. На телефоне выключено — бережём скорость.
function enableShadows(scene, key, mobile) {
  if (mobile) return;
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const cam = key.shadow.camera;
  cam.left = -34;
  cam.right = 34;
  cam.top = 34;
  cam.bottom = -34;
  cam.near = 1;
  cam.far = 90;
  cam.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  // цель света — середина склада по длине (от первого экрана до серверной)
  key.target.position.set(0, 0, -8);
  if (key.target.parent !== scene) scene.add(key.target);
  key.target.updateMatrixWorld();
  const touched = new Set();
  const _box = new THREE.Box3(), _size = new THREE.Vector3();
  scene.traverse((o) => {
    if (!o.isMesh || o.userData.noShadow) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    if (mats.some((m) => m && (m.transparent === true || m.type === 'MeshBasicMaterial'))) return;
    // стены, пол, потолок тень не отбрасывают (только принимают): иначе вечером низкое солнце из левых окон
    // упирается в стену и весь склад уходит в тень — пропадает «золотой час» (замечание 28.11)
    _box.setFromObject(o);
    _box.getSize(_size);
    const _minSide = Math.min(_size.x, _size.y, _size.z);
    const _maxSide = Math.max(_size.x, _size.y, _size.z);
    const _isThinLarge = _minSide < 0.4 && _maxSide > 10;
    o.castShadow = !_isThinLarge;
    o.receiveShadow = true;
    mats.forEach((m) => m && touched.add(m));
  });
  touched.forEach((m) => { m.needsUpdate = true; });
}
