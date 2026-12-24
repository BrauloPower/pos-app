// Rozliczanie voucherów przez prowadzących (/studio).
(() => {
  const f = document.getElementById('st'), o = document.getElementById('st2'), k = document.getElementById('st-k');
  const zl = gr => (gr / 100).toLocaleString('pl-PL', { minimumFractionDigits: gr % 100 ? 2 : 0 }) + ' zł';
  let v;
  const api = window.POS_DEMO || (async (sciezka, dane) => {
    const r = await fetch('/api' + sciezka, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dane) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.blad || 'Nie udało się połączyć. Spróbuj ponownie.');
    return j;
  });
  const wyslij = async (form, dane, gotowe) => {
    const b = form.querySelector('button');
    b.disabled = true; k.textContent = '';
    try { gotowe(await api('/studio/voucher', { haslo: f.haslo.value, ...dane })); }
    catch (e) { k.textContent = e instanceof TypeError ? 'Brak połączenia. Zanim spróbujesz ponownie, sprawdź stan vouchera.' : e.message; }
    finally { b.disabled = false; }
  };
  document.getElementById('st-g').onclick = async e => {
    if (!f.haslo.value) { k.textContent = 'Najpierw wpisz hasło studia.'; f.haslo.focus(); return; }
    e.target.disabled = true; k.textContent = '';
    try { const { url } = await api('/studio/google', { haslo: f.haslo.value }); if (url) location.href = url; else k.textContent = 'W wersji próbnej konta nie da się połączyć.'; }
    catch (x) { k.textContent = x.message; }
    e.target.disabled = false;
  };
  const stan = new URLSearchParams(location.search).get('google');
  if (stan) k.textContent = { ok: 'Konto Google połączone.', konto: 'To nie jest konto Google studia. Spróbuj ponownie i wybierz właściwe.', zakres: 'Zaznacz na stronie Google oba uprawnienia: kalendarz i wysyłanie maili.', odmowa: 'Google nie dostał zgody. Spróbuj ponownie.' }[stan] || 'Łączenie wygasło. Spróbuj ponownie.';
  const pokaz = x => {
    v = x; o.hidden = false;
    o.querySelector('h2').textContent = x.nazwa;
    o.querySelector('p').textContent = `Zostało ${zl(x.saldo)}. Ważny do ${new Date(x.wazny_do).toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw' })}.${x.dla ? ` Imienny, dla: ${x.dla}.` : ''}`;
    o.kwota.value = String(x.saldo / 100).replace('.', ',');
  };
  f.oninput = () => { o.hidden = true; };
  f.onsubmit = e => { e.preventDefault(); wyslij(f, { kod: f.kod.value }, x => { pokaz(x); o.za.value = ''; o.querySelector('h2').focus(); }); };
  o.onsubmit = e => {
    e.preventDefault();
    const kwota = Math.round(Number(o.kwota.value.replace(/\s/g, '').replace(',', '.')) * 100);
    if (!(kwota > 0 && kwota <= v.saldo)) { k.textContent = `Wpisz kwotę nie większą niż ${zl(v.saldo)}.`; return; }
    wyslij(o, { kod: v.kod, kwota, saldo: v.saldo, za: o.za.value }, x => {
      o.hidden = true; f.kod.value = '';
      k.textContent = `Odpisano ${zl(kwota)}. Na voucherze zostało ${zl(x.saldo)}.`;
    });
  };
})();
