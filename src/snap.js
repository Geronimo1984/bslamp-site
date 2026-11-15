// Пошаговая прокрутка (компьютер с 3D): одно движение колеса — перелёт к следующей «точке» сайта.
// Точки: первый экран, каждый шаг глав (услуги, кейсы, этапы), «О нас», заявка. Паузы и промежуточные
// кадры не останавливают — камера пролетает их во время анимации прокрутки.
// Внутри полей формы и прокручиваемых списков колесо работает как обычно; после заявки (подвал) — тоже.
const LOCK_MS = 250; // пауза после перелёта, чтобы инерция тачпада не проскакивала через точку

export function initSnap({ chapterIds }) {
  let animating = false;
  let unlockAt = 0;
  let acc = 0;
  let accTimer = null;

  // точки остановки — считаются заново при каждом шаге (высоты могли измениться)
  function stops() {
    const list = [0];
    const H = Math.max(innerHeight, 320); // окно ещё не получило размер (фоновая вкладка) — без этого цикл ниже бесконечный
    for (const id of ['services', 'cases', 'process', 'about', 'order']) {
      const sec = document.getElementById(id);
      if (!sec) continue;
      const top = sec.offsetTop;
      if (chapterIds.includes(id) && sec.classList.contains('chapter-on')) {
        const n = sec.querySelectorAll('.ch-step').length;
        const len = sec.offsetHeight - H;
        const stepsEnd = 1 - 0.14; // доля шагов в главе (последняя часть — перелёт), как в chapter.js
        for (let k = 0; k < n; k++) list.push(Math.round(top + len * stepsEnd * ((k + 0.5) / n)));
      } else {
        // обычный раздел: начало, и если он выше экрана — ещё точки до его конца
        const start = Math.max(0, top - 24);
        list.push(start);
        const end = top + sec.offsetHeight - H + 24; // низ раздела у нижнего края экрана
        for (let y = start + H * 0.8; y < end - 40; y += H * 0.8) list.push(Math.round(y));
        if (end > start + 40) list.push(Math.round(end)); // обязательно доезжаем до конца раздела
      }
    }
    return [...new Set(list)].sort((a, b) => a - b);
  }

  // телефон и планшет: жесты не перехватываем — браузер сам «прилипает» к точкам (CSS scroll-snap).
  // В документ кладутся невидимые метки на позициях точек; scroll-snap-stop: always — один свайп = одна точка
  const touch = matchMedia('(pointer: coarse), (max-width: 1020px)').matches;
  let marks = [];
  // метки обновляются на месте и только при изменении: пересоздание заставляло iPhone «прилипать» заново —
  // к другой метке (например, из подвала страницу перебрасывало к серверной)
  let lastKey = '';
  function buildMarks() {
    const list = stops();
    const bottom = document.documentElement.scrollHeight - innerHeight;
    if (list[list.length - 1] < bottom - 40) list.push(bottom); // подвал тоже досягаем
    const key = list.join(',');
    if (key === lastKey) return;
    lastKey = key;
    while (marks.length < list.length) {
      const m = document.createElement('i');
      m.className = 'snap-mark';
      document.body.append(m);
      marks.push(m);
    }
    while (marks.length > list.length) marks.pop().remove();
    list.forEach((y, k) => { marks[k].style.top = `${y}px`; });
  }
  if (touch) {
    document.documentElement.classList.add('snap-touch');
    // пока заполняют форму (открыта клавиатура) — без прилипания, иначе страницу утаскивает от поля ввода
    const isField = (el) => el?.matches?.('input, textarea, select');
    document.addEventListener('focusin', (e) => { if (isField(e.target)) document.documentElement.classList.remove('snap-touch'); });
    document.addEventListener('focusout', (e) => {
      if (!isField(e.target)) return;
      setTimeout(() => { if (!isField(document.activeElement) && !animating) document.documentElement.classList.add('snap-touch'); }, 300);
    });
    buildMarks();
    let t = null;
    const later = () => { clearTimeout(t); t = setTimeout(buildMarks, 300); };
    addEventListener('resize', later);
    document.fonts?.ready.then(buildMarks);
    new ResizeObserver(later).observe(document.body);
  }

  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
  function flyTo(y) {
    const from = scrollY;
    const dist = Math.abs(y - from);
    if (dist < 2) return;
    animating = true;
    const root = document.documentElement;
    root.classList.remove('snap-touch');
    // на время перелёта — без плавной прокрутки браузера: iPhone не понимает behavior: 'instant' и на каждом кадре
    // запускал свою плавную прокрутку, а та гасила нашу — кнопки «не работали»
    root.style.scrollBehavior = 'auto';
    const dur = Math.min(1700, 700 + dist * 0.12); // дальний перелёт чуть дольше
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      window.scrollTo(0, from + (y - from) * ease(p));
      if (p < 1) requestAnimationFrame(tick);
      else {
        animating = false;
        unlockAt = performance.now() + LOCK_MS;
        root.style.scrollBehavior = '';
        if (touch) root.classList.add('snap-touch');
      }
    };
    requestAnimationFrame(tick);
  }

  function step(dir) {
    if (animating || performance.now() < unlockAt) return true;
    const list = stops();
    const y = scrollY;
    const last = list[list.length - 1];
    if (dir > 0 && y >= last - 4) return false; // ниже заявки — обычная прокрутка (подвал)
    const next = dir > 0 ? list.find((s) => s > y + 4) : [...list].reverse().find((s) => s < y - 4);
    if (next === undefined) return false;
    flyTo(next);
    return true;
  }

  const freeZone = (el) => el?.closest?.('input, textarea, select, .journal-list, .nav-mobile, .scrollable');

  // колесо мыши / тачпад и клавиши ведём сами — и на компьютере, и на узком окне с мышью
  // (браузерное прилипание на время перелёта выключается, иначе оно возвращает страницу назад)
  {
    addEventListener('wheel', (e) => {
      if (freeZone(e.target) || e.ctrlKey) return;
      const list = stops();
      if (e.deltaY > 0 && scrollY >= list[list.length - 1] - 4) return; // подвал
      e.preventDefault();
      if (animating || performance.now() < unlockAt) return;
      acc += e.deltaY;
      clearTimeout(accTimer);
      accTimer = setTimeout(() => { acc = 0; }, 160);
      if (Math.abs(acc) < 30) return; // мелкое касание тачпада — не шаг
      const dir = Math.sign(acc);
      acc = 0;
      step(dir);
    }, { passive: false });

    addEventListener('keydown', (e) => {
      if (freeZone(e.target) || e.altKey || e.metaKey || e.ctrlKey) return;
      const dir = ['ArrowDown', 'PageDown', ' '].includes(e.key) ? 1 : ['ArrowUp', 'PageUp'].includes(e.key) ? -1 : 0;
      if (!dir) return;
      if (step(dir)) e.preventDefault();
    });
  }

  // ссылки меню (#services, #cases…) — тем же перелётом к первой точке раздела
  return {
    goTo(id) {
      if (!id || id === 'hero' || id === 'top') { flyTo(0); return true; }
      const sec = document.getElementById(id);
      if (!sec) return false;
      const target = stops().find((s) => s >= sec.offsetTop - 30);
      if (target === undefined) return false;
      flyTo(target);
      return true;
    },
  };
}
