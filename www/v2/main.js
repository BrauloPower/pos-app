(() => {
  const $ = id => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pl = (v, d = 0) => v.toFixed(d).replace('.', ',');

  // ---------- nagłówek ----------
  const hdr = $('hdr'), burger = $('burger');
  const onScroll = () => hdr.classList.toggle('sc', scrollY > 24);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const setMenu = open => {
    hdr.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
  };
  burger.addEventListener('click', () => setMenu(!hdr.classList.contains('open')));
  $('mnav').addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });

  // ---------- model przykładowego testu stopniowanego ----------
  // Dane poglądowe: progi przy 210 W i 290 W. Na stronie opisane jako przykład.
  const P0 = 100, P1 = 400, VT1 = 210, VT2 = 290;
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (p, pts) => {             // interpolacja po odcinkach z wygładzeniem
    for (let i = 1; i < pts.length; i++) if (p <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return lerp(y0, y1, (p - x0) / (x1 - x0));
    }
    return pts[pts.length - 1][1];
  };
  const smooth = (f, p) => (f(p - 14) + 2 * f(p) + f(p + 14)) / 4;
  const hrRaw = p => seg(p, [[60, 84], [100, 98], [210, 138], [290, 164], [360, 180], [400, 185], [440, 187]]);
  const voRaw = p => seg(p, [[60, 14], [100, 19.5], [210, 36.5], [290, 49], [360, 58], [400, 60.5], [440, 61]]);
  const smRaw = p => seg(p, [[60, 71], [100, 70], [210, 63], [290, 47], [360, 27], [400, 19], [440, 16]]);
  const hr = p => smooth(hrRaw, p), vo = p => smooth(voRaw, p), sm = p => smooth(smRaw, p);

  // ---------- wykres SVG ----------
  const svg = $('chart'), NS = 'http://www.w3.org/2000/svg';
  const small = svg.clientWidth < 520, W = small ? 400 : 720, H = small ? 360 : 480, L = small ? 6 : 16, R = L, T = 34, B = 40;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const x = p => L + (p - P0) / (P1 - P0) * (W - L - R);
  const yN = (v, lo, hi) => H - B - (v - lo) / (hi - lo) * (H - T - B);
  const yHr = v => yN(v, 60, 195), yVo = v => yN(v, 5, 80), ySm = v => yN(v, 5, 80);
  const el = (n, a, txt) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (txt != null) e.textContent = txt; svg.appendChild(e); return e; };
  const path = (f, y) => { let d = ''; for (let p = P0; p <= P1; p += 5) d += (d ? 'L' : 'M') + x(p).toFixed(1) + ' ' + y(f(p)).toFixed(1); return d; };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const INK = css('--ink'), BLUE = css('--blue'), DEEP = css('--blue-deep'), SIG = css('--signal'), LINE = css('--line');

  // pasma stref
  [[P0, VT1, .05], [VT1, VT2, .11], [VT2, P1, .18]].forEach(([a, b, o]) =>
    el('rect', { x: x(a), y: T, width: x(b) - x(a), height: H - T - B, fill: BLUE, opacity: o }));
  // oś mocy
  for (let p = 100; p <= 400; p += small ? 100 : 50) {
    el('line', { x1: x(p), x2: x(p), y1: H - B, y2: H - B + 6, stroke: LINE });
    el('text', { x: x(p), y: H - B + 22, 'text-anchor': p === 100 ? 'start' : p === 400 ? 'end' : 'middle' }, p + ' W');
  }
  el('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: INK, 'stroke-width': 1.5 });
  // progi
  [[VT1, 'Próg 1'], [VT2, 'Próg 2']].forEach(([p, t]) => {
    el('line', { x1: x(p), x2: x(p), y1: T - 8, y2: H - B, stroke: SIG, 'stroke-width': 1.5, 'stroke-dasharray': '5 5' });
    el('text', { x: x(p) + 7, y: T - 12, style: `fill:${SIG};font-weight:600` }, small ? t : t + ' · ' + p + ' W');
  });
  // krzywe
  el('path', { d: path(sm, ySm) + `L${x(P1)} ${H - B}L${x(P0)} ${H - B}Z`, fill: BLUE, opacity: .1 });
  el('path', { d: path(sm, ySm), fill: 'none', stroke: BLUE, 'stroke-width': 3.5, 'stroke-linecap': 'round' });
  el('path', { d: path(vo, yVo), fill: 'none', stroke: DEEP, 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  el('path', { d: path(hr, yHr), fill: 'none', stroke: INK, 'stroke-width': 2.5, 'stroke-linecap': 'round' });
  // kursor
  const cur = el('line', { y1: T, y2: H - B, stroke: INK, 'stroke-width': 1 });
  const dots = [[sm, ySm, BLUE], [vo, yVo, DEEP], [hr, yHr, INK]].map(([f, y, c]) => [f, y, el('circle', { r: 6.5, fill: '#fff', stroke: c, 'stroke-width': 3 })]);

  const ZONES = [
    ['Poniżej pierwszego progu', 'Strefa tlenowa', 'Mięsień dostaje tyle tlenu, ile zużywa, a oddech jest spokojny. Tu budujesz bazę i możesz pracować godzinami.'],
    ['Między progami', 'Tempo i praca progowa', 'Natlenienie mięśnia zaczyna spadać, a oddech wyraźnie przyspiesza. W tym zakresie budujesz wytrzymałość na tempo wyścigowe.'],
    ['Powyżej drugiego progu', 'Wysoka intensywność', 'Mięsień zużywa więcej tlenu, niż dostaje, więc SmO₂ szybko spada. Taki wysiłek utrzymasz tylko przez kilka minut.'],
  ];
  const range = $('pw'), zone = $('zone');
  const draw = p => {
    const h = hr(p), v = vo(p), s = sm(p);
    cur.setAttribute('x1', x(p)); cur.setAttribute('x2', x(p));
    dots.forEach(([f, y, c]) => { c.setAttribute('cx', x(p)); c.setAttribute('cy', y(f(p))); });
    $('ro-w').textContent = Math.round(p);
    $('ro-hr').textContent = $('lv-hr').textContent = Math.round(h);
    $('ro-vo').textContent = $('lv-vo').textContent = pl(v, 1);
    $('ro-smo').textContent = $('lv-smo').textContent = Math.round(s);
    range.style.setProperty('--p', (p - P0) / (P1 - P0) * 100 + '%');
    const z = p < VT1 ? 0 : p < VT2 ? 1 : 2;
    if (zone.dataset.z != z + 1) {
      zone.dataset.z = z + 1;
      $('zone-tag').textContent = ZONES[z][0]; $('zone-h').textContent = ZONES[z][1]; $('zone-p').textContent = ZONES[z][2];
    }
  };
  let touched = false;
  range.addEventListener('input', () => { touched = true; draw(+range.value); });
  // przeciąganie bezpośrednio po wykresie
  const fromPointer = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const p = Math.max(P0, Math.min(P1, P0 + (px - L) / (W - L - R) * (P1 - P0)));
    touched = true; range.value = Math.round(p / 5) * 5; draw(+range.value);
  };
  svg.addEventListener('pointerdown', e => { fromPointer(e); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => { if (e.buttons) fromPointer(e); });
  draw(+range.value);

  // jedno wejście: kursor przejeżdża przez test, gdy wykres pojawi się na ekranie
  if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => {
      if (!es[0].isIntersecting) return; io.disconnect();
      const t0 = performance.now(), D = 2600;
      const step = t => {
        if (touched) return;
        const k = Math.min(1, (t - t0) / D), u = Math.min(1, k / .62), v = Math.max(0, (k - .62) / .38);
        const p = k < .62 ? lerp(100, 360, 1 - Math.pow(1 - u, 3)) : lerp(360, 240, v * v * (3 - 2 * v));
        range.value = Math.round(p); draw(p);
        if (k < 1) requestAnimationFrame(step); else { range.value = 240; draw(240); }
      };
      requestAnimationFrame(step);
    }, { threshold: .45 });
    io.observe(svg);
  }

  // ---------- usługi: podgląd zdjęcia w każdym z trzech filarów ----------
  document.querySelectorAll('.svc-g').forEach(g => {
    const im = g.querySelector('.svc-ph img'), svcs = [...g.querySelectorAll('.svc')];
    const pickSvc = a => {
      if (a.classList.contains('on')) return;
      svcs.forEach(s => s.classList.toggle('on', s === a));
      im.classList.add('sw');
      setTimeout(() => { im.src = a.dataset.img; im.classList.remove('sw'); }, 160);
    };
    svcs.forEach(a => { new Image().src = a.dataset.img; a.addEventListener('mouseenter', () => pickSvc(a)); a.addEventListener('focus', () => pickSvc(a)); });
  });

  // ---------- od czego zacząć ----------
  const RES = {
    wynik: ['Badanie wydolnościowe + opieka trenerska', 'Zaczynamy od badania NIRS, MOXY i PNOE, które pokazuje progi i limitery. Na tej podstawie trener układa plan na TrainingPeaks i prowadzi Cię do startu docelowego.', '/opiekatrenerska'],
    bol: ['Bikefitting', 'Ból kolan, pleców czy drętwienie stóp to najczęściej kwestia ustawienia. Doświadczony bikefitter dopasuje rower do Twojego ciała w około 3 godziny. Od 750 zł.', '/bikefitting'],
    start: ['Badanie wydolnościowe', 'Poznasz swoje progi metaboliczne, zapotrzebowanie na tlen i priorytety treningowe. Kompleksowa ocena: 450 zł.', '/badania-wydolnosciowe'],
    sila: ['Trening motoryczny', 'Siła, moc i odporność na kontuzje pod Twój sport. Trening indywidualny od 150 zł.', '/treningmotoryczny'],
    regen: ['Tlenoterapia hiperbaryczna', 'Sesja 60 minut w komorze hiperbarycznej w tym samym studiu, w którym trenujesz. 130 zł.', '/tlenoterapia-hiperbaryczna'],
    wyjazd: ['Peleton Tour', 'Wyjazdy rowerowe 2027: Majorka, Calpe, Pireneje, Alpy i Tajwan. Oferta i zapisy na stronie Peleton Tour.', 'https://tour.peleton.cc'],
  };
  const pick = $('pick'), pr = $('pick-r');
  pick.addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    pick.querySelectorAll('.chip').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); });
    const [h, p, u] = RES[b.dataset.k];
    $('pick-h').textContent = h; $('pick-p').textContent = p; $('pick-a').href = u;
    pr.classList.remove('sw'); void pr.offsetWidth; pr.classList.add('sw');
  });

  // ---------- galeria studia ----------
  const gal = $('gal');
  const move = dir => {
    const figs = [...gal.children], left = gal.scrollLeft, pad = parseFloat(getComputedStyle(gal).paddingLeft);
    const pos = figs.map(f => f.offsetLeft - pad);
    const target = dir > 0 ? pos.find(v => v > left + 8) : [...pos].reverse().find(v => v < left - 8);
    gal.scrollTo({ left: target ?? (dir > 0 ? gal.scrollWidth : 0), behavior: reduce ? 'auto' : 'smooth' });
  };
  $('gal-prev').addEventListener('click', () => move(-1));
  $('gal-next').addEventListener('click', () => move(1));
  gal.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { e.preventDefault(); move(1); } if (e.key === 'ArrowLeft') { e.preventDefault(); move(-1); } });

  // ---------- filtr dyscyplin ----------
  const filt = $('filt');
  filt.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    filt.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    const f = b.dataset.f;
    document.querySelectorAll('#disc li').forEach(li => li.classList.toggle('off', f !== 'all' && !li.dataset.s.split(' ').includes(f)));
  });

  // ---------- podgląd projektu: podstrony jeszcze nie istnieją w tej wersji ----------
  const live = /(^|\.)powerofscience\.pl$/.test(location.hostname);
  if (!live) {
    const toast = $('toast'); let tm;
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href^="/"]'); if (!a) return;
      e.preventDefault();
      toast.textContent = 'To podgląd strony głównej. Podstrony w tym stylu powstaną po akceptacji projektu.';
      toast.classList.add('on'); clearTimeout(tm); tm = setTimeout(() => toast.classList.remove('on'), 3200);
    });
  }
})();
