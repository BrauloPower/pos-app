# Nowa strona www.powerofscience.pl

Strona statyczna (HTML/CSS/JS) przygotowana wcześniej na czacie („Power of Science – podgląd nowej strony”),
oddzielna od aplikacji Next.js. Hosting: Cloudflare Workers ze statycznymi plikami (`wrangler.toml`).

- `public/` – cała strona: podstrony w `<nazwa>/index.html`, zdjęcia i wideo w `assets/`.
- `public/_redirects` – przekierowania 301 ze starych adresów strony na Wix.
- `public/_headers` – `X-Robots-Tag: noindex` na czas podglądu. Usuń przed przeniesieniem domeny.

Wdrożenie (z komputera z Node.js):

    cd www
    npx wrangler login     # raz, logowanie do Cloudflare w przeglądarce
    npx wrangler deploy

Podgląd: https://pos-www.snowy-wood-a7a8.workers.dev

Do uzupełnienia: adresy e-mail (w plikach jest „[adres e-mail]”), opinie Google (`/api/reviews`), zdjęcia kadry.
