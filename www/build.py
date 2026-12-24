#!/usr/bin/env python3
"""Generuje statyczne strony www.powerofscience.pl do katalogu public/.
Uruchom: python3 build.py  (bez zależności zewnętrznych).
Wygląd: ciemny motyw premium (style.css + main.js). Treści: wersja strony przygotowana wcześniej na czacie."""
from pathlib import Path
import json
import os
import re

OUT = Path(__file__).parent / "public"
SITE = "https://www.powerofscience.pl"
TEL = "+48 536 225 567"
TEL_FIT = "+48 608 223 379"
# Ogólny adres e-mail ustawia właściciel strony w zmiennej środowiskowej POS_MAIL (pusty = pomijamy go).
MAIL = os.environ.get("POS_MAIL", "")
MAIL_FIT = "fitting@powerofscience.pl"
MAIL_OT = "kontakt@powerofscience.pl"  # zgłoszenia z formularza współpracy, regulamin i dane osobowe
FIRMA = {"nazwa": "Power of Science - Training Centre Brauliński Michał", "nip": "5671908692", "regon": "365839330", "adres": "ul. gen. Józefa Kustronia 12, 43-316 Bielsko-Biała"}  # CEIDG
ADR = "ul. Kustronia 12, 43-300 Bielsko-Biała"
FB = "https://www.facebook.com/postrainingcentre/"
IG = "https://www.instagram.com/powerofscience.pl/"
TOUR = "https://tour.peleton.cc"
PLACE = "ChIJRXuUrR2fFkcRI0dgLbJAyyk"
G_READ = f"https://www.google.com/maps/place/?q=place_id:{PLACE}"
G_ADD = f"https://search.google.com/local/writereview?placeid={PLACE}"
G_EMBED = "https://maps.google.com/maps?q=ul.+Kustronia+12,+43-300+Bielsko-Bia%C5%82a&z=16&output=embed"

# Rezerwacje: usługi, ceny, czasy i zasady są w uslugi.json (ten sam plik czyta API, więc cena na stronie i w płatności jest jedna).
# Bez REZERWACJE=live strona działa w trybie próbnym: przykładowe terminy, bez płatności.
REZ = json.loads((Path(__file__).parent / "uslugi.json").read_text(encoding="utf-8"))
LIVE = os.environ.get("REZERWACJE") == "live"

AR = '<span class="ar">→</span>'
EXT = '<span class="ar">↗</span>'


def tel(n):
    return f'<a href="tel:{n.replace(" ", "")}">{n}</a>'


def img(name, alt, cls="", eager=False):
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<img src="/assets/img/{name}.webp" srcset="/assets/img/{name}-sm.webp 900w, /assets/img/{name}.webp 2000w" '
            f'sizes="(max-width:900px) 100vw, 60vw" alt="{alt}" {load} decoding="async"{f" class={cls!r}" if cls else ""}>')


NAV = [
    ("Diagnostyka", [("/badania-wydolnosciowe", "Badania wydolnościowe", "NIRS, MOXY i ergospirometria PNOE"),
                     ("/bikefitting", "Bikefitting", "Maty Gebiomized, analiza wideo, ok. 3 h")]),
    ("Trening", [("/opiekatrenerska", "Opieka trenerska", "Michał Brauliński, TrainingPeaks i WKO5"),
                 ("/treningmotoryczny", "Przygotowanie motoryczne", "Siła, moc i odporność na kontuzje"),
                 (TOUR, "Wyjazdy kolarskie: Peleton Tour ↗", "Majorka, Calpe, Pireneje, Alpy, Tajwan")]),
    ("Regeneracja", [("/tlenoterapia-hiperbaryczna", "Tlenoterapia hiperbaryczna", "Komora hiperbaryczna, sesja 60 min"),
                     ("/kontakt?usluga=Masa%C5%BC", "Masaż", "Masaż sportowy i regeneracyjny")]),
]


def header(active):
    dd = ""
    for name, items in NAV:
        links = "".join(f'<a href="{u}"{" rel=noopener" if u.startswith("http") else ""}><b>{t}</b><span>{d}</span></a>' for u, t, d in items)
        dd += f'<div class="dd"><button>{name} ▾</button><div class="dd-m">{links}</div></div>'
    simple = [("/kadra", "Kadra"), ("/oferta", "Cennik"), ("/voucher", "Voucher"), ("/kontakt", "Kontakt")]
    s = "".join(f'<a href="{u}"{" class=on" if u == active else ""}>{t}</a>' for u, t in simple)
    mob = "".join(f'<a href="{u}">{t}</a>' for _, items in NAV for u, t, _ in items) + "".join(f'<a href="{u}">{t}</a>' for u, t in simple)
    return f'''<a class="skip" href="#main">Przejdź do treści</a><header class="hdr"><div class="wrap">
<a class="logo" href="/"><img src="/assets/img/logo.png" alt="Power of Science" width="42" height="42"><span>Power of Science<small>Performance Lab</small></span></a>
<nav class="nav">{dd}{s}</nav>
<a class="btn btn-p" href="/rezerwacja">Zarezerwuj {AR}</a>
<button class="burger" aria-label="Menu"><i></i><i></i></button></div></header>
<nav class="mnav">{mob}<a class="btn btn-p" href="/rezerwacja">Zarezerwuj termin</a></nav>'''


mail_li = f'<li><a href="mailto:{MAIL}">{MAIL}</a></li>' if MAIL else ""
FOOTER = f'''<footer class="ftr"><div class="wrap">
<div class="ftr-g">
<div><a class="logo" href="/"><img src="/assets/img/logo.png" alt="" width="42" height="42"><span>Power of Science<small>Performance Lab</small></span></a>
<p style="margin-top:20px;font-size:15px;max-width:340px">Studio fizjologii sportu dla kolarzy, triathlonistów i biegaczy. Bielsko-Biała i cała Polska online.</p>
<a class="gbadge" href="{G_READ}" rel="noopener"><b>4,9</b><span class="stars">★★★★★</span><small>41 opinii w Google</small></a></div>
<div><h5>Usługi</h5><ul><li><a href="/bikefitting">Bikefitting</a></li><li><a href="/badania-wydolnosciowe">Badania wydolnościowe</a></li><li><a href="/opiekatrenerska">Opieka trenerska</a></li><li><a href="/treningmotoryczny">Trening motoryczny</a></li><li><a href="/tlenoterapia-hiperbaryczna">Tlenoterapia hiperbaryczna</a></li><li><a href="{TOUR}" rel="noopener">Wyjazdy: Peleton Tour ↗</a></li></ul></div>
<div><h5>Firma</h5><ul><li><a href="/kadra">Kadra</a></li><li><a href="/oferta">Cennik</a></li><li><a href="/rezerwacja">Rezerwacja online</a></li><li><a href="/voucher">Voucher na prezent</a></li><li><a href="/kontakt">Kontakt</a></li><li><a href="{FB}" rel="noopener">Facebook</a> · <a href="{IG}" rel="noopener">Instagram</a></li></ul></div>
<div><h5>Kontakt</h5><ul><li>{ADR}</li><li>{tel(TEL_FIT)}</li><li>{tel(TEL)}</li>{mail_li}<li><a href="mailto:{MAIL_FIT}">{MAIL_FIT}</a></li></ul></div>
</div>
<div class="big">POWER OF SCIENCE</div>
<div class="ftr-b"><span>© 2026 Power of Science Performance Lab</span><span>Bikefitting · Badania · Treningi · Bielsko-Biała</span><span><a href="/regulamin">Regulamin</a> · <a href="/polityka-prywatnosci">Polityka prywatności</a></span></div>
</div></footer><div class="lb"><img alt=""></div>'''

LD = {
    "@context": "https://schema.org", "@type": "SportsActivityLocation",
    "name": "Power of Science Performance Lab", "url": SITE, "telephone": TEL, **({"email": MAIL} if MAIL else {}),
    "image": SITE + "/assets/img/og.jpg", "logo": SITE + "/assets/img/logo.png",
    "address": {"@type": "PostalAddress", "streetAddress": "ul. Kustronia 12", "postalCode": "43-300",
                "addressLocality": "Bielsko-Biała", "addressCountry": "PL"},
    "aggregateRating": {"@type": "AggregateRating", "ratingValue": "4.9", "reviewCount": "41"},
    "areaServed": ["Bielsko-Biała", "Śląsk", "Małopolska", "Polska"], "sameAs": [FB, IG],
}


def page(path, title, desc, body, faqs=None, scripts="", noindex=False):
    canon = SITE + path
    ld = [LD] if path == "/" else []
    if faqs:
        ld.append({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]})
    lds = "".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)
    html = f'''<!doctype html><html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}">
<link rel="canonical" href="{canon}"><meta name="theme-color" content="#081a3a">
<meta property="og:type" content="website"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:url" content="{canon}"><meta property="og:image" content="{SITE}/assets/img/og.jpg"><meta property="og:locale" content="pl_PL">
<link rel="icon" href="/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/assets/fonts/grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css"><link rel="stylesheet" href="/assets/rezerwacja.css">{'<meta name="robots" content="noindex">' if noindex else ""}{lds}</head><body>
{header(path)}<main id="main">{body}</main>{FOOTER}<script src="/assets/main.js" defer></script>{scripts}</body></html>'''
    f = OUT / ("index.html" if path == "/" else path.strip("/") + ".html")
    f.write_text(html, encoding="utf-8")


def phero(crumb, h1, lead, im, cta=("Umów wizytę", "/rezerwacja"), cta2=("Zobacz cennik", "/oferta"), meta=None, extra=""):
    m = ""
    if meta:
        m = '<div class="hero-meta rv d3">' + "".join(f"<div><b>{a}</b>{b}</div>" for a, b in meta) + "</div>"
    return f'''<section class="hero phero"><div class="hero-bg">{img(im, "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Strona główna</a> / {crumb}</div><span class="eyebrow rv">{crumb} · Bielsko-Biała</span><h1 class="rv d1">{h1}</h1><p class="lead rv d2">{lead}</p>
<div class="hero-cta rv d3"><a class="btn btn-p" href="{cta[1]}">{cta[0]} {AR}</a><a class="btn btn-g" href="{cta2[1]}">{cta2[0]}</a></div>{extra}{m}</div></section>'''


STATS = '''<section class="sec sec-s"><div class="wrap"><div class="stats">
<div class="stat rv"><b data-count="10" data-suf="+">10+</b><span>lat doświadczenia na rynku</span></div>
<div class="stat rv d1"><b data-count="600" data-suf="+">600+</b><span>zadowolonych klientów</span></div>
<div class="stat rv d2"><b data-count="4.9" data-dec="1" data-suf="★">4,9★</b><span>ocena w Google, 41 opinii</span></div>
<div class="stat rv d3"><b data-count="10" data-suf="+">10+</b><span>usług dla sportowców</span></div></div></div></section>'''


def head(eyebrow, h2, p=""):
    return f'''<div class="sec-h"><div><span class="eyebrow rv">{eyebrow}</span><h2 class="rv d1">{h2}</h2></div>{f'<p class="rv d2">{p}</p>' if p else ""}</div>'''


def checks(items):
    return '<ul class="checks rv d2">' + "".join(f"<li>{i}</li>" for i in items) + "</ul>"


def steps(items, title="Wizyta", h2="Jak to wygląda krok po kroku"):
    s = "".join(f'<div class="step rv{f" d{i % 4}" if i % 4 else ""}"><h4>{t}</h4><p>{d}</p></div>' for i, (t, d) in enumerate(items))
    return f'<section class="sec sec-t"><div class="wrap">{head(title, h2)}<div class="steps n{len(items)}">{s}</div></div></section>'


def forwho(h2, items, im, alt):
    return f'''<section class="sec sec-t"><div class="wrap"><div class="split">
<div class="media rv">{img(im, alt)}</div>
<div><span class="eyebrow rv">Dla kogo</span><h2 class="rv d1">{h2}</h2>{checks(items)}
<a class="btn btn-p rv d3" href="/rezerwacja">Umów wizytę {AR}</a></div></div></div></section>'''


def faq(items):
    d = "".join(f"<details><summary>{q}</summary><p>{a}</p></details>" for q, a in items)
    return f'''<section class="sec sec-t"><div class="wrap"><div class="faqw"><div><span class="eyebrow rv">FAQ</span><h2 class="rv d1">Najczęstsze<br>pytania</h2>
<p class="rv d2">Nie ma tu Twojego pytania? Zadzwoń: {tel(TEL_FIT)}</p></div><div class="faq rv">{d}</div></div></div></section>'''


REVIEWS = f'''<section class="sec sec-t"><div class="wrap"><div class="rev rv">
<div class="rev-l"><span class="eyebrow">Opinie</span><h2>Co mówią<br>klienci</h2></div>
<div class="rev-r"><div class="rev-score"><b>4,9</b><div><span class="stars big-s">★★★★★</span><small>na podstawie 41 opinii w Google</small></div></div>
<div class="hero-cta"><a class="btn btn-p" href="{G_READ}" rel="noopener">Czytaj opinie w Google {EXT}</a><a class="btn btn-g" href="{G_ADD}" rel="noopener">Dodaj opinię</a></div></div>
</div></div></section>'''


def cta(h, p, im="hero-kolarz", btn="Umów wizytę", mail=None):
    m = mail if mail is not None else MAIL
    ml = f'<a class="btn btn-g" href="mailto:{m}">Napisz: {m}</a>' if m else ""
    return f'''<section class="sec sec-t"><div class="wrap"><div class="cta rv">{img(im, "")}
<span class="eyebrow">Zacznij teraz</span><h2>{h}</h2><p>{p}</p>
<div class="hero-cta"><a class="btn btn-p" href="{"/rezerwacja" if btn == "Umów wizytę" else "/kontakt"}">{btn} {AR}</a><a class="btn btn-g" href="tel:{TEL_FIT.replace(" ", "")}">Zadzwoń {TEL_FIT}</a>{ml}</div></div></div></section>'''


def plan(name, desc, price, unit, items, hl=False, badge="", href=None):
    href = href or f"/wspolpraca?pakiet={name.replace(' ', '+')}"
    li = "".join(f"<li>{i}</li>" for i in items)
    b = f'<span class="bdg">{badge}</span>' if badge else ""
    return f'''<div class="plan{' hl' if hl else ''} rv">{b}<h4>{name}</h4><p class="pd">{desc}</p>
<div class="pr">{price} <small>{unit}</small></div><ul>{li}</ul><a class="btn {'btn-p' if hl else 'btn-g'}" href="{href}">Zgłoś się {AR}</a></div>'''


def prow(t, s, v, rez=None):
    akcja = "Rezerwuj" if rez and rez.startswith("fit-") else "Umów"  # zapisy online są tylko na usługi fittingowe
    b = f'<a class="rez" href="/rezerwacja?usluga={rez}" aria-label="{akcja}: {t}">{akcja}</a>' if rez else ""
    return f'<div class="prow"><div><b>{t}</b><span>{s}</span></div><div class="v">{v}{b}</div></div>'


COACH_PLANS = (
    plan("Premium", "Kolarstwo / triathlon", "600", "zł / mies.",
         ["Plan na TrainingPeaks i analiza w WKO5", "Analiza treningów i wyścigów", "Nieograniczony kontakt z trenerem", "Analiza badań i doradztwo sprzętowe", "Treningi grupowe i rabaty"])
    + plan("Premium Plus", "Kolarstwo / triathlon · opieka dwóch trenerów", "850", "zł / mies.",
           ["Wszystko z Premium", "Miesięczny plan siłowy z instruktażem", "Raz w miesiącu trening indywidualny z trenerem przygotowania motorycznego"], hl=True, badge="Dwóch trenerów")
    + plan("Premium Gold", "Kolarstwo / triathlon · opieka dwóch trenerów", "1600", "zł / mies.",
           ["Wszystko z Premium Plus", "Trening motoryczny dwa razy w miesiącu", "Dwa treningi kolarskie lub szybkościowe za skuterem w miesiącu", "Trzy badania wydolnościowe w roku"])
)

# ================================================================ STRONA GŁÓWNA
K_MASAZ = "/kontakt?usluga=Masa%C5%BC"
SOON = "Wkrótce w Power of Science"
# Trzy gałęzie oferty. Usługa z ceną None nie jest jeszcze dostępna i dostaje napis „Wkrótce w Power of Science”.
BRANCHES = [
    ("diagnostyka", "Diagnostyka", "Mierzymy pozycję, wydolność i ruch, żeby trening miał konkretny punkt wyjścia.", [
        ("/bikefitting", "fit-lab", "Bikefitting", "Pozycja bez bólu, z mocą i aerodynamiką. Pełny fitting trwa około 3 godzin, z pomiarem nacisku na matach Gebiomized.", "od 750 zł"),
        ("/badania-wydolnosciowe", "badanie-maska", "Badania wydolnościowe", "NIRS, MOXY i ergospirometria PNOE. Progi, limitery i kierunek treningu.", "450 zł"),
        (None, "gym", "Badania siły", "", None),
        (None, "fit-kamera", "Analiza ruchu", "", None),
        (None, "biegacz-maska", "Run fitting", "", None)]),
    ("trening", "Trening", "Plan oparty na wynikach badań i stały kontakt z trenerem, na miejscu i online w całej Polsce.", [
        ("/opiekatrenerska", "grupa-gory", "Opieka trenerska", "Plan na TrainingPeaks, analiza w WKO5 i stały kontakt z trenerem Michałem Braulińskim.", "od 600 zł / mies."),
        ("/treningmotoryczny", "shoes", "Przygotowanie motoryczne", "Siła, moc i odporność na kontuzje, ułożone pod Twój sport i cele.", "od 150 zł"),
        (TOUR, "alpy-grupa", "Wyjazdy kolarskie", "Peleton Tour 2027: Majorka, Calpe, Pireneje, Alpy i Tajwan.", "terminy 2027"),
        (None, "hero-kolarz", "Treningi personalne", "", None),
        (None, "studio-trenazery", "Treningi grupowe", "", None)]),
    ("regeneracja", "Regeneracja", "Odpoczynek w tym samym studiu, w którym trenujesz.", [
        ("/tlenoterapia-hiperbaryczna", "tlen-komora", "Tlenoterapia hiperbaryczna", "Sesje w komorze hiperbarycznej w tym samym studiu.", "130 zł / 60 min"),
        (K_MASAZ, "studio-2", "Masaż", "Masaż sportowy i regeneracyjny po treningach i startach.", "zapytaj o termin")]),
]


def svc_card(u, im, t, d, p, span):
    if p is None:
        return f'<div class="svc soon s{span} rv">{img(im, "")}<div class="svc-b"><span class="soon-t">{SOON}</span><h3>{t}</h3></div></div>'
    ext = u.startswith("http")
    return (f'<a class="svc s{span} rv" href="{u}"{" rel=noopener" if ext else ""}>{img(im, t)}'
            f'<div class="svc-b"><h3>{t}</h3><p>{d}</p><div class="svc-f"><span class="price">{p}</span><span class="go">{"↗" if ext else "→"}</span></div></div></a>')


def branch(i, key, name, lead, items):
    live = [x for x in items if x[4] is not None]
    soon = [x for x in items if x[4] is None]
    cards = "".join(svc_card(*x, 6 // len(live)) for x in live) + "".join(svc_card(*x, 6 // len(soon)) for x in soon)
    return f'''<div class="br" id="{key}"><div class="br-h rv"><span class="br-n">0{i + 1}</span><h3>{name}</h3><p>{lead}</p></div><div class="svcs">{cards}</div></div>'''


svc = "".join(branch(i, *b) for i, b in enumerate(BRANCHES))
br_nav = "".join(f'<a href="#{k}"><span>0{i + 1}</span>{n}</a>' for i, (k, n, *_) in enumerate(BRANCHES))

PATHS = [
    ("kolarz", "Kolarz", "Chcesz jechać szybciej i dłużej",
     ["Ustawienie roweru pod moc, komfort i aerodynamikę.", "Progi i limitery z NIRS oraz ergospirometrii.", "Plan w TrainingPeaks, analiza w WKO5, stały kontakt z trenerem."],
     [("Bikefitting", "/bikefitting"), ("Badanie wydolnościowe", "/badania-wydolnosciowe"), ("Opieka trenerska", "/opiekatrenerska")], "fit-kamera"),
    ("tri", "Triathlonista", "Trzy dyscypliny, jeden plan",
     ["Pozycja na rowerze do jazdy na czas dopasowana do biegu, który ma po niej nastąpić.", "Plan obejmujący pływanie, rower i bieg.", "Regeneracja, która pozwala utrzymać objętość."],
     [("Bikefitting TT", "/bikefitting"), ("Opieka trenerska", "/opiekatrenerska"), ("Tlenoterapia", "/tlenoterapia-hiperbaryczna")], "studio-trenazery"),
    ("bieg", "Biegacz", "Więcej mocy, mniej kontuzji",
     ["Znasz swoje strefy i wiesz, jak je trenować.", "Siła i stabilizacja, które chronią stawy i wydłużają krok.", "Plan dopasowany do startów i do życia poza treningiem."],
     [("Badanie wydolnościowe", "/badania-wydolnosciowe"), ("Trening motoryczny", "/treningmotoryczny"), ("Opieka trenerska", "/opiekatrenerska")], "biegacz-maska"),
    ("inne", "Inne dyscypliny", "Każdy sport ma swoje wymagania",
     ["Badanie wydolnościowe pokazuje progi i limitery także w pływaniu, narciarstwie, sportach walki i zespołowych.", "Trening motoryczny buduje siłę, moc i odporność na kontuzje pod Twój sport.", "Plan i stały kontakt z trenerem, na miejscu lub zdalnie."],
     [("Badanie wydolnościowe", "/badania-wydolnosciowe"), ("Trening motoryczny", "/treningmotoryczny"), ("Opieka trenerska", "/opiekatrenerska")], "shoes"),
]
p_tabs = "".join(f'<button{" class=on" if i == 0 else ""} data-t="p-{k}">{n}</button>' for i, (k, n, *_) in enumerate(PATHS))
p_panels = "".join(
    f'''<div class="tpanel{" on" if i == 0 else ""}" id="p-{k}"><div class="path"><div class="path-t"><h3>{h}</h3>
<ul class="checks">{"".join(f"<li>{x}</li>" for x in li)}</ul><span class="small-h">Polecamy na start</span>
<div class="chips">{"".join(f'<a class="chip" href="{u}">{t} →</a>' for t, u in rec)}</div></div>
<div class="path-i">{img(im, "")}</div></div></div>''' for i, (k, n, h, li, rec, im) in enumerate(PATHS))

S_BF, S_BAD, S_OT, S_TM = "bf", "bad", "ot", "tm"
SNAME = {S_BF: "Bikefitting", S_BAD: "Badania", S_OT: "Opieka trenerska", S_TM: "Trening motoryczny"}
DISC = [
    ("Kolarstwo szosowe", "Od młodzika po masters. Pozycja, moc i plan na sezon.", [S_BF, S_BAD, S_OT, S_TM]),
    ("Kolarstwo MTB", "Wydolność, siła i regeneracja dla zawodników MTB.", [S_BF, S_BAD, S_OT, S_TM]),
    ("Kolarstwo torowe", "Praca z zawodnikami, wśród których jest mistrz Polski elity.", [S_BAD, S_OT, S_TM]),
    ("Triathlon", "Trzy dyscypliny w jednym planie, z pozycją TT dopasowaną do biegu.", [S_BF, S_BAD, S_OT, S_TM]),
    ("Bieganie", "Strefy, siła i stabilizacja, które chronią stawy i wydłużają krok.", [S_BAD, S_OT, S_TM]),
    ("Piłka nożna", "Diagnostyka wydolnościowa i trening pod wymagania gry.", [S_BAD, S_OT, S_TM]),
    ("Wioślarstwo", "Badania wydolnościowe i planowanie obciążeń dla wioślarzy.", [S_BAD, S_OT]),
    ("Sporty motorowe", "Diagnostyka wydolnościowa i przygotowanie sprawnościowe zawodników.", [S_BAD, S_OT, S_TM]),
    ("Pływanie", "Progi, technika siłowa i plan obciążeń dla pływaków.", [S_BAD, S_OT, S_TM]),
    ("Narciarstwo biegowe i skitury", "Wydolność tlenowa, siła nóg i przygotowanie do sezonu zimowego.", [S_BAD, S_OT, S_TM]),
    ("Biegi górskie i ultra", "Strefy, ekonomia biegu i odporność na kontuzje na długich dystansach.", [S_BAD, S_OT, S_TM]),
    ("Sporty walki", "Moc, szybkość i wydolność oparte na pomiarach.", [S_BAD, S_OT, S_TM]),
    ("Siatkówka i koszykówka", "Przygotowanie motoryczne i diagnostyka dla sportów zespołowych.", [S_BAD, S_TM]),
    ("Wspinaczka", "Siła, stabilizacja i prewencja urazów.", [S_BAD, S_TM]),
    ("Crossfit i sporty siłowe", "Moc, wydolność i technika ruchu pod kontrolą trenera.", [S_BAD, S_OT, S_TM]),
    ("Narciarstwo alpejskie", "Siła i stabilizacja nóg oraz przygotowanie do sezonu.", [S_BAD, S_TM]),
]
d_filters = '<button class="on" data-f="all">Wszystkie</button>' + "".join(f'<button data-f="{k}">{v}</button>' for k, v in SNAME.items())
d_cards = "".join(
    f'<div class="disc" data-s="{" ".join(s)}"><span class="num">{i + 1:02d}</span><h4>{t}</h4><p>{d}</p>'
    f'<div class="tags">{"".join(f"<span>{SNAME[x]}</span>" for x in s)}</div></div>' for i, (t, d, s) in enumerate(DISC))

TEAM_SHORT = [("MB", "Michał Brauliński", "Trener i fizjolog, Mistrz Świata Masters"),
              ("MP", "Maciej Potucha", "Bikefitter i trener przygotowania motorycznego"),
              ("ZF", "Zuzanna Froń", "Masażystka, fizjoterapia, wyjazdy")]
team_mini = "".join(f'<a class="tm rv{f" d{i}" if i else ""}" href="/kadra"><span class="av">{a}</span><div><b>{n}</b><span>{r}</span></div><span class="go">→</span></a>'
                    for i, (a, n, r) in enumerate(TEAM_SHORT))

home = f'''
<section class="hero hero-dark hero-film"><div class="hero-bg"><video class="hero-v" muted loop playsinline preload="metadata" poster="/assets/img/hero-noga-poster.jpg" data-wide="/assets/hero-noga.mp4" data-tall="/assets/badanie-noga.mp4" data-tall-poster="/assets/img/badanie-noga-poster.jpg" aria-label="Zbliżenie na pracującą nogę zawodnika podczas badania wydolnościowego"></video></div>
<div class="wrap"><span class="eyebrow rv">Studio treningowo-diagnostyczne · Bielsko-Biała</span>
<h1 class="rv d1 h1s">Trening zaczyna się <span class="grad">od zbadania organizmu i&nbsp;programowania</span></h1>
<p class="lead rv d2">Performance Lab to miejsce, w którym diagnostyka spotyka trening. Badania wydolnościowe, bikefitting, opieka trenerska, trening motoryczny i regeneracja w jednym studiu. Prowadzą je trenerzy, którzy sami ścigali się na najwyższym poziomie.</p>
<div class="hero-cta rv d3"><a class="btn btn-p" href="/rezerwacja">Umów wizytę {AR}</a><a class="btn btn-g" href="#uslugi">Zobacz usługi</a></div>
<div class="hero-meta rv d3"><div><b>NIRS · MOXY · PNOE</b>trzy pomiary w jednym badaniu</div><div><b>~3 h</b>pełny bikefitting, bez pośpiechu</div><div><b>4,9 ★</b>41 opinii w Google</div></div></div>
<div class="scroll-ind">Przewiń</div></section>

<div class="mq"><div class="mq-t">{"".join(f"<span>{w}</span>" for w in ["Kolarstwo szosowe", "Triathlon", "Bieganie", "MTB", "Pływanie", "Badania NIRS", "Bikefitting", "Trening motoryczny", "Tlenoterapia"] * 2)}</div></div>

{STATS}

<section class="sec sec-t" id="uslugi"><div class="wrap">
{head("Oferta", "Diagnostyka, trening,<br>regeneracja", "Trzy gałęzie jednego procesu. Najpierw mierzymy, potem prowadzimy trening i dbamy o regenerację.")}
<nav class="br-nav rv" aria-label="Gałęzie oferty">{br_nav}</nav>
{svc}</div></section>

<section class="sec sec-t"><div class="wrap"><div class="quiz rv">
<span class="eyebrow">Od czego zacząć?</span><h2 style="font-size:clamp(30px,3.6vw,48px)">Powiedz, czego szukasz.<br>Podpowiemy pierwszy krok.</h2>
<div class="q-opts"><button data-k="wynik">Chcę poprawić wynik na zawodach</button><button data-k="bol">Coś mnie boli na rowerze</button><button data-k="start">Chcę poznać swoje progi i strefy</button><button data-k="sila">Brakuje mi siły i stabilizacji</button><button data-k="regen">Szukam regeneracji</button><button data-k="wyjazd">Szukam wyjazdu rowerowego</button></div>
<div class="q-res"><h4></h4><p></p><a class="btn btn-p" href="#">Zobacz szczegóły {AR}</a></div></div></div></section>

<section class="sec sec-t"><div class="wrap">
{head("Dla kogo", "Znajdź swoją<br>drogę", "Wybierz, kim jesteś. Pokażemy, od czego warto zacząć.")}
<div class="tabset rv"><div class="tabs">{p_tabs}</div>{p_panels}</div></div></section>

<section class="sec sec-t"><div class="wrap"><div class="split">
<div class="media rv">{img("zespol", "Kolarze Power of Science Team na zawodach")}<div class="tag"><b>Power of Science Team</b>wspólne starty i zgrupowania</div></div>
<div><span class="eyebrow rv">Dlaczego POS</span><h2 class="rv d1">Nauka i praktyka w jednym zespole.</h2>
<ul class="why rv d2">
<li><b>Pomiar zamiast zgadywania.</b> NIRS, ergospirometria, analiza wideo Dartfish i maty tensometryczne Gebiomized.</li>
<li><b>Wykształcenie z AWF.</b> Cała kadra to wychowankowie Akademii Wychowania Fizycznego, z wiedzą z fizjologii, biomechaniki i przygotowania motorycznego.</li>
<li><b>Trenerzy z peletonu.</b> Mistrz Świata Masters w jeździe na czas i kolarz elity w zespole.</li>
<li><b>Jedno studio, pełny proces.</b> Badanie, ustawienie roweru, trening motoryczny i plan treningowy bez biegania po różnych miejscach.</li>
<li><b>Stały dialog.</b> Kontakt telefoniczny, mailowy, WhatsApp i Messenger, bez limitów.</li></ul>
<a class="btn btn-g rv d3" href="/kadra">Poznaj kadrę {AR}</a></div></div></div></section>

<section class="sec sec-t"><div class="wrap">
{head("Jak zaczynamy", "Trzy kroki do<br>lepszej formy")}
<div class="steps n3"><div class="step rv"><h4>Kontakt</h4><p>Dzwonisz, piszesz albo wypełniasz formularz. Ustalamy, czego potrzebujesz i jaki ma być cel sezonu.</p></div>
<div class="step rv d1"><h4>Pomiary i rozmowa</h4><p>Badanie wydolnościowe, bikefitting albo konsultacja. Zbieramy dane, które pokazują, nad czym pracować w pierwszej kolejności.</p></div>
<div class="step rv d2"><h4>Plan i działanie</h4><p>Dostajesz plan i wsparcie trenera. Trenujesz na miejscu lub zdalnie, a my analizujemy efekty.</p></div></div></div></section>

<section class="sec sec-t"><div class="wrap">
{head("Kadra", "Ludzie, którzy<br>to przejechali", "Cała nasza kadra to wychowankowie AWF. Do tego doświadczenie z krajowych i światowych startów.")}
<div class="tms">{team_mini}</div>
<div class="gal mt">
<figure class="w rv">{img("grupa-gory", "Trening grupowy w górach")}</figure><figure class="t rv d1">{img("fit-pomiar", "Pomiar roweru podczas bikefittingu")}</figure><figure class="rv d2">{img("nirs-moxy", "Czujnik NIRS Moxy na udzie")}</figure>
<figure class="rv">{img("studio-wnetrze", "Wnętrze studia Power of Science Performance Lab")}</figure><figure class="rv d1">{img("studio-trenazery", "Trening grupowy na trenażerach w studiu")}</figure><figure class="rv d2">{img("alpy-grupa", "Wyjazd rowerowy w Alpy")}</figure></div></div></section>

{REVIEWS}

<section class="sec sec-t"><div class="wrap">
{head("Dyscypliny", "Sporty, którymi<br>się zajmujemy", "Pracujemy ze sportowcami wielu dyscyplin. Wybierz usługę, a pokażemy, gdzie sprawdza się najlepiej.")}
<div class="dfilt rv">{d_filters}</div><div class="discs">{d_cards}</div></div></section>

<section class="sec sec-t"><div class="wrap"><div class="split">
<div><span class="eyebrow rv">Dojazd i kontakt</span><h2 class="rv d1">Studio w Bielsku-Białej</h2>
<div class="ci rv d2"><div><span>Power of Science Performance Lab</span><b>{ADR}</b></div><div><span>Telefon</span>{tel(TEL_FIT)}<br>{tel(TEL)}</div></div>
<div class="hero-cta rv d3" style="margin-top:34px"><a class="btn btn-p" href="/rezerwacja">Umów wizytę {AR}</a><a class="btn btn-g" href="{G_READ}" rel="noopener">Otwórz w Mapach Google {EXT}</a></div></div>
<div class="map rv" style="margin:0;height:460px"><iframe title="Mapa dojazdu do studia" loading="lazy" src="{G_EMBED}"></iframe></div></div></div></section>

{cta("Gotowy na następny poziom?", "Napisz lub zadzwoń. Dobierzemy usługę i termin.")}
'''
page("/", "Power of Science Performance Lab | Bikefitting i badania | Bielsko-Biała",
     "Studio treningowo-diagnostyczne w Bielsku-Białej: bikefitting, badania wydolnościowe NIRS i PNOE, opieka trenerska, trening motoryczny, tlenoterapia. 4,9★ w Google.", home)

# ================================================================ BIKEFITTING
BF_FAQ = [
    ("Ile trwa pełny bikefitting?", "Pakiet Premium trwa około 3 godzin. Konsultacja z drobnymi korektami i dobór siodła na matach Gebiomized trwają po około 1,5 godziny."),
    ("Ile kosztuje bikefitting?", "Rower szosowy, MTB lub e-bike to 750 zł, rower triathlonowy lub do jazdy na czas 850 zł. Dwa rowery podczas jednej wizyty kosztują 1250 zł, a gdy jeden z nich jest triathlonowy lub czasowy, 1350 zł. Przy trzech rowerach zadzwoń, a ustalimy cenę i termin."),
    ("Czy bikefitting jest tylko dla zawodników?", "Nie. Pracujemy zarówno z kolarzami i triathlonistami startującymi w zawodach, jak i z osobami jeżdżącymi rekreacyjnie."),
    ("Co zabrać na bikefitting?", "Rower, na którym jeździsz, buty kolarskie z pedałami, strój kolarski, ręcznik i bidon z wodą."),
    ("Co dostanę po wizycie?", "Raport PDF z wymiarami roweru oraz zestaw ćwiczeń do wykonywania w domu."),
    ("Czy mogę dobrać rower przed zakupem?", "Tak. Dla osób planujących zakup dobieramy rozmiar i ramę oraz komponenty jeszcze przed kupnem roweru. To prefitting, kosztuje 550 zł. Dokończenie prefittingu już na ostatecznym rowerze to tylko 300 zł."),
    ("Czy wkładki można zrobić na miejscu?", "Tak. Oceniamy stopę i możemy wykonać spersonalizowane wkładki FootBalance w trakcie wizyty."),
]
BF_PRICES = [
    ("Pełny bikefitting: szosa, MTB, e-bike", "750 zł", "Pakiet Premium, ok. 3 h",
     ["Ocena zdolności motorycznych, biomechaniki i pomiary antropometryczne", "Ustawienie bloków, dobór obuwia i ewentualne podkładki pod bloki", "Analiza wideo pozycji",
      "Dobór siodła na matach Gebiomized, z możliwością wypożyczenia siodła do testów", "Dobór i ustawienie komponentów", "Raport PDF z wymiarami roweru i ćwiczenia do domu"]),
    ("Pełny bikefitting: triathlon, jazda na czas", "850 zł", "Pozycja aerodynamiczna, ok. 3 h",
     ["Wszystko z pełnego bikefittingu", "Ustawienie pozycji aerodynamicznej na rowerze triathlonowym lub czasowym"]),
    ("Bikefitting dwóch rowerów", "1250 zł", "Podczas jednej wizyty, ok. 4,5 h",
     ["Dwa rowery ustawiane podczas tej samej wizyty", "Gdy jeden z nich jest triathlonowy lub czasowy: 1350 zł"]),
    ("Konsultacja bikefittingowa", "300 zł", "ok. 1,5 h",
     ["Drobne korekty pozycji"]),
    ("Prefitting przed zakupem roweru", "550 zł", "ok. 1,5 h",
     ["Dobór rozmiaru, ramy i komponentów jeszcze przed kupnem roweru", "Dokończenie prefittingu już na ostatecznym rowerze: tylko 300 zł"]),
    ("Dobór siodła", "400 zł", "ok. 1,5 h",
     ["Pomiar nacisku na matach tensometrycznych Gebiomized", "Możliwość wypożyczenia siodła do testów"]),
    ("Wkładki FootBalance", "400 zł", "Wykonane na miejscu",
     ["Ocena stopy", "Indywidualne wkładki formowane w trakcie wizyty"]),
]
# w tej samej kolejności co BF_PRICES
bf_link = [f"/rezerwacja?usluga={x}" for x in ("fit-szosa", "fit-tri", "fit-2", "fit-konsultacja", "fit-pre", "fit-siodlo", "fit-wkladki")]
bf_prices = "".join(
    f'''<details{" open" if i == 0 else ""}><summary><span><b>{t}</b><small>{d}</small></span><span class="pv">{p}</span></summary>
<ul class="checks">{"".join(f"<li>{x}</li>" for x in sc)}</ul><a class="btn btn-g" href="{bf_link[i]}">Zarezerwuj {AR}</a></details>'''
    for i, (t, p, d, sc) in enumerate(BF_PRICES))
BF_PACK = ["Rower, na którym jeździsz", "Buty kolarskie i pedały", "Strój kolarski, w którym trenujesz", "Ręcznik", "Bidon z wodą"]
bf_pack = "".join(f'<label><input type="checkbox" id="bf-pack-{i}"><span>{x}</span></label>' for i, x in enumerate(BF_PACK))
bf_strip = "".join(f'<figure>{img(n, alt)}</figure>' for n, alt in [
    ("fit-lab", "Ustawianie roweru w Performance Lab"), ("fit-kamera", "Nagrywanie pozycji do analizy wideo"), ("fitting-1", "Kolarz na stanowisku do bikefittingu"),
    ("fit-pomiar", "Pomiar roweru"), ("fit-siodlo", "Kontrola siodła"), ("regulacja", "Regulacja siodła"), ("fit-wkladki", "Dobór wkładek FootBalance")])

bf = phero("Bikefitting", 'Rower ustawiony<br><span class="grad">pod Ciebie</span>',
           "Kompleksowy bikefitting na profesjonalnym sprzęcie prowadzi doświadczony bikefitter. Ustawiamy pozycję po wywiadzie i badaniu zdolności motorycznych, żeby jazda była wygodna, wydajna i aerodynamiczna.",
           "fit-lab", cta=("Zarezerwuj termin", "#rezerwacja"), cta2=("Cennik", "#ceny"),
           meta=[("ok. 3 h", "pełna sesja"), ("Gebiomized", "mata nacisku na siodle"), ("FootBalance", "wkładki robione na miejscu"), ("od 750 zł", "szosa · MTB · e-bike")]) + f'''
<div class="strip" tabindex="0" aria-label="Zdjęcia z bikefittingu">{bf_strip}</div>

<section class="sec sec-t"><div class="wrap"><p class="bigline rv">Zaczynamy od wywiadu i oceny ciała. <span>Dopiero potem dotykamy roweru.</span></p></div></section>

<section class="sec sec-t"><div class="wrap">{head("Mierzymy, zamiast zgadywać", "Nacisk widać<br>na mapie", "Maty Gebiomized pokazują, jak naprawdę siedzisz. Na tej podstawie dobieramy siodło i ustawiamy pozycję tak, żeby odciążyć newralgiczne miejsca.")}
<div class="duo"><figure class="rv"><div class="wh">{img("siodlo", "Mapa rozkładu nacisku na siodle z maty Gebiomized")}</div><figcaption>Mapa nacisku na siodle z maty Gebiomized</figcaption></figure>
<figure class="rv d1"><div>{img("fit-wkladki", "Dobór wkładek FootBalance w studiu")}</div><figcaption>Stopa to fundament pozycji, dlatego oceniamy ją osobno. Gdy jest potrzeba, wykonujemy na miejscu spersonalizowane wkładki FootBalance.</figcaption></figure></div></div></section>
''' + steps([("Wywiad i ocena", "Zaczynamy od wywiadu i oceny zdolności motorycznych. Dopiero potem dotykamy roweru."),
             ("Pomiary ciała", "Biomechanika i pomiary antropometryczne pokazują, jakie pozycje są dla Ciebie realne."),
             ("Buty i bloki", "Ustawiamy bloki, dobieramy obuwie i w razie potrzeby podkładki pod bloki."),
             ("Analiza wideo", "Nagrywamy pozycję w Dartfish i na ekranie porównujemy ją z założeniami."),
             ("Siodło i komponenty", "Siodło dobieramy na matach Gebiomized i możemy wypożyczyć je do testów. Ustawiamy też komponenty."),
             ("Raport i ćwiczenia", "Dostajesz raport PDF z wymiarami roweru i ćwiczenia do domu.")],
            "Jak wygląda sesja", "Sześć kroków do<br>idealnej pozycji") + f'''
<section class="sec sec-t"><div class="wrap"><div class="split">
<div class="vid rv"><video controls preload="none" playsinline poster="/assets/img/bikefitting-poster.jpg"><source src="/assets/bikefitting.mp4" type="video/mp4"></video></div>
<div><span class="eyebrow rv">Twój bikefitter</span><h2 class="rv d1">Maciej Potucha</h2>
<p class="rv d2">Bikefitter i trener przygotowania motorycznego. Absolwent AWF Katowice, ze specjalizacją w gimnastyce korekcyjnej i wadach postawy. Sam ściga się w Elicie, więc wie, jak pozycja przekłada się na jazdę.</p>
<p class="rv d2">Na sesji przechodzisz przez wywiad i badanie, skan stopy i dobór wkładek, a potem ustawienie roweru. Cała wizyta w jednym miejscu, z jednym zespołem.</p>
<a class="btn btn-g rv d3" href="/kadra" style="margin-top:28px">Poznaj kadrę {AR}</a></div></div></div></section>

<section class="sec sec-t" id="ceny"><div class="wrap"><div class="faqw"><div><span class="eyebrow rv">Cennik</span><h2 class="rv d1">Wybierz<br>usługę</h2>
<p class="rv d2">Kliknij pozycję, żeby zobaczyć, co obejmuje. Kompletny bikefitting to około 3 godziny pracy. Są też krótsze usługi, jeśli potrzebujesz tylko korekty, siodła albo wkładek.</p></div>
<div class="faq plist rv">{bf_prices}</div></div></div></section>

<section class="sec sec-t"><div class="wrap"><div class="pack rv"><div><span class="eyebrow">Co zabrać</span><h2>Spakuj się<br>na fitting</h2>
<p>Zaznacz, co masz już przygotowane.</p></div>
<div><div class="pack-l">{bf_pack}</div>
<div class="pack-ok" role="status"><b>Wszystko spakowane.</b> Zostało tylko wybrać termin. <a href="#rezerwacja">Zarezerwuj termin {AR}</a></div></div></div></div></section>

<section class="sec sec-t" id="rezerwacja"><div class="wrap"><div class="cta rv">{img("fit-pomiar", "")}
<span class="eyebrow">Zarezerwuj termin</span><h2>Umów bikefitting</h2><p>Zadzwoń lub napisz, a ustalimy termin i rodzaj roweru. Jeśli chcesz dobrać siodło albo wkładki, napisz o tym w wiadomości.</p>
<div class="hero-cta"><a class="btn btn-p" href="/rezerwacja?grupa=Bikefitting">Zarezerwuj termin {AR}</a><a class="btn btn-g" href="tel:{TEL_FIT.replace(" ", "")}">Zadzwoń {TEL_FIT}</a><a class="btn btn-g" href="mailto:{MAIL_FIT}">Napisz: {MAIL_FIT}</a></div></div></div></section>

<section class="sec sec-t"><div class="wrap"><div class="gear rv"><span class="eyebrow">Sprzęt i metody</span><h2>Czym mierzymy</h2>
<div class="logos">{"".join(f"<span>{x}</span>" for x in ["Gebiomized", "FootBalance", "BikeFit", "Dartfish", "Wahoo"])}</div>
<p>Dla kolarzy i triathlonistów startujących w zawodach oraz dla osób jeżdżących rekreacyjnie. Cel jest ten sam: jazda bez dolegliwości, z komfortem, mocą i dobrą aerodynamiką.</p></div></div></section>
''' + faq(BF_FAQ) + REVIEWS
page("/bikefitting", "Bikefitting Bielsko-Biała | od 750 zł | Power of Science",
     "Bikefitting w Bielsku-Białej: maty Gebiomized, analiza wideo Dartfish, wkładki FootBalance, raport PDF. Od 750 zł, ok. 3 h.", bf, BF_FAQ)

# ================================================================ BADANIA
BW_FAQ = [
    ("Ile kosztuje badanie wydolnościowe w Bielsku-Białej?", "Kompleksowa ocena wydolnościowa kosztuje 450 zł. Badanie wykonujemy na rowerze własnym lub stacjonarnym."),
    ("Co mierzy badanie wydolnościowe w Power of Science?", "Mierzymy m.in. SmO₂, tHb, tętno (HR), wentylację minutową (V'E), pochłanianie tlenu (VO₂), wydalanie dwutlenku węgla (VCO₂), częstość oddechów (BF) i współczynnik wymiany oddechowej (RER)."),
    ("Jakimi metodami wykonujecie badania?", "Łączymy trzy metody: NIRS (spektroskopia bliskiej podczerwieni), MOXY (pomiar natlenienia mięśni w czasie rzeczywistym) i PNOE (ergospirometria, czyli analiza wymiany gazowej)."),
    ("Czym badanie różni się od testu mleczanowego?", "Parametry rejestrujemy w sposób ciągły przez cały wysiłek, co daje pełniejszy obraz niż pojedyncze pomiary stężenia mleczanów we krwi."),
    ("Czy badanie jest tylko dla kolarzy?", "Nie. Badamy sportowców dyscyplin wytrzymałościowych oraz siłowo-szybkościowych, indywidualnych i drużynowych, w tym biegaczy i triathlonistów."),
    ("Co dostaję po badaniu?", "Poznajesz swoje progi metaboliczne, zapotrzebowanie na tlen, ograniczenia oraz priorytety treningowe, czyli konkretny kierunek dalszej pracy."),
    ("Czy można wykonać badanie poza laboratorium?", "Tak. Możemy wykonywać badania terenowe. Szczegóły ustalamy przy rezerwacji terminu."),
]
PARAMS = [("SmO₂", "saturacja mięśniowa"), ("tHb", "hemoglobina całkowita"), ("HR", "tętno"), ("V'E", "wentylacja minutowa"),
          ("VO₂", "pochłanianie tlenu"), ("VCO₂", "wydalanie CO₂"), ("BF", "częstość oddechów"), ("RER", "wymiana oddechowa")]
bw = phero("Badania wydolnościowe", 'Wydolność<br><span class="grad">w liczbach</span>',
           "Badania wydolnościowe są podstawą do odpowiedniego zaplanowania programu treningowego. Dla sportowców indywidualnych i drużynowych, w dyscyplinach wytrzymałościowych i siłowo-szybkościowych.",
           "badanie-maska", cta=("Umów badanie", "/rezerwacja?usluga=badanie"), cta2=("Poznaj metody", "#metody"),
           meta=[("SmO₂ · VO₂ · RER", "dane zamiast domysłów"), ("3 metody", "NIRS, MOXY i PNOE"), ("450 zł", "kompleksowa ocena")]) + STATS + f'''
<section class="sec sec-t" id="metody"><div class="wrap">{head("Metody", "Trzy metody,<br>jedno badanie")}
<div class="feats">
<div class="feat rv"><div class="ic">NIRS</div><h4>NIRS</h4><p>Spektroskopia bliskiej podczerwieni. Jako jedyni w Polsce używamy tej metody w badaniach.</p></div>
<div class="feat rv d1"><div class="ic">O₂</div><h4>MOXY</h4><p>Pomiar natlenienia mięśni w czasie rzeczywistym.</p></div>
<div class="feat rv d2"><div class="ic">VO₂</div><h4>PNOE</h4><p>Ergospirometria, czyli analiza wymiany gazowej podczas wysiłku.</p></div></div></div></section>
<section class="sec sec-t"><div class="wrap"><div class="split">
<div><span class="eyebrow rv">Co mierzymy</span><h2 class="rv d1">Parametry, które coś znaczą</h2>
<div class="params rv d2">{"".join(f'<div><b>{a}</b><span>{b}</span></div>' for a, b in PARAMS)}</div>
<p class="rv d2">SmO₂ to procent hemoglobiny i mioglobiny transportujących tlen w naczyniach włosowatych i tkance mięśniowej. tHb to całkowita zawartość hemoglobiny i mioglobiny w tkance.</p></div>
<div class="media rv">{img("nirs-moxy", "Czujnik NIRS Moxy na mięśniu")}<div class="tag"><b>NIRS + MOXY</b>natlenienie mięśnia na żywo</div></div></div></div></section>
<section class="sec sec-t"><div class="wrap"><div class="split rev">
<div><span class="eyebrow rv">Co dają wyniki</span><h2 class="rv d1">Konkretny kierunek treningu</h2>
{checks(["Progi metaboliczne", "Zapotrzebowanie na tlen i sposób jego wykorzystania", "Ograniczenia zawodnika, czyli to, co hamuje wynik", "Priorytety: nad jakim treningiem pracować w pierwszej kolejności"])}</div>
<div class="media rv">{img("badanie-teren", "Badanie wydolnościowe w terenie")}<div class="tag"><b>Badania terenowe</b>także poza laboratorium</div></div></div></div></section>
<section class="sec sec-t"><div class="wrap">{head("Zalety", "Dlaczego<br>ta metoda")}
<div class="feats">
<div class="feat rv"><div class="ic">01</div><h4>Badania terenowe</h4><p>Możemy badać także poza laboratorium.</p></div>
<div class="feat rv d1"><div class="ic">02</div><h4>Ciągła rejestracja</h4><p>Parametry zapisujemy przez cały czas wysiłku.</p></div>
<div class="feat rv d2"><div class="ic">03</div><h4>Przewaga nad mleczanami</h4><p>Pomiar ciągły daje pełniejszy obraz niż badanie stężenia mleczanów we krwi.</p></div></div>
<div class="pbar rv"><div><span class="k">Kompleksowa ocena wydolnościowa</span><b>450 zł</b><span>Na rowerze własnym lub stacjonarnym</span></div><a class="btn btn-p" href="/rezerwacja?usluga=badanie">Umów badanie {AR}</a></div></div></section>
''' + forwho("Dla kogo są badania wydolnościowe w Bielsku-Białej",
             ["Kolarze szosowi, MTB i triathloniści, którzy chcą poznać swoje progi i zaplanować trening na podstawie danych.",
              "Biegacze oraz sportowcy dyscyplin wytrzymałościowych i siłowo-szybkościowych, indywidualnych i drużynowych.",
              "Amatorzy z celem startowym, którzy zaczynają pracę z trenerem i potrzebują punktu odniesienia.",
              "Zawodnicy, którzy chcą wiedzieć, co ogranicza ich wynik i nad czym pracować w pierwszej kolejności."], "biegacz-maska", "Badanie wydolnościowe biegacza") + steps(
    [("Kontakt i termin", "Dzwonisz, piszesz albo wypełniasz formularz. Ustalamy termin w studiu przy ul. Kustronia 12 w Bielsku-Białej. Badania terenowe też są możliwe."),
     ("Przygotowanie", "Podpowiadamy, jak przygotować się do badania, jaki sprzęt zabrać i na czym najlepiej testować: na rowerze własnym lub stacjonarnym."),
     ("Test wysiłkowy", "W trakcie wysiłku rejestrujemy natlenienie mięśni (NIRS, MOXY) oraz wymianę gazową (ergospirometria PNOE). Parametry zapisujemy przez cały czas testu."),
     ("Omówienie wyników", "Pokazujemy progi metaboliczne, zapotrzebowanie na tlen i sposób jego wykorzystania oraz ograniczenia zawodnika."),
     ("Kierunek treningu", "Ustalamy priorytety: nad jakim treningiem pracować w pierwszej kolejności. Na tej podstawie można zbudować plan treningowy, także w ramach opieki trenerskiej.")],
    "Wizyta", "Jak wygląda badanie krok po kroku") + faq(BW_FAQ) + REVIEWS + cta("Umów badanie wydolnościowe", "Napisz lub zadzwoń. Podpowiemy, jak przygotować się do badania.", "badanie-teren", "Formularz kontaktowy")
page("/badania-wydolnosciowe", "Badania wydolnościowe Bielsko-Biała | NIRS i PNOE | Power of Science",
     "Badania wydolnościowe w Bielsku-Białej: NIRS, MOXY i ergospirometria PNOE. Progi metaboliczne, limitery i kierunek treningu. 450 zł.", bw, BW_FAQ)

# ================================================================ OPIEKA TRENERSKA
OT_FAQ = [
    ("Ile kosztuje opieka trenerska?", "Pakiety dla kolarzy i triathlonistów kosztują: Premium 600 zł miesięcznie, Premium Plus 850 zł, a Premium Gold 1600 zł. W Premium Plus i Premium Gold zawodnikiem opiekuje się dwóch trenerów: Michał Brauliński i Maciej Potucha."),
    ("Czy opieka trenerska działa online?", "Tak. Pracujemy na miejscu w Bielsku-Białej oraz zdalnie, z zawodnikami z całej Polski."),
    ("Co obejmuje pakiet Premium?", "Plan na TrainingPeaks i analizę w WKO5, analizę treningów i wyścigów, nieograniczony kontakt z trenerem, analizę badań, doradztwo sprzętowe, treningi grupowe i rabaty."),
    ("Czy trener pracuje z początkującymi?", "Tak. Przyjmujemy zarówno początkujących amatorów, jak i zawodowców. Najważniejsze są chęci i ambicja rozwoju."),
    ("Jak kontaktuję się z trenerem?", "Osobiście, telefonicznie, mailowo oraz przez WhatsApp i Messenger, bez ograniczeń."),
    ("Jakie narzędzia wykorzystujecie w planowaniu treningu?", "Plany prowadzimy na TrainingPeaks, a dane analizujemy w WKO5. Trener ma też wgląd w wyniki badań wydolnościowych."),
    ("Czy dostanę rabat na inne usługi?", "Tak. Podopieczni mają rabaty 20–50% na inne usługi firmy oraz rabaty u partnerów sprzętowych."),
    ("Jak zacząć współpracę?", "Wypełnij formularz współpracy na stronie albo zadzwoń. Trener weryfikuje każde zgłoszenie i decyduje, czy podejmie się współpracy. Jeśli tak, ustalamy termin rozpoczęcia i umawiamy spotkanie osobiste lub online."),
    ("Czy przyjmujecie każdego?", "Nie od razu i nie zawsze. Trener najpierw sprawdza, czy może Ci pomóc i czy ma wolne miejsce. Możesz dostać termin rozpoczęcia, miejsce na liście rezerwowej albo szczerą odpowiedź, że nie podejmiemy się współpracy."),
    ("Co oznacza lista rezerwowa?", "Twoje zgłoszenie jest przyjęte, ale trener nie ma teraz wolnego miejsca. Gdy się zwolni, odezwiemy się i ustalimy termin rozpoczęcia."),
]
OT_START = steps(
    [("Zgłoszenie", "Wypełniasz formularz dopasowany do Twojej dyscypliny: cele, historia treningowa, osiągnięcia i sprzęt."),
     ("Weryfikacja", "Trener czyta zgłoszenie i sprawdza, czy może Ci pomóc i czy ma wolne miejsce."),
     ("Decyzja i termin", "Dostajesz odpowiedź: termin rozpoczęcia współpracy albo miejsce na liście rezerwowej."),
     ("Rozmowa", "Spotykamy się w Bielsku-Białej lub online. Omawiamy wyniki, badania i pakiet."),
     ("Plan i stały kontakt", "Dostajesz plan na TrainingPeaks, a trener analizuje Twoje treningi i wyścigi w WKO5.")],
    "Jak zaczynamy", "Najpierw weryfikacja,<br>potem współpraca").replace("</div></section>", f'''<h3 class="rv" style="margin:56px 0 22px">Jaką odpowiedź możesz dostać</h3><div class="feats">
<div class="feat rv"><h4>Zaczynamy</h4><p>Trener podejmuje się współpracy i podaje konkretny termin rozpoczęcia.</p></div>
<div class="feat rv d1"><h4>Lista rezerwowa</h4><p>Trener chce z Tobą pracować, ale nie ma teraz miejsca. Odezwiemy się, gdy się zwolni.</p></div>
<div class="feat rv d2"><h4>Nie tym razem</h4><p>Jeśli nie podejmiemy się współpracy, powiemy to wprost.</p></div></div>
<a class="btn btn-p rv" style="margin-top:34px" href="/wspolpraca">Wypełnij formularz {AR}</a></div></section>''')
ot = phero("Opieka trenerska", 'Trener Michał Brauliński<br><span class="grad">i Twój plan na sezon</span>',
           "Michał Brauliński prowadzi kolarzy i triathlonistów od młodzika po masters. Łączy wiedzę fizjologa z praktyką trenera: plan na TrainingPeaks, analiza w WKO5 i stały kontakt, na miejscu i zdalnie. Współpraca zaczyna się od zgłoszenia, które trener weryfikuje osobiście.",
           "grupa-gory", cta=("Wypełnij formularz", "/wspolpraca"), cta2=("Zobacz pakiety", "#pakiety"),
           meta=[("13 lat", "doświadczenia trenerskiego i w diagnostyce"), ("1000+", "przebadanych sportowców w 12 lat"), ("AWF Warszawa", "kierunek trenerski"), ("UCI · TP · WKO5", "ukończone kursy")]) + STATS + f'''
<section class="sec sec-t"><div class="wrap"><div class="split">
<div class="coach rv"><span class="av">MB</span><b>Michał Brauliński</b><span>Główny trener, fizjolog</span><span class="ach">Mistrz Świata Masters ITT · Sarajewo 2021</span></div>
<div><span class="eyebrow rv">O trenerze</span><h2 class="rv d1">Kto będzie Cię prowadził</h2>
<p class="rv d2">Michał Brauliński jest trenerem kolarstwa i triathlonu oraz fizjologiem. Ma 13 lat doświadczenia trenerskiego i w diagnostyce wydolnościowej. Pracował w Centrum Diagnostyki Diagnostix i w Progres Lab, a przez ostatnie 12 lat przebadał ponad 1000 sportowców.</p>
<p class="rv d2">Współpracował treningowo i diagnostycznie ze sportowcami wielu dyscyplin: kolarstwa, triathlonu, biegania, piłki nożnej, wioślarstwa i sportów motorowych. Nie boi się wyzwań.</p>
<p class="rv d2">Jego podopieczni to triathloniści oraz kolarze szosowi i MTB, od kategorii młodzika, przez juniora i elitę, po mastersów i amatorów. Wygrywali wiele wyścigów i zawodów, m.in. mistrz Polski elity na torze, mistrzowie Polski Masters i medaliści mistrzostw świata Masters.</p>
<p class="rv d2">Publikuje teksty treningowe i badawcze w ogólnopolskich magazynach sportowych.</p>
<a class="btn btn-g rv d3" href="/kadra" style="margin-top:30px">Cała kadra {AR}</a></div></div></div></section>
{OT_START}
<section class="sec sec-t"><div class="wrap">{head("Zakres opieki", "Co<br>dostajesz")}
<div class="gets">{"".join(f'<div class="get rv{f" d{i % 4}" if i % 4 else ""}"><span>{i + 1:02d}</span><p>{t}</p></div>' for i, t in enumerate([
    "Plany treningowe i edukacja treningowa", "Nieograniczony kontakt z trenerem: osobiście, telefonicznie, mailowo, WhatsApp i Messenger",
    "Kontrola badań morfologicznych, konsultacje dotyczące suplementacji i diety", "Wsparcie mentalne",
    "Treningi indywidualne i spotkania, np. na rowerze lub na siłowni na miejscu", "Analiza badań wydolnościowych i krwi",
    "Plany siłowe układane z trenerem przygotowania motorycznego", "Rabaty 20–50% na inne usługi firmy oraz rabaty u partnerów sprzętowych"]))}</div>
<div class="gal mt"><figure class="w rv">{img("alpy", "Trening grupowy w Alpach")}</figure><figure class="rv d1">{img("shoes", "Analiza ruchu i ustawienia nóg zawodnika")}</figure><figure class="rv d2">{img("siodlo", "Mapa rozkładu nacisku na siodle")}</figure></div></div></section>
<section class="sec sec-t" id="pakiety"><div class="wrap">{head("Pakiety", "Wybierz<br>poziom wsparcia", "Każdy pakiet zawiera opiekę trenerską bez ograniczeń. Droższe dodają treningi indywidualne i diagnostykę. Pakiet i termin startu potwierdzamy po weryfikacji zgłoszenia.")}
<div class="plans">{COACH_PLANS}</div></div></section>
<section class="sec sec-t"><div class="wrap"><div class="split rev">
<div class="media rv">{img("gym", "Analiza ruchu na sali treningowej")}<div class="tag"><b>Drugi trener</b>w pakietach Premium Plus i Gold</div></div>
<div><span class="eyebrow rv">Drugi trener</span><h2 class="rv d1">Maciej Potucha</h2>
<p class="rv d2">Trener przygotowania motorycznego i bikefitter. Absolwent AWF Katowice (wychowanie fizyczne, gimnastyka korekcyjna i wady postawy), certyfikowany trener personalny, instruktor kulturystyki i trójboju siłowego. Odpowiada za plany siłowe i treningi motoryczne podopiecznych.</p>
<a class="btn btn-g rv d3" href="/kadra" style="margin-top:30px">O Macieju {AR}</a></div></div></div></section>
''' + forwho("Dla kogo jest opieka trenerska",
             ["Kolarze szosowi i MTB oraz triathloniści, od początkujących amatorów po zawodowców.", "Zawodnicy, którzy chcą pracować z trenerem na miejscu w Bielsku-Białej albo zdalnie, w całej Polsce.",
              "Osoby, które szukają stałej relacji z trenerem, a nie gotowego planu z internetu.", "Sportowcy chcący połączyć trening z badaniami wydolnościowymi, bikefittingiem i treningiem motorycznym."], "studio-trenazery", "Trening grupowy na trenażerach w studiu") + faq(OT_FAQ) + REVIEWS + cta("Zgłoś się do współpracy", "Wypełnij formularz. Trener zweryfikuje zgłoszenie i odpowie, czy i od kiedy możecie zacząć.", "alpy-grupa", "Formularz kontaktowy")
# Na tej podstronie wszystkie przyciski zapisu prowadzą do formularza współpracy, także te ze wspólnych sekcji.
ot = re.sub(r'href="/(?:kontakt|rezerwacja)">(?:Umów wizytę|Formularz kontaktowy)', 'href="/wspolpraca">Wypełnij formularz', ot)
# Opieka trenerska ma numer trenera, a nie bikefittingu, także we wspólnych sekcjach (FAQ, wezwanie na dole).
ot = ot.replace(TEL_FIT, TEL).replace(TEL_FIT.replace(" ", ""), TEL.replace(" ", ""))
page("/opiekatrenerska", "Michał Brauliński: trener kolarski i triathlonowy | Power of Science",
     "Opieka trenerska dla kolarzy i triathlonistów: Michał Brauliński, plan na TrainingPeaks, analiza WKO5, kontakt bez ograniczeń. Pakiety od 600 zł/mies., online w całej Polsce.", ot, OT_FAQ)

# ================================================================ FORMULARZ WSPÓŁPRACY
# Pytania zależne od dyscypliny są w assets/wspolpraca.js (DYSCYPLINY), wchodzą w miejsca data-d="…".
# Z REZERWACJE=live formularz wysyła przez /api/kontakt, bez tego otwiera gotowy e-mail.
WP_API = " data-api" if os.environ.get("REZERWACJE") == "live" else ""
wp_kroki = "".join(f'<li><button type="button" disabled>{k}</button></li>' for k in ["Dyscyplina", "Cele", "Historia", "Sprzęt", "Kontakt"])
wp = f'''<link rel="stylesheet" href="/assets/wspolpraca.css">
<section class="wp-top"><div class="wrap"><div class="crumbs"><a href="/">Strona główna</a> / <a href="/opiekatrenerska">Opieka trenerska</a> / Formularz</div>
<h1>Zgłoś się do współpracy</h1><p class="lead">Opowiedz o swoich celach i dotychczasowym treningu. Trener zweryfikuje zgłoszenie i odpowie, czy i od kiedy możecie zacząć. Jeśli nie ma teraz miejsca, możesz trafić na listę rezerwową.</p></div></section>
<section class="wp-sec"><div class="wrap"><div id="wp"><ol class="wp-s">{wp_kroki}</ol>
<form novalidate{WP_API} data-mail="{MAIL_OT}"><input class="hp" name="www" tabindex="-1" autocomplete="off" aria-hidden="true">
<section class="wp-k" hidden><h2 tabindex="-1" id="wp-h1">Co chcesz trenować?</h2><p class="in">Wybierz główną dyscyplinę.</p><div class="wp-dys" role="radiogroup" aria-labelledby="wp-h1"></div></section>
<section class="wp-k" hidden><h2 tabindex="-1">Twoje cele: <span data-d="nazwa"></span></h2><p class="in">Pola bez dopisku „opcjonalnie” są potrzebne. W pytaniach z przyciskami zaznacz to, co pasuje.</p>
<div class="wp-g"><label class="full">Jaki jest Twój główny cel?<textarea name="cel" required maxlength="1500"></textarea></label></div>
<div class="wp-g" data-d="pytania"></div>
<div class="wp-g"><label>Najważniejszy start i data (opcjonalnie)<input name="start" maxlength="200" autocomplete="off"></label>
<label>Ile godzin tygodniowo możesz trenować? (opcjonalnie)<input name="dostepnosc" maxlength="100" autocomplete="off" placeholder="np. 8–10 h, w weekend więcej"></label></div></section>
<section class="wp-k" hidden><h2 tabindex="-1">Historia i osiągnięcia</h2><p class="in">Godziny podaj w przybliżeniu. Sumę z roku pokazują Strava, Garmin Connect i TrainingPeaks. O zdrowiu i kontuzjach porozmawiamy osobiście, nie wpisuj ich tutaj.</p>
<div class="wp-g"><label>Od którego roku trenujesz regularnie?<input name="rok" type="number" inputmode="numeric" required min="1950" step="1" placeholder="np. 2019" data-blad="Sprawdź rok rozpoczęcia treningów."></label><span></span>
<label>Godziny treningu, ostatnie 12 miesięcy<input name="godziny1" type="number" inputmode="numeric" required min="0" max="3000" step="1" placeholder="np. 420" data-blad="Podaj liczbę godzin z całego roku, bez miejsc po przecinku."><small data-h="godziny1" aria-live="polite"></small></label>
<label>Godziny treningu, wcześniejsze 12 miesięcy<input name="godziny2" type="number" inputmode="numeric" required min="0" max="3000" step="1" placeholder="np. 350" data-blad="Podaj liczbę godzin z całego roku, bez miejsc po przecinku."><small data-h="godziny2" aria-live="polite"></small></label>
<label class="full">Dotychczasowa historia treningowa (opcjonalnie)<textarea name="historia" maxlength="2500" placeholder="Jak zaczynałeś lub zaczynałaś, jak wygląda Twój typowy tydzień, co działało, a co nie"></textarea></label>
<fieldset class="wp-c"><legend>Czy pracowałeś lub pracowałaś już z trenerem?</legend><label><input type="radio" name="trener" value="Tak" required data-blad="Zaznacz, czy masz za sobą współpracę z trenerem."><span>Tak</span></label><label><input type="radio" name="trener" value="Nie" required><span>Nie</span></label></fieldset>
<label class="full wp-tr" hidden>Jak wyglądała ta współpraca? (opcjonalnie)<textarea name="trener_opis" maxlength="800" placeholder="Jak długo trwała, co się sprawdziło, czego zabrakło"></textarea></label>
<label class="full">Osiągnięcia (opcjonalnie)<textarea name="osiagniecia" maxlength="1500"></textarea></label>
<h3>Twoje wyniki (opcjonalnie)</h3></div><div class="wp-g" data-d="wyniki"></div></section>
<section class="wp-k" hidden><h2 tabindex="-1">Narzędzia do treningu</h2><p class="in">Zaznacz wszystko, z czego korzystasz. Jeśli czegoś nie masz, nic nie szkodzi.</p>
<div class="wp-g" data-d="sprzet"></div><div class="wp-g"><label class="full">Modele i inne narzędzia (opcjonalnie)<textarea name="sprzet_inne" maxlength="500" placeholder="np. zegarek Garmin 965, pedały z pomiarem mocy"></textarea></label></div></section>
<section class="wp-k" hidden><h2 tabindex="-1">Jak się z Tobą skontaktować?</h2><p class="in">Jeśli nie masz 18 lat, formularz wysyła rodzic lub opiekun.</p>
<div class="wp-g"><label>Imię i nazwisko<input name="imie" required maxlength="100" autocomplete="name"></label><label>E-mail<input name="email" type="email" required maxlength="200" autocomplete="email" data-blad="Sprawdź adres e-mail."></label>
<label>Telefon (opcjonalnie)<input name="tel" type="tel" maxlength="30" autocomplete="tel"></label>
<label>Pakiet<select name="pakiet"><option>Jeszcze nie wiem</option><option>Premium</option><option>Premium Plus</option><option>Premium Gold</option></select></label>
<label class="full">Od kiedy chcesz zacząć? (opcjonalnie)<input name="od_kiedy" maxlength="100" autocomplete="off" placeholder="np. od lutego albo jak najszybciej"></label>
<fieldset class="wp-c"><legend>Jeśli nie ma teraz wolnego miejsca, wpisać Cię na listę rezerwową?</legend><label><input type="radio" name="rezerwa" value="Tak" required data-blad="Zaznacz, czy wpisać Cię na listę rezerwową."><span>Tak, mogę poczekać</span></label><label><input type="radio" name="rezerwa" value="Nie" required><span>Nie</span></label></fieldset>
<label class="full wp-z"><input type="checkbox" name="zgoda" required><span>Wyrażam zgodę na kontakt w sprawie współpracy i użycie podanych informacji do przygotowania rozmowy. Administratorem danych jest Power of Science Performance Lab. <a href="/polityka-prywatnosci" target="_blank">Polityka prywatności</a></span></label></div>
<div class="wp-p"></div></section>
<p class="wp-err" role="alert"></p>
<div class="wp-b"><button type="button" class="wp-w">← Wstecz</button><button class="btn btn-p wp-d"><span>Dalej</span> {AR}</button></div></form>
<div class="wp-ok" hidden><h2 tabindex="-1">Zgłoszenie wysłane</h2><p class="lead">Dziękujemy. Trener zweryfikuje zgłoszenie i odpowie, czy podejmie się współpracy i od kiedy możecie zacząć. Wysłanie formularza nie jest jeszcze rozpoczęciem współpracy.</p><div class="hero-cta" style="margin-top:28px"><a class="btn btn-g" href="/opiekatrenerska">Wróć do opieki trenerskiej</a></div></div>
<div class="wp-got" hidden><h2 tabindex="-1">Zostało tylko wysłać</h2><p class="lead">Otwórz gotowy e-mail i kliknij w nim „Wyślij”. Jeśli się nie otwiera, skopiuj treść i wyślij ją na {MAIL_OT}.</p>
<div class="hero-cta"><a class="btn btn-p" href="mailto:{MAIL_OT}">Otwórz e-mail {AR}</a><button type="button" class="btn btn-g kop">Kopiuj treść</button></div>
<textarea readonly aria-label="Treść zgłoszenia"></textarea><button type="button" class="wp-w pop">← Popraw odpowiedzi</button></div></div>
<noscript><p>Formularz wymaga JavaScript. Zadzwoń: {TEL} albo napisz: {MAIL_OT}</p></noscript>
<aside class="wp-help"><div><b>Wolisz porozmawiać?</b><span>Zadzwoń, a omówimy Twoje cele przez telefon.</span></div><a class="btn btn-g" href="tel:{TEL.replace(" ", "")}">Zadzwoń {TEL}</a></aside></div></section>
<script src="/assets/wspolpraca.js" defer></script>'''
page("/wspolpraca", "Formularz współpracy z trenerem | Power of Science",
     "Zgłoś się do współpracy z trenerem Power of Science. Formularz dopasowany do dyscypliny: kolarstwo, triathlon, bieganie i pływanie. Bielsko-Biała i online.", wp)

# ================================================================ TRENING MOTORYCZNY
TM_FAQ = [
    ("Ile kosztuje trening motoryczny w Bielsku-Białej?", "Trening indywidualny kosztuje 150 zł, a dla dwóch osób 200 zł. Pakiet plan + 2 treningi to 400 zł miesięcznie, a pakiet 10 treningów kosztuje 1200 zł."),
    ("Ile trwa jeden trening?", "Trening indywidualny trwa od 1 do 1,5 godziny."),
    ("Czy trening motoryczny jest tylko dla sportowców?", "Nie. Pomaga także w rehabilitacji, powrocie do sprawności po urazach, zdrowiu i kondycji ogólnej, osobom starszym oraz dzieciom i młodzieży."),
    ("Jak trening motoryczny pomaga kolarzom i biegaczom?", "U kolarzy poprawia technikę pedałowania, siłę maksymalną i moc oraz zmniejsza ryzyko urazów. U biegaczy poprawia technikę i ekonomikę biegu oraz zmniejsza ryzyko tendinopatii i dolegliwości pleców."),
    ("Czy trening motoryczny zmniejsza ryzyko kontuzji?", "Tak, zwiększa odporność tkanek i stabilność stawów, dlatego działa także jako profilaktyka kontuzji."),
    ("Co zawiera pakiet plan + 2 treningi?", "Pakiet za 400 zł miesięcznie obejmuje plan treningowy oraz dwa treningi indywidualne w miesiącu."),
    ("Jak się zapisać na trening motoryczny?", f"Zadzwoń pod numer {TEL_FIT}, napisz do nas albo wypełnij formularz kontaktowy. Umówimy termin w studiu przy ul. Kustronia 12."),
]
tm = phero("Trening motoryczny", 'Siła, która<br><span class="grad">jedzie na rowerze</span>',
           "Rozwijamy siłę, moc, szybkość, wytrzymałość, koordynację i elastyczność. Trening dobieramy do Twoich potrzeb i celów, a przy okazji działa jak profilaktyka kontuzji.",
           "gym", cta=(f"Zapisz się: {TEL_FIT}", f"tel:{TEL_FIT.replace(' ', '')}"), cta2=("Zobacz ceny", "#ceny"),
           meta=[("od 150 zł", "trening indywidualny"), ("1–1,5 h", "jeden trening"), ("400 zł / mies.", "plan + 2 treningi")]) + STATS + f'''
<section class="sec sec-t"><div class="wrap"><div class="split">
<div><span class="eyebrow rv">Korzyści</span><h2 class="rv d1">Po co trening motoryczny</h2>
{checks(["Mniej kontuzji dzięki większej odporności tkanek i stabilności stawów", "Lepszy metabolizm, w tym gospodarka glikemiczna i mobilizacja kwasów tłuszczowych",
         "Lepsze wyniki w kolarstwie, bieganiu i pływaniu, bo siła przekłada się na moc", "Lepsza sylwetka i postawa ciała", "Mocniejsze kości i mniejsze ryzyko złamań"])}</div>
<div class="media rv">{img("studio-2", "Sala treningu motorycznego w studiu")}</div></div></div></section>
<section class="sec sec-t"><div class="wrap">{head("W Twoim sporcie", "Efekt<br>na trasie")}
<div class="feats">
<div class="feat rv"><div class="ic">01</div><h4>Kolarstwo</h4><p>Lepsza technika pedałowania, siła maksymalna, wyższe waty, większy komfort jazdy i mniej urazów.</p></div>
<div class="feat rv d1"><div class="ic">02</div><h4>Bieganie</h4><p>Większa wytrzymałość i szybkość, lepsza technika i ekonomika biegu, mniej tendinopatii i dolegliwości pleców.</p></div>
<div class="feat rv d2"><div class="ic">03</div><h4>Pływanie</h4><p>Lepsza ruchomość odcinka piersiowego i stawów barkowych oraz siła mięśni wokół nich.</p></div></div></div></section>
<section class="sec sec-t" id="ceny"><div class="wrap">{head("Oferta", "Wybierz<br>formę treningu")}
<div class="pcards">
<a class="pc rv" href="/rezerwacja?usluga=motoryczny-1"><span class="k">Trening indywidualny</span><b>150 zł</b><span>1–1,5 h dla jednej osoby. Dla dwóch osób 200 zł.</span></a>
<a class="pc hl rv d1" href="/kontakt?usluga=Trening+motoryczny"><span class="k">Plan + 2 treningi</span><b>400 zł <small>/ mies.</small></b><span>Plan treningowy i dwa treningi indywidualne w miesiącu</span></a>
<a class="pc rv d2" href="/kontakt?usluga=Trening+motoryczny"><span class="k">Pakiet 10 treningów</span><b>1200 zł</b><span>Dziesięć treningów indywidualnych</span></a></div></div></section>
<section class="sec sec-t"><div class="wrap"><div class="split rev">
<div class="media rv">{img("shoes", "Analiza osi nóg biegacza z zaznaczonymi punktami pomiarowymi")}</div>
<div><span class="eyebrow rv">Dla każdego</span><h2 class="rv d1">Nie tylko dla zawodników</h2>
<p class="rv d2">Trening motoryczny pomaga w sporcie, rehabilitacji i powrocie do sprawności po urazach, ale też w zdrowiu i kondycji ogólnej. Wspiera osoby starsze w utrzymaniu masy mięśniowej i mineralizacji kości, a dzieci i młodzież w nauce podstawowych umiejętności ruchowych.</p></div></div></div></section>
''' + forwho("Dla kogo jest trening motoryczny w Bielsku-Białej",
             ["Kolarze, biegacze i triathloniści, którzy chcą jechać i biec mocniej, a przy tym rzadziej łapać kontuzje.", "Amatorzy, którzy chcą poprawić sylwetkę, postawę i ogólną sprawność.",
              "Osoby wracające do sprawności po urazach oraz seniorzy dbający o masę mięśniową i mineralizację kości.", "Dzieci i młodzież, które uczą się podstawowych umiejętności ruchowych."], "grupa-studio", "Zawodnicy przed studiem") + steps(
    [("Rozmowa o celach", "Zapisujesz się telefonicznie lub piszesz do nas. Ustalamy, czego potrzebujesz: wyniku w sporcie, zdrowia czy powrotu do formy."),
     ("Ocena i plan", "Trener przygotowania motorycznego dobiera ćwiczenia i obciążenia do Twojego sportu, poziomu i celów."),
     ("Treningi w studiu", "Trenujesz indywidualnie w Power of Science w Bielsku-Białej. Jeden trening trwa 1–1,5 godziny."),
     ("Kontrola postępów", "Na bieżąco korygujemy plan, a siłę łączymy z treningiem sportowym, tak aby przekładała się na wynik na trasie.")],
    "Wizyta", "Jak wygląda współpraca krok po kroku") + faq(TM_FAQ) + REVIEWS + cta("Zacznij trenować siłę", "Zapisz się telefonicznie lub napisz do nas.", "gym", "Formularz kontaktowy")
page("/treningmotoryczny", "Trening motoryczny Bielsko-Biała | od 150 zł | Power of Science",
     "Trening motoryczny w Bielsku-Białej dla kolarzy, biegaczy i triathlonistów: siła, moc, profilaktyka kontuzji. Od 150 zł, pakiet 10 treningów 1200 zł.", tm, TM_FAQ)

# ================================================================ TLENOTERAPIA
TL_FAQ = [
    ("Ile kosztuje tlenoterapia hiperbaryczna w Bielsku-Białej?", "Pojedyncza sesja trwająca 60 minut kosztuje 130 zł."),
    ("Na czym polega tlenoterapia hiperbaryczna?", "Polega na oddychaniu tlenem w warunkach podwyższonego ciśnienia, w komorze hiperbarycznej."),
    ("Ile trwa jedna sesja?", "Jedna sesja trwa 60 minut."),
    ("Czy są pakiety sesji?", "Tak. Pakiety kilku sesji ustalamy indywidualnie. Napisz lub zadzwoń, a podamy aktualną ofertę i wolne terminy."),
    ("Czy przed sesją trzeba się skontaktować?", "Tak. Przed pierwszą sesją skontaktuj się z nami, aby omówić swoją sytuację. Informacje na stronie mają charakter ogólny."),
    ("Czy tlenoterapię można łączyć z innymi usługami?", "Tak. Sesję możesz połączyć w jednej wizycie z badaniem wydolnościowym, bikefittingiem lub treningiem motorycznym, bo wszystkie usługi mamy w jednym studiu w Bielsku-Białej."),
    ("Jak umówić sesję tlenoterapii?", f"Zadzwoń pod numer {TEL_FIT} lub {TEL}, napisz do nas albo użyj formularza kontaktowego. Podamy wolne terminy i omówimy Twoją sytuację przed pierwszą sesją."),
    ("Gdzie odbywają się sesje?", "Sesje odbywają się w studiu Power of Science Performance Lab przy ul. Kustronia 12 w Bielsku-Białej."),
]
tl = phero("Tlenoterapia hiperbaryczna", 'Tlen pod<br><span class="grad">ciśnieniem</span>',
           "Sesje tlenoterapii w komorze hiperbarycznej w studiu Power of Science. Tlenoterapia hiperbaryczna polega na oddychaniu tlenem w warunkach podwyższonego ciśnienia.",
           "tlen-komora", cta=("Zapytaj o termin", "/kontakt?usluga=Tlenoterapia+hiperbaryczna"), cta2=(f"Zadzwoń {TEL}", f"tel:{TEL.replace(' ', '')}"),
           meta=[("O₂", "komora hiperbaryczna"), ("60 min", "jedna sesja"), ("130 zł", "pojedyncza sesja")]) + STATS + f'''
<section class="sec sec-t"><div class="wrap"><div class="split">
<div><span class="eyebrow rv">O usłudze</span><h2 class="rv d1">Tlenoterapia hiperbaryczna w studiu Power of Science</h2>
<p class="rv d2">Tlenoterapia hiperbaryczna polega na oddychaniu tlenem w warunkach podwyższonego ciśnienia, w komorze hiperbarycznej. W naszym studiu w Bielsku-Białej pojedyncza sesja trwa 60 minut i kosztuje 130 zł.</p>
<p class="rv d2">Tlenoterapię mamy w jednym miejscu z badaniami wydolnościowymi, bikefittingiem, treningiem motorycznym i opieką trenerską. Dzięki temu możesz zadbać o regenerację tam, gdzie trenujesz, i łatwo połączyć kilka usług w jednej wizycie.</p></div>
<div class="pstack rv"><div class="pc hl"><span class="k">Pojedyncza sesja</span><b>130 zł</b><span>Sesja tlenoterapii w komorze hiperbarycznej, 60 minut</span></div>
<div class="pc"><span class="k">Pakiety sesji</span><b style="font-size:30px">indywidualnie</b><span>Pakiety kilku sesji ustalamy indywidualnie. Napisz lub zadzwoń, a podamy aktualną ofertę i wolne terminy.</span></div>
<p class="note">Informacje na tej stronie mają charakter ogólny i nie zastępują porady lekarza. Przed pierwszą sesją skontaktuj się z nami, aby omówić swoją sytuację.</p></div></div></div></section>
''' + forwho("Dla kogo jest tlenoterapia hiperbaryczna w Bielsku-Białej",
             ["Sportowcy i aktywni amatorzy, którzy chcą włączyć sesje w komorze hiperbarycznej do swojej rutyny regeneracyjnej.",
              "Osoby, które chcą skorzystać z tlenoterapii w jednym miejscu z badaniami, treningiem i opieką trenerską.",
              "Każdy, kto przed pierwszą sesją chce omówić swoją sytuację z naszym zespołem."], "studio-wnetrze", "Wnętrze studia Power of Science") + steps(
    [("Kontakt i rozmowa", "Dzwonisz lub piszesz. Przed pierwszą sesją omawiamy Twoją sytuację i ustalamy termin."),
     ("Sesja w komorze", "Oddychasz tlenem w warunkach podwyższonego ciśnienia. Pojedyncza sesja trwa 60 minut."),
     ("Kolejne sesje", "Jeśli planujesz więcej sesji, ustalamy pakiet indywidualnie i podajemy aktualną ofertę oraz wolne terminy.")],
    "Wizyta", "Jak wygląda sesja krok po kroku") + faq(TL_FAQ) + REVIEWS + cta("Umów sesję", "Zadzwoń lub napisz, a ustalimy termin.", "tlen-komora", "Formularz kontaktowy")
page("/tlenoterapia-hiperbaryczna", "Tlenoterapia hiperbaryczna Bielsko-Biała | 130 zł | Power of Science",
     "Tlenoterapia hiperbaryczna w Bielsku-Białej: sesja 60 min w komorze hiperbarycznej za 130 zł, pakiety ustalane indywidualnie. Studio Power of Science.", tl, TL_FAQ)

# ================================================================ CENNIK
of = f'''<section class="hero phero" style="min-height:60svh"><div class="hero-bg">{img("studio-wnetrze", "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Strona główna</a> / Cennik</div><h1 class="rv d1">Jasne <span class="grad">ceny</span></h1><p class="lead rv d2">Wszystkie usługi w jednym miejscu. Pytania o pakiety, rabaty i terminy kieruj do nas telefonicznie lub mailowo.</p>
<div class="hero-cta rv d3"><a class="btn btn-p" href="/rezerwacja">Umów wizytę {AR}</a></div></div></section>
<section class="sec" style="padding-top:60px"><div class="wrap"><div class="tabset">
<div class="tabs rv"><button class="on" data-t="t1">Bikefitting</button><button data-t="t2">Opieka trenerska</button><button data-t="t3">Treningi indywidualne</button><button data-t="t4">Badania i terapia</button></div>
<div class="tpanel on" id="t1"><div class="plist">
{prow("Pełny bikefitting", "ok. 3 h, rower szosowy, MTB lub e-bike", "750 zł", rez="fit-szosa")}
{prow("Pełny bikefitting, triathlon lub jazda na czas", "ok. 3 h", "850 zł", rez="fit-tri")}
{prow("Bikefitting dwóch rowerów", "ok. 4,5 h, podczas jednej wizyty", "1250 zł", rez="fit-2")}
{prow("Bikefitting dwóch rowerów, w tym triathlon lub TT", "ok. 4,5 h, podczas jednej wizyty", "1350 zł", rez="fit-2-tri")}
{prow("Konsultacja bikefittingowa z drobnymi korektami", "ok. 1,5 h", "300 zł", rez="fit-konsultacja")}
{prow("Prefitting przed zakupem roweru", "ok. 1,5 h", "550 zł", rez="fit-pre")}
{prow("Dokończenie prefittingu na ostatecznym rowerze", "ok. 1,5 h", "300 zł", rez="fit-pre-2")}
{prow("Indywidualne wkładki FootBalance", "wykonane na miejscu", "400 zł", rez="fit-wkladki")}
{prow("Dobór siodła na matach tensometrycznych Gebiomized", "ok. 1,5 h", "400 zł", rez="fit-siodlo")}</div></div>
<div class="tpanel" id="t2"><div class="plans">{COACH_PLANS}</div></div>
<div class="tpanel" id="t3"><div class="plist">
{prow("Trening kolarski z trenerem", "1,5–2 h, 1 osoba (2 osoby: 300 zł)", "250 zł", rez="kolarski-1")}
{prow("Trening kolarski za skuterem", "1–1,5 h, 1 osoba (2 osoby: 250 zł)", "200 zł", rez="skuter-1")}
{prow("Trening motoryczny lub siłowy", "1–1,5 h, 1 osoba (2 osoby: 200 zł)", "150 zł", rez="motoryczny-1")}
{prow("Przygotowanie motoryczne kolarstwo i triathlon", "plan miesięczny i 2 sesje indywidualne", "400 zł / mies.")}
{prow("Pakiet 10 treningów motorycznych", "", "1200 zł")}</div></div>
<div class="tpanel" id="t4"><div class="plist">
{prow("Kompleksowa ocena wydolnościowa", "na rowerze własnym lub stacjonarnym", "450 zł", rez="badanie")}
{prow("Tlenoterapia hiperbaryczna", "sesja 60 min w komorze hiperbarycznej", "130 zł", rez="tlen")}</div></div>
<p class="mt rv" style="color:var(--mut)">Podopieczni opieki trenerskiej mają rabaty 20–50% na inne usługi firmy. Pakiety tlenoterapii ustalamy indywidualnie.</p>
</div></div></section>''' + cta("Masz pytania o ofertę?", "Zadzwoń lub napisz. Pomożemy dobrać usługę.")
page("/oferta", "Cennik usług | Power of Science Bielsko-Biała",
     "Cennik: bikefitting od 750 zł, badanie wydolnościowe 450 zł, opieka trenerska od 600 zł/mies., trening motoryczny od 150 zł, tlenoterapia 130 zł.", of)

# ================================================================ KADRA
TEAM = [
    ("MB", "Trener i fizjolog", "Michał Brauliński", "AWF Warszawa, kierunek trenerski", "kolarstwo i triathlon, diagnostyka wydolnościowa",
     "Absolwent AWF Warszawa, kierunek trenerski. Trener kolarstwa i triathlonu. Ma 13 lat doświadczenia trenerskiego i w diagnostyce wydolnościowej.",
     ["Współpracował treningowo i diagnostycznie ze sportowcami wielu dyscyplin: kolarstwa, triathlonu, biegania, piłki nożnej, wioślarstwa i sportów motorowych. W ciągu ostatnich 12 lat przebadał ponad 1000 sportowców. Nie boi się wyzwań.",
      "Ukończył też kursy UCI, TrainingPeaks, WKO5 oraz z diagnostyki wydolnościowej.",
      "Specjalizuje się w badaniach wydolnościowych w sportach wytrzymałościowych. Pracował w Centrum Diagnostyki Diagnostix i w Progres Lab.",
      "Mistrz Świata Masters w jeździe indywidualnej na czas (kategoria 19–34 lata, Sarajewo 2021). Były kolarz elity, reprezentował m.in. Voster Cycling Team, BSA Pro Tour, Legię Warszawa i Sante Whistle BSA.",
      "Jego podopieczni to triathloniści oraz kolarze szosowi i MTB, od kategorii młodzika, przez juniora i elitę, po mastersów i amatorów. Jego zawodnicy wygrywali wiele wyścigów i zawodów, m.in. mistrz Polski elity na torze, mistrzowie Polski Masters oraz medaliści mistrzostw świata Masters. Publikuje teksty treningowe i badawcze w ogólnopolskich magazynach sportowych."]),
    ("MP", "Bikefitter i trener przygotowania motorycznego", "Maciej Potucha", "AWF Katowice, wychowanie fizyczne (gimnastyka korekcyjna i wady postawy)", "bikefitting, przygotowanie motoryczne",
     "Absolwent AWF Katowice, wychowanie fizyczne, ze specjalizacją w gimnastyce korekcyjnej i wadach postawy. Certyfikowany trener personalny, instruktor kulturystyki i trójboju siłowego.",
     ["Ukończył kursy z treningu funkcjonalnego, techniki przysiadu, kształtowania siły i mocy oraz suplementacji. Wcześniej trenował piłkę nożną i trójbój siłowy.",
      "Obecnie ściga się w Elicie w klubie Power of Science RK Exclusive Doors. Wygrywał m.in. Starachowicką Strzałę, Europa Starachowice Race i Rurę na Kocierz."]),
    ("ZF", "Masażystka, współpraca przy wyjazdach", "Zuzanna Froń", "AWF Katowice, fizjoterapia (ostatni rok studiów)", "masaż i regeneracja",
     "Masażystka i studentka ostatniego roku fizjoterapii na AWF w Katowicach. Wcześniej ścigała się w kategorii U-23, więc zna kolarstwo także od strony zawodniczki.",
     ["Na wyjazdach prowadzi bufety i ogarnia organizację. Dba o regenerację uczestników i o dobrą atmosferę w całej ekipie."]),
]
team = "".join(
    f'''<div class="mem rv{f" d{i}" if i else ""}"><div class="ph">{a}</div><div class="bd"><div class="rl">{r}</div><h4>{n}</h4>
<dl><dt>Wykształcenie</dt><dd>{e}</dd><dt>Specjalizacja</dt><dd>{s}</dd></dl><p>{b}</p>
<details class="bio"><summary>Pełny biogram</summary>{"".join(f"<p>{x}</p>" for x in more)}</details></div></div>'''
    for i, (a, r, n, e, s, b, more) in enumerate(TEAM))
kd = f'''<section class="hero phero" style="min-height:66svh"><div class="hero-bg">{img("zespol", "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Strona główna</a> / Kadra</div><span class="eyebrow rv">Kadra</span><h1 class="rv d1">Ludzie, którzy<br><span class="grad">to przejechali</span></h1>
<p class="lead rv d2">Cała nasza kadra to wychowankowie Akademii Wychowania Fizycznego, z szeroką wiedzą z fizjologii, biomechaniki i przygotowania motorycznego. Do tego doświadczenie z krajowych i światowych startów.</p></div></section>
{STATS}<section class="sec sec-t"><div class="wrap"><div class="team">{team}</div></div></section>''' + REVIEWS + cta("Poznajmy się", "Napisz lub zadzwoń. Opowiedz nam o swoich celach.")
page("/kadra", "Kadra trenerska | Power of Science Bielsko-Biała",
     "Kadra Power of Science: Michał Brauliński (trener i fizjolog, Mistrz Świata Masters), Maciej Potucha (bikefitter, trener motoryczny), Zuzanna Froń (masaż i regeneracja).", kd)

# ================================================================ KONTAKT
opts = "".join(f"<option>{o}</option>" for o in ["Bikefitting", "Opieka trenerska", "Badanie wydolnościowe", "Trening motoryczny", "Trening kolarski", "Tlenoterapia hiperbaryczna", "Masaż", "Peleton Tour", "Inne"])
kt = f'''<section class="hero phero" style="min-height:60svh"><div class="hero-bg">{img("budynek-bikestore", "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Strona główna</a> / Kontakt</div><span class="eyebrow rv">Kontakt</span><h1 class="rv d1">Porozmawiajmy o<br><span class="grad">Twoim celu</span></h1><p class="lead rv d2">Napisz, zadzwoń lub wpadnij do studia w Bielsku-Białej. Odpowiadamy na pytania o usługi, terminy i ceny.</p></div></section>
<section class="sec" style="padding-top:60px"><div class="wrap"><div class="ct">
<div class="ci rv"><div><span>Studio</span><b>Power of Science Performance Lab</b><br><b style="font-size:17px;color:#c4ccd6">{ADR}</b><br><a class="acc" style="font-size:15px" href="{G_READ}" rel="noopener">Otwórz w Mapach Google ↗</a></div>
<div><span>Bikefitting</span><a href="mailto:{MAIL_FIT}">{MAIL_FIT}</a><br>{tel(TEL_FIT)} · {tel(TEL)}</div>
<div><span>Pozostałe usługi</span>{f'<a href="mailto:{MAIL}">{MAIL}</a><br>' if MAIL else ""}{tel(TEL)}</div>
<div><span>Social media</span><a href="{FB}" rel="noopener">Facebook</a> · <a href="{IG}" rel="noopener">Instagram</a></div></div>
<form class="f rv d1"{" data-api" if LIVE else ""} data-mail="{MAIL or MAIL_FIT}" data-mailf="{MAIL_FIT}"><input class="hp" name="www" tabindex="-1" autocomplete="off" aria-hidden="true">
<label>Imię i nazwisko<input name="imie" required autocomplete="name"></label><label>Telefon (opcjonalnie)<input name="tel" type="tel" autocomplete="tel"></label>
<label class="full">E-mail<input name="email" type="email" required autocomplete="email"></label>
<label class="full">Czego dotyczy zapytanie<select name="usluga">{opts}</select></label>
<label class="full">Wiadomość<textarea name="msg" placeholder="Twoje cele, dyscyplina, preferowany termin…"></textarea></label>
<label class="full cons"><input type="checkbox" required>Wyrażam zgodę na kontakt w sprawie mojego zapytania. Administratorem danych jest Power of Science Performance Lab.</label>
<button class="btn btn-p full" style="justify-content:center">{"Wyślij wiadomość" if LIVE else "Przygotuj wiadomość"} {AR}</button>
<p class="full" style="font-size:13px;color:var(--mut)">{"Odpowiemy na podany adres e-mail." if LIVE else "Przycisk otworzy Twój program pocztowy z gotową wiadomością do nas."}</p></form></div>
<div class="map rv"><iframe title="Mapa dojazdu do studia" loading="lazy" src="{G_EMBED}"></iframe></div></div></section>'''
page("/kontakt", "Kontakt i rezerwacja | Power of Science Bielsko-Biała", f"Power of Science Performance Lab, {ADR}. Tel. {TEL_FIT}, {TEL}. Umów bikefitting, badanie wydolnościowe lub konsultację trenerską.", kt)

# ================================================================ REZERWACJA I VOUCHERY
REZ_JS = (f'<script type="application/json" id="rez-dane">{json.dumps(REZ, ensure_ascii=False)}</script>'
          + ("" if LIVE else '<script src="/assets/rezerwacja-demo.js" defer></script>') + '<script src="/assets/rezerwacja.js" defer></script>')
DEMO_BAR = "" if LIVE else '<p class="rz-demo"><b>Wersja próbna.</b> Terminy nie są jeszcze pobierane z kalendarza, nic nie jest pobierane z konta i maile nie wychodzą.</p>'
HELP = f'''<aside class="rz-help"><div><b>Wolisz umówić się z człowiekiem?</b><span>Zadzwoń albo zostaw wiadomość, oddzwonimy z terminem.</span></div>
<div class="rz-help-b"><a class="btn btn-g" href="tel:{TEL_FIT.replace(" ", "")}">Zadzwoń {TEL_FIT}</a><a class="btn btn-g" href="/kontakt">Napisz przez formularz</a></div></aside>'''
ZGODA = 'Akceptuję <a href="/regulamin" target="_blank">regulamin</a> i zapoznałem/am się z <a href="/polityka-prywatnosci" target="_blank">polityką prywatności</a>.'


def rez_page(tryb, h1, lead, body):
    return f'''<section class="rz-top"><div class="wrap"><h1>{h1}</h1><p class="lead">{lead}</p>{DEMO_BAR}</div></section>
<section class="rz-sec"><div class="wrap"><div id="rz" data-tryb="{tryb}">{body}</div>
<noscript><p>Rezerwacja online wymaga JavaScript. Zadzwoń: {TEL_FIT}</p></noscript>{HELP}</div></section>'''


POLA = '''<label>Imię i nazwisko<input name="imie" required maxlength="100" autocomplete="name"></label>
<label>E-mail<input name="email" type="email" required maxlength="200" autocomplete="email"></label>'''
KROKI = ["Rodzaj", "Usługa", "Termin", "Dane", "Płatność"]
rez = rez_page("rezerwacja", "Zarezerwuj termin", f"Bikefitting zarezerwujesz online: wybierz godzinę i wpłać {REZ['ustawienia']['zadatek_zl']} zł zadatku. Na pozostałe usługi umówisz się telefonicznie lub przez formularz, możesz też kupić voucher.", f'''
<ol class="wz-s">{"".join(f'<li><button type="button" disabled><b>{k}</b><span></span></button></li>' for k in KROKI)}</ol>
<form class="wz-f" novalidate>
<section hidden><h2 tabindex="-1">Co Cię interesuje?</h2><div class="wz-g">{"".join(f'<button type="button" data-g="{g["nazwa"]}">{img(g["img"], "")}<b>{g["nazwa"]}</b><span>{g["opis"]}</span></button>' for g in REZ["grupy"])}</div></section>
<section hidden><h2 tabindex="-1">Wybierz usługę</h2><div class="rz-us"></div></section>
<section hidden><h2 class="wz-th" tabindex="-1">Wybierz termin</h2><div class="wz-t"><div class="rz-t" aria-live="polite"></div>
<aside class="wz-v"><h3>Kup voucher</h3><p>Ważność {REZ['ustawienia']['voucher_miesiace']} miesięcy. Termin ustalisz indywidualnie.</p><a class="btn btn-g" href="/voucher"></a></aside></div></section>
<section hidden><h2 tabindex="-1">Twoje dane</h2><div class="wz-r"></div><div class="rz-p">{POLA}
<label>Telefon<input name="tel" type="tel" required maxlength="30" autocomplete="tel"></label>
<label>NIP do faktury <small>(opcjonalnie)</small><input name="nip" maxlength="20" inputmode="numeric"></label>
<label class="full">Uwagi <small>(opcjonalnie)</small><textarea name="uwagi" maxlength="1000" placeholder="Na przykład marka i model roweru. O zdrowiu porozmawiamy na miejscu."></textarea></label>
<label class="full rz-z" hidden><input type="checkbox" name="warunek"><span></span></label></div></section>
<section hidden><h2 tabindex="-1">Sprawdź i zapłać</h2><div class="wz-p"><dl></dl><div class="rz-p">
<details class="full rz-v"><summary>Mam voucher</summary><div><input name="voucher" placeholder="POS-XXXX-XXXX-XXXX" autocomplete="off" aria-label="Kod vouchera"><button type="button" class="btn btn-g">Zastosuj</button></div><p role="status"></p></details>
<p class="full wz-o"></p>
<label class="full rz-z"><input type="checkbox" name="zgoda" required><span>{ZGODA}</span></label>
<label class="full rz-z" hidden><input type="checkbox" name="szybko"><span>Proszę o wykonanie usługi przed upływem 14 dni na odstąpienie od umowy. Wiem, że po jej pełnym wykonaniu tracę prawo odstąpienia.</span></label>
<p class="full wz-i">BLIK, karta, Apple Pay lub Google Pay. Bezpieczną płatność obsługuje Stripe.</p></div></div></section>
<p class="rz-err" role="alert"></p></form>
<div class="wz-b"><button type="button" class="wz-w">← Wstecz</button><div class="wz-c"></div><button type="button" class="btn btn-p wz-d">Dalej {AR}</button></div>''')
page("/rezerwacja", "Rezerwacja online | Power of Science Bielsko-Biała",
     "Zarezerwuj online bikefitting w Bielsku-Białej i wpłać zadatek BLIK-iem lub kartą. Na badania, trening i tlenoterapię umów się telefonicznie lub przez formularz.", rez, scripts=REZ_JS)

vch = rez_page("voucher", "Voucher na prezent", f"Podaruj konkretną usługę albo kwotę do wykorzystania. Voucher dostaniesz e-mailem od razu po płatności. Jest ważny {REZ['ustawienia']['voucher_miesiace']} miesięcy.", f'''
<div class="rz-g"><form class="rz-f" novalidate>
<section class="rz-k"><h2>Na co voucher?</h2><div class="rz-kw"></div></section>
<section class="rz-k"><h2>Dane do vouchera</h2><div class="rz-p">
<fieldset class="full wz-r rz-ro"><legend>Rodzaj vouchera</legend><label><input type="radio" name="rodzaj" value="imienny" required><span>Voucher imienny</span></label><label><input type="radio" name="rodzaj" value="bezimienny" required><span>Voucher bezimienny</span></label></fieldset>
<label class="full" hidden>Imię i nazwisko osoby, która skorzysta<input name="dla" maxlength="100" autocomplete="off"></label>
<label class="full">Życzenia <small>(opcjonalnie)</small><textarea name="zyczenia" maxlength="300"></textarea></label>
{POLA.replace("Imię i nazwisko", "Twoje imię i nazwisko").replace("E-mail<", "Twój e-mail<")}
<label class="full">NIP do faktury <small>(opcjonalnie)</small><input name="nip" maxlength="20" inputmode="numeric"></label>
<label class="full rz-z"><input type="checkbox" name="zgoda" required><span>{ZGODA}</span></label></div></section>
</form><aside class="rz-sum" aria-live="polite"></aside></div>''')
page("/voucher", "Voucher na bikefitting i badania | Power of Science",
     "Voucher prezentowy dla kolarza, biegacza i triathlonisty: bikefitting, badanie wydolnościowe, trening lub dowolna kwota. Od razu na e-mail.", vch, scripts=REZ_JS)

stu = '''<section class="rz-top"><div class="wrap"><h1>Rozlicz voucher</h1><p class="lead">Strona dla prowadzących. Sprawdź kod i odpisz kwotę, gdy klient umówił się telefonicznie.</p></div></section>
<section class="rz-sec"><div class="wrap" style="max-width:640px"><form id="st" class="rz-k"><div class="rz-p">
<label class="full">Hasło studia<input name="haslo" type="password" required autocomplete="current-password"></label>
<label class="full">Kod vouchera<input name="kod" required placeholder="POS-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters"></label></div>
<p style="margin-top:20px"><button class="btn btn-p">Sprawdź voucher</button></p></form>
<form id="st2" class="rz-k" hidden><h2 tabindex="-1"></h2><p class="lead" style="margin-bottom:20px"></p><div class="rz-p">
<label>Kwota do odpisania (zł)<input name="kwota" required inputmode="decimal" autocomplete="off"></label>
<label>Za co<input name="za" required maxlength="200" autocomplete="off" placeholder="Na przykład badanie, Jan Kowalski"></label></div>
<p style="margin-top:20px"><button class="btn btn-p">Odpisz kwotę</button></p></form><p class="rz-err" id="st-k" role="status"></p>
<p style="margin-top:56px">Kalendarz i maile działają przez konto Google studia. Połącz je ponownie, gdy wolne terminy przestaną się pokazywać. <button type="button" class="btn btn-g" id="st-g" style="margin-top:14px">Połącz konto Google</button></p></div></section>'''
page("/studio", "Rozlicz voucher | Power of Science", "Strona dla prowadzących.", stu, scripts=REZ_JS + '<script src="/assets/studio.js" defer></script>', noindex=True)

def prawna(tytul, sekcje):
    """Strona z tekstem prawnym: nagłówki numerowane, listy numerowane w punktach."""
    czesci = "".join(f"<h2>{i}. {t}</h2>" + (f"<ol>{''.join(f'<li>{p}</li>' for p in tresc)}</ol>" if isinstance(tresc, list) else tresc)
                     for i, (t, tresc) in enumerate(sekcje, 1))
    return f'<section class="sec" style="padding-top:160px"><div class="wrap prawo"><h1>{tytul}</h1>{czesci}</div></section>'


U_REZ = REZ["ustawienia"]
FIRMA_OPIS = f'{FIRMA["nazwa"]}, {FIRMA["adres"]}, NIP {FIRMA["nip"]}, REGON {FIRMA["regon"]}'
MAIL_LINK = f'<a class="acc" href="mailto:{MAIL_OT}">{MAIL_OT}</a>'
page("/regulamin", "Regulamin rezerwacji i voucherów | Power of Science", "Regulamin rezerwacji online i voucherów Power of Science Performance Lab.",
     prawna("Regulamin", [
         ("Kto świadczy usługi", f"<p>Usługi świadczy {FIRMA_OPIS}, w studiu Power of Science Performance Lab przy ul. Kustronia 12 w Bielsku-Białej. Kontakt: {MAIL_LINK}, {tel(TEL_FIT)}, {tel(TEL)}.</p>"),
         ("Rezerwacja", [
             "Online można zarezerwować bikefitting i usługi fittingowe. Na pozostałe usługi klient umawia się telefonicznie lub przez formularz.",
             "Klient wybiera usługę i termin, podaje imię i nazwisko, e-mail, telefon oraz rodzaj roweru, a potem opłaca rezerwację.",
             "Umowa zostaje zawarta po zaksięgowaniu płatności. Potwierdzenie przychodzi e-mailem."]),
         ("Ceny i płatność", [
             "Ceny na stronie są cenami brutto w złotych.",
             f'Przy usługach droższych niż {U_REZ["zadatek_powyzej_zl"]} zł klient płaci przy rezerwacji {U_REZ["zadatek_zl"]} zł zadatku. Zadatek zalicza się na cenę, a resztę klient płaci na miejscu.',
             f'Usługi do {U_REZ["zadatek_powyzej_zl"]} zł klient opłaca w całości przy rezerwacji.',
             "Płatności (BLIK, karta, Apple Pay, Google Pay) obsługuje Stripe."]),
         ("Zmiana terminu i odwołanie wizyty", [
             f'Najpóźniej {U_REZ["zmiana_h"]} godzin przed wizytą klient może przenieść ją na inny termin albo zmienić usługę i termin. Wystarczy telefon lub odpowiedź na e-mail z potwierdzeniem.',
             "Gdy klient odwoła wizytę później albo się nie zjawi, zadatek nie podlega zwrotowi. Nie ogranicza to prawa odstąpienia z punktu 5.",
             "Gdy wizytę odwoła studio, klient wybiera nowy termin albo zwrot całej wpłaty. Nie wyłącza to uprawnień, które daje klientowi zadatek."]),
         ("Odstąpienie od umowy w ciągu 14 dni", [
             f"Konsument może odstąpić od umowy zawartej przez internet w ciągu 14 dni od jej zawarcia, bez podania przyczyny. Wystarczy oświadczenie wysłane na {MAIL_LINK}.",
             "Studio zwraca wtedy wpłatę najpóźniej w ciągu 14 dni od otrzymania oświadczenia, tą samą metodą płatności.",
             "Jeśli wizyta ma się odbyć przed upływem 14 dni, klient przy rezerwacji wyraźnie prosi o wykonanie usługi w tym czasie. Po pełnym wykonaniu usługi traci prawo odstąpienia.",
             "Te same zasady dotyczą przedsiębiorcy prowadzącego jednoosobową działalność, gdy umowa nie ma dla niego charakteru zawodowego."]),
         ("Vouchery", [
             "Voucher można kupić na konkretną usługę albo na kwotę od 100 do 3000 zł. Płaci się za niego w całości.",
             "Voucher jest ważny 12 miesięcy od zakupu. Termin wizyty klient ustala indywidualnie, a przy bikefittingu może też zarezerwować go online.",
             "Voucher imienny wykorzystuje wskazana osoba, a bezimienny każdy, kto poda kod.",
             "Voucher można wykorzystać w częściach. Niewykorzystana kwota zostaje na nim do końca ważności.",
             "Voucher kupiony przez internet można zwrócić w ciągu 14 dni od zakupu, jeśli nie został wykorzystany."]),
         ("Zdrowie i bezpieczeństwo", "<p>Klient informuje prowadzącego przed rozpoczęciem usługi o urazach i przeciwwskazaniach do wysiłku. Bikefitting nie jest świadczeniem medycznym.</p>"),
         ("Reklamacje", f"<p>Reklamację można złożyć na {MAIL_LINK} albo pisemnie na adres studia. Odpowiedź przychodzi w ciągu 14 dni. Konsument może też skorzystać z pomocy rzecznika konsumentów lub Inspekcji Handlowej.</p>"),
         ("Zmiany regulaminu", "<p>Do rezerwacji i vouchera stosuje się regulamin z dnia zakupu.</p>")]), noindex=True)

DANE_CEL = [
    ("Rezerwacja", "imię i nazwisko, e-mail, telefon, rodzaj roweru, uwagi, NIP do faktury", "wykonanie umowy (art. 6 ust. 1 lit. b RODO)"),
    ("Voucher", "dane kupującego, imię osoby obdarowanej, życzenia, NIP do faktury", "wykonanie umowy; dla osoby obdarowanej prawnie uzasadniony interes (lit. f)"),
    ("Formularz kontaktowy", "imię, e-mail, telefon, treść wiadomości", "odpowiedź na zapytanie (lit. b lub f)"),
    ("Zgłoszenie do opieki trenerskiej", "dane kontaktowe, cele, osiągnięcia, historia treningowa i sprzęt", "ocena zgłoszenia i przygotowanie umowy (lit. b)"),
    ("Faktury i rozliczenia", "dane z faktury, kwoty, daty", "obowiązek prawny (lit. c)"),
    ("Reklamacje i roszczenia", "dane z umowy i korespondencji", "prawnie uzasadniony interes (lit. f)"),
]
page("/polityka-prywatnosci", "Polityka prywatności | Power of Science", "Polityka prywatności Power of Science Performance Lab.",
     prawna("Polityka prywatności", [
         ("Administrator", f"<p>Administratorem danych jest {FIRMA_OPIS}. W sprawach danych osobowych: {MAIL_LINK}.</p>"),
         ("Jakie dane zbieramy i po co", "<ul>" + "".join(f"<li><b>{a}:</b> {b}. Cel i podstawa: {c}.</li>" for a, b, c in DANE_CEL) + "</ul><p>Podanie danych jest dobrowolne, ale bez nich nie da się zarezerwować wizyty. Numeru karty nie widzimy, bo podaje się go bezpośrednio w Stripe.</p>"),
         ("Dane o zdrowiu", "<p>W formularzach na stronie nie prosimy o informacje o zdrowiu i prosimy ich tam nie wpisywać. Gdy są potrzebne do usługi, zbieramy je osobno, za wyraźną zgodą (art. 9 ust. 2 lit. a RODO). Zgodę można wycofać w każdej chwili.</p>"),
         ("Komu przekazujemy dane", "<ul><li><b>Cloudflare:</b> hosting strony i baza rezerwacji, przechowywana w Unii Europejskiej</li><li><b>Google:</b> kalendarz wizyt i poczta e-mail</li><li><b>Stripe:</b> płatności</li><li><b>Biuro rachunkowe</b> obsługujące firmę</li></ul><p>Część dostawców może przetwarzać dane poza Europejskim Obszarem Gospodarczym na podstawie decyzji Komisji Europejskiej lub standardowych klauzul umownych.</p>"),
         ("Jak długo przechowujemy dane", "<p>Dane z umów przechowujemy do przedawnienia roszczeń, a dane rozliczeniowe przez okres wymagany przepisami podatkowymi. Wiadomości z formularzy przechowujemy tak długo, jak trwa załatwianie sprawy.</p>"),
         ("Twoje prawa", "<p>Możesz zażądać dostępu do danych, ich poprawienia, usunięcia, ograniczenia przetwarzania i przeniesienia oraz wnieść sprzeciw. Skargę można złożyć do Prezesa Urzędu Ochrony Danych Osobowych.</p>"),
         ("Pliki cookie", "<p>Strona nie używa narzędzi analitycznych ani reklamowych. Stripe może ustawić własne pliki cookie na swojej stronie płatności.</p>")]), noindex=True)

page("/404", "Nie znaleziono strony | Power of Science", "Strona nie istnieje.",
     f'<section class="sec" style="padding-top:200px;min-height:80vh"><div class="wrap"><span class="eyebrow">404</span><h1>Tej strony<br>nie ma na trasie.</h1><p class="lead mt">Wróć na <a class="acc" href="/">stronę główną</a> lub zobacz <a class="acc" href="/oferta">cennik</a>.</p></div></section>')

urls = ["/", "/rezerwacja", "/voucher", "/bikefitting", "/badania-wydolnosciowe", "/opiekatrenerska", "/wspolpraca", "/treningmotoryczny", "/tlenoterapia-hiperbaryczna", "/kadra", "/oferta", "/kontakt"]
(OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
                                 "".join(f"<url><loc>{SITE}{u}</loc></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
print("OK", len(list(OUT.glob("*.html"))), "stron")
