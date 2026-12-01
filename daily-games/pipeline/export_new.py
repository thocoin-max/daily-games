import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAMES = ROOT / "games"
OUT = ROOT / "docs" / "games"
PRESET = ROOT / "pipeline" / "export_presets.cfg"


def run(cmd, cwd):
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=900)
    return p.returncode, p.stdout + p.stderr


def export(game: Path) -> bool:
    slug = game.name
    dest = OUT / slug
    if (dest / "index.html").exists():
        return True
    if not (game / "project.godot").exists() or not (game / "meta.json").exists():
        print(f"[skip] {slug}: thiếu project.godot/meta.json")
        return False
    if not (game / "export_presets.cfg").exists():
        shutil.copy(PRESET, game / "export_presets.cfg")
    run(["godot", "--headless", "--import"], game)
    dest.mkdir(parents=True, exist_ok=True)
    code, log = run(["godot", "--headless", "--export-release", "Web", str(dest / "index.html")], game)
    if code != 0 or not (dest / "index.wasm").exists():
        print(f"[fail] {slug}\n{log[-3000:]}")
        shutil.rmtree(dest, ignore_errors=True)
        meta = json.loads((game / "meta.json").read_text())
        meta["broken"] = True
        (game / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2))
        return False
    if (game / "cover.svg").exists():
        shutil.copy(game / "cover.svg", dest / "cover.svg")
    print(f"[ok] {slug}")
    return True


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    results = [export(g) for g in sorted(GAMES.iterdir()) if g.is_dir()]
    if results and not any(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
