(() => {
  const el = document.getElementById('rz');
  if (!el) return;
  const { uslugi, telefonicznie, ustawienia: U } = JSON.parse(document.getElementById('rez-dane').textContent);
  const q = new URLSearchParams(location.search), voucherowa = el.dataset.tryb === 'voucher';
  const $ = (s, r = el) => r.querySelector(s), $$ = (s, r = el) => [...r.querySelectorAll(s)];
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const zl = gr => (gr / 100).toLocaleString('pl-PL', { minimumFractionDigits: gr % 100 ? 2 : 0 }) + ' zł';
  const fmt = (ms, o) => new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', ...o }).format(ms);
  const dzien = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(ms); // RRRR-MM-DD
  const godz = ms => fmt(ms, { hour: '2-digit', minute: '2-digit' });
  const pelna = ms => fmt(ms, { weekday: 'long', day: 'numeric', month: 'long' });
  const trwa = m => m < 60 ? `${m} min` : `${String(m / 60).replace('.', ',')} h`;

  // W trybie próbnym rezerwacja-demo.js podstawia przykładowe odpowiedzi.
  const api = window.POS_DEMO || (async (sciezka, dane) => {
    const r = await fetch('/api' + sciezka, dane && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dane) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.blad || 'Nie udało się połączyć. Spróbuj ponownie albo zadzwoń.'), { status: r.status });
    return j;
  });
  const komunikat = e => e instanceof TypeError ? 'Brak połączenia. Sprawdź internet i spróbuj ponownie.' : e.message;

  // ------------------------------------------------------------ po powrocie z płatności
  function wynik(ref, proba = 0) {
    el.innerHTML = '<div class="rz-ok" role="status"><h2>Sprawdzamy płatność…</h2></div>';
    api(`/status?ref=${encodeURIComponent(ref)}`).then(s => {
      if (s.status === 'oczekuje' && proba < 10) return setTimeout(() => wynik(ref, proba + 1), 2000);
      const box = $('.rz-ok');
      if (s.status === 'oczekuje') box.innerHTML = '<h2>Płatność jest jeszcze przetwarzana</h2><p class="lead">Potwierdzenie wyślemy e-mailem, gdy tylko wpłata dotrze.</p>';
      else if (s.status.startsWith('anulowan')) box.innerHTML = `<h2>Płatność nie doszła do skutku</h2><p class="lead">Nic nie zostało zarezerwowane.</p><a class="btn btn-p" href="${location.pathname}">Spróbuj ponownie</a>`;
      else if (s.rodzaj === 'voucher') {
        box.innerHTML = `<h2>Voucher gotowy</h2><p class="lead">Wysłaliśmy go też na ${h(s.email)}.</p>
<div class="vc"><div class="vc-g"><div class="logo"><img src="/assets/img/logo.png" alt="" width="42" height="42"><span>Power of Science<small>Performance Lab</small></span></div><span>Voucher</span></div>
<div><h3>${h(s.nazwa)}</h3>${s.dla ? `<p class="d">Dla: ${h(s.dla)}</p>` : ''}${s.zyczenia ? `<p class="d">${h(s.zyczenia)}</p>` : ''}</div>
<div class="vc-k"><div>Kod do rezerwacji<b>${h(s.kod)}</b></div><div>Ważny do ${fmt(s.wazny_do, { day: 'numeric', month: 'long', year: 'numeric' })}<br>ul. Kustronia 12, Bielsko-Biała</div></div></div>
<div class="hero-cta"><button class="btn btn-p" type="button">Drukuj lub zapisz PDF</button><a class="btn btn-g" href="/rezerwacja">Zarezerwuj termin</a></div>`;
        $('button', box).onclick = () => print();
      } else box.innerHTML = `<h2>Termin zarezerwowany</h2><p class="lead">${h(s.nazwa)}<br><b>${pelna(s.od)}, godz. ${godz(s.od)}</b></p>
<p>Potwierdzenie i zaproszenie do kalendarza wysłaliśmy na ${h(s.email)}. Czekamy przy ul. Kustronia 12 w Bielsku-Białej.</p><div class="hero-cta"><a class="btn btn-g" href="/">Wróć na stronę główną</a></div>`;
      document.querySelector('.rz-top')?.remove();
      el.closest('.rz-sec').style.paddingTop = '150px';
      scrollTo({ top: 0, behavior: 'instant' });
    }).catch(e => { $('.rz-ok').innerHTML = `<h2>Nie udało się sprawdzić płatności</h2><p class="lead">${h(komunikat(e))}</p>`; });
  }
  if (q.get('ok')) return wynik(q.get('ok'));
  if (q.get('anulowano')) {
    api('/anuluj', { ref: q.get('anulowano') }).catch(() => {}).finally(() => stan.usluga && !voucherowa && wczytaj());
    q.delete('anulowano');
    history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : ''));
  }

  // ------------------------------------------------------------ formularz
  const form = $('form'), sum = $('.rz-sum');
  const stan = { usluga: null, start: null, voucher: null, kwota: null, blad: '', trwa: false };
  const cena = () => voucherowa && !stan.usluga ? (stan.kwota || 0) * 100 : stan.usluga ? stan.usluga.cena * 100 : 0;
  function zVouchera() { // ta sama zasada co w API: dopłata to 0 albo co najmniej 2 zł
    if (!stan.voucher) return 0;
    const z = Math.min(cena(), stan.voucher.saldo), r = cena() - z;
    return r > 0 && r < 200 ? cena() - 200 : z;
  }

  const wiersz = u => `<label class="rz-u"><input type="radio" name="usluga" value="${u.id}"><div><b>${h(u.nazwa)}</b><span>${h(u.opis)}</span></div><div class="c">${u.cena} zł<small>ok. ${trwa(u.min)}</small></div></label>`;
  function lista(cel, zTelefonem) {
    const grupy = [...new Set(uslugi.map(u => u.grupa))];
    cel.innerHTML = grupy.map(g => `<h3>${g}</h3>${uslugi.filter(u => u.grupa === g).map(wiersz).join('')}` +
      (zTelefonem ? telefonicznie.filter(t => t.grupa === g).map(t => `<a class="rz-u" href="/kontakt?usluga=${encodeURIComponent(t.temat)}"><i></i><div><b>${h(t.nazwa)}</b><span>${h(t.opis)}</span></div><div class="c">Zapytaj →</div></a>`).join('') : '')).join('');
    const g = q.get('grupa');
    if (g) $$('h3', cel).find(x => x.textContent === g)?.scrollIntoView({ block: 'center' });
  }

  function podsumowanie() {
    const u = stan.usluga, z = zVouchera(), razem = cena() - z;
    const gotowe = voucherowa ? cena() > 0 : u && stan.start;
    const poz = voucherowa
      ? [['Voucher', u ? u.nazwa : stan.kwota ? `Na kwotę ${stan.kwota} zł` : 'Wybierz usługę lub kwotę']]
      : [['Usługa', u ? u.nazwa : 'Wybierz z listy'], ['Termin', stan.start ? `${pelna(stan.start)}, godz. ${godz(stan.start)}` : u ? 'Wybierz dzień i godzinę' : '']];
    sum.innerHTML = `<h2>Podsumowanie</h2><dl>${poz.filter(p => p[1]).map(([a, b]) => `<div><dt>${a}</dt><dd>${h(b)}</dd></div>`).join('')}</dl>
${z ? `<div class="r"><span>Cena</span><span>${zl(cena())}</span></div><div class="r"><span>Voucher</span><span>−${zl(z)}</span></div>` : ''}
${cena() ? `<div class="r s"><span>Do zapłaty</span><b>${zl(razem)}</b></div>` : ''}
${gotowe ? `<button class="btn btn-p" type="button"${stan.trwa ? ' disabled' : ''}>${stan.trwa ? 'Chwileczkę…' : razem ? `Zapłać ${zl(razem)}` : 'Zarezerwuj'}</button>` : ''}
${stan.blad ? `<p class="rz-err" role="alert">${h(stan.blad)}</p>` : ''}
${gotowe && razem ? '<p class="i">BLIK, karta, Apple Pay lub Google Pay. Bezpieczną płatność obsługuje Stripe.</p>' : ''}`;
    const b = $('button', sum);
    if (b) b.onclick = wyslij;
  }

  function sprawdzPola() {
    let pierwszy = null;
    $$('input[required]', form).forEach(i => {
      const zle = !i.checkValidity() || (i.type !== 'checkbox' && !i.value.trim()) || (i.name === 'tel' && i.value.replace(/\D/g, '').length < 9);
      i.setAttribute('aria-invalid', zle);
      if (zle) pierwszy ??= i;
    });
    if (!pierwszy) return true;
    stan.blad = { imie: 'Wpisz imię i nazwisko.', email: 'Sprawdź adres e-mail.', tel: 'Sprawdź numer telefonu.', zgoda: 'Zaakceptuj regulamin.', warunek: 'Przed pierwszą sesją zadzwoń do nas. Jeśli to już za Tobą, zaznacz to pole.' }[pierwszy.name];
    podsumowanie();
    pierwszy.focus();
    return false;
  }

  async function wyslij() {
    stan.blad = '';
    if (stan.trwa || !sprawdzPola()) return;
    stan.trwa = true; podsumowanie();
    const d = Object.fromEntries(new FormData(form));
    d.zgoda = true; d.warunek = !!stan.usluga?.warunek;
    d.usluga = stan.usluga?.id;
    if (voucherowa) d.kwota = stan.kwota;
    else { d.start = stan.start; d.voucher = stan.voucher?.kod; }
    try {
      const o = await api(voucherowa ? '/voucher' : '/rezerwacja', d);
      if (o.url) { location.href = o.url; return; }
      wynik(`${o.id}.${o.token}`);
    } catch (e) {
      stan.trwa = false; stan.blad = komunikat(e);
      if (e.status === 409 && !voucherowa) { stan.start = null; wczytaj(); }
      podsumowanie();
    }
  }
  addEventListener('pageshow', e => { if (e.persisted) { stan.trwa = false; podsumowanie(); } });
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) { e.target.removeAttribute('aria-invalid'); stan.blad = ''; podsumowanie(); } });

  // ------------------------------------------------------------ voucher: usługa albo kwota
  if (voucherowa) {
    const kw = $('.rz-kw');
    kw.innerHTML = `<div class="rz-us"><h3>Kwota do wykorzystania</h3></div><div class="rz-kws">${[200, 300, 500, 1000].map(k => `<button type="button" class="rz-c" data-kw="${k}">${k} zł</button>`).join('')}
<label class="rz-inna">Inna <input type="number" inputmode="numeric" min="${U.voucher_min_zl}" max="${U.voucher_max_zl}" step="1" aria-label="Inna kwota w złotych"> zł</label></div><div class="rz-us l"></div>`;
    lista($('.l', kw), false);
    const inna = $('.rz-inna input');
    const kwota = (k, zPola) => {
      stan.kwota = k; stan.usluga = null; stan.blad = '';
      $$('input[name=usluga]').forEach(i => { i.checked = false; });
      $$('[data-kw]').forEach(b => b.classList.toggle('on', !zPola && +b.dataset.kw === k));
      if (!zPola) inna.value = '';
      podsumowanie();
    };
    $$('[data-kw]').forEach(b => { b.onclick = () => kwota(+b.dataset.kw); });
    inna.addEventListener('input', () => {
      const k = +inna.value, ok = Number.isInteger(k) && k >= U.voucher_min_zl && k <= U.voucher_max_zl;
      kwota(ok ? k : null, true);
      if (inna.value && !ok) { stan.blad = `Podaj kwotę od ${U.voucher_min_zl} do ${U.voucher_max_zl} zł.`; podsumowanie(); }
    });
    kw.addEventListener('change', e => {
      if (e.target.name !== 'usluga') return;
      stan.usluga = uslugi.find(u => u.id === e.target.value); stan.kwota = null; stan.blad = ''; inna.value = '';
      $$('[data-kw]').forEach(b => b.classList.remove('on'));
      podsumowanie();
    });
    const u = uslugi.find(x => x.id === q.get('usluga'));
    if (u) { $(`input[value="${u.id}"]`).checked = true; stan.usluga = u; }
    podsumowanie();
    return;
  }

  // ------------------------------------------------------------ rezerwacja: terminy
  const poleT = $('.rz-t'), kroki = $$('.rz-k');
  let terminy = [], miesiac = null, wybrany = null, zapytanie = 0;

  async function wczytaj() {
    const nr = ++zapytanie;
    poleT.innerHTML = '<p>Sprawdzamy wolne terminy…</p>';
    try {
      const o = await api(`/terminy?usluga=${stan.usluga.id}`);
      if (nr !== zapytanie) return;
      terminy = o.terminy;
      wybrany = terminy.length ? dzien(terminy[0]) : null;
      miesiac = wybrany?.slice(0, 7);
      rysuj();
    } catch (e) {
      if (nr !== zapytanie) return;
      poleT.innerHTML = `<p>${h(komunikat(e))}</p><button type="button" class="btn btn-g mt">Spróbuj ponownie</button>`;
      $('button', poleT).onclick = wczytaj;
    }
  }

  function rysuj() {
    if (!terminy.length) { poleT.innerHTML = '<p>Nie ma teraz wolnych terminów online na tę usługę. Zadzwoń lub napisz, znajdziemy godzinę dla Ciebie.</p>'; return; }
    const dni = new Set(terminy.map(dzien)), mies = [...new Set([...dni].map(d => d.slice(0, 7)))];
    const [r, m] = miesiac.split('-').map(Number), ile = new Date(Date.UTC(r, m, 0)).getUTCDate(), pusty = (new Date(Date.UTC(r, m - 1, 1)).getUTCDay() + 6) % 7;
    const i = mies.indexOf(miesiac);
    let siatka = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map(d => `<i>${d}</i>`).join('') + '<span></span>'.repeat(pusty);
    for (let d = 1; d <= ile; d++) {
      const k = `${miesiac}-${String(d).padStart(2, '0')}`;
      siatka += dni.has(k) ? `<button type="button" data-d="${k}" class="${k === wybrany ? 'on' : ''}" aria-pressed="${k === wybrany}" aria-label="${pelna(Date.parse(k + 'T12:00:00Z'))}">${d}</button>` : `<span>${d}</span>`;
    }
    const godziny = terminy.filter(t => dzien(t) === wybrany);
    const przyc = t => `<button type="button" class="rz-c${t === stan.start ? ' on' : ''}" data-s="${t}" aria-pressed="${t === stan.start}">`;
    const najblizsze = [...dni].slice(0, 3).map(d => terminy.find(t => dzien(t) === d));
    poleT.innerHTML = `<div class="rz-n">Najbliższe: ${najblizsze.map(t => `${przyc(t)}${fmt(t, { weekday: 'short', day: 'numeric', month: 'short' })}, ${godz(t)}</button>`).join('')}</div>
<div class="rz-cal"><div><div class="rz-m"><button type="button" data-m="-1" aria-label="Poprzedni miesiąc"${i <= 0 ? ' disabled' : ''}>←</button>${fmt(Date.UTC(r, m - 1, 15), { month: 'long', year: 'numeric' })}<button type="button" data-m="1" aria-label="Następny miesiąc"${i >= mies.length - 1 ? ' disabled' : ''}>→</button></div><div class="rz-d">${siatka}</div></div>
<div class="rz-h"><h3>${pelna(godziny[0])}</h3><div class="rz-hs">${godziny.map(t => `${przyc(t)}${godz(t)}</button>`).join('')}</div></div></div>`;
    $$('[data-d]', poleT).forEach(b => { b.onclick = () => { wybrany = b.dataset.d; rysuj(); $(`[data-d="${wybrany}"]`, poleT).focus({ preventScroll: true }); }; });
    $$('[data-m]', poleT).forEach(b => { b.onclick = () => { miesiac = mies[i + +b.dataset.m]; wybrany = [...dni].find(d => d.startsWith(miesiac)); rysuj(); }; });
    $$('[data-s]', poleT).forEach(b => { b.onclick = () => {
      stan.start = +b.dataset.s; stan.blad = ''; wybrany = dzien(stan.start); miesiac = wybrany.slice(0, 7);
      kroki[2].classList.remove('off'); kroki[2].inert = false;
      rysuj(); podsumowanie();
      $(`.rz-hs [data-s="${stan.start}"]`, poleT).focus({ preventScroll: true });
      kroki[2].scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }; });
  }

  // Po wyborze zostaje tylko wybrana usługa i przycisk „Zmień usługę”, żeby kalendarz był od razu na ekranie.
  const zmien = $('.rz-zmien');
  const zwin = tak => { $('.rz-us').classList.toggle('jedna', tak); zmien.hidden = !tak; };
  zmien.onclick = () => { zwin(false); $('.rz-us input:checked').focus(); };

  function wybierz(u, przewin) {
    stan.usluga = u; stan.start = null; stan.blad = '';
    zwin(true);
    kroki[1].classList.remove('off'); kroki[1].inert = false;
    kroki[2].classList.add('off'); kroki[2].inert = true;
    const w = $('input[name=warunek]');
    w.checked = false; w.required = !!u.warunek; w.parentElement.hidden = !u.warunek; w.nextElementSibling.textContent = u.warunek || '';
    podsumowanie(); wczytaj();
    if (przewin) kroki[0].scrollIntoView({ behavior: 'instant', block: 'start' });
  }

  kroki.slice(1).forEach(k => { k.inert = true; });
  poleT.innerHTML = '<p>Najpierw wybierz usługę.</p>';
  lista($('.rz-us'), true);
  // „click” zamiast „change”: strzałki na klawiaturze tylko przechodzą po liście, a klik w już wybraną usługę też ją zatwierdza.
  $('.rz-us').addEventListener('click', e => { if (e.target.name === 'usluga' && e.detail) wybierz(uslugi.find(u => u.id === e.target.value), true); });
  $('.rz-us').addEventListener('keydown', e => { if (e.target.name === 'usluga' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.checked = true; wybierz(uslugi.find(u => u.id === e.target.value), true); zmien.focus({ preventScroll: true }); } });

  const vp = $('.rz-v p'), vi = $('.rz-v input');
  $('.rz-v button').onclick = async () => {
    stan.voucher = null; podsumowanie();
    if (!vi.value.trim()) { vp.textContent = 'Wpisz kod z vouchera.'; return; }
    vp.textContent = 'Sprawdzamy…';
    try {
      const v = await api('/voucher/sprawdz', { kod: vi.value });
      stan.voucher = { kod: vi.value, saldo: v.saldo };
      vp.textContent = `Voucher przyjęty, do wykorzystania ${zl(v.saldo)}.`;
      podsumowanie();
    } catch (e) { vp.textContent = komunikat(e); }
  };
  vi.addEventListener('input', () => { if (stan.voucher) { stan.voucher = null; vp.textContent = ''; podsumowanie(); } });
  vi.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('.rz-v button').click(); } });

  podsumowanie();
  const u = uslugi.find(x => x.id === q.get('usluga'));
  if (u) { $(`input[value="${u.id}"]`).checked = true; wybierz(u, false); }
})();
