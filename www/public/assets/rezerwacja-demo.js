// Tryb próbny: przykładowe terminy i udawana płatność, bez serwera. Nie jest dołączany, gdy strona powstaje z REZERWACJE=live.
(() => {
  const { uslugi, grupy, ustawienia: U } = JSON.parse(document.getElementById('rez-dane').textContent);
  const zapisane = {};
  const GODZINY = { maciej: { 1: [9, 17], 2: [12, 19], 4: [9, 17], 5: [9, 14], 6: [9, 13] }, michal: { 1: [15, 19], 3: [9, 17], 5: [10, 16] }, komora: { 1: [8, 19], 2: [8, 19], 3: [8, 19], 4: [8, 19], 5: [8, 17] } };
  const blad = t => { throw new Error(t); };
  const kod = 'POS-TEST-2027-DEMO';

  function terminy(u) {
    const wynik = [], start = new Date(); start.setHours(0, 0, 0, 0);
    for (let i = 1; i <= U.horyzont_dni; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i);
      const g = GODZINY[u.kalendarz][d.getDay()];
      if (!g || ['12-24', '12-25', '12-26', '01-01', '01-06'].includes(`${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`) || d.getTime() < Date.now() + U.wyprzedzenie_h * 36e5 - 864e5) continue;
      for (let m = g[0] * 60; m + u.min <= g[1] * 60; m += U.krok_min) {
        const t = new Date(d); t.setMinutes(m);
        if ((i * 7 + Math.floor(m / 60) * 5) % 3) wynik.push(t.getTime()); // część godzin „zajęta”
      }
    }
    return wynik;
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
    if (url.pathname === '/anuluj') return {};
    const id = String(Date.now());
    if (url.pathname === '/rezerwacja') {
      const cena = u.cena * 100, voucher = d.voucher ? Math.min(cena, 30000) : 0, teraz = Math.max(0, (u.cena > U.zaliczka_powyzej_zl ? U.zaliczka_zl * 100 : cena) - voucher);
      if (teraz) await zaplac(teraz);
      zapisane[`${id}.demo`] = { rodzaj: 'rezerwacja', status: 'oplacona', nazwa: u.nazwa, od: d.start, email: d.email, na_miejscu: cena - voucher - teraz, zabierz: grupy.find(g => g.nazwa === u.grupa).zabierz };
    } else {
      const kwota = u ? u.cena : d.kwota, w = new Date();
      w.setMonth(w.getMonth() + U.voucher_miesiace);
      await zaplac(kwota * 100);
      zapisane[`${id}.demo`] = { rodzaj: 'voucher', status: 'oplacony', nazwa: u ? u.nazwa : `Voucher na ${kwota} zł`, kwota: kwota * 100, kod, dla: d.rodzaj === 'imienny' ? d.dla : '', zyczenia: d.zyczenia, wazny_do: w.getTime(), email: d.email };
    }
    return { ok: true, id, token: 'demo' };
  };
})();
