// Tryb próbny: przykładowe terminy i udawana płatność, bez serwera. Nie jest dołączany, gdy strona powstaje z REZERWACJE=live.
(() => {
  const { uslugi, grupy, ustawienia: U } = JSON.parse(document.getElementById('rez-dane').textContent);
  const zapisane = {};
  // terminy podane przez studio: [od, do, godziny dla dni tygodnia]; 6 stycznia i 29 marca 2027 to święta
  const OKRESY = [
    ['2027-01-03', '2027-02-14', { 1: ['9:00', '12:30'], 2: ['9:00', '14:30'], 3: ['9:00', '12:30'], 4: ['9:00', '14:30'], 5: ['9:00', '12:30', '16:00'] }],
    ['2027-03-01', '2027-03-31', { 1: ['9:00', '12:30'], 2: ['9:00', '12:30', '16:00'], 3: ['9:00', '12:30'], 4: ['9:00', '12:30', '16:00'], 5: ['9:00', '12:30', '16:00'] }],
  ];
  const WOLNE_OD_PRACY = ['2027-01-06', '2027-03-29'];
  const blad = t => { throw new Error(t); };
  const kod = 'POS-TEST-2027-DEMO';

  function terminy(u) {
    const wynik = [], odKiedy = Date.now() + U.wyprzedzenie_h * 36e5;
    for (const [od, doo, dni] of OKRESY)
      for (let d = new Date(`${od}T00:00`); d <= new Date(`${doo}T00:00`); d.setDate(d.getDate() + 1)) {
        if (WOLNE_OD_PRACY.some(x => +new Date(`${x}T00:00`) === +d)) continue;
        for (const g of dni[d.getDay()] || []) {
          const [h, m] = g.split(':'), t = new Date(d).setHours(h, m);
          for (const x of u.min <= U.krotka_wizyta_min ? [t, t + U.krotka_wizyta_min * 6e4] : [t]) if (x >= odKiedy) wynik.push(x);
        }
      }
    // rezerwacje zrobione w tej próbie też zajmują czas
    const zajete = Object.values(zapisane).filter(z => z.od), [gg, mm] = (u.start_do || '24:00').split(':');
    return wynik.filter(t => t <= new Date(t).setHours(gg, mm) && !zajete.some(z => z.od < t + u.min * 6e4 && z.do > t));
  }

  function zaplac(kwota) {
    return new Promise((ok, nie) => {
      const d = document.createElement('dialog');
      d.className = 'demo-pay';
      d.innerHTML = `<h2>Płatność próbna</h2><p>W działającej wersji otworzy się tu strona Stripe z BLIK-iem i kartą, na kwotę <b>${(kwota / 100).toLocaleString('pl-PL')} zł</b>.</p><button class="btn btn-p">Udaj, że zapłacono</button><button class="btn btn-g">Wróć</button>`;
      d.style.cssText = 'margin:auto;max-width:420px;width:calc(100% - 40px);padding:32px;border:0;border-radius:20px;background:#112b57;color:#fff';
      d.querySelector('h2').style.cssText = 'font-size:28px;margin-bottom:14px';
      d.querySelectorAll('button').forEach(b => { b.style.cssText = 'width:100%;justify-content:center;margin-top:12px'; });
      d.querySelector('p').style.marginBottom = '12px';
      document.body.append(d); d.showModal();
      const koniec = f => { d.remove(); f(); };
      d.querySelector('.btn-p').onclick = () => koniec(ok);
      d.querySelector('.btn-g').onclick = () => koniec(() => nie(new Error('Płatność przerwana. Możesz spróbować ponownie.')));
      d.oncancel = () => koniec(() => nie(new Error('Płatność przerwana. Możesz spróbować ponownie.')));
    });
  }

  window.POS_DEMO = async (sciezka, d) => {
    await new Promise(r => setTimeout(r, 250));
    const url = new URL(sciezka, 'https://demo.invalid');
    const u = uslugi.find(x => x.id === (d?.usluga || url.searchParams.get('usluga')));
    if (url.pathname === '/terminy') return { terminy: terminy(u) };
    if (url.pathname === '/status') return zapisane[url.searchParams.get('ref')] || blad('To była wersja próbna.');
    if (url.pathname === '/voucher/sprawdz') return d.kod.toUpperCase().trim() === kod ? { nazwa: 'Voucher próbny', saldo: 30000 } : blad(`Nie znaleźliśmy takiego vouchera. W wersji próbnej wpisz ${kod}.`);
    if (url.pathname === '/studio/voucher') {
      if (d.kod.toUpperCase().trim() !== kod) blad(`Nie znaleźliśmy takiego vouchera. W wersji próbnej wpisz ${kod}.`);
      return { kod, nazwa: 'Voucher próbny', saldo: 30000 - (d.kwota || 0), wazny_do: Date.now() + 200 * 864e5 };
    }
    if (url.pathname === '/anuluj') return {};
    const id = String(Date.now());
    if (url.pathname === '/rezerwacja') {
      const cena = u.cena * 100, voucher = d.voucher ? Math.min(cena, 30000) : 0, teraz = Math.max(0, (u.cena > U.zadatek_powyzej_zl ? U.zadatek_zl * 100 : cena) - voucher);
      if (teraz) await zaplac(teraz);
      zapisane[`${id}.demo`] = { rodzaj: 'rezerwacja', status: 'oplacona', nazwa: u.nazwa, od: d.start, do: d.start + u.min * 6e4, email: d.email, na_miejscu: cena - voucher - teraz, zabierz: grupy.find(g => g.nazwa === u.grupa).zabierz };
    } else {
      const kwota = u ? u.cena : d.kwota, w = new Date();
      w.setMonth(w.getMonth() + U.voucher_miesiace);
      await zaplac(kwota * 100);
      zapisane[`${id}.demo`] = { rodzaj: 'voucher', status: 'oplacony', nazwa: u ? u.nazwa : `Voucher na ${kwota} zł`, kwota: kwota * 100, kod, dla: d.rodzaj === 'imienny' ? d.dla : '', zyczenia: d.zyczenia, wazny_do: w.getTime(), email: d.email };
    }
    return { ok: true, id, token: 'demo' };
  };
})();
