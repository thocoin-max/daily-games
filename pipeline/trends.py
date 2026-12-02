import datetime
import html
import json
import re
import urllib.request
from pathlib import Path

OUT = Path(__file__).resolve().parent / "trends.json"
UA = "Mozilla/5.0 (X11; Linux x86_64) daily-game-bot/2.0"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en"})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.read().decode("utf-8", "ignore")


def itch(url):
    page = get(url)
    titles = re.findall(r'class="title game_link"[^>]*>([^<]+)</a>', page)
    texts = re.findall(r'class="game_text"[^>]*title="([^"]*)"', page)
    genres = re.findall(r'class="game_genre"[^>]*>([^<]+)<', page)
    out = []
    for i, t in enumerate(titles[:40]):
        out.append({
            "title": html.unescape(t.strip()),
            "blurb": html.unescape(texts[i]) if i < len(texts) else "",
            "genre": genres[i].strip() if i < len(genres) else "",
        })
    return out


def reddit(sub, limit=25):
    data = json.loads(get(f"https://www.reddit.com/r/{sub}/top.json?t=week&limit={limit}"))
    return [
        {"title": c["data"]["title"], "score": c["data"]["score"], "url": c["data"].get("url", "")}
        for c in data["data"]["children"]
    ]


SOURCES = {
    "itch_new_popular_html5": lambda: itch("https://itch.io/games/new-and-popular/html5"),
    "itch_top_sellers_html5": lambda: itch("https://itch.io/games/top-sellers/html5"),
    "itch_featured_html5": lambda: itch("https://itch.io/games/featured/html5"),
    "reddit_webgames_week": lambda: reddit("WebGames"),
    "reddit_incremental_week": lambda: reddit("incremental_games", 15),
    "reddit_iosgaming_week": lambda: reddit("iosgaming", 15),
    "reddit_androidgaming_week": lambda: reddit("AndroidGaming", 15),
}


def main():
    result = {"date": datetime.date.today().isoformat(), "sources": {}, "errors": {}}
    for name, fn in SOURCES.items():
        try:
            result["sources"][name] = fn()
        except Exception as e:  # noqa: BLE001
            result["errors"][name] = str(e)[:200]
    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1))
    total = sum(len(v) for v in result["sources"].values())
    print(f"trends: {total} items, errors: {list(result['errors'])}")


if __name__ == "__main__":
    main()
