import html
import json
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAMES = ROOT / "games"
DOCS = ROOT / "docs"

TITLE = os.environ.get("SITE_TITLE") or "Daily Games"
ADS = (os.environ.get("ADSENSE_CLIENT") or "").strip()
KOFI = (os.environ.get("KOFI_URL") or "").strip()
DOMAIN = (os.environ.get("CUSTOM_DOMAIN") or "").strip()

CSS = """
*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0f1115;color:#e8e8ea}
a{color:inherit;text-decoration:none}header{padding:24px;display:flex;justify-content:space-between;align-items:center;max-width:1200px;margin:auto}
h1{margin:0;font-size:28px}.btn{background:#ff5e5b;color:#fff;padding:10px 16px;border-radius:8px;font-weight:600}
main{max-width:1200px;margin:auto;padding:0 24px 48px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:20px}
.card{background:#1a1d24;border-radius:12px;overflow:hidden;transition:transform .15s}.card:hover{transform:translateY(-4px)}
.card img{width:100%;aspect-ratio:16/9;object-fit:cover;background:#222;display:block}.card div{padding:12px}
.card h3{margin:0 0 4px;font-size:17px}.card p{margin:0;color:#9aa0aa;font-size:14px}.date{font-size:12px;color:#6b7280}
.play{max-width:1280px;margin:auto;padding:0 24px}.frame{width:100%;aspect-ratio:16/9;border:0;border-radius:12px;background:#000}
.ad{margin:24px auto;min-height:100px;text-align:center}.meta{color:#9aa0aa;line-height:1.6}
"""


def ad_head():
    if not ADS:
        return ""
    return f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={ADS}" crossorigin="anonymous"></script>'


def ad_slot():
    if not ADS:
        return ""
    return (f'<div class="ad"><ins class="adsbygoogle" style="display:block" data-ad-client="{ADS}" '
            'data-ad-format="auto" data-full-width-responsive="true"></ins>'
            '<script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></div>')


def page(title, body, prefix=""):
    kofi = f'<a class="btn" href="{html.escape(KOFI)}" target="_blank" rel="noopener">☕ Ủng hộ</a>' if KOFI else ""
    return f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title>
<style>{CSS}</style>{ad_head()}</head><body>
<header><a href="{prefix}index.html"><h1>{html.escape(TITLE)}</h1></a>{kofi}</header>{body}</body></html>"""


def load():
    items = []
    for g in GAMES.iterdir() if GAMES.exists() else []:
        m = g / "meta.json"
        if not m.exists() or not (DOCS / "games" / g.name / "index.html").exists():
            continue
        meta = json.loads(m.read_text())
        if meta.get("broken"):
            continue
        meta["slug"] = g.name
        items.append(meta)
    return sorted(items, key=lambda x: x.get("date", ""), reverse=True)


def main():
    DOCS.mkdir(exist_ok=True)
    (DOCS / ".nojekyll").touch()
    play_dir = DOCS / "play"
    play_dir.mkdir(exist_ok=True)
    games = load()

    cards = []
    for g in games:
        e = {k: html.escape(str(g.get(k, ""))) for k in ("slug", "title", "tagline", "description", "controls", "date", "genre")}
        cards.append(f'<a class="card" href="play/{e["slug"]}.html"><img src="games/{e["slug"]}/cover.svg" alt="" loading="lazy">'
                     f'<div><h3>{e["title"]}</h3><p>{e["tagline"]}</p><span class="date">{e["date"]} · {e["genre"]}</span></div></a>')
        body = (f'<div class="play"><h2>{e["title"]}</h2>'
                f'<iframe class="frame" src="../games/{e["slug"]}/index.html" allow="autoplay; fullscreen" allowfullscreen></iframe>'
                f'{ad_slot()}<p class="meta">{e["description"]}</p><p class="meta"><b>Controls:</b> {e["controls"]}</p></div>')
        (play_dir / f'{g["slug"]}.html').write_text(page(f'{g.get("title","")} – {TITLE}', body, "../"))

    index = f'<main>{ad_slot()}<div class="grid">{"".join(cards)}</div></main>'
    (DOCS / "index.html").write_text(page(TITLE, index))

    if ADS:
        pub = ADS.replace("ca-", "")
        (DOCS / "ads.txt").write_text(f"google.com, {pub}, DIRECT, f08c47fec0942fa0\n")
    if DOMAIN:
        (DOCS / "CNAME").write_text(DOMAIN + "\n")
    print(f"portal: {len(games)} games")


if __name__ == "__main__":
    main()
