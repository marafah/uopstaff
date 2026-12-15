// The university's servers refuse GitHub's machines (since 10/12/2026); this Cloudflare Worker reads the public pages
// of *.uop.edu.jo for the site's scheduled updates. It is not an open proxy: it serves only uop.edu.jo addresses, and
// only to a request carrying the secret key (the Worker's variable RELAY_KEY, the same as GitHub's secret UOP_RELAY_KEY).
//   GET/HEAD/POST  https://<worker>/?u=<full https address on uop.edu.jo>    header  x-relay-key: <RELAY_KEY>
// Redirects are passed back as they are (the caller follows them), cookies both ways, the body untouched.
const ALLOWED = /(^|\.)uop\.edu\.jo$/i;
const PASS_UP = ['accept', 'accept-language', 'content-type', 'cookie', 'range', 'user-agent', 'if-modified-since', 'if-none-match'];

export default {
  async fetch(req, env) {
    const key = req.headers.get('x-relay-key') || '';
    if (!env.RELAY_KEY || key.length < 20 || !timingSafeEqual(key, env.RELAY_KEY)) return new Response('forbidden', { status: 403 });
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) return new Response('method not allowed', { status: 405 });
    let target;
    try { target = new URL(new URL(req.url).searchParams.get('u') || ''); } catch (e) { return new Response('bad address', { status: 400 }); }
    if (!/^https?:$/.test(target.protocol) || !ALLOWED.test(target.hostname) || target.username || target.password || (target.port && !['80', '443'].includes(target.port)))
      return new Response('address not allowed', { status: 403 });
    const headers = new Headers();
    for (const h of PASS_UP) { const v = req.headers.get(h); if (v) headers.set(h, v); }
    if (!headers.has('user-agent')) headers.set('user-agent', 'Mozilla/5.0 (uopstaff updater)');
    const r = await fetch(target.toString(), { method: req.method, headers, body: req.method === 'POST' ? req.body : undefined, redirect: 'manual' });
    const out = new Headers(r.headers);
    out.set('x-relay-target', target.hostname);
    return new Response(req.method === 'HEAD' ? null : r.body, { status: r.status, statusText: r.statusText, headers: out });
  }
};

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
