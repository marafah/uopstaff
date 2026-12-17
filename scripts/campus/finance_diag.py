"""Print what the finance reader saw on the parts it kept (the site's public pages), so the reason can be read in the
run's log. Runs after update_finance.py with FIN_RAW=finance-raw.  python scripts/campus/finance_diag.py finance-raw"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
import update_finance as uf  # noqa: E402

raw = sys.argv[1] if len(sys.argv) > 1 else "finance-raw"


def show(title, text):
    print(f"\n======== {title} ({len(text)} chars)")
    print(text)


try:
    with open(os.path.join(raw, "finance.json"), encoding="utf-8") as f:
        review = json.load(f).get("review", [])
except (OSError, ValueError):
    review = []
for name, start, end in (("fees", "ملاحظة هامة لطلبة", "ابق معنا"), ("grants", "ملاحظة هامة", "دليل أنظمة")):
    p = os.path.join(raw, name + ".html")
    if os.path.exists(p):
        with open(p, encoding="utf-8") as f:
            h = f.read()
        try:
            show(name, uf.page_text(h, start, end))
        except Exception as e:  # noqa: BLE001
            show(name + " (whole page, the markers were not found: " + str(e) + ")", uf.clean(uf.strip_html(h))[:20000])
p = os.path.join(raw, "regulations.html")
if os.path.exists(p):
    with open(p, encoding="utf-8") as f:
        h = f.read()
    print("\n======== regulations guide: PDF links")
    for href, label in re.findall(r'(?is)<a\b[^>]*href="([^"]+\.pdf)"[^>]*>(.*?)</a>', h):
        print(" -", uf.clean(uf.strip_html(label)), "|", href)
