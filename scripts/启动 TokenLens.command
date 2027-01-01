#!/bin/zsh
set -eu
cd "${0:A:h:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:/Library/Frameworks/Python.framework/Versions/Current/bin:$PATH"
url='http://127.0.0.1:8765/'
if /usr/bin/curl -fsS --noproxy '*' --max-time 2 "$url" 2>/dev/null | /usr/bin/grep -q '<title>TokenLens'; then
  /usr/bin/open "$url"
  exit 0
fi
if [[ ! -f dist/index.html ]]; then
  if [[ ! -d node_modules ]]; then
    npm ci --no-audit --no-fund
  fi
  npm run build
fi
(
  for i in {1..30}; do
    if /usr/bin/curl -fsS --noproxy '*' --max-time 1 "$url" 2>/dev/null | /usr/bin/grep -q '<title>TokenLens'; then
      /usr/bin/open "$url"
      break
    fi
    sleep 0.3
  done
) &
exec python3 -m backend.server
