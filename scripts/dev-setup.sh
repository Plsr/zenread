#!/usr/bin/env bash
# Prepare a checkout for development. Safe to run repeatedly.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f .env.local ] || cp .env.example .env.local

if ! docker info >/dev/null 2>&1; then
  # Cloud sandboxes often have Docker installed with no daemon running
  if [ "$(uname)" = Linux ] && command -v dockerd >/dev/null; then
    log="${TMPDIR:-/tmp}/dockerd.log"
    sudo=""
    [ "$(id -u)" = 0 ] || sudo="sudo -n"
    $sudo sh -c "nohup dockerd >'$log' 2>&1 &"
    for _ in $(seq 30); do
      docker info >/dev/null 2>&1 && break
      sleep 1
    done
  fi
  docker info >/dev/null || { echo "Docker is not running (or not installed)." >&2; exit 1; }
fi

docker compose -f compose.dev.yml up -d --wait
npm ci

echo "Ready: 'npm run dev' serves http://localhost:3000, sent mail is at http://localhost:8025"
