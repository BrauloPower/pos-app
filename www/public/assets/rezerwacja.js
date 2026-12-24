(() => {
  const el = document.getElementById('rz');
  if (!el) return;
  const { uslugi, grupy, telefonicznie, ustawienia: U } = JSON.parse(document.getElementById('rez-dane').textContent);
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
<div><h3>${h(s.nazwa)}</h3><p class="d">${s.dla ? `Voucher imienny dla: ${h(s.dla)}` : 'Voucher bezimienny'}</p>${s.zyczenia ? `<p class="d">${h(s.zyczenia)}</p>` : ''}</div>
<div class="vc-k"><div>Kod do rezerwacji<b>${h(s.kod)}</b></div><div>Ważny do ${fmt(s.wazny_do, { day: 'numeric', month: 'long', year: 'numeric' })}<br>ul. Kustronia 12, Bielsko-Biała</div></div></div>
<div class="hero-cta"><button class="btn btn-p" type="button">Drukuj lub zapisz PDF</button><a class="btn btn-g" href="/rezerwacja">Zarezerwuj termin</a></div>`;
        $('button', box).onclick = () => print();
      } else box.innerHTML = `<h2>Termin zarezerwowany</h2><p class="lead">${h(s.nazwa)}<br><b>${pelna(s.od)}, godz. ${godz(s.od)}</b>${s.na_miejscu ? `<br>Do zapłaty na miejscu: ${zl(s.na_miejscu)}` : ''}</p>
<p>Potwierdzenie i zaproszenie do kalendarza wysłaliśmy na ${h(s.email)}. Czekamy przy ul. Kustronia 12 w Bielsku-Białej.</p>${s.zabierz ? `<p class="rz-zab"><b>Co zabrać</b>${h(s.zabierz)}</p>` : ''}<div class="hero-cta"><a class="btn btn-g" href="/">Wróć na stronę główną</a></div>`;
      document.querySelector('.rz-top')?.remove();
      el.closest('.rz-sec').style.paddingTop = '150px';
      scrollTo({ top: 0, behavior: 'instant' });
    }).catch(e => { $('.rz-ok').innerHTML = `<h2>Nie udało się sprawdzić płatności</h2><p class="lead">${h(komunikat(e))}</p>`; });
  }
  if (q.get('ok')) return wynik(q.get('ok'));
  if (q.get('anulowano')) {
    api('/anuluj', { ref: q.get('anulowano') }).catch(() => {}).finally(() => window.dispatchEvent(new Event('rez-zwolniono')));
    q.delete('anulowano');
    history.replaceState(null, '', location.pathname + (q.size ? `?${q}` : ''));
  }

  // ------------------------------------------------------------ wspólne dla rezerwacji i vouchera
  const form = $('form');
  const wiersz = u => `<label class="rz-u"><input type="radio" name="usluga" value="${u.id}"><div><b>${h(u.nazwa)}${u.polecane ? '<em>Polecane</em>' : ''}</b><span>${h(u.opis)}</span></div><div class="c">${u.cena} zł<small>ok. ${trwa(u.min)}</small></div></label>`;
  form.addEventListener('submit', e => e.preventDefault());

  /** Zaznacza błędne pola w danej części formularza. Zwraca komunikat albo pusty tekst. */
  function bledy(czesc) {
    let pierwszy = null;
    $$('input[required]', czesc).forEach(i => {
      const zle = !i.checkValidity() || (i.type !== 'checkbox' && !i.value.trim()) || (i.name === 'tel' && i.value.replace(/\D/g, '').length < 9);
      i.setAttribute('aria-invalid', zle);
      if (zle) pierwszy ??= i;
    });
    pierwszy?.focus();
    return pierwszy ? { rower1: 'Wybierz rodzaj roweru.', rower2: 'Wybierz rodzaj drugiego roweru.', rodzaj: 'Wybierz voucher imienny albo bezimienny.', dla: 'Wpisz, dla kogo jest voucher.', imie: 'Wpisz imię i nazwisko.', email: 'Sprawdź adres e-mail.', tel: 'Sprawdź numer telefonu.', zgoda: 'Zaakceptuj regulamin.', szybko: 'Wizyta wypada przed upływem 14 dni, więc zaznacz prośbę o wykonanie usługi w tym czasie.', warunek: 'Przed pierwszą sesją zadzwoń do nas. Jeśli to już za Tobą, zaznacz to pole.' }[pierwszy.name] : '';
  }
  form.addEventListener('input', e => { if (e.target.getAttribute('aria-invalid') === 'true' && e.target.checkValidity()) $$(`[name="${e.target.name}"]`, form).forEach(i => i.removeAttribute('aria-invalid')); });

  async function wyslij(sciezka, dodatkowe) {
    const o = await api(sciezka, { ...Object.fromEntries(new FormData(form)), zgoda: true, ...dodatkowe });
    if (o.url) location.href = o.url; else wynik(`${o.id}.${o.token}`);
  }

  voucherowa ? voucher() : rezerwacja();

  // ------------------------------------------------------------ voucher: usługa albo kwota
  function voucher() {
    const sum = $('.rz-sum'), kw = $('.rz-kw');
    const stan = { usluga: null, kwota: null, blad: '', trwa: false };
    function rysuj() {
      const u = stan.usluga, razem = u ? u.cena : stan.kwota;
      sum.innerHTML = `<h2>Podsumowanie</h2><dl><div><dt>Voucher</dt><dd>${u ? h(u.nazwa) : razem ? `Na kwotę ${razem} zł` : 'Wybierz usługę lub kwotę'}</dd></div></dl>
${razem ? `<div class="r s"><span>Do zapłaty</span><b>${zl(razem * 100)}</b></div><button class="btn btn-p" type="button"${stan.trwa ? ' disabled' : ''}>${stan.trwa ? 'Chwileczkę…' : `Zapłać ${zl(razem * 100)}`}</button>` : ''}
${stan.blad ? `<p class="rz-err" role="alert">${h(stan.blad)}</p>` : ''}
${razem ? '<p class="i">BLIK, karta, Apple Pay lub Google Pay. Bezpieczną płatność obsługuje Stripe.</p>' : ''}`;
      const b = $('button', sum);
      if (b) b.onclick = async () => {
        stan.blad = bledy(form);
        if (stan.blad) return rysuj();
        stan.trwa = true; rysuj();
        try { await wyslij('/voucher', { usluga: u?.id, kwota: stan.kwota }); } catch (e) { stan.trwa = false; stan.blad = komunikat(e); rysuj(); }
      };
    }
    addEventListener('pageshow', e => { if (e.persisted) { stan.trwa = false; rysuj(); } });

    kw.innerHTML = `<div class="rz-us"><h3>Kwota do wykorzystania</h3></div><div class="rz-kws">${[200, 300, 500, 1000].map(k => `<button type="button" class="rz-c" data-kw="${k}">${k} zł</button>`).join('')}
<label class="rz-inna">Inna <input type="number" inputmode="numeric" min="${U.voucher_min_zl}" max="${U.voucher_max_zl}" step="1" aria-label="Inna kwota w złotych"> zł</label></div>
<div class="rz-us l">${grupy.map(g => `<h3>${g.nazwa}</h3>${uslugi.filter(u => u.grupa === g.nazwa).map(wiersz).join('')}`).join('')}</div>`;
    $('.rz-ro').addEventListener('change', e => { const im = e.target.value === 'imienny'; form.dla.required = im; form.dla.parentElement.hidden = !im; });
    const inna = $('.rz-inna input');
    const kwota = (k, zPola) => {
      stan.kwota = k; stan.usluga = null; stan.blad = '';
      $$('input[name=usluga]').forEach(i => { i.checked = false; });
      $$('[data-kw]').forEach(b => b.classList.toggle('on', !zPola && +b.dataset.kw === k));
      if (!zPola) inna.value = '';
      rysuj();
    };
    $$('[data-kw]').forEach(b => { b.onclick = () => kwota(+b.dataset.kw); });
    inna.addEventListener('input', () => {
      const k = +inna.value, ok = Number.isInteger(k) && k >= U.voucher_min_zl && k <= U.voucher_max_zl;
      kwota(ok ? k : null, true);
      if (inna.value && !ok) { stan.blad = `Podaj kwotę od ${U.voucher_min_zl} do ${U.voucher_max_zl} zł.`; rysuj(); }
    });
    kw.addEventListener('change', e => {
      if (e.target.name !== 'usluga') return;
      stan.usluga = uslugi.find(u => u.id === e.target.value); stan.kwota = null; stan.blad = ''; inna.value = '';
      $$('[data-kw]').forEach(b => b.classList.remove('on'));
      rysuj();
    });
    const u = uslugi.find(x => x.id === q.get('usluga'));
    if (u) { $(`input[value="${u.id}"]`).checked = true; stan.usluga = u; }
    rysuj();
    if (u) $('.rz-ro').closest('.rz-k').scrollIntoView({ behavior: 'instant', block: 'start' }); // usługa już wybrana
  }

  // ------------------------------------------------------------ rezerwacja krok po kroku
  function rezerwacja() {
    const kroki = $$('.wz-f>section'), pasek = $$('.wz-s button'), err = $('.wz-f>.rz-err');
    const dalej = $('.wz-d'), wstecz = $('.wz-w'), kwota = $('.wz-c'), poleT = $('.rz-t'), strzalka = dalej.innerHTML;
    const stan = { krok: 0, grupa: null, usluga: null, start: null, voucher: null, trwa: false };
    let terminy = [], miesiac = null, wybrany = null, zapytanie = 0;

    const cena = () => stan.usluga ? stan.usluga.cena * 100 : 0;
    const naZadatek = () => cena() > U.zadatek_powyzej_zl * 100;
    function kwoty() { // ta sama zasada co podzialKwoty w API
      const c = cena();
      let voucher = Math.min(c, stan.voucher?.saldo || 0), teraz = Math.max(0, (naZadatek() ? U.zadatek_zl * 100 : c) - voucher);
      if (teraz > 0 && teraz < 200) { teraz = 200; voucher = Math.min(voucher, c - teraz); }
      return { voucher, teraz, potem: c - voucher - teraz };
    }
    const online = () => !!grupy.find(g => g.nazwa === stan.grupa)?.online;
    const rowery = () => $$('.wz-r input:checked').map(i => i.value);
    const blad = t => { err.textContent = t || ''; };
    const krotki = t => `${fmt(t, { weekday: 'short', day: 'numeric', month: 'short' })}, ${godz(t)}`;

    function odswiez() {
      const k = stan.krok, gotowe = [stan.grupa, stan.usluga, stan.start, k > 3, false];
      kroki.forEach((s, i) => { s.hidden = i !== k; });
      pasek.forEach((b, i) => {
        b.disabled = i >= k || stan.trwa;
        b.parentElement.className = i < k ? 'ok' : i === k ? 'on' : '';
        i === k ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current');
        $('span', b).textContent = i < k ? [stan.grupa, stan.usluga?.nazwa, stan.start && krotki(stan.start), form.imie.value][i] || '' : '';
      });
      wstecz.hidden = !k; wstecz.disabled = stan.trwa;
      kwota.innerHTML = cena() && k > 1 && online() ? `<span>${kwoty().potem ? `Cena ${zl(cena())}, teraz` : 'Do zapłaty'}</span><b>${zl(kwoty().teraz)}</b>` : '';
      dalej.hidden = k < 1 || (k === 2 && !online());
      document.querySelector('.rz-help').toggleAttribute('hidden', k === 2 && !online()); // telefon i formularz są już w kroku
      dalej.disabled = stan.trwa || (k < 3 && !gotowe[k]);
      if (k < 4) dalej.innerHTML = strzalka;
      else dalej.textContent = stan.trwa ? 'Chwileczkę…' : kwoty().teraz ? `Zapłać ${zl(kwoty().teraz)}` : 'Zarezerwuj';
      if (k === 4) { const s = form.szybko; s.required = stan.start - Date.now() < 14 * 864e5; s.closest('label').hidden = !s.required; }
      if (k === 4) $('.wz-o').textContent = `Najpóźniej ${U.zmiana_h} godzin przed wizytą możesz przenieść ją na inny termin albo zmienić usługę i termin.${naZadatek() ? ' Przy późniejszym odwołaniu zadatek nie podlega zwrotowi.' : ''} Masz też 14 dni na odstąpienie od umowy zawartej online.`;
      if (k === 4) $('.wz-p dl').innerHTML = [['Usługa', stan.usluga.nazwa], ...(rowery().length ? [['Rower', rowery().join(' + ')]] : []), ['Termin', `${pelna(stan.start)}, ${godz(stan.start)}–${godz(stan.start + stan.usluga.min * 6e4)}`], ['Miejsce', 'ul. Kustronia 12, Bielsko-Biała'],
        ['Dane', `${form.imie.value}, ${form.email.value}, ${form.tel.value}`], ['Cena', zl(cena())], ...(kwoty().voucher ? [['Voucher', `−${zl(kwoty().voucher)}`]] : []),
        ...(kwoty().potem ? [...(kwoty().teraz ? [['Zadatek teraz', zl(kwoty().teraz)]] : []), ['Na miejscu', zl(kwoty().potem)]] : [])]
        .map(([a, b]) => `<div><dt>${a}</dt><dd>${h(b)}</dd></div>`).join('');
    }
    function idz(k, cicho) {
      stan.krok = k; blad(); odswiez();
      if (cicho) return;
      $('h2', kroki[k]).focus({ preventScroll: true });
      $('.wz-s').scrollIntoView({ behavior: 'instant', block: 'start' });
    }

    // 1. rodzaj
    function grupa(nazwa) {
      if (stan.grupa !== nazwa) { stan.usluga = null; stan.start = null; }
      stan.grupa = nazwa;
      $$('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === nazwa));
      $('.rz-us').innerHTML = uslugi.filter(u => u.grupa === nazwa).map(wiersz).join('') +
        telefonicznie.filter(t => t.grupa === nazwa).map(t => `<a class="rz-u" href="/kontakt?usluga=${encodeURIComponent(t.temat)}"><i></i><div><b>${h(t.nazwa)}</b><span>${h(t.opis)}</span></div><div class="c">Zapytaj →</div></a>`).join('');
      if (stan.usluga) $(`.rz-us input[value="${stan.usluga.id}"]`).checked = true;
    }
    $$('[data-g]').forEach(b => { b.onclick = () => { grupa(b.dataset.g); idz(1); }; });

    // 2. usługa: kliknięcie od razu prowadzi do terminów, klawiatura wybiera strzałkami i zatwierdza „Dalej”
    function usluga(u) {
      if (stan.usluga !== u) {
        const r = u.rowery || [];
        $('.wz-r').innerHTML = r.map((opcje, i) => `<fieldset><legend>${r.length > 1 ? ['Pierwszy rower', 'Drugi rower'][i] : 'Rodzaj roweru'}</legend>${opcje.map(o => `<label><input type="radio" name="rower${i + 1}" value="${h(o)}" required${opcje.length === 1 ? ' checked' : ''}><span>${h(o)}</span></label>`).join('')}</fieldset>`).join('');
        stan.usluga = u; stan.start = null; wczytaj();
        const v = $('.wz-v a'); v.href = `/voucher?usluga=${u.id}`; v.textContent = `Kup voucher za ${u.cena} zł`;
      }
      const w = form.warunek;
      if (w.nextElementSibling.textContent !== (u.warunek || '')) w.checked = false;
      w.required = !!u.warunek; w.parentElement.hidden = !u.warunek; w.nextElementSibling.textContent = u.warunek || '';
      odswiez();
    }
    $('.rz-us').addEventListener('change', e => usluga(uslugi.find(u => u.id === e.target.value)));
    $('.rz-us').addEventListener('click', e => { if (e.target.name === 'usluga' && e.pointerType) setTimeout(() => idz(2)); });

    // 3. termin
    async function wczytaj() {
      const nr = ++zapytanie;
      terminy = [];
      $('.wz-th').textContent = online() ? 'Wybierz termin' : 'Umów termin';
      if (!online()) {
        const tel = document.querySelector('.rz-help-b a');
        poleT.innerHTML = `<h3>${h(stan.usluga.nazwa)}, ${stan.usluga.cena} zł</h3><p>Na tę usługę umawiamy telefonicznie lub przez formularz.</p><div class="hero-cta"><a class="btn btn-p" href="${tel.href}">${h(tel.textContent)}</a><a class="btn btn-g" href="/kontakt?usluga=${encodeURIComponent(stan.usluga.temat)}">Napisz przez formularz</a></div>`;
        return;
      }
      poleT.innerHTML = '<p>Sprawdzamy wolne terminy…</p>';
      try {
        const o = await api(`/terminy?usluga=${stan.usluga.id}`);
        if (nr !== zapytanie) return;
        terminy = o.terminy;
        wybrany = null;
        miesiac = terminy.length ? dzien(terminy[0]).slice(0, 7) : null;
        rysuj();
      } catch (e) {
        if (nr !== zapytanie) return;
        poleT.innerHTML = `<p>${h(komunikat(e))}</p><button type="button" class="btn btn-g mt">Spróbuj ponownie</button>`;
        $('button', poleT).onclick = wczytaj;
      }
    }
    addEventListener('rez-zwolniono', () => stan.usluga && wczytaj());

    function rysuj() {
      if (!terminy.length) { poleT.innerHTML = '<p>Nie ma teraz wolnych terminów online na tę usługę. Zadzwoń lub napisz, znajdziemy godzinę dla Ciebie.</p>'; return; }
      const dni = [...new Set(terminy.map(dzien))], mies = [...new Set(dni.map(d => d.slice(0, 7)))], i = mies.indexOf(miesiac);
      const [r, m] = miesiac.split('-').map(Number), ile = new Date(Date.UTC(r, m, 0)).getUTCDate(), pusty = (new Date(Date.UTC(r, m - 1, 1)).getUTCDay() + 6) % 7;
      let siatka = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map(d => `<i>${d}</i>`).join('') + '<span></span>'.repeat(pusty);
      for (let d = 1; d <= ile; d++) {
        const k = `${miesiac}-${String(d).padStart(2, '0')}`;
        siatka += dni.includes(k) ? `<button type="button" data-d="${k}" class="${k === wybrany ? 'on' : ''}" aria-pressed="${k === wybrany}" aria-label="${pelna(Date.parse(k + 'T12:00:00Z'))}">${d}</button>` : `<span>${d}</span>`;
      }
      const przyc = (t, tekst) => `<button type="button" class="rz-c${t === stan.start ? ' on' : ''}" data-s="${t}" aria-pressed="${t === stan.start}">${tekst}</button>`;
      poleT.innerHTML = `<div class="rz-m"><button type="button" data-m="-1" aria-label="Poprzedni miesiąc"${i <= 0 ? ' disabled' : ''}>←</button>${fmt(Date.UTC(r, m - 1, 15), { month: 'long', year: 'numeric' })}<button type="button" data-m="1" aria-label="Następny miesiąc"${i >= mies.length - 1 ? ' disabled' : ''}>→</button></div><div class="rz-d">${siatka}</div>
<div class="rz-h">${wybrany ? `<h3>${pelna(Date.parse(wybrany + 'T12:00:00Z'))}</h3><div class="rz-hs">${terminy.filter(t => dzien(t) === wybrany).map(t => przyc(t, `${godz(t)}<small>do ${godz(t + stan.usluga.min * 6e4)}</small>`)).join('')}</div>`
        : `<h3>Najbliższy wolny termin</h3><div class="rz-hs n">${przyc(terminy[0], `${pelna(terminy[0])}, ${godz(terminy[0])}`)}</div>`}</div>`;
      $$('[data-d]', poleT).forEach(b => { b.onclick = () => {
        wybrany = b.dataset.d;
        if (stan.start && dzien(stan.start) !== wybrany) { stan.start = null; odswiez(); }
        rysuj(); $(`[data-d="${wybrany}"]`, poleT).focus({ preventScroll: true });
        $('.rz-hs').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }; });
      $$('[data-m]', poleT).forEach(b => { b.onclick = () => { miesiac = mies[i + +b.dataset.m]; wybrany = null; stan.start = null; odswiez(); rysuj(); $(`[data-m="${b.dataset.m}"]`, poleT).focus({ preventScroll: true }); }; });
      $$('[data-s]', poleT).forEach(b => { b.onclick = () => { stan.start = +b.dataset.s; wybrany = dzien(stan.start); rysuj(); idz(3); }; });
    }

    // 5. voucher
    const vp = $('.rz-v p'), vi = form.voucher;
    $('.rz-v button').onclick = async () => {
      stan.voucher = null; odswiez();
      if (!vi.value.trim()) { vp.textContent = 'Wpisz kod z vouchera.'; return; }
      vp.textContent = 'Sprawdzamy…';
      try {
        const v = await api('/voucher/sprawdz', { kod: vi.value });
        stan.voucher = { kod: vi.value, saldo: v.saldo };
        vp.textContent = `Voucher przyjęty, do wykorzystania ${zl(v.saldo)}.`;
      } catch (e) { vp.textContent = komunikat(e); }
      odswiez();
    };
    vi.addEventListener('input', () => { if (stan.voucher) { stan.voucher = null; vp.textContent = ''; odswiez(); } });

    async function zaplac() {
      if (stan.trwa) return;
      const b = bledy(kroki[4]);
      if (b) return blad(b);
      stan.trwa = true; blad(); odswiez();
      try {
        await wyslij('/rezerwacja', { usluga: stan.usluga.id, start: stan.start, voucher: stan.voucher?.kod, warunek: form.warunek.checked, szybko: form.szybko.checked });
      } catch (e) {
        stan.trwa = false;
        if (e.status === 409) { stan.start = null; wczytaj(); idz(2); } else odswiez();
        blad(komunikat(e));
      }
    }
    addEventListener('pageshow', e => { if (e.persisted) { stan.trwa = false; odswiez(); } });

    dalej.onclick = () => {
      if (stan.krok === 4) return zaplac();
      if (stan.krok === 3) { const b = bledy(kroki[3]); if (b) return blad(b); }
      idz(stan.krok + 1);
    };
    wstecz.onclick = () => idz(stan.krok - 1);
    pasek.forEach((b, i) => { b.onclick = () => idz(i); });
    form.addEventListener('input', () => blad());
    form.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault();
      if (e.target === vi) $('.rz-v button').click(); else if (!dalej.disabled && stan.krok < 4) dalej.click();
    });

    const u = uslugi.find(x => x.id === q.get('usluga')), g = grupy.find(x => x.nazwa === (u?.grupa || q.get('grupa')));
    if (g) grupa(g.nazwa);
    if (u) { $(`.rz-us input[value="${u.id}"]`).checked = true; usluga(u); }
    idz(u ? 2 : g ? 1 : 0, true);
  }
})();
