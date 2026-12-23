# Rezerwacje online i vouchery

Strona `/rezerwacja` (usługa, termin, dane, płatność), `/voucher` i API w `api/` (Cloudflare Worker, baza D1, Stripe Checkout, Kalendarz Google, Gmail).

Zwykłe `python3 build.py` tworzy **wersję próbną**: przykładowe terminy, bez płatności i bez serwera. Kod vouchera do prób: `POS-TEST-2027-DEMO`.

## Usługi i zasady
Wszystko w `uslugi.json`: ceny, czas blokowany w kalendarzu (`min`), kalendarz osoby (`kalendarz`), wyprzedzenie, horyzont, ważność vouchera, zaliczka (`zaliczka_zl` dla usług droższych niż `zaliczka_powyzej_zl`, tańsze płatne w całości) i termin zmiany wizyty (`zmiana_h`). Ceny w tekstach strony są osobno w `build.py`, więc przy zmianie ceny popraw oba pliki.

## Jak wpisywać dostępność
Każda osoba (i komora) ma swój kalendarz Google.
- `Wolne`: od–do otwiera zapisy na wszystkie usługi tej osoby. Może się powtarzać co tydzień.
- `Wolne: bikefitting` (także `badania`, `trening`, `tlenoterapia`, kilka po przecinku) otwiera zapisy tylko na te usługi.
- Każde inne wydarzenie, np. `Urlop`, zajmuje czas. Opłacona rezerwacja wpisuje się sama. Przeniesienie jej w kalendarzu zwalnia starą godzinę.

## Uruchomienie na żywo (wymaga zgody właściciela)
1. Google Workspace: projekt w Google Cloud z włączonymi API Kalendarza i Gmaila, konto usługi z kluczem oraz delegacja w całej domenie z zakresami `https://www.googleapis.com/auth/calendar.events` i `https://www.googleapis.com/auth/gmail.send`.
2. Trzy kalendarze (maciej, michal, komora), do których ma dostęp z prawem edycji konto `GOOGLE_USER`.
3. `npx wrangler d1 create pos-rezerwacje --jurisdiction eu`, id wpisz w `wrangler.live.toml`, potem
   `npx wrangler d1 execute pos-rezerwacje --remote --file schema.sql -c wrangler.live.toml`.
4. Stripe: webhook na `ADRES/api/stripe` ze zdarzeniami `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`. Najpierw klucze testowe.
5. Sekrety, `npx wrangler secret put NAZWA -c wrangler.live.toml`: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `GOOGLE_SA_EMAIL`, `GOOGLE_SA_KEY` (pole `private_key`), `GOOGLE_USER`, `MAIL_STUDIO`, `KALENDARZE` (`{"maciej":"id","michal":"id","komora":"id"}`).
6. Uzupełnij `/regulamin` i `/polityka-prywatnosci`.
7. `REZERWACJE=live python3 build.py` i `npx wrangler deploy -c wrangler.live.toml`.

Zwroty robi się w panelu Stripe. Wydarzenie w kalendarzu trzeba wtedy usunąć ręcznie.

## Test
`node test/api.test.mjs` uruchamia lokalnego Workera z udawanym Google i Stripe.
