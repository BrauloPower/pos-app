# Strona www.powerofscience.pl

Statyczna strona generowana skryptem `build.py` (Python 3, bez zależności) do katalogu `public/`.
Wygląd: `public/assets/style.css` i `public/assets/main.js`. Treści i ceny: w `build.py`.

    cd www
    POS_MAIL=adres@domena python3 build.py   # ogólny e-mail kontaktowy (bez zmiennej pole jest pomijane)
    npx wrangler deploy                        # podgląd: https://pos-www.snowy-wood-a7a8.workers.dev

- `public/_redirects` – przekierowania 301 ze starych adresów Wix.
- `public/_headers` – `noindex` na czas podglądu (usunąć przy przenosinach domeny).

- Filmy główne `public/assets/hero-noga.mp4` (poziomy) i `public/assets/badanie-noga.mp4` (pionowy, telefony) oraz plakaty `public/assets/img/hero-noga-poster.jpg` i `badanie-noga-poster.jpg` nie są w repozytorium (jest publiczne). Leżą w folderze wdrożeniowym na Macu i muszą tam być przed `wrangler deploy`.

- Rezerwacje online, płatności i vouchery: zobacz `REZERWACJE.md`.
