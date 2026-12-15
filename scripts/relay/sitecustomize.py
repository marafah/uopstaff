"""Loaded by every Python run of the workflows (PYTHONPATH=scripts/relay): when the repository secrets UOP_RELAY and
UOP_RELAY_KEY are set, each request to *.uop.edu.jo goes through the site's Cloudflare Worker (relay/worker.js) instead
of straight from GitHub's machines, which the university's servers refuse. Nothing else changes: the scripts keep their
addresses, sessions, cookies and redirects (the response is handed back as if it came from the university). Without the
two secrets this file does nothing."""
import os
import re
import sys

RELAY, KEY = os.environ.get("UOP_RELAY", "").rstrip("/"), os.environ.get("UOP_RELAY_KEY", "")
HOSTS = re.compile(os.environ.get("UOP_RELAY_HOSTS", r"(^|\.)uop\.edu\.jo$"), re.I)

if RELAY and KEY:
    try:
        from urllib.parse import quote, urlsplit

        import requests.adapters

        _send = requests.adapters.HTTPAdapter.send

        def send(self, request, *args, **kwargs):
            host = urlsplit(request.url).hostname or ""
            if not HOSTS.search(host):
                return _send(self, request, *args, **kwargs)
            orig = request.url
            relayed = request.copy()
            relayed.url = f"{RELAY}/?u={quote(orig, safe='')}"
            relayed.headers["x-relay-key"] = KEY
            relayed.headers.pop("Host", None)
            if not getattr(send, "said", False):   # once, on stderr (stdout may be read by the workflow)
                send.said = True
                print(f"[relay] *.uop.edu.jo through {urlsplit(RELAY).hostname}", file=sys.stderr, flush=True)
            r = _send(self, relayed, *args, **kwargs)
            # as if it came from the university: cookies and redirects are resolved against the real address
            r.url, r.request = orig, request
            return r

        requests.adapters.HTTPAdapter.send = send
    except ImportError:  # a run without requests: nothing to route
        pass
