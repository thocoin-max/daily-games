import datetime
import html
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAMES = ROOT / "games"
DOCS = ROOT / "docs"

TITLE = os.environ.get("SITE_TITLE") or "Daily Games"
TAGLINE = os.environ.get("SITE_TAGLINE") or "A new free browser game every day. No download, no login."
ADS = (os.environ.get("ADSENSE_CLIENT") or "").strip()
KOFI = (os.environ.get("KOFI_URL") or "").strip()
DOMAIN = (os.environ.get("CUSTOM_DOMAIN") or "").strip()
GOAT = (os.environ.get("GOATCOUNTER_CODE") or "").strip()
REPO = os.environ.get("GITHUB_REPOSITORY", "user/daily-games")

if DOMAIN:
    BASE = f"https://{DOMAIN}/"
else:
    owner, name = REPO.split("/", 1)
    BASE = f"https://{owner.lower()}.github.io/{name}/"

E = html.escape

CSS = """
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#0f1115;color:#e8e8ea}
a{color:inherit;text-decoration:none}header{padding:18px 24px;display:flex;gap:12px;justify-content:space-between;align-items:center;max-width:1240px;margin:auto}
h1{margin:0;font-size:24px}.sub{color:#9aa0aa;margin:0 24px 20px;max-width:1240px}
.btn{background:#ff5e5b;color:#fff;padding:9px 14px;border-radius:8px;font-weight:600;border:0;cursor:pointer;font-size:14px}
.btn.alt{background:#2a2f3a}main{max-width:1240px;margin:auto;padding:0 24px 48px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px}
.card{background:#1a1d24;border-radius:12px;overflow:hidden;transition:transform .15s;display:block}.card:hover{transform:translateY(-4px)}
.card img{width:100%;aspect-ratio:16/9;object-fit:cover;background:#222;display:block}.card div{padding:10px 12px}
.card h3{margin:0 0 4px;font-size:16px}.card p{margin:0;color:#9aa0aa;font-size:13px}.tag{font-size:11px;color:#6b7280}
.new{background:#22c55e;color:#04210f;font-size:11px;font-weight:700;padding:2px 6px;border-radius:4px;margin-left:6px}
.play{max-width:1280px;margin:auto;padding:0 24px 40px}.stage{position:relative}
.frame{width:100%;aspect-ratio:16/9;border:0;border-radius:12px;background:#000;display:block}
.bar{display:flex;gap:10px;margin:12px 0;flex-wrap:wrap}.ad{margin:20px auto;min-height:90px;text-align:center}
.meta{color:#b6bcc6;line-height:1.6;max-width:820px}
#over{position:absolute;inset:0;background:rgba(10,12,16,.88);display:none;flex-direction:column;align-items:center;justify-content:center;border-radius:12px;padding:16px;text-align:center}
#over.show{display:flex}
#howto{position:absolute;inset:0;background:rgba(10,12,16,.97);display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:12px;padding:20px;text-align:center;z-index:2}
#howto.hide{display:none}#howto ul{list-style:none;padding:0;margin:16px 0 22px;font-size:clamp(18px,3.2vw,28px);line-height:1.7}
#howto .btn{font-size:22px;padding:14px 34px}#over .grid{width:min(900px,100%);grid-template-columns:repeat(3,1fr);margin:14px 0}
@media(max-width:640px){#over .grid{grid-template-columns:1fr 1fr}.frame{aspect-ratio:9/14}}
h2{font-size:20px;margin:28px 0 12px}footer{color:#6b7280;text-align:center;padding:24px;font-size:13px}
"""


def head(title, desc, url, image, extra=""):
    ads = (f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={E(ADS)}" '
           'crossorigin="anonymous"></script>') if ADS else ""
    goat = (f'<script data-goatcounter="https://{E(GOAT)}.goatcounter.com/count" async '
            'src="//gc.zgo.at/count.js"></script>') if GOAT else ""
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{E(title)}</title>
<meta name="description" content="{E(desc)}"><link rel="canonical" href="{E(url)}">
<meta property="og:type" content="website"><meta property="og:title" content="{E(title)}">
<meta property="og:description" content="{E(desc)}"><meta property="og:url" content="{E(url)}">
<meta property="og:image" content="{E(image)}"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0f1115"><style>{CSS}</style>{ads}{goat}{extra}</head><body>"""


def header(prefix):
    kofi = f'<a class="btn" href="{E(KOFI)}" target="_blank" rel="noopener">☕ Support</a>' if KOFI else ""
    return f'<header><a href="{prefix}index.html"><h1>🎮 {E(TITLE)}</h1></a>{kofi}</header>'


def ad_slot():
    if not ADS:
        return ""
    return (f'<div class="ad"><ins class="adsbygoogle" style="display:block" data-ad-client="{E(ADS)}" '
            'data-ad-format="auto" data-full-width-responsive="true"></ins>'
            '<script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>')


def cover(g):
    d = DOCS / "games" / g["slug"]
    for f in ("cover.png", "cover.svg"):
        if (d / f).exists():
            return f"games/{g['slug']}/{f}"
    return ""


def genre_key(g):
    t = (g.get("genre") or "").lower()
    for k, words in (("sniper", ("snip",)), ("openworld", ("open", "sandbox", "city")), ("shooter", ("shoot", "bullet", "shmup")), ("racing", ("rac", "drift", "driv")),
                     ("rpg", ("rpg", "roguelite", "roguelike", "dungeon", "deck"))):
        if any(w in t for w in words):
            return k
    return "other"


FILTER = """<div class="bar" id="flt"><button class="btn" data-f="all">All</button><button class="btn alt" data-f="shooter">🔫 Shooter</button>
<button class="btn alt" data-f="sniper">🎯 Sniper</button><button class="btn alt" data-f="racing">🏎️ Racing</button><button class="btn alt" data-f="openworld">🏙️ Open world</button><button class="btn alt" data-f="rpg">⚔️ RPG</button><button class="btn alt" data-f="other">🎲 Other</button></div>
<script>document.getElementById('flt').onclick=e=>{const f=e.target.dataset.f;if(!f)return;
document.querySelectorAll('#flt .btn').forEach(b=>b.className='btn'+(b===e.target?'':' alt'));
document.querySelectorAll('.grid>.card').forEach(c=>c.style.display=(f==='all'||c.dataset.g===f)?'':'none')}</script>"""


def card(g, prefix="", new=False):
    badge = '<span class="new">NEW</span>' if new else ""
    return (f'<a class="card" data-g="{E(genre_key(g))}" href="{prefix}play/{E(g["slug"])}.html">'
            f'<img src="{prefix}{E(cover(g))}" alt="{E(g.get("title",""))}" loading="lazy">'
            f'<div><h3>{E(g.get("title",""))}{badge}</h3><p>{E(g.get("tagline",""))}</p>'
            f'<span class="tag">{E(g.get("genre",""))} · {E(g.get("date",""))}</span></div></a>')


def load():
    items = []
    for g in (GAMES.iterdir() if GAMES.exists() else []):
        m = g / "meta.json"
        if not m.exists() or not (DOCS / "games" / g.name / "index.html").exists():
            continue
        meta = json.loads(m.read_text())
        if meta.get("broken"):
            continue
        meta["slug"] = g.name
        items.append(meta)
    return sorted(items, key=lambda x: x.get("date", ""), reverse=True)


PLAY_JS = """
<script>
const f=document.getElementById('game'),o=document.getElementById('over');
document.getElementById('fs').onclick=()=>{const e=f;(e.requestFullscreen||e.webkitRequestFullscreen||(()=>{})).call(e)};
document.getElementById('again').onclick=()=>{o.classList.remove('show');f.contentWindow.location.reload();f.focus()};
const h=document.getElementById('howto'),HT=JSON.parse(document.getElementById('htdata').textContent),vi=(navigator.language||'').startsWith('vi');
const L=(vi?HT.vi:HT.en)||HT.en||HT.vi||[];if(L.length){document.getElementById('htl').innerHTML=L.map(x=>'<li>'+x.replace(/</g,'&lt;')+'</li>').join('');}
document.getElementById('htt').textContent=vi?'Cách chơi':'How to play';document.getElementById('htb').textContent=vi?'▶ Chơi ngay':'▶ Play';
document.getElementById('htb').onclick=()=>{h.classList.add('hide');f.focus()};
addEventListener('message',e=>{const d=e.data||{};if(d.type==='start')h.classList.add('hide');if(d.type==='gameover'){
document.getElementById('sc').textContent=d.score??'';setTimeout(()=>o.classList.add('show'),900);
if(window.goatcounter&&goatcounter.count)goatcounter.count({path:location.pathname+'#gameover',event:true});}
if(d.type==='start'){o.classList.remove('show')}});
f.addEventListener('load',()=>f.focus());
</script>"""


def play_page(g, others):
    s = g["slug"]
    url = f"{BASE}play/{s}.html"
    img = f"{BASE}{cover(g)}"
    title = f'{g.get("title","")} – Play free online | {TITLE}'
    desc = (g.get("description") or g.get("tagline") or "")[:155]
    ld = json.dumps({"@context": "https://schema.org", "@type": "VideoGame", "name": g.get("title"),
                     "description": desc, "url": url, "image": img, "genre": g.get("genre"),
                     "gamePlatform": "Web browser", "applicationCategory": "Game",
                     "operatingSystem": "Any", "datePublished": g.get("date"),
                     "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"}})
    more = "".join(card(o, "../") for o in others[:3])
    more_all = "".join(card(o, "../") for o in others[:8])
    kofi = f'<a class="btn" href="{E(KOFI)}" target="_blank" rel="noopener">☕ Support</a>' if KOFI else ""
    htjson = json.dumps({"en": g.get("howto_en") or [], "vi": g.get("howto_vi") or []}, ensure_ascii=False).replace("</", "<\\/")
    body = f"""{header("../")}<div class="play"><h1 style="font-size:22px;margin:0 0 12px">{E(g.get("title",""))}</h1>
<div class="stage"><iframe id="game" class="frame" src="../games/{E(s)}/index.html" allow="autoplay; fullscreen; gamepad" allowfullscreen></iframe>
<div id="howto"><h2 id="htt" style="margin:0;font-size:clamp(24px,4vw,40px)">How to play</h2><ul id="htl"><li>{E(g.get("controls",""))}</li></ul><button class="btn" id="htb">▶ Play</button></div>
<script type="application/json" id="htdata">{htjson}</script>
<div id="over"><h2 style="margin:0">Game over · <span id="sc"></span></h2><div class="grid">{more}</div>
<div class="bar"><button class="btn" id="again">↻ Play again</button>{kofi}</div></div></div>
<div class="bar"><button class="btn alt" id="fs">⛶ Fullscreen</button></div>
{ad_slot()}<p class="meta">{E(g.get("description",""))}</p><p class="meta"><b>Controls:</b> {E(g.get("controls",""))}</p>
<h2>More games</h2><div class="grid">{more_all}</div>{ad_slot()}</div>
<footer>{E(TITLE)} · new game every day</footer>{PLAY_JS}</body></html>"""
    extra = f'<script type="application/ld+json">{ld}</script>'
    return head(title, desc, url, img, extra) + body


def main():
    DOCS.mkdir(exist_ok=True)
    (DOCS / ".nojekyll").touch()
    play_dir = DOCS / "play"
    play_dir.mkdir(exist_ok=True)
    games = load()
    today = datetime.date.today()

    for i, g in enumerate(games):
        others = games[i + 1:] + games[:i]
        (play_dir / f'{g["slug"]}.html').write_text(play_page(g, others))

    def is_new(g):
        try:
            return (today - datetime.date.fromisoformat(g.get("date", ""))).days <= 2
        except ValueError:
            return False

    first_img = f"{BASE}{cover(games[0])}" if games else ""
    index = (head(f"{TITLE} – Free browser games, new every day", TAGLINE, BASE, first_img)
             + header("") + f'<p class="sub">{E(TAGLINE)} · {len(games)} games</p><main>{FILTER}{ad_slot()}'
             + f'<div class="grid">{"".join(card(g, "", is_new(g)) for g in games)}</div>{ad_slot()}</main>'
             + f"<footer>{E(TITLE)}</footer></body></html>")
    (DOCS / "index.html").write_text(index)

    urls = [BASE] + [f"{BASE}play/{g['slug']}.html" for g in games]
    sm = "".join(f"<url><loc>{E(u)}</loc><changefreq>daily</changefreq></url>" for u in urls)
    (DOCS / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{sm}</urlset>')
    (DOCS / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {BASE}sitemap.xml\n")
    feed = [{"slug": g["slug"], "title": g.get("title"), "url": f"{BASE}play/{g['slug']}.html",
             "date": g.get("date")} for g in games]
    (DOCS / "games.json").write_text(json.dumps(feed, ensure_ascii=False))

    if ADS:
        (DOCS / "ads.txt").write_text(f"google.com, {ADS.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n")
    if DOMAIN:
        (DOCS / "CNAME").write_text(DOMAIN + "\n")
    print(f"portal: {len(games)} games, base={BASE}")


if __name__ == "__main__":
    main()
