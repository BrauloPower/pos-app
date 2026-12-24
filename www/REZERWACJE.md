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
- Dłuższa usługa zasłania kolejny termin, jeśli na niego nachodzi (dwa rowery od 9:00 trwają do 13:30, więc z okna 12:30 zostaje krótka wizyta o 14:00).
- `start_do` przy usłudze to najpóźniejsza godzina rozpoczęcia. Dwa rowery można zacząć najpóźniej o 13:00, więc nie ma ich o 14:30 ani 16:00.
- Każde inne wydarzenie, np. `Urlop`, zajmuje czas. Opłacona rezerwacja wpisuje się sama. Przeniesienie jej w kalendarzu zwalnia starą godzinę.
- Godziny zajęte w kalendarzach z `KALENDARZE_ZAJETE` też zasłaniają terminy. Liczą się tylko wydarzenia z godziną, wpisy całodniowe nie blokują.

## Vouchery przy umawianiu telefonicznym
Na stronie `/studio` (nie ma do niej odnośnika) prowadzący podaje hasło studia i kod, a potem odpisuje kwotę. Każde odpisanie wysyła mail do studia. Na tej samej stronie łączy się konto Google, także ponownie, gdy Google cofnie dostęp, na przykład po zmianie hasła.

## Uruchomienie na żywo (wymaga zgody właściciela)
1. Google: projekt `rezerwacje-pos` w Google Cloud ma włączone API Kalendarza i Gmaila. Potrzebny jest w nim ekran zgody OAuth typu „wewnętrzny” i klient OAuth „aplikacja internetowa” z adresem powrotu `ADRES/api/google`. Po wdrożeniu właściciel klika „Połącz konto Google” na `/studio`. Kluczy konta usługi nie używamy, bo blokuje je zasada bezpieczeństwa organizacji.
2. Kalendarz „Rezerwacje POS”, do którego ma dostęp z prawem edycji konto `GOOGLE_USER`.
3. Baza D1 `pos-rezerwacje` (jurysdykcja EU) już istnieje, z tabelami z `schema.sql`, a jej id jest w `wrangler.live.toml`.
4. Stripe: webhook na `ADRES/api/stripe` ze zdarzeniami `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. Najpierw klucze testowe.
5. Sekrety, `npx wrangler secret put NAZWA -c wrangler.live.toml`: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_USER`, `MAIL_STUDIO`, `KALENDARZE` (`{"studio":"id"}`), `HASLO_STUDIA` (co najmniej 12 znaków, do strony `/studio`), `KALENDARZE_ZAJETE` (`["id","id"]`, osobne kalendarze prowadzących; bez tego strona sprzeda godziny zajęte tylko tam).
6. Uzupełnij `/regulamin` i `/polityka-prywatnosci`.
7. `REZERWACJE=live python3 build.py` i `npx wrangler deploy -c wrangler.live.toml`.

Zwroty robi się w panelu Stripe. Wydarzenie w kalendarzu trzeba wtedy usunąć ręcznie.

## Test
`node test/api.test.mjs` uruchamia lokalnego Workera z udawanym Google i Stripe.
