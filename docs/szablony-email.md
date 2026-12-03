# Szablony e-maili Supabase (Authentication › Emails › Templates)

Ustawione 2026-12-03. Wysyłka przez SMTP Google Workspace (kontakt@powerofscience.pl, smtp.gmail.com:465, hasło do aplikacji).
Linki używają `{{ .ConfirmationURL }}`: zaproszenia wracają na `/auth/dolacz`, logowanie linkiem i reset hasła na `/auth/confirm`.

## Invite user
Temat: `Dołącz do Power of Science Performance Lab`

```html
<h2>Zaproszenie do aplikacji</h2>
<p>Trener zaprosił Cię do aplikacji Power of Science Performance Lab: plan treningowy, raporty i kontakt z trenerem w jednym miejscu.</p>
<p><a href="{{ .ConfirmationURL }}">Dołącz do Power of Science</a></p>
<p>Po kliknięciu sam wybierzesz sposób logowania. Link jest jednorazowy.</p>
```

## Magic link or OTP
Temat: `Twój link do logowania`

```html
<h2>Logowanie</h2>
<p><a href="{{ .ConfirmationURL }}">Zaloguj się do aplikacji Power of Science</a></p>
<p>Link jest jednorazowy i wygasa po godzinie. Otwórz go w tej samej przeglądarce, w której prosiłeś o logowanie.</p>
<p>Jeśli to nie Ty prosiłeś o logowanie, zignoruj tę wiadomość.</p>
```

## Reset password
Temat: `Ustaw nowe hasło`

```html
<h2>Nowe hasło</h2>
<p><a href="{{ .ConfirmationURL }}">Ustaw nowe hasło</a></p>
<p>Otwórz link w tej samej przeglądarce, w której prosiłeś o zmianę hasła.</p>
<p>Jeśli to nie Ty prosiłeś o zmianę hasła, zignoruj tę wiadomość.</p>
```
