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

---

## Uruchomienie – krok po kroku (jednorazowo)

### 1. Supabase

1. Na https://supabase.com utwórz projekt w regionie **Central EU (Frankfurt)**.
2. **Authentication › Sign In / Providers**: wyłącz **Allow new users to sign up**. Konta powstają tylko z zaproszeń.
3. **Authentication › URL Configuration**:
   - Site URL: `http://localhost:3000` (później Twoja domena),
   - Redirect URLs: dodaj `http://localhost:3000/**`.
4. **Authentication › Emails › Templates** – w trzech szablonach podmień link na:

   | Szablon | Link w treści |
   | --- | --- |
   | Invite user | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite` |
   | Magic Link | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` |
   | Reset Password | `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery` |

   Gotowe polskie treści są w `docs/szablony-email.md`.
5. **Project Settings › API**: skopiuj URL, `anon` key i `service_role` key.

> Wbudowany serwer e-mail Supabase wysyła tylko kilka e-maili na godzinę. Na testy wystarczy, przed zaproszeniem całej grupy podłącz własny SMTP (Authentication › Emails › SMTP Settings).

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
6. **Trener motoryczny:** zaproś trzeci adres jako trenera motorycznego, przypisz mu zawodnika. Po zalogowaniu widzi tylko przypisanych; nie ma menu badań ani płatności, a wejście na `/trener` przekierowuje go do jego panelu.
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
