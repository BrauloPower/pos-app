// Formularz współpracy (/wspolpraca). Pola wspólne są w build.py, a pytania zależne od dyscypliny tutaj, w DYSCYPLINY.
// Typy pól: wiele (kilka odpowiedzi), jedno (jedna odpowiedź), tekst. To samo `id` w dwóch dyscyplinach zachowuje odpowiedź po zmianie dyscypliny.
(() => {
  const root = document.getElementById('wp');
  if (!root) return;

  const FTP = { id: 'ftp', typ: 'tekst', nazwa: 'FTP lub moc na progu', ph: 'np. 285 W, test w październiku' };
  const LICENCJA = { id: 'licencja', typ: 'jedno', nazwa: 'Poziom startów', opcje: ['Nie startuję', 'Amator', 'Masters z licencją', 'Junior lub młodszy', 'U23 lub elita'] };
  const N_ROWER = ['Miernik mocy', 'Trenażer z pomiarem mocy', 'Pas do pomiaru tętna', 'Licznik rowerowy GPS'];
  const N_BIEG = ['Zegarek GPS', 'Pas do pomiaru tętna', 'Czujnik mocy biegowej, np. Stryd', 'Bieżnia mechaniczna'];
  const BASEN = { id: 'basen', typ: 'jedno', nazwa: 'Dostęp do basenu', opcje: ['25 m', '50 m', 'Oba', 'Nie mam'] };
  const APLIKACJE = ['TrainingPeaks', 'WKO5', 'intervals.icu', 'Garmin Connect', 'Strava'];
  const WIRTUALNE = ['Zwift', 'MyWhoosh', 'TrainerRoad'];

  const DYSCYPLINY = {
    'Kolarstwo szosowe': {
      opis: 'Wyścigi, czasówki, gran fondo',
      cel: 'np. top 10 w swojej kategorii na mistrzostwach Polski Masters, FTP z 270 na 300 W',
      start: 'np. Tatra Road Race',
      osiagniecia: 'np. miejsca na wyścigach, czasy na podjazdach, najlepsza moc z 5 i 20 minut',
      pytania: [
        { id: 'szosa_starty', typ: 'wiele', nazwa: 'Do czego chcesz się przygotować?', opcje: ['Wyścigi ze startu wspólnego', 'Jazda na czas', 'Wyścigi górskie', 'Etapówki', 'Gran fondo i maratony', 'Lepsza forma, bez startów'] },
        LICENCJA,
        { id: 'szosa_slabe', typ: 'wiele', nazwa: 'Co chcesz poprawić?', opcje: ['Podjazdy', 'Jazda na progu', 'Sprint', 'Skoki i zmiany tempa', 'Wytrzymałość na długich trasach', 'Jazda w grupie'] },
      ],
      wyniki: [FTP, { id: 'szosa_km', typ: 'tekst', nazwa: 'Kilometry w ostatnim roku', ph: 'np. 9000 km' }],
      sprzet: [...N_ROWER, 'Rower czasowy'], aplikacje: [...APLIKACJE, ...WIRTUALNE],
    },
    'Kolarstwo MTB': {
      opis: 'XC, maratony, enduro',
      cel: 'np. ukończyć cały cykl maratonów MTB i wejść do pierwszego sektora',
      start: 'np. Bike Maraton, etapówka w Beskidach',
      osiagniecia: 'np. miejsca w cyklach XC i XCM, ukończone etapówki, sektor startowy',
      pytania: [
        { id: 'mtb_starty', typ: 'wiele', nazwa: 'Do czego chcesz się przygotować?', opcje: ['XCO', 'Maratony XCM', 'Etapówki', 'Enduro', 'Downhill', 'Lepsza forma, bez startów'] },
        LICENCJA,
        { id: 'mtb_slabe', typ: 'wiele', nazwa: 'Co chcesz poprawić?', opcje: ['Start i pierwsze minuty', 'Długie podjazdy', 'Powtarzalność mocnych zrywów', 'Technika zjazdu', 'Wytrzymałość', 'Siła'] },
      ],
      wyniki: [FTP, { id: 'mtb_teren', typ: 'tekst', nazwa: 'Ile razy w tygodniu jeździsz w terenie?', ph: 'np. 2 razy, reszta szosa i trenażer' }],
      sprzet: [...N_ROWER, 'Drugi rower do treningu, np. szosa'], aplikacje: [...APLIKACJE, ...WIRTUALNE],
    },
    'Gravel i ultra': {
      opis: 'Wyścigi gravelowe, bikepacking',
      cel: 'np. ukończyć ultramaraton 500 km poniżej 30 godzin',
      start: 'np. kwalifikacje do mistrzostw świata gravel, ultramaraton',
      osiagniecia: 'np. ukończone ultra, miejsca w wyścigach gravelowych, najdłuższa trasa',
      pytania: [
        { id: 'gravel_starty', typ: 'wiele', nazwa: 'Do czego chcesz się przygotować?', opcje: ['Wyścigi do 100 km', 'Wyścigi 100–200 km', 'Ultra powyżej 200 km', 'Bikepacking i wyprawy', 'Lepsza forma, bez startów'] },
        LICENCJA,
        { id: 'gravel_slabe', typ: 'wiele', nazwa: 'Co chcesz poprawić?', opcje: ['Wytrzymałość', 'Moc na progu', 'Jedzenie i picie na trasie', 'Jazda w nocy', 'Technika w terenie', 'Pozycja i komfort'] },
      ],
      wyniki: [FTP, { id: 'gravel_dlugo', typ: 'tekst', nazwa: 'Najdłuższa trasa bez noclegu', ph: 'np. 320 km w 13 godzin' }],
      sprzet: [...N_ROWER, 'Drugi rower do treningu, np. szosa'], aplikacje: [...APLIKACJE, ...WIRTUALNE],
    },
    'Kolarstwo torowe': {
      opis: 'Sprint i konkurencje średnie',
      cel: 'np. medal mistrzostw Polski na 4 km na dochodzenie',
      start: 'np. mistrzostwa Polski na torze',
      osiagniecia: 'np. medale, czasy na 200 m, 1 km i 4 km',
      pytania: [
        { id: 'tor_konk', typ: 'wiele', nazwa: 'Twoje konkurencje', opcje: ['Sprint', 'Keirin', '1 km', 'Wyścig na dochodzenie', 'Scratch i punktowy', 'Omnium', 'Madison'] },
        LICENCJA,
        { id: 'tor_dostep', typ: 'jedno', nazwa: 'Jak często trenujesz na torze?', opcje: ['Co tydzień', 'Kilka razy w miesiącu', 'Na zgrupowaniach', 'Dopiero zaczynam'] },
      ],
      wyniki: [{ id: 'tor_czasy', typ: 'tekst', nazwa: 'Najlepsze czasy', ph: 'np. 200 m 10,9 s, 4 km 4:35' }, { id: 'tor_moc', typ: 'tekst', nazwa: 'Moc maksymalna i FTP', ph: 'np. 1450 W, FTP 310 W' }],
      sprzet: [...N_ROWER, 'Rower torowy', 'Dostęp do siłowni'], aplikacje: [...APLIKACJE, ...WIRTUALNE],
    },
    'Triathlon': {
      opis: 'Od 1/8 do pełnego dystansu',
      cel: 'np. 1/2 IM poniżej 5 godzin albo pierwszy start na dystansie olimpijskim',
      start: 'np. Ironman 70.3 Warszawa',
      osiagniecia: 'np. ukończone starty z czasami, miejsca w kategorii wiekowej',
      pytania: [
        { id: 'tri_dystans', typ: 'wiele', nazwa: 'Na jaki dystans się przygotowujesz?', opcje: ['1/8 IM', 'Sprint', '1/4 IM', 'Olimpijski', '1/2 IM (70.3)', 'Pełny IM', 'Jeszcze nie wiem'] },
        { id: 'tri_staz', typ: 'jedno', nazwa: 'Twoje starty w triathlonie', opcje: ['Jeszcze żadnego', '1–3 starty', '4–10 startów', 'Ponad 10 startów'] },
        { id: 'tri_slabe', typ: 'wiele', nazwa: 'Co chcesz poprawić?', opcje: ['Pływanie', 'Rower', 'Bieg', 'Bieg po rowerze', 'Strefa zmian', 'Jedzenie na trasie'] },
      ],
      wyniki: [
        { id: 'plyw_1500', typ: 'tekst', nazwa: 'Pływanie, 1500 m lub tempo na 100 m', ph: 'np. 28:30 albo 1:55 /100 m' }, FTP,
        { id: 'bieg_10', typ: 'tekst', nazwa: 'Bieg na 10 km', ph: 'np. 45:20' },
        { id: 'tri_czas', typ: 'tekst', nazwa: 'Najlepszy wynik w triathlonie', ph: 'np. 1/4 IM 2:25' }, BASEN,
      ],
      sprzet: ['Zegarek multisport', 'Miernik mocy', 'Trenażer z pomiarem mocy', 'Pas do pomiaru tętna', 'Licznik rowerowy GPS', 'Rower triathlonowy (TT)', 'Pianka'], aplikacje: [...APLIKACJE, ...WIRTUALNE],
    },
    'Bieganie': {
      opis: 'Ulica, bieżnia, góry i ultra',
      cel: 'np. maraton poniżej 3:15 albo pierwszy bieg górski na 50 km',
      start: 'np. Maraton Warszawski, Bieg Ultra Granią Tatr',
      osiagniecia: 'np. ukończone maratony i ultra, miejsca w kategorii wiekowej',
      pytania: [
        { id: 'bieg_dystans', typ: 'wiele', nazwa: 'Na jaki dystans się przygotowujesz?', opcje: ['5 km', '10 km', 'Półmaraton', 'Maraton', 'Biegi górskie', 'Ultra', 'Bieżnia', 'Lepsza forma, bez startów'] },
        { id: 'bieg_dni', typ: 'jedno', nazwa: 'Ile razy w tygodniu biegasz?', opcje: ['1–2', '3–4', '5–6', '7 i więcej'] },
        { id: 'bieg_slabe', typ: 'wiele', nazwa: 'Co chcesz poprawić?', opcje: ['Szybkość', 'Tempo progowe', 'Wytrzymałość', 'Technika biegu', 'Podbiegi i zbiegi', 'Siła i stabilizacja'] },
      ],
      wyniki: [
        { id: 'bieg_5', typ: 'tekst', nazwa: 'Rekord na 5 km', ph: 'np. 21:40' }, { id: 'bieg_10', typ: 'tekst', nazwa: 'Bieg na 10 km', ph: 'np. 45:20' },
        { id: 'bieg_pol', typ: 'tekst', nazwa: 'Półmaraton', ph: 'np. 1:39:00' }, { id: 'bieg_mar', typ: 'tekst', nazwa: 'Maraton', ph: 'np. 3:31:00' },
        { id: 'bieg_km', typ: 'tekst', nazwa: 'Średnio kilometrów w tygodniu', ph: 'np. 45 km' },
      ],
      sprzet: [...N_BIEG, 'Dostęp do stadionu', 'Dostęp do siłowni'], aplikacje: APLIKACJE,
    },
    'Pływanie': {
      opis: 'Basen i wody otwarte',
      cel: 'np. 1500 m kraulem poniżej 24 minut albo 5 km w wodach otwartych',
      start: 'np. mistrzostwa Polski Masters, maraton pływacki',
      osiagniecia: 'np. rekordy życiowe, medale, ukończone maratony pływackie',
      pytania: [
        { id: 'plyw_gdzie', typ: 'wiele', nazwa: 'Do czego chcesz się przygotować?', opcje: ['Sprint 50–100 m', 'Średnie 200–400 m', 'Długie 800–1500 m', 'Wody otwarte', 'Lepsza forma, bez startów'] },
        { id: 'plyw_styl', typ: 'wiele', nazwa: 'Twoje style', opcje: ['Kraul', 'Grzbiet', 'Żabka', 'Motylek', 'Zmienny'] },
        { id: 'plyw_dni', typ: 'jedno', nazwa: 'Ile razy w tygodniu pływasz?', opcje: ['1–2', '3–4', '5 i więcej'] },
      ],
      wyniki: [
        { id: 'plyw_100', typ: 'tekst', nazwa: 'Najlepszy czas na 100 m', ph: 'np. kraul 1:12' }, { id: 'plyw_400', typ: 'tekst', nazwa: 'Czas na 400 m', ph: 'np. 6:05' },
        { id: 'plyw_1500', typ: 'tekst', nazwa: 'Pływanie, 1500 m lub tempo na 100 m', ph: 'np. 28:30 albo 1:55 /100 m' }, BASEN,
      ],
      sprzet: ['Zegarek z pomiarem na basenie', 'Pomiar tętna w wodzie', 'Łapki i płetwy', 'Metronom pływacki', 'Pianka', 'Dostęp do siłowni'], aplikacje: APLIKACJE,
    },
    'Inna dyscyplina': {
      opis: 'Napisz, co trenujesz',
      cel: 'np. przygotowanie do sezonu startowego, lepsza wydolność w drugiej połowie meczu',
      start: 'np. mistrzostwa, liga, najważniejszy bieg sezonu',
      osiagniecia: 'np. miejsca, medale, rekordy, poziom rozgrywek',
      pytania: [
        { id: 'inna_nazwa', typ: 'tekst', nazwa: 'Jaka to dyscyplina?', ph: 'np. narciarstwo biegowe, skitury, wioślarstwo', wymagane: true, lista: ['Narciarstwo biegowe', 'Skitury', 'Wioślarstwo', 'Piłka nożna', 'Sporty motorowe', 'Sporty walki', 'Crossfit i sporty siłowe', 'Duathlon', 'Hyrox'] },
        { id: 'inna_poziom', typ: 'jedno', nazwa: 'Poziom startów', opcje: ['Nie startuję', 'Amator', 'Klub lub liga', 'Kadra lub zawodowstwo'] },
        { id: 'inna_slabe', typ: 'wiele', nazwa: 'Co chcesz poprawić?', opcje: ['Wytrzymałość', 'Szybkość', 'Siła i moc', 'Technika', 'Regeneracja między startami'] },
      ],
      wyniki: [{ id: 'inna_wyniki', typ: 'tekst', nazwa: 'Najważniejsze wyniki w liczbach', ph: 'np. czasy, dystanse, wyniki testów' }],
      sprzet: ['Zegarek GPS', 'Pas do pomiaru tętna', 'Miernik mocy', 'Ergometr lub trenażer', 'Dostęp do siłowni'], aplikacje: APLIKACJE,
    },
  };

  const KLUCZ = 'pos-wspolpraca', $ = (s, o = root) => o.querySelector(s), $$ = (s, o = root) => [...o.querySelectorAll(s)];
  const f = $('form'), kroki = $$('.wp-k'), postep = $$('.wp-s li'), blad = $('.wp-err'), wstecz = $('.wp-w'), dalej = $('.wp-d');
  const el = (tag, wl = {}, ...dzieci) => { const e = Object.assign(document.createElement(tag), wl); e.append(...dzieci); return e; };
  let odp = {}, krok = 0, dalejDo = 0, wysylka = false;
  try { odp = JSON.parse(sessionStorage.getItem(KLUCZ)) || {}; } catch { /* brak dostępu do pamięci karty */ }

  // ---------------------------------------------------------------- rysowanie
  const wybory = (nazwaPola, legenda, opcje, typ) => {
    const fs = el('fieldset', { className: 'wp-c' }, el('legend', { textContent: legenda }));
    opcje.forEach(o => fs.append(el('label', {}, el('input', { type: typ, name: nazwaPola, value: o }), el('span', { textContent: o }))));
    return fs;
  };
  const pole = p => {
    if (p.typ !== 'tekst') return wybory(p.id, p.nazwa, p.opcje, p.typ === 'wiele' ? 'checkbox' : 'radio');
    const i = el('input', { name: p.id, placeholder: p.ph, maxLength: 200, required: !!p.wymagane, autocomplete: 'off' });
    const l = el('label', {}, p.nazwa, i);
    if (p.lista) { i.setAttribute('list', p.id + '_l'); l.append(el('datalist', { id: p.id + '_l' }, ...p.lista.map(value => el('option', { value })))); }
    return l;
  };

  const siatka = $('.wp-dys');
  Object.entries(DYSCYPLINY).forEach(([n, d]) => siatka.append(el('label', {}, el('input', { type: 'radio', name: 'dyscyplina', value: n, required: true }), el('span', {}, el('b', { textContent: n }), el('small', { textContent: d.opis })))));

  function dopasuj() {
    const n = odp.dyscyplina?.[0], d = DYSCYPLINY[n];
    if (!d) return;
    $('[data-d=pytania]').replaceChildren(...d.pytania.map(pole));
    // pola tekstowe najpierw, żeby wybór pod nimi nie rozbijał siatki
    $('[data-d=wyniki]').replaceChildren(...[...d.wyniki].sort((a, b) => (a.typ !== 'tekst') - (b.typ !== 'tekst')).map(pole));
    $('[data-d=sprzet]').replaceChildren(wybory('sprzet', 'Czym mierzysz i na czym trenujesz?', d.sprzet, 'checkbox'), wybory('aplikacje', 'Z jakich aplikacji korzystasz?', d.aplikacje, 'checkbox'));
    ['cel', 'start', 'osiagniecia'].forEach(p => { f.elements[p].placeholder = d[p]; });
    $$('[data-d=nazwa]').forEach(e => { e.textContent = n === 'Inna dyscyplina' ? 'Twoja dyscyplina' : n; });
    wpisz();
  }

  // ---------------------------------------------------------------- odpowiedzi
  const wpisz = () => [...f.elements].forEach(e => {
    const v = e.name && odp[e.name];
    if (!v?.length || e.name === 'zgoda' || e.name === 'www') return;
    if (e.type === 'radio' || e.type === 'checkbox') e.checked = v.includes(e.value); else e.value = v[0];
  });
  function zbierz() {
    const stare = { ...odp };
    const nazwy = new Set([...f.elements].map(e => e.name).filter(n => n && n !== 'zgoda' && n !== 'www')), d = new FormData(f);
    nazwy.forEach(n => { odp[n] = d.getAll(n).map(x => x.trim()).filter(Boolean); });
    // sprzęt zaznaczony przy innej dyscyplinie czeka, aż zawodnik do niej wróci
    ['sprzet', 'aplikacje'].forEach(n => {
      const tu = $$(`[name=${n}]`).map(e => e.value);
      if (tu.length) odp[n].push(...(stare[n] || []).filter(v => !tu.includes(v)));
    });
    try { sessionStorage.setItem(KLUCZ, JSON.stringify(odp)); } catch { /* bez zapisu też działa */ }
  }
  const w = id => (odp[id] || []).join(', ');

  function pomocnicze() {
    ['godziny1', 'godziny2'].forEach(n => {
      const h = Number(w(n)), i = $(`[data-h=${n}]`), t = (h / 52).toLocaleString('pl-PL', { maximumFractionDigits: 1 });
      i.textContent = !w(n) || !h ? '' : h < 50 ? `To tylko ${t} h tygodniowo. Wpisz sumę z całego roku.` : `Średnio ${t} h tygodniowo`;
    });
    const mial = w('trener') === 'Tak';
    $('.wp-tr').hidden = !mial;
  }

  // ---------------------------------------------------------------- kroki
  function pokaz(n, fokus = true) {
    krok = n; dalejDo = Math.max(dalejDo, n); blad.textContent = '';
    kroki.forEach((k, i) => { k.hidden = i !== n; });
    postep.forEach((li, i) => {
      li.className = i === n ? 'on' : i < n ? 'ok' : '';
      const b = $('button', li); b.disabled = i > dalejDo || i === n;
      if (i === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
    wstecz.hidden = n === 0;
    $('span', dalej).textContent = n < kroki.length - 1 ? 'Dalej' : 'api' in f.dataset ? 'Wyślij zgłoszenie' : 'Przygotuj zgłoszenie';
    if (n === kroki.length - 1) podsumuj();
    if (fokus) { $('h2', kroki[n]).focus({ preventScroll: true }); $('.wp-s').scrollIntoView({ block: 'start', behavior: 'instant' }); }
  }
  function sprawdz(n) {
    $$('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
    const zle = [...kroki[n].querySelectorAll('input,textarea,select')].filter(e => !e.checkValidity() || (e.required && e.type !== 'checkbox' && !e.value.trim()));
    if (!zle.length) return true;
    zle.forEach(e => e.setAttribute('aria-invalid', 'true'));
    const e = zle[0];
    blad.textContent = e.dataset.blad && (e.type === 'radio' || e.value) ? e.dataset.blad : e.name === 'dyscyplina' ? 'Wybierz dyscyplinę.' : e.name === 'zgoda' ? 'Zaznacz zgodę na kontakt.' : 'Uzupełnij zaznaczone pola.';
    e.focus();
    return false;
  }

  // ---------------------------------------------------------------- treść zgłoszenia
  function sekcje() {
    const d = DYSCYPLINY[w('dyscyplina')], pola = l => l.map(p => [p.nazwa, w(p.id)]);
    const z = n => d[n].filter(v => odp[n]?.includes(v)).join(', ');
    const h = n => w(n) && `${w(n)} h`;
    return [
      ['Dyscyplina i cele', [['Dyscyplina', w('dyscyplina')], ...pola(d.pytania), ['Główny cel', w('cel')], ['Najważniejszy start', w('start')], ['Czas na trening w tygodniu', w('dostepnosc')]]],
      ['Historia i osiągnięcia', [['Trenuje od roku', w('rok')], ['Godziny, ostatnie 12 miesięcy', h('godziny1')], ['Godziny, wcześniejsze 12 miesięcy', h('godziny2')], ['Historia treningowa', w('historia')],
        ['Współpraca z trenerem', w('trener')], ['Jak wyglądała', w('trener') === 'Tak' ? w('trener_opis') : ''], ['Osiągnięcia', w('osiagniecia')], ...pola(d.wyniki)]],
      ['Narzędzia', [['Sprzęt', z('sprzet')], ['Aplikacje', z('aplikacje')], ['Modele i inne', w('sprzet_inne')]]],
    ].map(([t, l]) => [t, l.filter(([, v]) => v)]).filter(([, l]) => l.length);
  }
  const tresc = () => [`Pakiet: ${w('pakiet')}\nStart współpracy: ${w('od_kiedy') || 'nie podano'}\nLista rezerwowa: ${w('rezerwa')}`, ...sekcje().map(([t, l]) => `${t.toUpperCase()}\n${l.map(([k, v]) => `${k}: ${v}`).join('\n')}`)].join('\n\n');

  function podsumuj() {
    $('.wp-p').replaceChildren(...sekcje().map(([t, l], i) => {
      const zmien = el('button', { type: 'button', textContent: 'Zmień' });
      zmien.setAttribute('aria-label', `Zmień: ${t}`);
      zmien.onclick = () => pokaz(i + 1);
      return el('div', {}, el('h3', {}, t, zmien), el('dl', {}, ...l.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])));
    }));
  }

  // ---------------------------------------------------------------- wysyłka
  const mailto = () => `mailto:${f.dataset.mail}?subject=${encodeURIComponent(`Współpraca: ${w('dyscyplina')}, ${w('imie')}`)}&body=${encodeURIComponent(pelna())}`;
  const pelna = () => `Imię i nazwisko: ${w('imie')}\nE-mail: ${w('email')}\n${w('tel') ? `Telefon: ${w('tel')}\n` : ''}${tresc()}`;
  function koniec(wyslane) {
    const e = $(wyslane ? '.wp-ok' : '.wp-got');
    f.hidden = true; $('.wp-s').hidden = true; e.hidden = false;
    if (!wyslane) {
      $('a.btn', e).href = mailto(); $('textarea', e).value = pelna();
      $('button.kop', e).onclick = async ev => {
        const t = $('textarea', e);
        try { await navigator.clipboard.writeText(t.value); } catch { t.select(); document.execCommand('copy'); }
        ev.target.textContent = 'Skopiowano';
      };
      $('button.pop', e).onclick = () => { f.hidden = false; $('.wp-s').hidden = false; e.hidden = true; pokaz(krok); };
    } else { try { sessionStorage.removeItem(KLUCZ); } catch { /* nic do usunięcia */ } }
    $('h2', e).focus({ preventScroll: true }); root.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
  async function wyslij() {
    if (f.elements.www.value) return;
    if (!('api' in f.dataset)) { koniec(false); location.href = mailto(); return; }
    wysylka = dalej.disabled = true;
    try {
      const r = await fetch('/api/kontakt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ imie: w('imie'), email: w('email'), tel: w('tel'), usluga: `Opieka trenerska, ${w('dyscyplina')}`, msg: tresc() }) });
      if (!r.ok) throw new Error(r.status);
      koniec(true);
    } catch { koniec(false); $('.wp-got .lead').textContent = 'Nie udało się wysłać zgłoszenia ze strony. Wyślij je e-mailem, odpowiedzi są już w wiadomości.'; }
    wysylka = dalej.disabled = false;
  }

  // ---------------------------------------------------------------- start
  f.addEventListener('input', e => {
    e.target.removeAttribute('aria-invalid');
    blad.textContent = '';
    const zmiana = e.target.name === 'dyscyplina';
    if (!zmiana) $$(`[name="${CSS.escape(e.target.name)}"][aria-invalid]`).forEach(x => x.removeAttribute('aria-invalid'));
    zbierz(); if (zmiana) dopasuj(); pomocnicze();
  });
  f.addEventListener('submit', e => {
    e.preventDefault();
    if (wysylka || !sprawdz(krok)) return;
    zbierz();
    if (krok < kroki.length - 1) pokaz(krok + 1); else wyslij();
  });
  wstecz.onclick = () => pokaz(krok - 1);
  // do przodu tylko przez poprawnie wypełnione kroki
  postep.forEach((li, i) => { $('button', li).onclick = () => { for (let k = krok; k < i; k++) if (!sprawdz(k)) { const t = blad.textContent; pokaz(k); blad.textContent = t; sprawdz(k); return; } pokaz(i); }; });

  f.elements.rok.max = new Date().getFullYear();
  const pakiet = new URLSearchParams(location.search).get('pakiet');
  if (pakiet && [...f.elements.pakiet.options].some(o => o.value === pakiet)) odp.pakiet = [pakiet];
  wpisz(); dopasuj(); pomocnicze(); pokaz(0, false);
  root.classList.add('js');
})();
