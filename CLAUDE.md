# Power of Science Performance Lab – aplikacja dla trenera i zawodników

Pełna specyfikacja: https://claude.ai/artifact/7y8u3i6JVY9rkRqvtXNpBk (wyeksportuj do `docs/spec.md`).
Makiety ekranów: https://claude.ai/artifact/A57TDoko63pR28sw8CBTBq (strona „Wersja 2”).
Lista wskaźników: https://claude.ai/artifact/U6xoH2wLAv3NUFAN6vu4Ja (wyeksportuj do `docs/wskazniki.xlsx`).

Właściciel: Power of Science Performance Lab. 20–30 zawodników (kolarstwo, bieg, triathlon, pływanie).
Interfejs po polsku. Wszystkie nazwy, ceny, dane firmy i widoczność okienek są edytowalne w panelu trenera – nic nie jest wpisane na sztywno w kodzie.

## Stos
- Next.js (App Router, TypeScript) jako PWA, hosting Vercel
- Supabase w regionie EU: Postgres, Auth, Storage, Realtime (czat), RLS, pgvector
- Stripe (karty, Apple Pay, Google Pay, BLIK; subskrypcje i płatności jednorazowe)
- Claude API (agent AI), Web Push (powiadomienia)
- intervals.icu API – darmowe konto, klucz API trenera, BEZ płatnego Supporter

## Role i dostęp (egzekwowane przez RLS, nie tylko w UI)
- **Trener główny** – widzi i edytuje wszystko.
- **Trener motoryczny** – tylko zawodnicy przypisani przez trenera głównego; widzi wyłącznie: alerty, obciążenie z poprzedniego tygodnia, obciążenie zaplanowane, kalendarz zawodów. Wgrywa treningi z Excela (podgląd rozpisanego treningu przed dodaniem), komentuje plany, czat z zawodnikami i trenerem. NIE widzi: badań, wellness, płatności, notatnika trenera, bazy wiedzy.
- **Zawodnik** – tylko swoje dane.
- Notatnik trenera i baza wiedzy agenta: wyłącznie trener główny.

## Twarde reguły biznesowe
- Logowanie przez zaproszenie e-mail; trener nigdy nie zna haseł zawodników.
- Notatka tygodniowa: obowiązkowa w niedzielę po treningu (samopoczucie, realizacja, plany na kolejny tydzień). Dopóki niewypełniona – aplikacja zablokowana oknem notatki.
- Zaległa płatność: okno przy każdym uruchomieniu; po 1 miesiącu zaległości – blokada aplikacji. Wpłata ręczna (przelew/gotówka) wpisana przez trenera zdejmuje zaległość.
- Zawodnik nie zmienia pakietu sam: „Poproś o zmianę”, dodatki i usługi – przycisk „Zamów”; trener dostaje powiadomienie i zatwierdza.
- Realizacja interwałów = % czasu w zakresie planu (2% poza zakresem → 98%). Odchylenie >10% od planu → alert.
- Raport trenera: tryb pojedynczy trening (domyślnie ostatni) i tydzień pon–dziś; plan vs wykonanie w obu. Na górze: % realizacji, % wykonania treningów, alerty.
- Tempo pływania /100 m w raportach trenera i zawodnika.
- Kalendarz zawodów: wpisuje zawodnik i trener; priorytet A/B/C ustawia tylko trener; dodanie zawodów przez zawodnika → alert dla trenera.
- Agent AI korzysta z: poprzedniego tygodnia, ostatnich 4 tygodni, zbliżających się zawodów, notatki tygodniowej, notatnika trenera, badań i plików, bazy wiedzy (filozofia trenera ma priorytet 1). Każda sugestia podaje źródło.
- RODO: dane zdrowotne = kategoria szczególna; osobna zgoda (i osobna na fazę cyklu), hosting w EU.

## Etapy budowy (robimy po kolei, każdy kończy się działającą wersją)
1. Fundament: projekt, Supabase, role, zaproszenia, profil zawodnika, RLS, układ nawigacji (styl B).
2. intervals.icu: połączenie, synchronizacja aktywności i wellness, webhooki, raporty (pojedynczy/tydzień), alerty.
3. Kalendarz: plan tygodnia, biblioteka treningów, kopiuj/wytnij/wklej, wysyłka do intervals.icu, notatka tygodniowa, kalendarz zawodów.
4. Komunikacja: czat, grupy, pliki i badania, komunikaty do zawodników, push.
5. Płatności: Stripe, pakiety, wpłaty ręczne, zaległości, zakładki Pakiet i Oferty.
6. AI i trener motoryczny: notatnik, baza wiedzy (pgvector), agent, import Excel.

## Sposób pracy
- Przed każdym etapem przedstaw krótki plan i poczekaj na akceptację.
- Sekrety tylko w `.env.local` (nigdy w repozytorium).
- Po każdym etapie: commit, krótka instrukcja jak to przetestować.
