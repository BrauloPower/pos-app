# Power of Science Performance Lab – aplikacja

Next.js (App Router, TypeScript, PWA) + Supabase (region UE). Zasady projektu: `CLAUDE.md`.

## Etap 1 – Fundament (gotowe)

- logowanie tylko na zaproszenie: link na e-mail albo własne hasło (Google/Apple – po konfiguracji),
- trzy role: trener główny, trener motoryczny, zawodnik; dostęp pilnowany w bazie (RLS),
- pierwsze uruchomienie: profil i zgody RODO (osobno dane zdrowotne, osobno faza cyklu),
- panel trenera: pulpit, zawodnicy (zapraszanie, przypisanie do trenera motorycznego, wyłączanie kont), ustawienia (dane firmy, logo, widoczność modułów),
- panel trenera motorycznego: tylko przypisani zawodnicy,
- aplikacja zawodnika na telefon: Start, Plan, Badania, Czat, Konto (zgody, wylogowanie),
- PWA: instalacja na telefonie, ikony z logo, strona offline.

Pozostałe ekrany są zaślepkami z numerem etapu, w którym powstaną.

## Etap 2 – intervals.icu, raporty, alerty (gotowe)

- połączenie kluczem API trenera, parowanie zawodników (po e-mailu lub nazwisku), instrukcja dla zawodnika w Konto,
- synchronizacja: plan (kalendarz intervals.icu), treningi, wellness; pierwsze pobranie 8 tygodni, potem 3 dni wstecz,
- realizacja treningu = % czasu w zakresach planu; realizacja interwałów; plan vs wykonanie,
- alerty według progów (Ustawienia › Progi alertów) – alerty z wellness nigdy nie trafiają do trenera motorycznego,
- pulpit: tabela zespołu, Sygnały (z zamykaniem), obciążenie zespołu; raport trenera (trening / tydzień); raport i plan zawodnika,
- trener motoryczny: obciążenie poprzedniego tygodnia i zaplanowane, alerty treningowe – bez wellness i szczegółów,
- zawodnik bez zgody na dane zdrowotne nie jest synchronizowany.

### Zmienne w `.env.local` (Etap 2)

| Zmienna | Skąd |
| --- | --- |
| `INTERVALS_API_KEY` | intervals.icu › Settings › Developer Settings |
| `INTERVALS_COACH_ID` | to samo miejsce (np. `i281398`) |
| `CRON_SECRET` | losowy ciąg – zabezpiecza `/api/cron/sync` |
| `INTERVALS_WEBHOOK_SECRET` | losowy ciąg – wpisany też w intervals.icu, jeśli kiedyś zarejestrujemy aplikację z webhookami |

### Jak przetestować Etap 2

1. `npm run test:rls` – na końcu `WSZYSTKO OK` (sprawdza też treningi, wellness, alerty i obciążenie).
2. `npm run dev` → **Ustawienia › intervals.icu › Wczytaj zawodników** – zobaczysz listę osób, które przyjęły Cię jako trenera. Sprawdź dopasowanie i **Zapisz powiązania**.
3. **Synchronizuj teraz** – pierwsze pobranie trwa do kilku minut (8 tygodni danych).
4. **Pulpit**: tabela zespołu, Sygnały, obciążenie. Kliknij zawodnika → raport: przełącz *Pojedynczy trening* / *Tydzień*.
5. **Progi alertów**: zmień próg, zsynchronizuj ponownie – nowe alerty liczą się według nowych progów.
6. Jako zawodnik (okno prywatne): Start, Raport, Plan, Konto › intervals.icu.
7. Jako trener motoryczny: tylko obciążenie i alerty treningowe przypisanych zawodników.

Synchronizacja automatyczna co 30 minut działa po wdrożeniu (harmonogram w Supabase wywołuje `/api/cron/sync`).

---

## Etap 3 – Kalendarz (gotowe)

- **Kalendarz trenera** (`/trener/kalendarz`): wybór zawodnika, tydzień pon–nd, edytor treningu (kroki i bloki powtórzeń, cel w % FTP / LTHR / tempa, czas i TSS liczone na bieżąco, podgląd tekstu dla intervals.icu), kopiuj / wytnij / wklej (trening, dzień, tydzień – także do innego zawodnika), statusy: niewysłany / wysłany / zmieniony / wykonany % / pominięty / z intervals.icu.
- **Wysyłka do intervals.icu**: przycisk „Wyślij do intervals.icu (N)” wysyła nowe i zmienione treningi tygodnia (upsert po `external_id = pos-<id>`); intervals.icu przekazuje je na zegarek. Usunięcie / wycięcie wysłanego treningu usuwa go też z intervals.icu.
- **Biblioteka** (`/trener/biblioteka`): treningi, kategorie i podtypy (edytowalne).
- **Notatka tygodniowa** (`/notatka`): w niedzielę po pierwszym treningu (najpóźniej od 18:00), a od poniedziałku – jeśli brak notatki za poprzedni tydzień – aplikacja zawodnika jest zablokowana do czasu wypełnienia. Podpowiedzi „plany na kolejny tydzień” edytuje trener w Ustawieniach. Brak notatki → alert.
- **Zawody**: zawodnik dodaje (proponuje priorytet), trener ustala priorytet A/B/C; zawody dodane przez zawodnika → alert. Trener motoryczny widzi zawody i obciążenie zaplanowane dzień po dniu.
- Analiza realizacji i raporty liczą plan z aplikacji (a plan wpisany bezpośrednio w intervals.icu – oznaczony „z intervals.icu”).

### Jak przetestować Etap 3

1. Trener → Kalendarz → wybierz zawodnika → „+ nowy” w dniu, zbuduj trening (np. 10 min 55–65%, blok 4× 5 min 95–105% / 3 min 50–60%), Zapisz. Status „niewysłany”.
2. „Wyślij do intervals.icu (1)” → status „wysłany”; trening pojawia się w kalendarzu intervals.icu zawodnika. Zmień trening → „zmieniony” → wyślij ponownie.
3. Kopiuj dzień → „wklej” w innym dniu / u innego zawodnika. Wytnij → wklej przenosi trening.
4. „Zapisz w bibliotece” w edytorze, potem „+ z biblioteki” w innym dniu.
5. Konto zawodnika → Plan: widać trening z opisem kroków (z watami, jeśli znane FTP); dodaj zawody → u trenera alert i zawody z dopiskiem „dodał zawodnik”.
6. Notatka: w niedzielę po treningu (albo od poniedziałku bez notatki za poprzedni tydzień) zawodnik widzi tylko okno notatki; po wysłaniu – trener widzi ją na górze kalendarza.
7. `npm run test:rls` – testy dostępu z Etapu 3 (plan, biblioteka, notatki, zawody).

## Trener motoryczny

- **Moi zawodnicy**: TSS, czas, CTL, ATL i TSB tydzień po tygodniu, bez treningów, biblioteki, komentarzy i wiadomości trenera głównego.
- **Kalendarz**: własne treningi motoryczne wpisane ręcznie lub wgrane z Excela (wzór: `public/wzor-treningu-silowego.xlsx`), wysyłka do intervals.icu. Trener główny widzi je w swoim kalendarzu ze znacznikiem „trener motoryczny”.
- **Płatności**: rodzaj pakietu i treningi 1/1, bez kwot i zaległości.

Dostęp pilnuje baza (RLS i funkcje `sc_*`), nie tylko ekran.

## Moduł „Trening siłowy” (gotowe)

- **Siłownia** (`/trener/silownia`, `/motoryczny/silownia`): widoki Programy, Ćwiczenia, Rozgrzewki i Maksima.
- **Programy:** sesje A, B, C, wiersze z ćwiczeniami i kolumny tygodni. Ciężar w każdym wierszu w kg albo w % maksimum, opcjonalnie RPE i inne serie w wybranym tygodniu, superserie, kopiowanie tygodnia z podwyżką, sesji i całego programu. Zapis idzie jedną transakcją (`zapisz_program`). W trwającym cyklu zmiana dotyczy tylko przyszłych sesji, a poprzednia wersja ćwiczenia zostaje w historii.
- **Przypisanie:** szablon trafia do zawodników jako osobne kopie, a sesje do `plan_items` (z czasem i TSS). Listę ćwiczeń sesji z programu zmienia się tylko w programie. Nowe maksimum i zmiana rozgrzewki przeliczają przyszłe sesje.
- **Maksima:** wpisane wprost albo oszacowane z serii (wzór Epleya); kilogramy z procentu są zaokrąglane do 2,5 kg.
- **Ćwiczenia:** wspólna biblioteka trenera głównego i motorycznego. Nazwa angielska z polskim tłumaczeniem w nawiasie, link do YouTube, partia, sprzęt, technika, wariant łatwiejszy i trudniejszy, archiwum. Użytego ćwiczenia nie da się usunąć. Widoczność: Ustawienia → Moduły → „Trening siłowy”.
- **Karta ćwiczenia:** film 3D w pętli, obok mięśnie główne i pomocnicze, technika i typowe błędy. Film (MP4 lub WebM, do 30 MB) wgrywa trener w edycji ćwiczenia. Pliki są w prywatnym magazynie `cwiczenia`; `/api/film/<id>` sprawdza dostęp przez RLS i daje link ważny godzinę. Aplikacja nie ma przycisku pobierania, bo licencje na animacje (np. MoveKit) nie pozwalają udostępniać plików. Wgrywaj tylko filmy z licencją.
- **Import z Excela:** Programy → „Wgraj z Excela” czyta plik .xlsx z arkuszami „Trening” i „Rozgrzewka”. Podgląd pokazuje niejasne wpisy do poprawki, a ćwiczenia są rozpoznawane po nazwie albo filmie. Arkuszy z ankietami nie importujemy.
- **Trening zawodnika:** „Rozpocznij trening” na ekranie startowym i w „Planie”: rozgrzewka, serie do odhaczania, licznik przerwy, łatwiejszy wariant i podpowiedź ciężaru (progi w Ustawieniach). Bez sieci serie czekają w telefonie. Ukończona sesja jest w kalendarzu „zrobiona”.
- **Ocena:** po zakończeniu zawodnik może podać samopoczucie przed treningiem (1–10), RPE z podpowiedzią i uwagę, także z linkiem do nagrania. Ocena jest nieobowiązkowa, a ekran startowy przypomina o niej przez 2 dni. Wymaga zgody zdrowotnej w wersji 2, która mówi o trenerze motorycznym; pilnuje tego też baza (`ma_zgode_silownia`). Dane o zdrowiu nie zostają w telefonie.
- **Rozmowa pod treningiem:** trener odpowiada z listy „Uwagi bez odpowiedzi”, z programu albo z kalendarza. Uwagi i powiadomienia dostaje trener motoryczny, a trener główny tylko wtedy, gdy zawodnik nie ma aktywnego trenera motorycznego. Uwaga znika z listy po odpowiedzi albo „Przeczytane”. Powiadomienia nie zawierają treści uwagi.
- **Analiza i Asystent POS:** oceny z siłowni liczą się w „Analizie” (ostrzega samopoczucie do 4 i RPE 10, bo RPE 9 bywa w planie siły). Asystent dostaje je tylko za zgodą zawodnika na AI.
- **Baza** (`20261224190000_trening_silowy.sql`, `20261224200000_cwiczenia_nazwa_polska.sql`, `20261224213000_cwiczenia_film_miesnie.sql`, `20261224230000_programy_silowe.sql`, `20261225170000_ocena_silowni.sql`): ćwiczenia, rozgrzewki, programy i szablony, sesje, cele tygodniowe, wykonanie, serie i uwagi.
- **Dostęp:** program siłowy układa trener motoryczny (tylko przypisanym zawodnikom i we własnych szablonach); trener główny widzi i zmienia wszystko. Zawodnik widzi własny program bez szkiców i poprawia wykonanie do końca tygodnia cyklu (zaległą sesję przez 2 dni od wpisania). Trener motoryczny widzi samopoczucie, RPE i uwagi tylko z tego modułu.
- **Lista ćwiczeń z Excela** przy pojedynczym treningu w kalendarzu zostaje do pojedynczych treningów.

### Jak przetestować

1. Ćwiczenia → „+ Nowe ćwiczenie” → nazwa angielska, tłumaczenie i link z YouTube → Zapisz. Potem edytuj i przenieś do archiwum.
   Film 3D: kliknij ćwiczenie → Edytuj → „Wybierz plik” → Zapisz. Po ponownym otwarciu film gra w pętli obok opisu mięśni.
2. Zaloguj się jako trener motoryczny: widzi tę samą bibliotekę, bez „Usuń na stałe”.
3. Zawodnik nie ma zakładki „Ćwiczenia”.
4. Zawodnik: „Plan” → „Rozpocznij trening” → zapisz serie → „Zakończ trening” → podaj samopoczucie, RPE i uwagę. Przy starej zgodzie najpierw kliknij „Potwierdzam zgodę”.
5. Trener motoryczny: uwaga jest na ekranie „Moi zawodnicy”. Odpowiedz – znika z listy, a zawodnik widzi „Trener odpowiedział”.
6. Kalendarz trenera: pod treningiem jest ocena i „rozmowa”.

## Etap 4 – Komunikacja (gotowe)

- **Czat** (`/trener/czat`, `/motoryczny/czat`, `/zawodnik/czat`): rozmowy 1:1 trener ↔ zawodnik, trener motoryczny ↔ jego zawodnicy, trener ↔ trener motoryczny (zawodnicy nie piszą do siebie). Wiadomości na żywo (Supabase Realtime), licznik nieprzeczytanych w menu, zdjęcia i pliki do 15 MB.
- **Grupy** (`/trener/grupy`): grupa to kanał od trenera – wiadomość w grupie widzą wszyscy członkowie, a odpowiedź zawodnika trafia do prywatnego wątku (widzi ją tylko trener i prowadzący grupę). Grupa „Siłownia” utworzona na start – dodaj do niej trenera motorycznego jako prowadzącego.
- **Komunikaty** (`/trener/komunikaty`): do wszystkich, grupy lub wybranych zawodników; zawodnik widzi komunikat na górze aplikacji do czasu „Przeczytane”, trener widzi kto przeczytał.
- **Badania i pliki** (`/trener/badania`, `/zawodnik/badania`): PDF / zdjęcia do 25 MB w prywatnym magazynie (UE), kategorie edytowalne w Ustawieniach, kluczowe wartości (FTP, LT1/LT2, VO2max…) dla agenta AI. Zawodnik – tylko ze zgodą na dane o zdrowiu; trener motoryczny – brak dostępu.
- **Powiadomienia push**: włączane w Koncie / Ustawieniach na każdym urządzeniu; nowe wiadomości, komunikaty, nowy plan, alerty (zawody od zawodnika, brak notatek). Klucze VAPID generuje serwer i trzyma w Supabase Vault (bez zmiennych w Vercelu). iPhone: najpierw „Do ekranu początkowego”.

### Jak przetestować Etap 4

1. Trener → Czat → Grupy: dodaj siebie-zawodnika testowego i trenera motorycznego do „Siłownia”, napisz w kanale grupy. Zawodnik widzi wiadomość i odpowiada – odpowiedź widzisz w wątku zawodnika, inni zawodnicy jej nie widzą.
2. Czat 1:1 z zawodnikiem – otwórz rozmowę w dwóch przeglądarkach, wiadomości pojawiają się bez odświeżania; wyślij zdjęcie.
3. Komunikaty → wyślij do wszystkich → u zawodnika granatowe okno na górze → „Przeczytane” → u trenera „przeczytało 1/1”.
4. Badania → dodaj PDF z wartościami (np. FTP [W] 280) → otwórz / pobierz; jako zawodnik bez zgody na dane o zdrowiu – zakładka prosi o zgodę.
5. Konto / Ustawienia → „Włącz powiadomienia na tym urządzeniu” → „Wyślij próbne”.
6. `npm run test:rls` – testy dostępu z Etapu 4.

## Etap 5 – Płatności (gotowe)

- **Oferta** (Płatności → Oferta): pakiety (miesięczne), dodatki, usługi / wyjazdy – nazwy, opisy i ceny edytujesz w panelu.
- **Pakiety zawodników**: pakiet, cena indywidualna, miesiąc „od” i opcjonalnie „do”. Opłata za pakiet powstaje 1. dnia każdego miesiąca (harmonogram co 30 min, idempotentnie), termin = 1. dzień + ustawiona liczba dni.
- **Należności**: lista z filtrami, wpłata ręczna (przelew / gotówka) zdejmuje zaległość, anulowanie, cofnięcie wpłaty ręcznej, ręczne należności.
- **Stripe**: klucz wklejasz w Płatności → Stripe i faktury; aplikacja zapisuje go w Supabase Vault i sama rejestruje webhook. Zawodnik płaci w Stripe Checkout (karta, Apple Pay, Google Pay, BLIK, P24 – wg metod włączonych w Stripe), może zapamiętać kartę do płatności automatycznych.
- **Zaległości**: okno przy każdym uruchomieniu aplikacji; po miesiącu od terminu aplikacja zawodnika pokazuje tylko płatności.
- **Prośby i zamówienia**: zawodnik „Poproś o zmianę” pakietu i „Zamów” dodatek – trener dostaje powiadomienie, zatwierdza (powstaje płatność / zmienia się pakiet) albo odrzuca.
- **Faktury**: Fakturowo.pl przez API (przycisk „FV” przy należności); wysyłka do KSeF w Fakturowo. Dane do faktury uzupełnia zawodnik w zakładce Pakiet.

- **Wpłaty ręczne i salda** (Płatności → Należności): gotówka, BLIK, przelew lub inna, z wyborem zawodnika. Wpłata rozlicza opłaty od najstarszej (także częściowo), a nadwyżka zostaje jako nadpłata i sama pokrywa kolejne opłaty. Pomyłkę cofasz na liście „Ostatnie wpłaty”. Płatności online trafiają na to samo saldo.
- **Rodzaje pakietów i treningi 1/1** (Płatności → Oferta): rodzaj pakietu to jedyne, co z płatności widzi trener motoryczny. Pozycję oznaczoną jako trening 1/1 może on dodać zawodnikowi do zapłaty po cenie z cennika.

### Jak przetestować Etap 5

1. Płatności → Stripe i faktury → wklej `sk_test_…` z Power of Science sandbox → „Połącz”.
2. Oferta → dodaj pakiet (np. 300 zł) i dodatek. Pakiety zawodników → zawodnik testowy, pakiet, „Od miesiąca” = bieżący → „Zapisz i nalicz”.
3. Jako zawodnik: Pakiet → „Zapłać online” → karta testowa 4242 4242 4242 4242 (dowolna przyszła data, dowolne CVC) → po powrocie należność „opłacona”.
4. Wpłata ręczna: dodaj należność z terminem w przeszłości → u zawodnika okno zaległości; termin sprzed ponad miesiąca → blokada; „Zapisz wpłatę” zdejmuje blokadę.
5. Oferty → „Zamów” → u trenera Prośby i zamówienia → „Zatwierdź” → u zawodnika nowa płatność.
6. `npm run test:rls` – testy dostępu z Etapu 5.

## Etap 6 – Agent AI (gotowe, wymaga podłączenia)

- **Model:** Claude bezpośrednio przez API Anthropic (domyślnie) albo przez Amazon Bedrock w regionach UE (`lib/ai/ustawienia.ts`). Przy Anthropic dane mogą być przetwarzane poza UE i mówi o tym zgoda `ai` (wersja w `lib/zgody.ts` i w funkcji `ma_zgode_ai`). Klucz trener wkleja w aplikacji, trafia do Supabase Vault. Bez klucza reszta aplikacji działa jak dotąd.
- **Rozmowa:** Kalendarz › Analiza › „Rozmowa z AI”. Agent dostaje dane z 6 tygodni na tle 3 miesięcy, wellness, notatki, zawody, badania i pamięć o zawodniku.
- **Trening z opisu:** Biblioteka › „Trening z opisu (AI)”. Propozycja jest sprawdzana (cele w % progu, zakresy, sport) i otwiera się w edytorze.
- **Pamięć, zasady, baza wiedzy, historia rozmów:** zakładka „Agent AI”. Wnioski agenta czekają na zatwierdzenie trenera.
- **Asystent zawodnika:** ekran startowy zawodnika › „Asystent”. Szuka treningów i rekordów, wyjaśnia plan, przygotowuje wiadomość do trenera (wysyła ją zawodnik). Nie widzi notatnika trenera poza wpisami z „udostępnij asystentowi”. Osobny model i dzienny limit w Agent AI › Połączenie, wyłącznik w Ustawieniach. Pytania i odpowiedzi trener widzi w Agent AI › „O co pytają zawodnicy”.
- **Dane:** osobna zgoda zawodnika (`ai`), bez nazwisk (`lib/ai/imiona.ts`) i bez fazy cyklu. Tabele widzi tylko trener główny (RLS).

### Jak przetestować Etap 6

1. Agent AI › Połączenie: wybierz dostawcę i model, wklej klucz API z Claude Console, „Połącz”.
2. Zawodnik: na ekranie startowym pojawia się pytanie o zgodę. Bez zgody rozmowa o tej osobie jest zablokowana.
3. Kalendarz › Analiza › Rozmowa z AI › „Podsumuj ostatnie tygodnie”. Napisz „Zapamiętaj, że…” i sprawdź wpis w zakładce Agent AI.
4. Biblioteka › Trening z opisu (AI): opisz trening, otwórz propozycję w edytorze i zapisz.
5. Agent AI › Baza wiedzy: wgraj PDF i zapytaj o jego temat – agent powinien podać tytuł jako źródło.
6. Zawodnik ze zgodą: „Znajdź mój najlepszy trening”, potem „Trening mi wypadł. Co teraz?” i wyślij przygotowaną wiadomość. Trener widzi pytanie w Agent AI › „O co pytają zawodnicy”.
7. Kalendarz › „+” w prawym górnym rogu (albo „+ inne” przy dniu): zawody, komentarz do dnia, wiadomość na czat.

## Uruchomienie – krok po kroku (jednorazowo)

### 1. Supabase

1. Na https://supabase.com utwórz projekt w regionie **Central EU (Frankfurt)**.
2. **Authentication › Sign In / Providers**: wyłącz **Allow new users to sign up**. Konta powstają tylko z zaproszeń.
3. **Authentication › URL Configuration**:
   - Site URL: `http://localhost:3000` (później Twoja domena),
   - Redirect URLs: dodaj `http://localhost:3000/**`.
4. **E-maile:** podłączony własny SMTP (Authentication › Emails › SMTP Settings) i polskie szablony – treści w `docs/szablony-email.md`.
5. **Project Settings › API**: skopiuj URL, `anon` key i `service_role` key.

> Wbudowany serwer e-mail Supabase wysyła tylko kilka e-maili na godzinę i pisze po angielsku. Na testy wystarczy; przed zaproszeniem całej grupy podłącz własny SMTP (np. Resend lub skrzynkę firmową) i ustaw polskie szablony.

### 2. Projekt na komputerze

Potrzebny jest Node.js 20.9 lub nowszy (https://nodejs.org).

```bash
cd ~/Documents/pos-app
npm install
cp .env.example .env.local      # uzupełnij wartości z kroku 1.5
```

### 3. Baza danych (migracja)

```bash
npx supabase login
npx supabase link --project-ref TWOJ_PROJECT_REF   # z adresu projektu: https://TWOJ_PROJECT_REF.supabase.co
npx supabase db push
```

Bez CLI: otwórz **SQL Editor** w Supabase, wklej całą zawartość `supabase/migrations/20261203090000_fundament.sql` i uruchom.

### 4. Konto trenera głównego

```bash
npm run bootstrap:trener -- twoj@email.pl
npm run dev
```

Otwórz e-mail, kliknij „Dołącz” – aplikacja otworzy się na `http://localhost:3000`.

---

## Jak przetestować Etap 1

1. **Test dostępu (automatyczny):** `npm run test:rls` – tworzy tymczasowe konta trenera, trenera motorycznego i dwóch zawodników, sprawdza kto co widzi i je usuwa. Na końcu powinno być `WSZYSTKO OK`.
2. **Trener główny:** po kliknięciu linku ustaw hasło (albo wybierz logowanie linkiem), uzupełnij profil → pulpit.
3. **Ustawienia:** zmień krótką nazwę firmy i opis – od razu widać je w menu i na ekranie logowania (otwórz okno incognito). Wyłącz moduł „Czat” dla zawodnika.
4. **Zaproś zawodnika:** Zawodnicy › Zaproś – wpisz drugi swój adres (np. `twoj+zawodnik@gmail.com`). Status „zaproszony”.
5. **Zawodnik** (w oknie incognito lub na telefonie): link z e-maila → hasło lub link → profil, dyscypliny, zgody. Zgoda na dane zdrowotne jest wymagana, na fazę cyklu – nie. Sprawdź dolne menu (bez „Czat”, jeśli wyłączyłeś) i Konto › zgody.
6. **Trener motoryczny:** zaproś trzeci adres jako trenera motorycznego, przypisz mu zawodnika. Po zalogowaniu widzi tylko przypisanych; nie ma menu badań, w Płatnościach widzi tylko rodzaje pakietów i treningi 1/1, a wejście na `/trener` przekierowuje go do jego panelu.
7. **Wyłączenie konta:** Zawodnicy › osoba › „Wyłącz konto” – ta osoba nie zaloguje się, dopóki konta nie włączysz.
8. **Telefon (PWA):** po wdrożeniu na Vercel (HTTPS) otwórz adres w Safari/Chrome › „Dodaj do ekranu głównego”.

## Struktura

```
app/
  login, auth/(confirm|callback|wyloguj), ustaw-haslo, onboarding
  trener/       pulpit, zawodnicy, ustawienia (+ zaślepki: kalendarz, czat, badania, płatności)
  motoryczny/   moi zawodnicy, konto (+ zaślepki)
  zawodnik/     start, konto (+ zaślepki)
lib/            supabase (klienci), auth (role), settings (ustawienia z bazy), zgody, moduly
supabase/migrations/   schemat + RLS
scripts/        bootstrap-trener, test-rls
```

## Bezpieczeństwo

- Sekrety tylko w `.env.local` (ignorowany przez git).
- `SUPABASE_SERVICE_ROLE_KEY` używany wyłącznie w kodzie serwera (`lib/supabase/admin.ts`, import `server-only`), zawsze po sprawdzeniu roli.
- Rolę nadaje baza na podstawie zaproszenia; użytkownik nie może jej zmienić (uprawnienia kolumnowe + RLS).
- Zgody są dziennikiem tylko do dopisywania – widać historię udzielenia i wycofania.
