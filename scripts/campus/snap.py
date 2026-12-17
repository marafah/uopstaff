"""What the campus machine changed, so only that goes back to GitHub.

The university's servers refuse cloud machines (GitHub, Cloudflare, Google, Amazon: tested 15-17/12/2026), so the
reading is done by a self-hosted runner on a computer inside the university (job "fetch" of update-data.yml). That
job starts from a copy of the repository that may be minutes old; sending back the whole data folder could undo a
commit made meanwhile (for example an exam timetable published by the committee). So:

    python scripts/campus/snap.py save          before reading: the size and hash of every file in data/ and assets/photos
    python scripts/campus/snap.py diff OUT      after reading: copies only the new or changed files to OUT/, same paths,
                                                and lists the files the reading removed in OUT/.campus-deleted.txt
    python scripts/campus/snap.py apply         on GitHub, after OUT/ was laid over a fresh copy: removes those files
                                                (only paths inside data/ or assets/photos/; anything else is ignored)

The GitHub job then commits as before.
"""
import hashlib
import json
import os
import shutil
import sys

ROOTS = ["data", os.path.join("assets", "photos")]
SNAP = ".campus-snap.json"
GONE = ".campus-deleted.txt"


def inside(p):
    """A relative path that stays inside data/ or assets/photos/ (the list comes from another machine)."""
    parts = p.split("/")
    return (p and not p.startswith("/") and ".." not in parts and "" not in parts and ":" not in p and "\\" not in p
            and (parts[0] == "data" or parts[:2] == ["assets", "photos"]) and len(parts) > 1)


def files():
    for root in ROOTS:
        for d, _, names in os.walk(root):
            for n in names:
                p = os.path.join(d, n)
                with open(p, "rb") as f:
                    yield p.replace(os.sep, "/"), hashlib.sha256(f.read()).hexdigest()


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == "save":
        with open(SNAP, "w", encoding="utf-8") as f:
            json.dump(dict(files()), f)
        print("snapshot saved")
        return
    if len(sys.argv) >= 3 and sys.argv[1] == "diff":
        out = sys.argv[2]
        with open(SNAP, encoding="utf-8") as f:
            before = json.load(f)
        n = 0
        now = dict(files())
        gone = sorted(p for p in before if p not in now)
        os.makedirs(out, exist_ok=True)
        with open(os.path.join(out, GONE), "w", encoding="utf-8") as f:
            f.write("".join(p + "\n" for p in gone))
        for p, h in now.items():
            if before.get(p) != h:
                dst = os.path.join(out, *p.split("/"))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(p, dst)
                n += 1
        print(f"{n} files new or changed, {len(gone)} removed")
        return
    if len(sys.argv) >= 2 and sys.argv[1] == "apply":
        if not os.path.exists(GONE):
            print("nothing from campus")
            return
        with open(GONE, encoding="utf-8") as f:
            gone = [l.strip() for l in f if l.strip()]
        os.remove(GONE)
        n = 0
        for p in gone:
            if inside(p) and os.path.isfile(p):
                os.remove(p)
                n += 1
        print(f"{n} files removed as on campus")
        return
    sys.exit(__doc__)


if __name__ == "__main__":
    main()
