# Nowa strona www.powerofscience.pl

Statyczna strona (HTML/CSS/JS, bez frameworka), oddzielna od aplikacji Next.js.

- `build.py` – generuje wszystkie podstrony do `public/` (`python3 build.py`).
  Adres e-mail kontaktowy podaj w zmiennej `POS_MAIL` (np. `POS_MAIL=... python3 build.py`).
- `public/` – gotowa strona: podstrony, `assets/` (CSS, JS, czcionki, zdjęcia), `_redirects` (301 ze starych adresów Wix), `sitemap.xml`.
- `make_worker.py` + `worker_kv.js` – podgląd na Cloudflare Workers (`pos-www`): strony w KV `pos-www-site`,
  zdjęcia pobierane z obecnej strony Wix, czcionki z jsDelivr.

Podgląd: https://pos-www.snowy-wood-a7a8.workers.dev (noindex – Google go nie indeksuje).

Przed przeniesieniem na domenę: zdjęcia z `public/assets/img` zamiast Wix, `robots.txt` na Allow + sitemap,
zdjęcia kadry, polityka prywatności, formularz wysyłający e-mail po stronie serwera.
