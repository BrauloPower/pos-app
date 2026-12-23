# Rezerwacje online i vouchery

Strona `/rezerwacja` (usługa, termin, dane, płatność), `/voucher` i API w `api/` (Cloudflare Worker, baza D1, Stripe Checkout, Kalendarz Google, Gmail).

Zwykłe `python3 build.py` tworzy **wersję próbną**: przykładowe terminy, bez płatności i bez serwera. Kod vouchera do prób: `POS-TEST-2027-DEMO`.

## Usługi i zasady
Wszystko w `uslugi.json`: ceny, czas blokowany w kalendarzu (`min`), kalendarz (`kalendarz`), wyprzedzenie, horyzont, ważność vouchera, zadatek (`zadatek_zl` dla usług droższych niż `zadatek_powyzej_zl`, tańsze płatne w całości) i termin zmiany wizyty (`zmiana_h`). Ceny w tekstach strony są osobno w `build.py`, więc przy zmianie ceny popraw oba pliki.

Zapisy online mają grupy usług z `"online": true` (teraz tylko Bikefitting). Przy pozostałych klient widzi telefon, formularz i voucher.

## Jak wpisywać dostępność
Wszyscy wpisują terminy w jednym wspólnym kalendarzu Google, udostępnionym prowadzącym z prawem edycji. W jednym czasie jest jedna wizyta.
- `Wolne` o 9:00 to jeden termin na 9:00, na dowolną usługę. Może się powtarzać co tydzień.
- Wizyty do 1,5 h (`krotka_wizyta_min`) dzielą wydarzenie na części: `Wolne` 9:00–12:00 to jeden fitting o 9:00 albo dwie krótkie wizyty, o 9:00 i 10:30. Dlatego wpisuj wydarzenia 3-godzinne.
- `Wolne: bikefitting` (także `badania`, `trening`, `tlenoterapia`, kilka po przecinku) otwiera termin tylko na te usługi.
- Dłuższa usługa zasłania kolejny termin, jeśli na niego nachodzi (4 h od 9:00 zajmuje też 12:30).
- Każde inne wydarzenie, np. `Urlop`, zajmuje czas. Opłacona rezerwacja wpisuje się sama. Przeniesienie jej w kalendarzu zwalnia starą godzinę.
- Godziny zajęte w kalendarzach z `KALENDARZE_ZAJETE` też zasłaniają terminy. Liczą się tylko wydarzenia z godziną, wpisy całodniowe nie blokują.

## Uruchomienie na żywo (wymaga zgody właściciela)
1. Google Workspace: projekt w Google Cloud z włączonymi API Kalendarza i Gmaila, konto usługi z kluczem oraz delegacja w całej domenie z zakresami `https://www.googleapis.com/auth/calendar.events` i `https://www.googleapis.com/auth/gmail.send`.
2. Kalendarz „Rezerwacje POS”, do którego ma dostęp z prawem edycji konto `GOOGLE_USER`.
3. `npx wrangler d1 create pos-rezerwacje --jurisdiction eu`, id wpisz w `wrangler.live.toml`, potem
   `npx wrangler d1 execute pos-rezerwacje --remote --file schema.sql -c wrangler.live.toml`.
4. Stripe: webhook na `ADRES/api/stripe` ze zdarzeniami `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. Najpierw klucze testowe.
5. Sekrety, `npx wrangler secret put NAZWA -c wrangler.live.toml`: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GOOGLE_SA_EMAIL`, `GOOGLE_SA_KEY` (pole `private_key`), `GOOGLE_USER`, `MAIL_STUDIO`, `KALENDARZE` (`{"studio":"id"}`), `KALENDARZE_ZAJETE` (`["id","id"]`, osobne kalendarze prowadzących; bez tego strona sprzeda godziny zajęte tylko tam).
6. Uzupełnij `/regulamin` i `/polityka-prywatnosci`.
7. `REZERWACJE=live python3 build.py` i `npx wrangler deploy -c wrangler.live.toml`.

Zwroty robi się w panelu Stripe. Wydarzenie w kalendarzu trzeba wtedy usunąć ręcznie.

## Test
`node test/api.test.mjs` uruchamia lokalnego Workera z udawanym Google i Stripe.
