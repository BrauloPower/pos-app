// Service worker – instalowalność PWA, strona offline, powiadomienia push i trening siłowy bez sieci.
// Dane zawodników NIE są zapisywane w pamięci podręcznej (dane zdrowotne). Wyjątkiem jest pusty ekran
// treningu siłowego: sam nie zawiera danych, a plan i niewysłane serie trzyma localStorage.
const CACHE = "pos-shell-v4";
const OFFLINE_URL = "/offline.html";
const SHELL = [OFFLINE_URL, "/logo.png", "/icons/icon-192.png"];
const TRENING = "pos-trening-v1";
const TRENING_URL = "/trening-offline";
const OTWARTY = "/__trening"; // adres treningu, którego plan jest w telefonie

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== TRENING).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

/** Zapisuje ekran treningu razem z jego skryptami i stylami. */
async function zapiszEkran(sciezka) {
  const c = await caches.open(TRENING);
  const r = await fetch(TRENING_URL, { cache: "no-store" });
  if (!r.ok || r.redirected) return;
  const html = await r.clone().text();
  const pliki = [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) || [])];
  // najpierw pliki, potem strona: zapisana wersja jest zawsze kompletna
  await Promise.all(pliki.map(async (p) => (await c.match(p)) || c.add(p)));
  await c.put(TRENING_URL, r);
  await c.put(OTWARTY, new Response(sciezka));
  const potrzebne = new Set(pliki.map((p) => new URL(p, self.location.origin).href));
  for (const k of await c.keys()) if (new URL(k.url).pathname.startsWith("/_next/") && !potrzebne.has(k.url)) await c.delete(k);
}

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.typ === "trening" && typeof d.sciezka === "string" && d.sciezka.startsWith("/zawodnik/silownia/")) event.waitUntil(zapiszEkran(d.sciezka).catch(() => {}));
  if (d.typ === "trening-koniec") event.waitUntil(caches.open(TRENING).then((c) => c.delete(OTWARTY)));
});

const ekranTreningu = async () => (await caches.match(TRENING_URL, { ignoreVary: true })) || caches.match(OFFLINE_URL);

/** Otwarty wcześniej trening przy słabej sieci nie czeka w nieskończoność. */
async function trening(request, sciezka) {
  const otwarty = await caches.match(OTWARTY).then((r) => r && r.text());
  if (otwarty !== sciezka) return fetch(request).catch(() => caches.match(OFFLINE_URL));
  try {
    return await Promise.race([fetch(request), new Promise((_, zle) => setTimeout(() => zle(new Error("czas")), 8000))]);
  } catch {
    return ekranTreningu();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  // nazwy tych plików zmieniają się z każdą wersją, więc zapisany nie bywa nieaktualny
  if (url.pathname.startsWith("/_next/static/")) return event.respondWith(caches.match(request, { cacheName: TRENING, ignoreVary: true }).then((r) => r || fetch(request)));
  if (request.mode !== "navigate") return;
  if (url.pathname.startsWith("/zawodnik/silownia/")) return event.respondWith(trening(request, url.pathname));
  event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
});

self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "Performance Lab", {
      body: d.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: d.tag || undefined,
      data: { url: d.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((lista) => {
      for (const c of lista) {
        if ("focus" in c) {
          if ("navigate" in c) c.navigate(url);
          return c.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
