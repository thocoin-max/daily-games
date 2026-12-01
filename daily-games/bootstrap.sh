#!/usr/bin/env bash
# Usage: ./bootstrap.sh <repo-name>   (cần: gh đã login, git)
set -euo pipefail
REPO="${1:?repo name}"
cd "$(dirname "$0")"

# Gộp agents/skills của Claude Code Game Studios
tmp=$(mktemp -d)
git clone -q --depth 1 https://github.com/Donchitos/Claude-Code-Game-Studios.git "$tmp/ccgs"
cp -r "$tmp/ccgs/.claude" .claude
[ -f "$tmp/ccgs/CLAUDE.md" ] && cp "$tmp/ccgs/CLAUDE.md" CLAUDE.md
rm -rf "$tmp"

git init -q -b main
git add -A
git commit -qm "init daily game pipeline"
gh repo create "$REPO" --public --source . --push

read -rsp "ANTHROPIC_API_KEY: " KEY; echo
gh secret set ANTHROPIC_API_KEY --body "$KEY"

OWNER=$(gh api user -q .login)
gh api -X POST "repos/$OWNER/$REPO/pages" -f "source[branch]=main" -f "source[path]=/docs" >/dev/null || true

gh variable set SITE_TITLE --body "Daily Games"
# Tuỳ chọn:
# gh variable set KOFI_URL --body "https://ko-fi.com/yourname"
# gh variable set ADSENSE_CLIENT --body "ca-pub-XXXXXXXXXXXXXXXX"
# gh variable set CUSTOM_DOMAIN --body "games.example.com"
# gh variable set CLAUDE_MODEL --body "claude-opus-5-5"

gh workflow run daily-game.yml
echo "Site: https://$OWNER.github.io/$REPO/"
