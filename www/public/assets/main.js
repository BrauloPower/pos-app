(() => {
  const h = document.querySelector('.hdr');
  const onS = () => h.classList.toggle('sc', scrollY > 30);
  addEventListener('scroll', onS, { passive: true }); onS();

  document.querySelector('.burger')?.addEventListener('click', () => document.body.classList.toggle('mo'));
  document.querySelectorAll('.mnav a').forEach(a => a.addEventListener('click', () => document.body.classList.remove('mo')));

  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.rv').forEach(el => io.observe(el));

  // liczniki
  const co = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, to = +el.dataset.count, dec = +(el.dataset.dec || 0), suf = el.dataset.suf || '', t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / 1600), v = to * (1 - Math.pow(1 - p, 3));
      el.textContent = v.toFixed(dec).replace('.', ',') + suf; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); co.unobserve(el);
  }), { threshold: .6 });
  document.querySelectorAll('[data-count]').forEach(el => co.observe(el));

  // zakładki cennika
  document.querySelectorAll('.tabset').forEach(ts => ts.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => {
    ts.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x === b));
    ts.querySelectorAll('.tpanel').forEach(p => p.classList.toggle('on', p.id === b.dataset.t));
  })));

  // filtr dyscyplin
  document.querySelectorAll('.dfilt').forEach(df => df.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    df.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    const f = b.dataset.f;
    document.querySelectorAll('.disc').forEach(d => d.classList.toggle('off', f !== 'all' && !d.dataset.s.split(' ').includes(f)));
  })));

  // quiz „od czego zacząć”
  const quiz = document.querySelector('.quiz');
  if (quiz) {
    const res = {
      wynik: ['Badanie wydolnościowe + opieka trenerska', 'Zaczynamy od badania NIRS, MOXY i PNOE, które pokazuje progi i limitery. Na tej podstawie trener układa plan na TrainingPeaks i prowadzi Cię do startu docelowego.', '/opiekatrenerska'],
      bol: ['Bikefitting', 'Ból kolan, pleców czy drętwienie stóp to najczęściej kwestia ustawienia. Doświadczony bikefitter dopasuje rower do Twojego ciała w ok. 3 godziny. Od 750 zł.', '/bikefitting'],
      start: ['Badanie wydolnościowe', 'Poznasz swoje progi metaboliczne, zapotrzebowanie na tlen i priorytety treningowe. Kompleksowa ocena: 450 zł.', '/badania-wydolnosciowe'],
      sila: ['Trening motoryczny', 'Siła, moc i odporność na kontuzje pod Twój sport. Trening indywidualny od 150 zł.', '/treningmotoryczny'],
      regen: ['Tlenoterapia hiperbaryczna', 'Sesja 60 minut w komorze hiperbarycznej w tym samym studiu, w którym trenujesz. 130 zł.', '/tlenoterapia-hiperbaryczna'],
      wyjazd: ['Peleton Tour', 'Wyjazdy rowerowe 2027: Majorka, Calpe, Pireneje, Alpy i Tajwan. Oferta i zapisy na stronie Peleton Tour.', 'https://tour.peleton.cc'],
    };
    quiz.querySelectorAll('.q-opts button').forEach(b => b.addEventListener('click', () => {
      quiz.querySelectorAll('.q-opts button').forEach(x => x.classList.toggle('on', x === b));
      const [t, d, u] = res[b.dataset.k], r = quiz.querySelector('.q-res');
      r.querySelector('h4').textContent = t; r.querySelector('p').textContent = d; r.querySelector('a').href = u;
      r.classList.remove('on'); void r.offsetWidth; r.classList.add('on');
    }));
  }

  // film główny: poziomy kadr na szerokich ekranach, pionowy na telefonach; bez ruchu zostaje sam plakat
  const hv = document.querySelector('video.hero-v');
  if (hv) {
    const tall = matchMedia('(max-width: 820px), (orientation: portrait)').matches;
    if (tall) hv.poster = hv.dataset.tallPoster;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      hv.src = tall ? hv.dataset.tall : hv.dataset.wide;
      hv.play().catch(() => {});
      new IntersectionObserver(es => es.forEach(e => { e.isIntersecting ? hv.play().catch(() => {}) : hv.pause(); })).observe(hv);
    }
  }

  // bikefitting: lista „co zabrać”
  document.querySelectorAll('.pack').forEach(p => {
    const boxes = [...p.querySelectorAll('input[type=checkbox]')];
    const upd = () => p.classList.toggle('done', boxes.every(b => b.checked));
    boxes.forEach(b => b.addEventListener('change', upd)); upd();
  });

  // galeria
  const lb = document.querySelector('.lb');
  if (lb) {
    document.querySelectorAll('.gal img').forEach(i => i.addEventListener('click', () => {
      lb.querySelector('img').src = i.dataset.full || i.src; lb.classList.add('on');
    }));
    lb.addEventListener('click', () => lb.classList.remove('on'));
  }

  // formularz: z data-api wysyła przez /api/kontakt, bez niego otwiera e-mail z wypełnioną wiadomością
  const qs = new URLSearchParams(location.search).get('usluga');
  document.querySelectorAll('form.f').forEach(f => {
    const sel = f.querySelector('select[name=usluga]');
    if (qs && sel) [...sel.options].forEach(o => { if (o.text === qs) sel.value = o.text; });
  });
  document.querySelectorAll('form.f').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const d = new FormData(f), s = d.get('usluga') || 'Zapytanie';
    if (d.get('www')) return;
    if ('api' in f.dataset) {
      const b = f.querySelector('button'), info = f.querySelector('p');
      b.disabled = true;
      fetch('/api/kontakt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(d)) })
        .then(async r => { if (!r.ok) throw new Error((await r.json()).blad); f.reset(); info.textContent = 'Dziękujemy, wiadomość wysłana.'; })
        .catch(() => { info.textContent = 'Nie udało się wysłać wiadomości. Zadzwoń albo napisz do nas e-mail.'; })
        .finally(() => { b.disabled = false; });
      return;
    }
    const to = s === 'Bikefitting' ? (f.dataset.mailf || f.dataset.mail) : f.dataset.mail;
    const body = `Imię i nazwisko: ${d.get('imie')}\nTelefon: ${d.get('tel')}\nE-mail: ${d.get('email')}\nUsługa: ${s}\n\n${d.get('msg') || ''}`;
    location.href = `mailto:${to}?subject=${encodeURIComponent('Strona www: ' + s)}&body=${encodeURIComponent(body)}`;
  }));

  // lekki parallax tła hero
  const hb = document.querySelector('.hero-bg');
  if (hb && matchMedia('(prefers-reduced-motion:no-preference)').matches)
    addEventListener('scroll', () => { if (scrollY < innerHeight) hb.style.translate = `0 ${scrollY * .25}px`; }, { passive: true });
})();
