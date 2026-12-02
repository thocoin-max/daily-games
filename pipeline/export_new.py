import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAMES = ROOT / "games"
OUT = ROOT / "docs" / "games"
PRESET = ROOT / "pipeline" / "export_presets.cfg"
SKIP = {"DESIGN.md", "TREND.md", "meta.json", "README.md"}


def meta_of(game: Path):
    p = game / "meta.json"
    return json.loads(p.read_text()) if p.exists() else None


def export_html5(game: Path):
    dest = OUT / game.name
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(game, dest, ignore=lambda d, names: [n for n in names if n in SKIP or n.endswith(".import")])
    print(f"[html5] {game.name}")


def export_godot(game: Path):
    dest = OUT / game.name
    if (dest / "index.html").exists() or not shutil.which("godot"):
        return
    if not (game / "export_presets.cfg").exists():
        shutil.copy(PRESET, game / "export_presets.cfg")
    subprocess.run(["godot", "--headless", "--import"], cwd=game, capture_output=True, timeout=900)
    dest.mkdir(parents=True, exist_ok=True)
    p = subprocess.run(["godot", "--headless", "--export-release", "Web", str(dest / "index.html")],
                       cwd=game, capture_output=True, text=True, timeout=900)
    if p.returncode != 0 or not (dest / "index.wasm").exists():
        print(f"[fail] {game.name}\n{(p.stdout + p.stderr)[-2000:]}")
        shutil.rmtree(dest, ignore_errors=True)
        return
    for f in ("cover.svg", "cover.png"):
        if (game / f).exists():
            shutil.copy(game / f, dest / f)
    print(f"[godot] {game.name}")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    if not GAMES.exists():
        return
    for game in sorted(p for p in GAMES.iterdir() if p.is_dir()):
        meta = meta_of(game)
        if not meta or meta.get("broken"):
            continue
        if (game / "project.godot").exists():
            export_godot(game)
        elif (game / "index.html").exists():
            export_html5(game)


if __name__ == "__main__":
    main()
