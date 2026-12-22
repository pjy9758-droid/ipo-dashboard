#!/usr/bin/env bash
# 수집 결과를 최신 브랜치 위에 얹는다. 이번 실행이 바꾼 파일만 옮기고, 그사이 다른 커밋이 고친 파일은 그대로 둔다.
#   save <보관 폴더>   : 스테이지에 올린 바뀐 파일을 보관
#   apply <보관 폴더>  : 보관한 파일을 지금 작업 폴더에 덮어쓰고, 지운 파일은 지운다
set -euo pipefail
keep="$2"
if [ "$1" = save ]; then
  mkdir -p "$keep/files"
  git diff --cached --name-only --no-renames --diff-filter=d -z > "$keep/changed"
  git diff --cached --name-only --no-renames --diff-filter=D -z > "$keep/removed"
  cp "$0" "$keep/apply-fresh.sh"
  while IFS= read -r -d '' f; do mkdir -p "$keep/files/$(dirname "$f")"; cp "$f" "$keep/files/$f"; done < "$keep/changed"
else
  while IFS= read -r -d '' f; do mkdir -p "$(dirname "$f")"; cp "$keep/files/$f" "$f"; done < "$keep/changed"
  while IFS= read -r -d '' f; do rm -f -- "$f"; done < "$keep/removed"
fi
