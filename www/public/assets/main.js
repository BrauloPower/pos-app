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
    const el = e.target, to = +el.dataset.count, suf = el.dataset.suf || '', t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / 1600), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
      el.textContent = v + suf; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step); co.unobserve(el);
  }), { threshold: .6 });
  document.querySelectorAll('[data-count]').forEach(el => co.observe(el));

  // zakładki cennika
  document.querySelectorAll('.tabs').forEach(tb => tb.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    tb.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    document.querySelectorAll('.tpanel').forEach(p => p.classList.toggle('on', p.id === b.dataset.t));
  })));

  // quiz „od czego zacząć”
  const quiz = document.querySelector('.quiz');
  if (quiz) {
    const res = {
      wynik: ['Badanie wydolnościowe + opieka trenerska', 'Zaczynamy od badania z NIRS i ergospirometrią, które wyznacza Twoje strefy. Na tej podstawie trener układa plan i prowadzi Cię do startu docelowego.', '/opiekatrenerska'],
      bol: ['Bike fitting premium', 'Ból kolan, pleców czy drętwienie stóp to najczęściej kwestia ustawienia. Fizjoterapeuta sportowy dopasuje rower do Twojego ciała w ok. 3 godziny.', '/bikefitting'],
      start: ['Badanie wydolnościowe', 'Poznasz swoje progi, VO2max i strefy treningowe. Dostaniesz raport z zaleceniami, nawet jeśli dopiero zaczynasz.', '/badania-wydolnosciowe'],
      sila: ['Trening motoryczny', 'Siła i stabilizacja pod kolarstwo, bieg i pływanie: mniej kontuzji, więcej mocy. Indywidualnie w studiu.', '/trening-motoryczny'],
      wyjazd: ['POS Bike Camp', 'Calpe, Majorka, Pireneje z Tour de France. Wyjazdy z trenerami i pełnym wsparciem technicznym.', '/bikecamp'],
    };
    quiz.querySelectorAll('.q-opts button').forEach(b => b.addEventListener('click', () => {
      quiz.querySelectorAll('.q-opts button').forEach(x => x.classList.toggle('on', x === b));
      const [t, d, u] = res[b.dataset.k], r = quiz.querySelector('.q-res');
      r.querySelector('h4').textContent = t; r.querySelector('p').textContent = d; r.querySelector('a').href = u;
      r.classList.remove('on'); void r.offsetWidth; r.classList.add('on');
    }));
  }

  // galeria
  const lb = document.querySelector('.lb');
  if (lb) {
    document.querySelectorAll('.gal img').forEach(i => i.addEventListener('click', () => {
      lb.querySelector('img').src = i.dataset.full || i.src; lb.classList.add('on');
    }));
    lb.addEventListener('click', () => lb.classList.remove('on'));
  }

  // formularz: na razie otwiera e-mail z wypełnioną wiadomością
  document.querySelectorAll('form.f').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const d = new FormData(f), s = d.get('usluga') || 'Zapytanie';
    const body = `Imię i nazwisko: ${d.get('imie')}\nTelefon: ${d.get('tel')}\nE-mail: ${d.get('email')}\nUsługa: ${s}\n\n${d.get('msg') || ''}`;
    location.href = `mailto:${f.dataset.mail}?subject=${encodeURIComponent('Strona www: ' + s)}&body=${encodeURIComponent(body)}`;
  }));

  // lekki parallax tła hero
  const hb = document.querySelector('.hero-bg');
  if (hb && matchMedia('(prefers-reduced-motion:no-preference)').matches)
    addEventListener('scroll', () => { if (scrollY < innerHeight) hb.style.translate = `0 ${scrollY * .25}px`; }, { passive: true });
})();
