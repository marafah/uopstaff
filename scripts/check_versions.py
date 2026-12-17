"""Fail when a page asks for an older copy of a script or style: a file changed after the ?v= the page names.
The service worker keeps each ?v= as it was first fetched, so such a page keeps running old code (found 17/12/2026:
app.css, share.js and report.js). Run on every push (.github/workflows/site-check.yml).

    python scripts/check_versions.py
"""
import datetime as dt
import glob
import re
import subprocess
import sys

AMMAN = dt.timezone(dt.timedelta(hours=3))
bad = []
for page in sorted(glob.glob("*.html")):
    with open(page, encoding="utf-8") as f:
        html = f.read()
    for asset, v in set(re.findall(r'(assets/[\w.-]+\.(?:js|css))\?v=(\d{12})', html)):
        last = subprocess.run(["git", "log", "-1", "--format=%cI", "--", asset], capture_output=True, text=True).stdout.strip()
        if not last:
            continue
        changed = dt.datetime.fromisoformat(last).astimezone(AMMAN)
        tag = dt.datetime.strptime(v, "%Y%m%d%H%M").replace(tzinfo=AMMAN)
        if changed > tag + dt.timedelta(minutes=30):   # a release names a time a little before its commit
            bad.append(f"{page}: {asset}?v={v}, but the file changed {changed:%Y-%m-%d %H:%M}")
print("\n".join(bad) or "every page names the latest copy of its scripts and styles")
sys.exit(1 if bad else 0)
