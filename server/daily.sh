#!/usr/bin/env bash
# The daily job. Running it again on the same day is safe.
cd "$(dirname "$0")/.." || exit 1
[ -f data/btc.db ] && [ -d data/.git ] || { echo "the private database is missing, so nothing was done"; exit 1; }
exec 9>data/daily.lock
flock -n 9 || { echo "another run is still busy"; exit 1; }

export BTC_SERVER=1  # tells the website that this run started by itself
python=.venv/bin/python
failed=0
step() {
    echo "--- $*"
    "$@" || { echo "FAILED: $*"; failed=1; }
}

echo "=== $(date -u '+%Y-%m-%d %H:%M') UTC"
step git pull -q --rebase --autostash -X theirs

step $python -m btc.live
step $python -m btc.forecast
step $python -m btc.collect_news

# Save the database in its private repository first. The website must never show trades that were not saved.
echo "--- save the database"
git -C data add -A
git -C data diff --cached --quiet || git -C data commit -q -m "Database on $(date -u +%F)"
git -C data push -q || { echo "FAILED: the database was not saved, so the website was not changed"; exit 1; }

step $python export_web.py
git add web/data.json
if ! git diff --cached --quiet; then
    step git commit -q -m "Update website data"
fi
step git pull -q --rebase --autostash -X theirs
step git push -q

[ $failed = 0 ] && echo "=== all done" || echo "=== finished with errors, see FAILED above"
exit $failed