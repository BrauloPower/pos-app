// Statyczne pliki Workers nie obsługują żądań Range (zawsze 200 z całym plikiem),
// a Safari na iPhonie wymaga odpowiedzi 206, żeby odtworzyć film. Ten skrypt obsługuje pliki .mp4 oraz API rezerwacji (/api/*).
import { api, sprzatanie } from "./api/index.js";

export default {
  async scheduled(_zdarzenie, env, ctx) {
    ctx.waitUntil(sprzatanie(env));
  },
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith("/api/")) return api(request, env);
    const range = request.headers.get("Range");
    if (!["GET", "HEAD"].includes(request.method)) return env.ASSETS.fetch(request);

    const res = await env.ASSETS.fetch(new Request(request.url, { method: "GET" }));
    if (res.status !== 200) return res;

    const headers = new Headers(res.headers);
    headers.set("Accept-Ranges", "bytes");
    const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!m || (m[1] === "" && m[2] === "")) {
      return new Response(request.method === "HEAD" ? null : res.body, { status: 200, headers });
    }

    const buf = await res.arrayBuffer();
    const size = buf.byteLength;
    let start, end;
    if (m[1] === "") {                       // bytes=-N: ostatnie N bajtów
      start = Math.max(0, size - Number(m[2]));
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    if (start >= size || start > end) {
      headers.set("Content-Range", `bytes */${size}`);
      headers.delete("Content-Length");
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
    headers.set("Content-Length", String(end - start + 1));
    return new Response(request.method === "HEAD" ? null : buf.slice(start, end + 1), { status: 206, headers });
  },
};
