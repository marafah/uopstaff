"""The daily part of update-data.yml (advisory plans, course descriptions, finance pages): at most once in 20 hours,
or every time the workflow is started by hand. Prints run=1 or run=0 to $GITHUB_OUTPUT (works on Windows and Linux).

    python scripts/campus/daily.py <event name>
"""
import os
import sys
import time

AT = os.path.join("data", "daily_at.txt")


def main():
    event = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        with open(AT, encoding="utf-8") as f:
            last = int(f.read().strip() or 0)
    except (OSError, ValueError):
        last = 0
    now = int(time.time())
    run = event == "workflow_dispatch" or now - last > 20 * 3600
    if run:
        with open(AT, "w", encoding="utf-8") as f:
            f.write(f"{now}\n")
        print("daily part: runs now")
    else:
        print(f"daily part: done {(now - last) // 3600} h ago, next after 20 h")
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"run={1 if run else 0}\n")


if __name__ == "__main__":
    main()
