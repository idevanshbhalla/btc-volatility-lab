#!/usr/bin/env bash
# The daily job. Running it again on the same day is safe.
cd "$(dirname "$0")/.." || exit 1
exec 9>data/daily.lock
flock -n 9 || { echo "another run is still busy"; exit 1; }

export BTC_SERVER=1  # tells the website that the server did this run
python=.venv/bin/python
failed=0
step() {
    echo "--- $*"
    "$@" || { echo "FAILED: $*"; failed=1; }
}

echo "=== $(date -u '+%Y-%m-%d %H:%M') UTC"
step git pull -q --rebase --autostash -X theirs

mkdir -p data/backups
step $python -c "import sqlite3; sqlite3.connect('data/btc.db').backup(sqlite3.connect('data/backups/btc-$(date -u +%F).db'))"
ls -1 data/backups/btc-*.db | head -n -14 | xargs -r rm --

step $python -m btc.live
step $python -m btc.forecast
step $python -m btc.collect_news
step $python export_web.py

git add web/data.json
if ! git diff --cached --quiet; then
    step git commit -q -m "Update website data"
fi
step git pull -q --rebase --autostash -X theirs
step git push -q

[ $failed = 0 ] && echo "=== all done" || echo "=== finished with errors, see FAILED above"
exit $failed