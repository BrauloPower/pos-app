# Szablony e-maili Supabase (Authentication › Emails › Templates)

Do użycia po podłączeniu własnego SMTP (Supabase bez SMTP nie pozwala edytować szablonów).
Nazwę firmy wpisz ręcznie – szablony e-maili są ustawieniem Supabase, nie aplikacji.

Uwaga: w szablonie zaproszenia link prowadzi do `/auth/confirm` (token_hash). Bez własnych szablonów zaproszenia trafiają na `/auth/dolacz` – oba warianty działają.

## Invite user

Temat: `Dołącz do Power of Science Performance Lab`

```html
<h2>Zaproszenie do aplikacji</h2>
<p>Trener zaprosił Cię do aplikacji Power of Science Performance Lab: plan treningowy, raporty i kontakt z trenerem w jednym miejscu.</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite">Dołącz do Power of Science</a></p>
<p>Po kliknięciu sam wybierzesz sposób logowania. Link jest jednorazowy.</p>
```

## Magic Link

Temat: `Twój link do logowania`

```html
<h2>Logowanie</h2>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Zaloguj się do aplikacji</a></p>
<p>Link jest jednorazowy i wygasa po godzinie. Jeśli to nie Ty prosiłeś o logowanie, zignoruj tę wiadomość.</p>
```

## Reset Password

Temat: `Ustaw nowe hasło`

```html
<h2>Nowe hasło</h2>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery">Ustaw nowe hasło</a></p>
<p>Jeśli to nie Ty prosiłeś o zmianę hasła, zignoruj tę wiadomość.</p>
```
