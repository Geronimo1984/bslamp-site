// Объёмные плашки (страница с классом fx3d). Карточки текста — настоящие «таблички» склада:
// толщина и жёлтая кромка (CSS), внутренние слои на разной глубине, при прокрутке плашка выезжает
// из глубины склада и встаёт ровно, уходя вверх — откидывается назад; за мышью — наклон и блик.
// Текст остаётся обычным HTML: поисковики и читаемость не страдают. На слабых устройствах и при
// «уменьшить движение» — обычные плоские карточки.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function initPlates({ reduced, mobile, onScrollProgress }) {
  if (reduced) return { refresh() {} };
  document.body.classList.add('plates-on');
  let plates = [];
  const tilt = new WeakMap();
  // плашки собираются заново после смены страницы без перезагрузки (refresh)
  function collect() {
    plates = [...document.querySelectorAll('.fx3d .svc-card, .fx3d .svc-final')];
    plates.forEach((p) => {
      if (tilt.has(p)) return;
      tilt.set(p, { x: 0, y: 0, tx: 0, ty: 0 });
      if (mobile) return;
      // наклон за мышью: только у плашки под курсором, плавно
      p.addEventListener('pointermove', (e) => {
        const r = p.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        const st = tilt.get(p);
        st.tx = nx * 7; // градусы
        st.ty = -ny * 6;
        p.style.setProperty('--gx', `${(nx + 0.5) * 100}%`);
        p.style.setProperty('--gy', `${(ny + 0.5) * 100}%`);
        p.classList.add('lit');
      });
      p.addEventListener('pointerleave', () => {
        const st = tilt.get(p);
        st.tx = 0;
        st.ty = 0;
        p.classList.remove('lit');
      });
    });
  }
  collect();

  function frame() {
    const H = innerHeight;
    for (const p of plates) {
      const r = p.getBoundingClientRect();
      const st = tilt.get(p);
      st.x += (st.tx - st.x) * 0.12;
      st.y += (st.ty - st.y) * 0.12;
      if (r.bottom < -100 || r.top > H + 100) continue; // вне экрана — не трогаем
      // вход снизу: 0 — плашка ещё в глубине склада, 1 — встала на место
      const enter = clamp((H - r.top) / (H * 0.55), 0, 1);
      const e = 1 - (1 - enter) ** 3; // мягкая посадка
      // уход вверх: плашка откидывается назад, как табличка на петлях
      const leave = clamp(-r.top / Math.max(r.height, 1), 0, 1);
      const rx = (1 - e) * 24 - leave * 14 + st.y;
      const z = (1 - e) * -320 - leave * 120;
      const y = (1 - e) * 90;
      // своя перспектива у каждой плашки: глубина считается от её центра, слои не уезжают на длинной странице
      p.style.transform = `perspective(1200px) translate3d(0, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${st.x.toFixed(2)}deg)`;
      p.style.opacity = (0.25 + 0.75 * e).toFixed(3);
    }
    // склад за плашками тоже двигается с прокруткой — глубина сцены и текста работают вместе
    const max = document.documentElement.scrollHeight - H;
    onScrollProgress?.(max > 0 ? clamp(scrollY / max, 0, 1) : 0);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { refresh: collect };
}
