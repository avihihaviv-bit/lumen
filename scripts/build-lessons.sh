#!/usr/bin/env bash
# Rebuilds public/lessons/english.html from the ultimate-teacher skill's lesson data.
set -euo pipefail
cd "$(dirname "$0")/.."
SK=.claude/skills/ultimate-teacher
TMP=$(mktemp)
python3 "$SK/scripts/build_lesson.py" "$SK/examples/english-lessons.json" "$TMP"
python3 - "$TMP" <<'PY'
import sys
b = open(sys.argv[1]).read(); i = b.index('<header>'); head, body = b[:i], b[i:]
head = head.replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '')
open('public/lessons/english.html', 'w').write(f'<!doctype html>\n<html lang="he" dir="rtl">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="robots" content="noindex">\n{head}</head>\n<body>\n{body}\n</body>\n</html>\n')
PY
rm -f "$TMP"
echo "public/lessons/english.html updated"
