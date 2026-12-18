#!/usr/bin/env python3
"""Generuje statyczne strony www.powerofscience.pl do katalogu public/.
Uruchom: python3 build.py  (bez zależności zewnętrznych)."""
from pathlib import Path
import json

OUT = Path(__file__).parent / "public"
SITE = "https://www.powerofscience.pl"
TEL = "+48 536 225 567"
TEL_FIT = "+48 608 223 379"
import os
# Adres e-mail do kontaktu ustawia właściciel strony w zmiennej środowiskowej POS_MAIL.
MAIL = os.environ.get("POS_MAIL", "")
MAIL_FIT = "fitting@powerofscience.pl"
ADR = "ul. Kustronia 12, 43-300 Bielsko-Biała"
FB = "https://www.facebook.com/postrainingcentre/"
IG = "https://www.instagram.com/powerofscience.pl/"

AR = '<span class="ar">→</span>'


def img(name, alt, cls="", eager=False):
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    return (f'<img src="/assets/img/{name}.webp" srcset="/assets/img/{name}-sm.webp 900w, /assets/img/{name}.webp 2000w" '
            f'sizes="(max-width:900px) 100vw, 60vw" alt="{alt}" {load} decoding="async"{f" class={cls!r}" if cls else ""}>')


NAV = [
    ("Diagnostyka", [("/badania-wydolnosciowe", "Badania wydolnościowe", "NIRS, ergospirometria PNOE, progi i strefy"),
                     ("/bikefitting", "Bike fitting premium", "Fizjoterapeuta sportowy, mapy nacisku, 3 h"),
                     ("/hipoksja", "HypoLab – hipoksja", "Trening w warunkach 2000–5000 m n.p.m.")]),
    ("Trening", [("/opiekatrenerska", "Opieka trenerska", "Kolarstwo, triathlon, bieg – online i w studiu"),
                 ("/trening-motoryczny", "Trening motoryczny", "Siła, stabilizacja, profilaktyka kontuzji"),
                 ("/bikecamp", "POS Bike Camp", "Wyjazdy: Calpe, Majorka, Alpy, Pireneje")]),
]


def header(active):
    dd = ""
    for name, items in NAV:
        links = "".join(f'<a href="{u}"><b>{t}</b><span>{d}</span></a>' for u, t, d in items)
        dd += f'<div class="dd"><button>{name} ▾</button><div class="dd-m">{links}</div></div>'
    simple = [("/oferta", "Cennik"), ("/kadra", "Kadra"), ("/kontakt", "Kontakt")]
    s = "".join(f'<a href="{u}"{" class=on" if u == active else ""}>{t}</a>' for u, t in simple)
    mob = "".join(f'<a href="{u}">{t}</a>' for _, items in NAV for u, t, _ in items) + "".join(f'<a href="{u}">{t}</a>' for u, t in simple)
    return f'''<header class="hdr"><div class="wrap">
<a class="logo" href="/"><img src="/assets/img/logo.png" alt="Power of Science" width="42" height="42"><span>Power of Science<small>Performance Lab</small></span></a>
<nav class="nav">{dd}{s}</nav>
<a class="btn btn-p" href="/kontakt">Umów konsultację {AR}</a>
<button class="burger" aria-label="Menu"><i></i><i></i></button></div></header>
<nav class="mnav">{mob}<a class="btn btn-p" href="/kontakt">Umów konsultację</a></nav>'''


FOOTER = f'''<footer class="ftr"><div class="wrap">
<div class="ftr-g">
<div><a class="logo" href="/"><img src="/assets/img/logo.png" alt="" width="42" height="42"><span>Power of Science<small>Performance Lab</small></span></a>
<p style="margin-top:20px;font-size:15px;max-width:340px">Diagnostyka i trening sportowców wytrzymałościowych. Własne centrum w Bielsku-Białej, opieka online w całej Polsce.</p></div>
<div><h5>Diagnostyka</h5><ul><li><a href="/badania-wydolnosciowe">Badania wydolnościowe</a></li><li><a href="/bikefitting">Bike fitting</a></li><li><a href="/hipoksja">Hipoksja</a></li><li><a href="/oferta#regeneracja">Komora hiperbaryczna</a></li></ul></div>
<div><h5>Trening</h5><ul><li><a href="/opiekatrenerska">Opieka trenerska</a></li><li><a href="/trening-motoryczny">Trening motoryczny</a></li><li><a href="/bikecamp">Bike Camp</a></li><li><a href="/oferta">Cennik</a></li></ul></div>
<div><h5>Kontakt</h5><ul><li>{ADR}</li><li><a href="tel:{TEL.replace(" ", "")}">{TEL}</a></li>{f'<li><a href="mailto:{MAIL}">{MAIL}</a></li>' if MAIL else ""}<li><a href="{IG}" rel="noopener">Instagram</a> · <a href="{FB}" rel="noopener">Facebook</a></li></ul></div>
</div>
<div class="big">POWER OF SCIENCE</div>
<div class="ftr-b"><span>© 2026 Power of Science Performance Lab</span><span><a href="/polityka-prywatnosci">Polityka prywatności</a></span></div>
</div></footer><div class="lb"><img alt=""></div>'''

LD = {
    "@context": "https://schema.org", "@type": "SportsActivityLocation",
    "name": "Power of Science Performance Lab", "url": SITE, "telephone": TEL, **({"email": MAIL} if MAIL else {}),
    "image": SITE + "/assets/img/studio-1.webp", "logo": SITE + "/assets/img/logo.png",
    "address": {"@type": "PostalAddress", "streetAddress": "ul. Kustronia 12", "postalCode": "43-300",
                "addressLocality": "Bielsko-Biała", "addressCountry": "PL"},
    "areaServed": ["Bielsko-Biała", "Śląsk", "Małopolska", "Polska"], "sameAs": [FB, IG],
}


def page(path, title, desc, body, og="studio-1"):
    canon = SITE + (path if path != "/" else "/")
    ld = f'<script type="application/ld+json">{json.dumps(LD, ensure_ascii=False)}</script>' if path == "/" else ""
    html = f'''<!doctype html><html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title><meta name="description" content="{desc}">
<link rel="canonical" href="{canon}"><meta name="theme-color" content="#07090c">
<meta property="og:type" content="website"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:url" content="{canon}"><meta property="og:image" content="{SITE}/assets/img/{og}.webp"><meta property="og:locale" content="pl_PL">
<link rel="icon" href="/favicon.png"><link rel="preload" href="/assets/fonts/grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/style.css">{ld}</head><body>
{header(path)}<main>{body}</main>{FOOTER}<script src="/assets/main.js" defer></script></body></html>'''
    f = OUT / ("index.html" if path == "/" else path.strip("/") + ".html")
    f.write_text(html, encoding="utf-8")


def phero(crumb, h1, lead, im, cta=("Umów termin", "/kontakt"), meta=None):
    m = ""
    if meta:
        m = '<div class="hero-meta">' + "".join(f"<div><b>{a}</b>{b}</div>" for a, b in meta) + "</div>"
    return f'''<section class="hero phero"><div class="hero-bg">{img(im, "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Start</a> / {crumb}</div><h1 class="rv d1">{h1}</h1><p class="lead rv d2">{lead}</p>
<div class="hero-cta rv d3"><a class="btn btn-p" href="{cta[1]}">{cta[0]} {AR}</a><a class="btn btn-g" href="/oferta">Zobacz cennik</a></div>{m}</div></section>'''


def cta(h, p, im="hero-kolarz", btn="Umów konsultację"):
    return f'''<section class="sec" style="padding-top:0"><div class="wrap"><div class="cta rv">{img(im, "")}
<span class="eyebrow">Zacznij teraz</span><h2>{h}</h2><p>{p}</p>
<div class="hero-cta"><a class="btn btn-p" href="/kontakt">{btn} {AR}</a><a class="btn btn-g" href="tel:{TEL.replace(" ", "")}">{TEL}</a></div></div></div></section>'''


def plan(name, desc, price, unit, items, hl=False, badge=""):
    li = "".join(f"<li>{i}</li>" for i in items)
    b = f'<span class="bdg">{badge}</span>' if badge else ""
    return f'''<div class="plan{' hl' if hl else ''} rv">{b}<h4>{name}</h4><p class="pd">{desc}</p>
<div class="pr">{price} <small>{unit}</small></div><ul>{li}</ul><a class="btn {'btn-p' if hl else 'btn-g'}" href="/kontakt">Wybieram {AR}</a></div>'''


def prow(t, s, v):
    return f'<div class="prow"><div><b>{t}</b><span>{s}</span></div><div class="v">{v}</div></div>'


COACH_PLANS = (
    plan("Premium", "Indywidualny plan i stały kontakt z trenerem.", "600", "zł / mies.",
         ["Plan w TrainingPeaks, analiza WKO5", "Nielimitowany kontakt z trenerem", "Analiza każdego treningu", "Rabaty 20–50% na usługi studia"])
    + plan("Premium Plus", "Plan + przygotowanie motoryczne w studiu.", "850", "zł / mies.",
           ["Wszystko z Premium", "1 trening motoryczny w miesiącu", "Miesięczny plan siłowy", "Treningi grupowe"], hl=True, badge="Najczęściej wybierany")
    + plan("Premium TRI", "Dla triathlonistów: trzy dyscypliny pod jednym planem.", "950", "zł / mies.",
           ["Wszystko z Premium", "2 treningi pływackie w miesiącu", "Program pływacki", "Tempo /100 m w raportach"])
    + plan("Premium Gold", "Pełna opieka sportowca, który celuje w wynik.", "1600", "zł / mies.",
           ["Wszystko z Premium Plus", "2 treningi motoryczne w miesiącu", "2 treningi szybkościowe (rower / za skuterem)", "3 badania wydolnościowe w roku"])
)

# ---------------------------------------------------------------- strona główna
home = f'''
<section class="hero"><div class="hero-bg">{img("hero-kolarz", "Kolarz podczas badania wydolnościowego w terenie", eager=True)}</div>
<div class="wrap"><span class="eyebrow rv">Performance Lab · Bielsko-Biała · online w całej Polsce</span>
<h1 class="rv d1">Nauka, która<br><span class="grad">przekłada się na wynik.</span></h1>
<p class="lead rv d2">Diagnostyka, trening i bike fitting dla kolarzy, triathlonistów i biegaczy. Jedno miejsce, jeden zespół, jeden plan oparty na danych z Twojego organizmu.</p>
<div class="hero-cta rv d3"><a class="btn btn-p" href="/kontakt">Umów konsultację {AR}</a><a class="btn btn-g" href="#oferta">Poznaj ofertę</a></div>
<div class="hero-meta rv d3"><div><b>NIRS + PNOE</b>diagnostyka laboratoryjna i terenowa</div><div><b>Mistrz Świata</b>Masters ITT 2021 w zespole trenerów</div><div><b>Vuelta & IO</b>doświadczenie z zawodowego peletonu</div></div></div>
<div class="scroll-ind">Przewiń</div></section>

<div class="mq"><div class="mq-t">{"".join(f"<span>{w}</span>" for w in ["Kolarstwo szosowe", "Triathlon", "Bieganie", "MTB i gravel", "Pływanie", "Badania NIRS", "Bike fitting", "Hipoksja"] * 2)}</div></div>

<section class="sec" id="oferta"><div class="wrap">
<div class="sec-h"><div><span class="eyebrow rv">Co robimy</span><h2 class="rv d1">Trzy filary.<br>Jeden cel: Twoja forma.</h2></div>
<p class="rv d2">Większość sportowców korzysta z kilku miejsc: badania w jednym laboratorium, plan od trenera online, fitting w sklepie. U nas wszystko łączy się w jedną historię Twojego rozwoju.</p></div>
<div class="pillars">
<a class="pil rv" href="/badania-wydolnosciowe">{img("badanie-spiro", "Badanie wydolnościowe z ergospirometrią")}<span class="num">01</span><h3>Diagnostyka</h3><p>Badania wydolnościowe z NIRS i ergospirometrią. Progi, VO2max, strefy i realny obraz pracy mięśni.</p><ul><li>NIRS / Moxy</li><li>PNOE</li><li>Testy w terenie</li></ul><span class="more">Badania wydolnościowe {AR}</span></a>
<a class="pil rv d1" href="/opiekatrenerska">{img("zespol", "Trenerzy Power of Science z zawodnikami")}<span class="num">02</span><h3>Trening</h3><p>Indywidualne prowadzenie online i w studiu. Kolarstwo, triathlon, bieg, przygotowanie motoryczne.</p><ul><li>TrainingPeaks</li><li>WKO5</li><li>Siłownia</li></ul><span class="more">Opieka trenerska {AR}</span></a>
<a class="pil rv d2" href="/bikefitting">{img("fitting-1", "Bike fitting w studiu Power of Science")}<span class="num">03</span><h3>Bike fitting</h3><p>Fizjoterapeuta sportowy, mapy nacisku Gebiomized, analiza wideo. Niezależnie od sklepów i marek.</p><ul><li>Szosa / MTB / TT</li><li>Siodła</li><li>Wkładki</li></ul><span class="more">Bike fitting {AR}</span></a>
</div></div></section>

<section class="sec" style="padding-top:0"><div class="wrap"><div class="quiz rv">
<span class="eyebrow">Od czego zacząć?</span><h2 style="font-size:clamp(30px,3.6vw,48px)">Powiedz, czego szukasz.<br>Podpowiemy pierwszy krok.</h2>
<div class="q-opts"><button data-k="wynik">Chcę poprawić wynik na zawodach</button><button data-k="bol">Coś mnie boli na rowerze</button><button data-k="start">Chcę poznać swoje strefy</button><button data-k="sila">Brakuje mi siły i stabilizacji</button><button data-k="wyjazd">Szukam obozu / wyjazdu</button></div>
<div class="q-res"><h4></h4><p></p><a class="btn btn-p" href="#">Zobacz szczegóły {AR}</a></div></div></div></section>

<section class="sec" style="padding-top:0"><div class="wrap"><div class="split">
<div class="media rv">{img("studio-1", "Studio Power of Science Performance Lab w Bielsku-Białej")}<div class="tag"><b>Własne centrum</b>ul. Kustronia 12, Bielsko-Biała</div></div>
<div><span class="eyebrow rv">Studio</span><h2 class="rv d1">Miejsce zbudowane dla sportowców, nie dla wszystkich.</h2>
<p class="rv d2">W jednym budynku masz laboratorium wydolnościowe, pracownię bike fittingu, salę treningu motorycznego, komorę hiperbaryczną i strefę hipoksji. Spokojnie, bez pośpiechu, z czasem na rozmowę.</p>
<ul class="checks rv d2"><li>Badania z NIRS i ergospirometrią PNOE</li><li>Bike fitting na matach nacisku Gebiomized</li><li>Komora hiperbaryczna i trening w hipoksji</li><li>Sala motoryczna i fizjoterapia</li></ul>
<a class="btn btn-g rv d3" href="/kontakt">Odwiedź nas {AR}</a></div></div></div></section>

<section class="sec" style="padding-top:0"><div class="wrap"><div class="stats">
<div class="stat rv"><b data-count="3" data-suf=" h">3 h</b><span>trwa bike fitting premium</span></div>
<div class="stat rv d1"><b data-count="4">4</b><span>dyscypliny pod jednym planem</span></div>
<div class="stat rv d2"><b data-count="5000" data-suf=" m">5000 m</b><span>symulowana wysokość w HypoLab</span></div>
<div class="stat rv d3"><b data-count="100" data-suf="%">100%</b><span>online w całej Polsce</span></div></div></div></section>

<section class="sec" style="padding-top:0"><div class="wrap">
<div class="sec-h"><div><span class="eyebrow rv">Jak pracujemy</span><h2 class="rv d1">Od pomiaru<br>do startu.</h2></div><p class="rv d2">Każda współpraca zaczyna się od danych, a kończy na zawodach. Po drodze stale mierzymy, czy plan działa.</p></div>
<div class="steps"><div class="step rv"><h4>Rozmowa</h4><p>Poznajemy Twoje cele, historię, kalendarz startów i to, ile czasu realnie masz na trening.</p></div>
<div class="step rv d1"><h4>Diagnostyka</h4><p>Badanie wydolnościowe i bike fitting dają punkt wyjścia: progi, strefy, pozycja.</p></div>
<div class="step rv d2"><h4>Plan</h4><p>Trener układa plan w TrainingPeaks i aplikacji POS. Analizuje każdy trening.</p></div>
<div class="step rv d3"><h4>Kontrola</h4><p>Badania kontrolne co kilka miesięcy pokazują postęp i korygują kierunek.</p></div></div></div></section>

<section class="sec" style="padding-top:0"><div class="wrap"><div class="app rv">
<div><span class="eyebrow">Aplikacja POS</span><h2 style="font-size:clamp(30px,3.6vw,52px)">Twój trener, plan i wyniki w jednej aplikacji.</h2>
<p style="margin:22px 0 10px">Zawodnicy w opiece trenerskiej dostają dostęp do aplikacji Power of Science: plan tygodnia, raporty realizacji, wyniki badań, czat z trenerem i kalendarz zawodów. Zsynchronizowana z intervals.icu i Twoim zegarkiem.</p>
<ul class="checks"><li>Plan vs wykonanie po każdym treningu</li><li>Czat z trenerem głównym i motorycznym</li><li>Badania i pliki w jednym miejscu</li></ul></div>
<div class="phone"><div class="row">Dzisiaj<b>3×12 min sweet spot</b><div class="bar"><i style="width:96%"></i></div></div><div class="row">Realizacja tygodnia<b>92%</b><div class="bar"><i style="width:92%"></i></div></div><div class="row">Najbliższy start<b>Ironman 70.3 · A</b></div><div class="row">Trener<b>„Świetna praca na progu!”</b></div></div></div></div></section>

<section class="sec" style="padding-top:0"><div class="wrap">
<div class="sec-h"><div><span class="eyebrow rv">Zespół</span><h2 class="rv d1">Trenerzy, którzy<br>byli tam, gdzie Ty chcesz być.</h2></div><p class="rv d2">Mistrz Świata Masters, uczestnik igrzysk olimpijskich i zwycięzca etapu Vuelta a España, kolarz Elite i fizjoterapeuta. <a class="acc" href="/kadra">Poznaj kadrę →</a></p></div>
<div class="gal">
<figure class="w rv">{img("grupa-szosa", "Trening grupowy na szosie")}</figure><figure class="t rv d1">{img("biegacz-maska", "Badanie biegacza w terenie")}</figure><figure class="rv d2">{img("nirs-moxy", "Czujnik NIRS Moxy na udzie")}</figure>
<figure class="rv">{img("fitting-4", "Bike fitting")}</figure><figure class="rv d1">{img("grupa-studio", "Grupa kolarzy przed studiem")}</figure><figure class="w rv d2">{img("alpy", "POS Bike Camp w Alpach")}</figure></div></div></section>

{cta("Zróbmy pierwszy krok do Twojego najlepszego sezonu.", "Umów bezpłatną konsultację. Porozmawiamy o celach i zaproponujemy, od czego zacząć: badanie, fitting czy od razu plan treningowy.")}
'''
page("/", "Power of Science Performance Lab | Bikefitting | Badania | Treningi | Bielsko-Biała",
     "Badania wydolnościowe NIRS, bike fitting, opieka trenerska kolarstwo i triathlon. Performance Lab w Bielsku-Białej i online w całej Polsce.", home)

# ---------------------------------------------------------------- bike fitting
bf = phero("Bike fitting", 'Bike fitting<br><span class="grad">Bielsko-Biała</span>',
           "Fitting premium prowadzony przez fizjoterapeutę sportowego. Dopasowujemy rower do Twojego ciała, nie odwrotnie. Niezależnie od sklepów i producentów.",
           "fitting-1", meta=[("ok. 3 h", "sesja premium"), ("750 zł", "szosa / MTB / e-bike"), ("Raport PDF", "z wymiarami roweru")]) + f'''
<section class="sec"><div class="wrap"><div class="split">
<div><span class="eyebrow rv">Dla kogo</span><h2 class="rv d1">Wygoda, moc i zdrowie w jednej pozycji.</h2>
<p class="rv d2">Ból kolan, karku, drętwienie dłoni lub stóp, otarcia na siodle albo po prostu nowy rower. Dobry fitting usuwa przyczynę, a nie objawy, i pozwala przenieść na pedały więcej mocy.</p>
<ul class="checks rv d2"><li>Wywiad fizjoterapeutyczny i ocena mobilności</li><li>Pomiary antropometryczne i biomechanika</li><li>Ustawienie bloków i obuwia, wkładki FootBalance</li><li>Analiza wideo pozycji na rowerze</li><li>Dobór siodła na matach nacisku Gebiomized</li><li>Ustawienie komponentów i raport PDF z wymiarami</li></ul></div>
<div class="media rv">{img("fitting-2", "Analiza pozycji kolarza podczas bike fittingu")}<div class="tag"><b>Gebiomized</b>mapy nacisku siodła i stóp</div></div></div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><div class="split rev">
<div><span class="eyebrow rv">Dobór siodła</span><h2 class="rv d1">Widzimy to, czego nie czujesz.</h2><p class="rv d2">Mata nacisku pokazuje rozkład obciążenia na siodle w czasie rzeczywistym. Dobieramy kształt i szerokość siodła na podstawie danych, a nie zgadywania.</p></div>
<div class="media rv" style="aspect-ratio:1/1;background:#fff">{img("mapa-nacisku", "Mapa nacisku na siodle")}</div></div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><span class="eyebrow rv">Cennik bike fittingu</span><div class="plist rv">
{prow("Bike fitting premium – szosa, MTB, e-bike", "ok. 3 h, pełna procedura, raport PDF", "750 zł")}
{prow("Bike fitting premium – triathlon / TT", "rower czasowy, pozycja aero", "850 zł")}
{prow("Kolejny rower", "na podstawie wykonanego fittingu", "400 zł")}
{prow("Konsultacja po fittingu", "ok. 1 h, korekty i kontrola pozycji", "300 zł")}
{prow("Dobór siodła na matach nacisku", "ok. 1,5 h", "400 zł")}
{prow("Indywidualne wkładki FootBalance", "do butów kolarskich i na co dzień", "400 zł")}</div>
<p class="mt rv">Zapisy na fitting: <a class="acc" href="tel:{TEL_FIT.replace(" ", "")}">{TEL_FIT}</a> · <a class="acc" href="mailto:{MAIL_FIT}">{MAIL_FIT}</a></p></div></section>
''' + cta("Jedź szybciej i bez bólu.", "Zarezerwuj bike fitting w studiu w Bielsku-Białej.", "fitting-4", "Zarezerwuj fitting")
page("/bikefitting", "Bike Fitting Bielsko Biała | Bike Fitting Śląsk | Power of Science",
     "Bike fitting premium w Bielsku-Białej: fizjoterapeuta sportowy, mapy nacisku Gebiomized, analiza wideo, raport PDF. Szosa, MTB, triathlon.", bf, "fitting-1")

# ---------------------------------------------------------------- badania
bw = phero("Badania wydolnościowe", 'Badania<br><span class="grad">wydolnościowe</span>',
           "Jako jedyni w Polsce łączymy NIRS z ergospirometrią. Widzimy nie tylko oddech i tętno, ale też to, jak tlen pracuje w Twoich mięśniach.",
           "badanie-spiro", meta=[("NIRS", "SmO2 i tHb w mięśniu"), ("PNOE", "ergospirometria"), ("450 zł", "kompleksowe badanie")]) + f'''
<section class="sec"><div class="wrap">
<div class="sec-h"><div><span class="eyebrow rv">Co mierzymy</span><h2 class="rv d1">Dane, które zamieniamy w plan.</h2></div><p class="rv d2">Badanie wykonujemy na Twoim rowerze lub na trenażerze w studiu, a także w terenie: na bieżni lekkoatletycznej czy podjeździe. Parametry zapisujemy w sposób ciągły.</p></div>
<div class="feats">
<div class="feat rv"><div class="ic">O₂</div><h4>NIRS / Moxy</h4><p>Saturacja mięśniowa (SmO2) i hemoglobina całkowita (tHb). Pokazuje, kiedy mięsień przestaje nadążać z dostawą tlenu, bez kłucia palca.</p></div>
<div class="feat rv d1"><div class="ic">VO₂</div><h4>Ergospirometria PNOE</h4><p>VO2, VCO2, wentylacja, częstość oddechów i RER. Precyzyjne progi i VO2max, także w terenie.</p></div>
<div class="feat rv d2"><div class="ic">Z</div><h4>Strefy i raport</h4><p>Strefy mocy, tętna i tempa gotowe do wgrania w zegarek, TrainingPeaks lub intervals.icu, plus omówienie z trenerem.</p></div></div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><div class="split">
<div class="media rv">{img("biegacz-maska", "Badanie wydolnościowe biegacza w terenie")}<div class="tag"><b>Testy w terenie</b>bieg, rower, nartorolki</div></div>
<div><span class="eyebrow rv">Dla kogo</span><h2 class="rv d1">Dla sportów wytrzymałościowych i drużynowych.</h2>
<p class="rv d2">Kolarze, triathloniści, biegacze, a także zawodnicy dyscyplin szybkościowo-siłowych i drużyn. Badamy zarówno amatorów, jak i zawodowców.</p>
<ul class="checks rv d2"><li>Wyznaczenie progów i stref treningowych</li><li>Ocena ekonomii i substratów energetycznych</li><li>Badania kontrolne w trakcie sezonu</li><li>Badania dla klubów i drużyn</li></ul>
<a class="btn btn-p rv d3" href="/kontakt">Zarezerwuj badanie {AR}</a></div></div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><span class="eyebrow rv">Pytania</span><div class="faq rv">
<details><summary>Jak przygotować się do badania?</summary><p>Przyjdź wypoczęty, bez ciężkiego treningu dzień wcześniej, 2–3 godziny po lekkim posiłku. Zabierz strój, buty i (jeśli chcesz) swój rower. Szczegółową instrukcję wyślemy po rezerwacji.</p></details>
<details><summary>Czym NIRS różni się od pomiaru mleczanu?</summary><p>NIRS mierzy natlenienie mięśnia w sposób ciągły i bezinwazyjnie, bez przerywania testu i pobierania krwi. Dzięki temu widzimy reakcję mięśnia na każdą zmianę obciążenia.</p></details>
<details><summary>Jak często powtarzać badanie?</summary><p>Zwykle co 3–4 miesiące lub na początku każdego okresu treningowego. Zawodnicy w pakiecie Premium Gold mają 3 badania w roku w cenie.</p></details></div></div></section>
''' + cta("Poznaj swoje liczby.", "Zarezerwuj badanie wydolnościowe w Bielsku-Białej lub w terenie.", "badanie-teren", "Zarezerwuj badanie")
page("/badania-wydolnosciowe", "Badania wydolnościowe NIRS i ergospirometria | Bielsko-Biała | Power of Science",
     "Badania wydolnościowe z NIRS (Moxy) i ergospirometrią PNOE. Progi, VO2max, strefy treningowe. Laboratorium w Bielsku-Białej i testy w terenie.", bw, "badanie-spiro")

# ---------------------------------------------------------------- opieka trenerska
ot = phero("Opieka trenerska", 'Trener kolarstwa<br><span class="grad">i triathlonu</span>',
           "Indywidualne plany treningowe oparte na nauce i praktyce. Prowadzimy zawodników od amatorów po zawodowców, online w całej Polsce i na miejscu w Bielsku-Białej.",
           "zespol", meta=[("od 600 zł", "miesięcznie"), ("TrainingPeaks", "+ WKO5 i aplikacja POS"), ("Online", "w całej Polsce")]) + f'''
<section class="sec"><div class="wrap"><div class="split">
<div><span class="eyebrow rv">Podejście</span><h2 class="rv d1">Plan, który pasuje do Twojego życia.</h2>
<p class="rv d2">Łączymy naukę z praktyką. Plan uwzględnia Twoją wydolność, pracę, rodzinę i możliwości. Stała komunikacja z trenerem sprawia, że plan żyje razem z Tobą.</p>
<p class="rv d2">Nie liczy się poziom, tylko motywacja i ambicja. Po krótkiej ankiecie umawiamy się na spotkanie w studiu lub online.</p>
<ul class="checks rv d2"><li>Trener główny: Michał Brauliński</li><li>Przygotowanie motoryczne: Maciej Potucha</li><li>Planowanie i analiza w TrainingPeaks i WKO5</li><li>Rabaty u marek partnerskich</li></ul></div>
<div class="media rv">{img("grupa-szosa", "Zawodnicy Power of Science na treningu")}</div></div></div></section>
<section class="sec" style="padding-top:0" id="pakiety"><div class="wrap"><div class="sec-h"><div><span class="eyebrow rv">Pakiety</span><h2 class="rv d1">Wybierz poziom opieki.</h2></div><p class="rv d2">Wszystkie pakiety rozliczane miesięcznie. Zmiana pakietu w dowolnym momencie po rozmowie z trenerem.</p></div>
<div class="plans">{COACH_PLANS}</div></div></section>
''' + cta("Zacznij współpracę z trenerem.", "Wypełnij krótką ankietę, a odezwiemy się, żeby umówić pierwsze spotkanie.", "alpy", "Wypełnij ankietę")
page("/opiekatrenerska", "Trener kolarstwo | Trener triathlon | Plany treningowe | Power of Science",
     "Opieka trenerska dla kolarzy, triathlonistów i biegaczy. Indywidualne plany w TrainingPeaks, analiza WKO5, aplikacja POS. Online i w Bielsku-Białej.", ot, "zespol")

# ---------------------------------------------------------------- trening motoryczny
tm = phero("Trening motoryczny", 'Trening<br><span class="grad">motoryczny</span>',
           "Siła, moc, stabilizacja i mobilność dla sportowców wytrzymałościowych. Mniej kontuzji, więcej mocy na pedałach i lepsza ekonomia biegu.",
           "studio-2", meta=[("150 zł", "trening indywidualny"), ("400 zł", "plan + 2 treningi / mies."), ("1200 zł", "pakiet 10 treningów")]) + f'''
<section class="sec"><div class="wrap"><div class="sec-h"><div><span class="eyebrow rv">Korzyści</span><h2 class="rv d1">Siła, którą widać w wynikach.</h2></div><p class="rv d2">Dobrze zaplanowany trening siłowy wzmacnia tkankę łączną i stawy, poprawia mineralizację kości i gospodarkę hormonalną. A przede wszystkim przekłada się na moc.</p></div>
<div class="feats">
<div class="feat rv"><div class="ic">01</div><h4>Kolarstwo</h4><p>Lepsza technika pedałowania, wyższa siła maksymalna i moc, większy komfort na rowerze i mniejsze ryzyko kontuzji.</p></div>
<div class="feat rv d1"><div class="ic">02</div><h4>Bieganie</h4><p>Wyższa wytrzymałość i szybkość, lepsza technika i ekonomia biegu, mniejsze ryzyko tendinopatii i bólu pleców.</p></div>
<div class="feat rv d2"><div class="ic">03</div><h4>Pływanie</h4><p>Większa ruchomość odcinka piersiowego i barków, silniejsze mięśnie wokół stawów, lepsza technika.</p></div></div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><span class="eyebrow rv">Cennik</span><div class="plist rv">
{prow("Trening indywidualny", "1–1,5 h, 1 osoba (2 osoby: 200 zł)", "150 zł")}
{prow("Przygotowanie motoryczne kolarstwo / triathlon", "miesięczny plan + 2 treningi indywidualne", "400 zł / mies.")}
{prow("Pakiet 10 treningów indywidualnych", "do wykorzystania w studiu", "1200 zł")}</div></div></section>
''' + cta("Zbuduj siłę pod swój sport.", f"Zapisy: {TEL_FIT}", "grupa-studio", "Zapisz się")
page("/trening-motoryczny", "Trening motoryczny dla kolarzy, biegaczy i triathlonistów | Power of Science",
     "Trening motoryczny i przygotowanie siłowe dla sportowców wytrzymałościowych w Bielsku-Białej. Profilaktyka kontuzji, siła i moc.", tm, "studio-2")

# ---------------------------------------------------------------- hipoksja
hp = phero("Hipoksja", 'HypoLab<br><span class="grad">trening w hipoksji</span>',
           "Trening w warunkach symulujących wysokość 2000–5000 m n.p.m., bez wyjazdu w góry. W studiu w Bielsku-Białej.",
           "biegacz-maska", meta=[("2000–5000 m", "symulowana wysokość"), ("Bielsko-Biała", "w naszym studiu")]) + f'''
<section class="sec"><div class="wrap"><div class="split">
<div class="media rv" style="aspect-ratio:1/1;background:#000">{img("logo-hypolab", "HypoLab – trening w hipoksji")}</div>
<div><span class="eyebrow rv">Jak to działa</span><h2 class="rv d1">Góry na wyciągnięcie ręki.</h2>
<p class="rv d2">Obniżona zawartość tlenu we wdychanym powietrzu wymusza adaptacje podobne do tych z obozu wysokogórskiego. Trening w hipoksji wykorzystują sportowcy przed startami w górach i w ramach przygotowań do sezonu.</p>
<ul class="checks rv d2"><li>Przygotowanie do startów i wyjazdów w góry</li><li>Bodziec treningowy przy krótszym czasie treningu</li><li>Sesje ustalane z trenerem i dopasowane do planu</li></ul>
<a class="btn btn-p rv d3" href="/kontakt">Zapytaj o sesje {AR}</a></div></div></div></section>
<section class="sec" style="padding-top:0" id="komora"><div class="wrap"><div class="split rev">
<div><span class="eyebrow rv">Regeneracja</span><h2 class="rv d1">Komora hiperbaryczna</h2><p class="rv d2">Tlenoterapia hiperbaryczna wspiera regenerację po intensywnych blokach treningowych i zawodach. Sesja trwa 60 minut.</p><p class="rv d2"><b style="font:600 28px Grotesk;color:#fff">130 zł</b> <span style="color:var(--mut)">/ sesja 60 min</span></p></div>
<div class="media rv">{img("studio-1", "Studio regeneracji")}</div></div></div></section>
''' + cta("Trenuj jak na wysokości.", "Zapytaj o sesje w HypoLab i komorze hiperbarycznej.")
page("/hipoksja", "Trening w hipoksji HypoLab | Bielsko-Biała | Power of Science",
     "Trening w hipoksji symulujący warunki 2000–5000 m n.p.m. oraz komora hiperbaryczna w Bielsku-Białej.", hp, "biegacz-maska")

# ---------------------------------------------------------------- bike camp
TRIPS = [("1.02–1.03.2027", "Calpe", "Hiszpania. Coroczny klasyk przed sezonem: długie podjazdy i ciepło w lutym.", "7 lub 14+ dni"),
         ("22.04–2.05.2027", "Majorka", "Najpopularniejszy kierunek. Indywidualnie, w parach lub z rodziną.", "7 lub 9 dni"),
         ("18–25.07.2027", "Pireneje TDF", "Kultowe przełęcze i kibicowanie na etapie Tour de France.", "7 dni"),
         ("07.2027", "TDF Alpy", "Tour de France i najpiękniejsze alpejskie podjazdy.", "7 dni"),
         ("08.2027", "Alpen Panorama Tour", "Bergamo – Alpe d'Huez przez przełęcze Włoch, Szwajcarii i Francji.", "9 dni"),
         ("10–11.2027", "Tajwan KOM Challenge", "Jeden z najtrudniejszych podjazdów świata. Wyprawa życia.", "ok. 2 tygodnie")]
trips = "".join(f'<div class="trip rv"><div class="d">{d}</div><h4>{t}</h4><p>{p}</p><div class="len">{l}</div></div>' for d, t, p, l in TRIPS)
bc = phero("Bike Camp", 'POS<br><span class="grad">Bike Camp</span>',
           "Wyjazdy rowerowe po Europie dla amatorów szosy, gravelu i MTB. Indywidualnie, z rodziną, w grupie i dla firm. Z trenerami Power of Science i pełnym wsparciem technicznym.",
           "alpy", cta=("Zapytaj o wyjazd", "/kontakt")) + f'''
<section class="sec"><div class="wrap"><div class="sec-h"><div><span class="eyebrow rv">Sezon 2027</span><h2 class="rv d1">Wyjazdy 2027</h2></div><p class="rv d2">Pełna oferta, ceny i zapisy na każdy wyjazd: zapytaj nas, wyślemy szczegóły.</p></div>
<div class="trips">{trips}</div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><div class="gal">
<figure class="w rv">{img("alpy", "Kolarze w Alpach")}</figure><figure class="w rv d1">{img("grupa-szosa", "Grupa na podjeździe")}</figure></div></div></section>
''' + cta("Jedź z nami w sezonie 2027.", "Napisz, który wyjazd Cię interesuje. Wyślemy program i cenę.", "alpy", "Zapytaj o wyjazd")
page("/bikecamp", "POS Bike Camp | Wyjazdy rowerowe Calpe, Majorka, Alpy, Pireneje",
     "Wyjazdy i obozy rowerowe z trenerami Power of Science: Calpe, Majorka, Pireneje z Tour de France, Alpy, Tajwan. Sezon 2027.", bc, "alpy")

# ---------------------------------------------------------------- cennik
of = f'''<section class="hero phero" style="min-height:56svh"><div class="hero-bg">{img("studio-2", "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Start</a> / Cennik</div><h1 class="rv d1">Cennik</h1><p class="lead rv d2">Przejrzyste ceny wszystkich usług. Zawodnicy w opiece trenerskiej mają 20–50% rabatu na usługi studia.</p></div></section>
<section class="sec" style="padding-top:60px"><div class="wrap">
<div class="tabs rv"><button class="on" data-t="t1">Opieka trenerska</button><button data-t="t2">Diagnostyka i fitting</button><button data-t="t3">Treningi indywidualne</button><button data-t="t4">Regeneracja</button></div>
<div class="tpanel on" id="t1"><div class="plans">{COACH_PLANS}</div></div>
<div class="tpanel" id="t2"><div class="plist">
{prow("Kompleksowe badanie wydolnościowe", "NIRS + ergospirometria, na Twoim lub stacjonarnym rowerze", "450 zł")}
{prow("Bike fitting premium – szosa, MTB, e-bike", "ok. 3 h", "750 zł")}
{prow("Bike fitting premium – triathlon / TT", "ok. 3 h", "850 zł")}
{prow("Bike fitting kolejnego roweru", "na podstawie wykonanego fittingu", "400 zł")}
{prow("Konsultacja po fittingu", "ok. 1 h", "300 zł")}
{prow("Dobór siodła na matach nacisku", "ok. 1,5 h", "400 zł")}
{prow("Wkładki FootBalance", "indywidualnie dopasowane", "400 zł")}</div></div>
<div class="tpanel" id="t3"><div class="plist">
{prow("Indywidualny trening kolarski", "1,5–2 h · 2 osoby: 300 zł", "250 zł")}
{prow("Trening za skuterem", "1–1,5 h · 2 osoby: 250 zł", "200 zł")}
{prow("Trening motoryczny indywidualny", "1–1,5 h · 2 osoby: 200 zł", "150 zł")}
{prow("Przygotowanie motoryczne kolarstwo / triathlon", "plan + 2 treningi w miesiącu", "400 zł / mies.")}
{prow("Pakiet 10 treningów motorycznych", "", "1200 zł")}</div></div>
<div class="tpanel" id="t4"><div class="plist" id="regeneracja">
{prow("Komora hiperbaryczna", "sesja tlenoterapii 60 min", "130 zł")}
{prow("Trening w hipoksji (HypoLab)", "cena ustalana indywidualnie", "zapytaj")}</div></div>
</div></section>''' + cta("Nie wiesz, co wybrać?", "Zadzwoń lub napisz. Doradzimy, od czego zacząć.")
page("/oferta", "Cennik | Power of Science Performance Lab Bielsko-Biała",
     "Cennik: opieka trenerska od 600 zł/mies., bike fitting od 750 zł, badanie wydolnościowe 450 zł, trening motoryczny, komora hiperbaryczna.", of)

# ---------------------------------------------------------------- kadra
TEAM = [("MB", "Trener główny · fizjolog", "Michał Brauliński", "Absolwent kierunku trenerskiego AWF Warszawa. Trener kolarstwa i triathlonu, specjalista diagnostyki wydolnościowej; wcześniej Diagnostix i Progres Lab. Były kolarz Elite, Mistrz Świata Masters w jeździe indywidualnej na czas (Sarajewo 2021)."),
        ("PN", "Trener · dyrektor sportowy", "Przemysław Niemiec", "Były zawodowy kolarz szosowy. Startował w wielkich tourach, w igrzyskach olimpijskich w Pekinie 2008 i wygrał etap Vuelta a España."),
        ("MP", "Bikefitter · trener motoryczny", "Maciej Potucha", "Absolwent wychowania fizycznego AWF Katowice, certyfikowany trener personalny. Aktywny kolarz Elite w zespole RK Exclusive Doors.")]
team = "".join(f'<div class="mem rv"><div class="ph">{i}</div><div class="bd"><div class="rl">{r}</div><h4>{n}</h4><p>{b}</p></div></div>' for i, r, n, b in TEAM)
kd = f'''<section class="hero phero" style="min-height:60svh"><div class="hero-bg">{img("zespol", "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Start</a> / Kadra</div><h1 class="rv d1">Kadra</h1><p class="lead rv d2">Zawodowe kolarstwo, nauka i fizjoterapia w jednym zespole.</p></div></section>
<section class="sec" style="padding-top:60px"><div class="wrap"><div class="team">{team}</div></div></section>''' + cta("Trenuj z nami.", "Umów pierwszą rozmowę z trenerem.")
page("/kadra", "Kadra | Trenerzy Power of Science Performance Lab", "Michał Brauliński, Przemysław Niemiec, Maciej Potucha – trenerzy kolarstwa i triathlonu, bikefitter i trener motoryczny.", kd, "zespol")

# ---------------------------------------------------------------- kontakt
opts = "".join(f"<option>{o}</option>" for o in ["Konsultacja", "Opieka trenerska", "Badanie wydolnościowe", "Bike fitting", "Trening motoryczny", "Hipoksja / komora", "Bike Camp"])
kt = f'''<section class="hero phero" style="min-height:56svh"><div class="hero-bg">{img("budynek", "", eager=True)}</div><div class="wrap">
<div class="crumbs rv"><a href="/">Start</a> / Kontakt</div><h1 class="rv d1">Kontakt</h1><p class="lead rv d2">Studio w Bielsku-Białej, opieka online w całej Polsce. Odpowiadamy zwykle w ciągu jednego dnia roboczego.</p></div></section>
<section class="sec" style="padding-top:60px"><div class="wrap"><div class="ct">
<div class="ci rv"><div><span>Adres studia</span><b>{ADR}</b></div>
<div><span>Telefon</span><a href="tel:{TEL.replace(" ", "")}">{TEL}</a></div>
{f'<div><span>E-mail</span><a href="mailto:{MAIL}">{MAIL}</a></div>' if MAIL else ""}
<div><span>Bike fitting</span><a href="tel:{TEL_FIT.replace(" ", "")}">{TEL_FIT}</a><br><a href="mailto:{MAIL_FIT}">{MAIL_FIT}</a></div>
<div><span>Social media</span><a href="{IG}" rel="noopener">Instagram</a> · <a href="{FB}" rel="noopener">Facebook</a></div></div>
<form class="f rv d1" data-mail="{MAIL or MAIL_FIT}"><label>Imię i nazwisko<input name="imie" required autocomplete="name"></label><label>Telefon<input name="tel" type="tel" autocomplete="tel"></label>
<label class="full">E-mail<input name="email" type="email" required autocomplete="email"></label>
<label class="full">Czego dotyczy wiadomość?<select name="usluga">{opts}</select></label>
<label class="full">Wiadomość<textarea name="msg" placeholder="Twoje cele, dyscyplina, preferowany termin…"></textarea></label>
<label class="full cons"><input type="checkbox" required>Wyrażam zgodę na kontakt w sprawie mojego zapytania. Administratorem danych jest Power of Science Performance Lab.</label>
<button class="btn btn-p full" style="justify-content:center">Wyślij wiadomość {AR}</button></form></div>
<div class="map rv"><iframe title="Mapa dojazdu" loading="lazy" src="https://www.openstreetmap.org/export/embed.html?bbox=19.01%2C49.79%2C19.08%2C49.84&amp;layer=mapnik"></iframe></div></div></section>'''
page("/kontakt", "Kontakt | Power of Science Performance Lab Bielsko-Biała", f"Power of Science Performance Lab, {ADR}. Tel. {TEL}. Umów badanie, bike fitting lub konsultację trenerską.", kt, "budynek")

page("/polityka-prywatnosci", "Polityka prywatności | Power of Science", "Polityka prywatności Power of Science Performance Lab.",
     '<section class="sec" style="padding-top:160px"><div class="wrap" style="max-width:820px"><h1 style="font-size:56px;margin-bottom:30px">Polityka prywatności</h1><p>Treść polityki prywatności zostanie uzupełniona przed publikacją strony na domenie powerofscience.pl.</p></div></section>')

# 404
page("/404", "Nie znaleziono strony | Power of Science", "Strona nie istnieje.",
     f'<section class="sec" style="padding-top:200px;min-height:80vh"><div class="wrap"><span class="eyebrow">404</span><h1>Tej strony<br>nie ma na trasie.</h1><p class="lead mt">Wróć na <a class="acc" href="/">stronę główną</a> lub zobacz <a class="acc" href="/oferta">cennik</a>.</p></div></section>')

# sitemap + robots (podgląd: noindex do czasu przeniesienia na domenę)
urls = ["/", "/badania-wydolnosciowe", "/bikefitting", "/opiekatrenerska", "/trening-motoryczny", "/hipoksja", "/bikecamp", "/oferta", "/kadra", "/kontakt"]
(OUT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
                                 "".join(f"<url><loc>{SITE}{u if u != '/' else '/'}</loc></url>\n" for u in urls) + "</urlset>\n", encoding="utf-8")
print("OK", len(list(OUT.glob("*.html"))), "stron")
