#!/usr/bin/env python3
"""Buduje worker.js (podgląd na Cloudflare Workers): strony HTML/CSS/JS w kodzie,
zdjęcia pobierane i cache'owane ze starej strony (Wix), czcionki z jsDelivr."""
import json
from pathlib import Path
P = Path(__file__).parent / "public"
files = {}
for f in sorted(P.rglob("*")):
    if f.suffix in (".html", ".css", ".js", ".xml", ".txt"):
        files["/" + f.relative_to(P).as_posix()] = f.read_text(encoding="utf-8")
W = "https://static.wixstatic.com/media/608cb0_"
IMG = {'fitting-2':'03583a7f29a54965939757bff794e155~mv2.jpg','fitting-1':'06dca6d6253d45fbabce9876273c2800~mv2.jpg','mapa-nacisku':'3a144bbb511f43a295364dce3dc6c354~mv2.jpg','grupa-szosa':'3caf181507a14023a6cb8d4549818531~mv2.jpg','studio-1':'500950d212b8489db6296d063ec1d552~mv2.jpg','grupa-studio':'51d4ee5d14014a2393293f37df0cadfe~mv2.jpg','studio-2':'612d33e9bc78419e8da8308f9e9db05c~mv2.jpg','nirs-moxy':'735865803012424ebd257b71058949a0~mv2.png','badanie-teren':'7f43163acb364d5c82a6eee1300b4015~mv2.jpg','badanie-spiro':'8c465810d5cf4b67a92a54a98d2a1a70~mv2.jpg','logo-hypolab':'9674037e969049d7876d1ee3f6879fee~mv2.png','fitting-4':'a6bc463cd02049c78181c83ee946ca72~mv2.jpg','hero-kolarz':'ba76d51d0d6344a1b7f4245d9f845410~mv2.jpg','budynek':'c30a629f6a214487837b5225c76ba44d~mv2.jpg','biegacz-maska':'c4ef69eefd6646368c5bda2ffcf53763~mv2.jpg','alpy':'dfd5893843ca4231acf4e1f8e3b24ad2~mv2.jpg','zespol':'fd3266f5d1d84189af8016320d1f8fa5~mv2.jpg','logo':'9ef1d3432ade4814b4b06a83c8569636~mv2.png'}
FONTS = {"inter-latin.woff2":"@fontsource-variable/inter@5.3.2/files/inter-latin-wght-normal.woff2","inter.woff2":"@fontsource-variable/inter@5.3.2/files/inter-latin-ext-wght-normal.woff2","grotesk-latin.woff2":"@fontsource-variable/space-grotesk@5.3.1/files/space-grotesk-latin-wght-normal.woff2","grotesk.woff2":"@fontsource-variable/space-grotesk@5.3.1/files/space-grotesk-latin-ext-wght-normal.woff2"}
import re
PARTS = {}
idx = files["/index.html"]
for key, pat in (("FT", r'<footer class="ftr">.*?</footer><div class="lb"><img alt=""></div>'), ("MN", r'<nav class="mnav">.*?</nav>'), ("DD", r'<nav class="nav">(<div class="dd">.*?</div></div></div>)'), ("HD", r'<link rel="icon".*?</head>')):
    m = re.search(pat, idx, re.S)
    frag = m.group(1) if m.groups() else m.group(0)
    if key == "HD":
        frag = re.sub(r'<script type="application/ld\+json">.*?</script>', '', frag)
    PARTS[key] = frag
for k in files:
    if k.endswith(".html"):
        for key, frag in PARTS.items():
            files[k] = files[k].replace(frag, "@@" + key + "@@")
redir = {}
for line in (P / "_redirects").read_text().splitlines():
    a, b, _ = line.split()
    redir[a] = b
import hashlib, shutil
KV = Path(__file__).parent / ".kv"; shutil.rmtree(KV, ignore_errors=True); KV.mkdir()
files["/_parts.json"] = json.dumps(PARTS, ensure_ascii=False)
for k, v in files.items():
    (KV / (k.strip("/").replace("/", "__"))).write_text(v, encoding="utf-8")
    print(hashlib.sha256(v.encode()).hexdigest()[:12], len(v.encode()), k)
del files["/_parts.json"]
js = f"""const F={json.dumps(files, ensure_ascii=False)};
const IMG={json.dumps(IMG)};const FONTS={json.dumps(FONTS)};const R={json.dumps(redir, ensure_ascii=False)};
const P={json.dumps(PARTS, ensure_ascii=False)};const T={{html:'text/html;charset=utf-8',css:'text/css;charset=utf-8',js:'text/javascript;charset=utf-8',xml:'application/xml',txt:'text/plain'}};
async function proxy(req,url,ctx){{const c=caches.default,k=new Request(req.url,{{headers:{{accept:req.headers.get('accept')||''}}}});let r=await c.match(k);if(r)return r;
const o=await fetch(url,{{headers:{{accept:req.headers.get('accept')||'image/webp,*/*'}}}});if(!o.ok)return new Response('',{{status:404}});
r=new Response(o.body,{{headers:{{'content-type':o.headers.get('content-type'),'cache-control':'public, max-age=2592000','vary':'accept','access-control-allow-origin':'*'}}}});ctx.waitUntil(c.put(k,r.clone()));return r;}}
export default {{async fetch(req,env,ctx){{const u=new URL(req.url);let p=decodeURIComponent(u.pathname);
const h={{'x-robots-tag':'noindex','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}};
for(const [a,b] of Object.entries(R)){{const d=decodeURIComponent(a);if(d.endsWith('*')?p.startsWith(d.slice(0,-1)):p===d)return Response.redirect(u.origin+b,301);}}
let m=p.match(/^\\/assets\\/img\\/([a-z0-9-]+?)(-sm)?\\.(webp|png)$/);
if(m&&IMG[m[1]]){{const w=m[2]?900:(m[1].startsWith('logo')?256:2000);return proxy(req,'https://static.wixstatic.com/media/608cb0_'+IMG[m[1]]+'/v1/fit/w_'+w+',h_'+w+',q_80,enc_auto/'+m[1]+'.'+m[3],ctx);}}
if(p==='/favicon.png')return proxy(req,'https://static.wixstatic.com/media/608cb0_'+IMG.logo+'/v1/fit/w_64,h_64/f.png',ctx);
m=p.match(/^\\/assets\\/fonts\\/(.+)$/);if(m&&FONTS[m[1]])return proxy(req,'https://cdn.jsdelivr.net/npm/'+FONTS[m[1]],ctx);
if(p.endsWith('.html')&&p!=='/index.html')return Response.redirect(u.origin+p.slice(0,-5),301);
if(p.length>1&&p.endsWith('/'))return Response.redirect(u.origin+p.slice(0,-1),301);
let f=p==='/'?'/index.html':(F[p]!==undefined?p:p+'.html');let s=200;
if(F[f]===undefined){{f='/404.html';s=404;}}
let body=F[f];if(f.endsWith('.html'))body=body.replace(/@@(\\w\\w)@@/g,(_,k)=>P[k]);
return new Response(body,{{status:s,headers:{{...h,'content-type':T[f.split('.').pop()],'cache-control':f.endsWith('.html')?'public, max-age=60':'public, max-age=3600'}}}});}}}};
"""
(Path(__file__).parent / "worker.js").write_text(js, encoding="utf-8")
print(len(js.encode()))
