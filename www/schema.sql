-- Baza rezerwacji (Cloudflare D1). Kwoty w groszach, czas w milisekundach UTC.
CREATE TABLE IF NOT EXISTS vouchery (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  kod TEXT UNIQUE,
  nazwa TEXT NOT NULL,
  kwota INTEGER NOT NULL,
  saldo INTEGER NOT NULL DEFAULT 0 CHECK (saldo >= 0),
  status TEXT NOT NULL,             -- oczekuje | oplacony | anulowany
  imie TEXT NOT NULL, email TEXT NOT NULL,
  dla TEXT, zyczenia TEXT, nip TEXT,
  wazny_do INTEGER,
  sesja TEXT, utworzono INTEGER NOT NULL,
  wyslano INTEGER NOT NULL DEFAULT 0, blokada INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS rezerwacje (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  usluga TEXT NOT NULL, kalendarz TEXT NOT NULL,
  od INTEGER NOT NULL, do INTEGER NOT NULL,
  cena INTEGER NOT NULL, z_vouchera INTEGER NOT NULL DEFAULT 0, voucher_id TEXT,
  online INTEGER NOT NULL DEFAULT 0, -- zadatek płacony przez Stripe; reszta (cena - z_vouchera - online) na miejscu
  status TEXT NOT NULL,             -- oczekuje | oplacona | anulowana
  imie TEXT NOT NULL, email TEXT NOT NULL, tel TEXT NOT NULL, uwagi TEXT, nip TEXT, rowery TEXT,
  sesja TEXT, utworzono INTEGER NOT NULL,
  w_kalendarzu INTEGER NOT NULL DEFAULT 0, -- kiedy trafiła do Kalendarza Google
  wyslano INTEGER NOT NULL DEFAULT 0, blokada INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS rez_termin ON rezerwacje (kalendarz, status, od);
CREATE INDEX IF NOT EXISTS rez_status ON rezerwacje (status, utworzono);
CREATE TABLE IF NOT EXISTS ustawienia (
  klucz TEXT PRIMARY KEY,           -- google_token (zaszyfrowany) | google_stan (trwające łączenie konta)
  wartosc TEXT NOT NULL
);
