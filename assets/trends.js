/* Registration tracking (متابعة التسجيل): registered students over time from data/seats_history.json — a snapshot
   with every review of the portal, and per section a point [snapshot, registered, capacity] whenever its count or
   capacity changes. KPI band, then four tabs: movement over time, faculties/departments, what needs action, and the
   fastest movers. Every change is measured over a chosen window (24 hours, 7 days, since tracking began). */
(function () {
  'use strict';
  const U = window.UOP, { $, esc, norm } = U;
  let TT, S, H, VAL;   // VAL[key] = registered/capacity at every snapshot (carried forward), built once per load
  const p0 = new URLSearchParams(location.search);
  const st = { fac: p0.get('fac') || '', dept: p0.get('dept') || '', q: '', win: p0.get('win') || '24h', tab: p0.get('tab') || '' };
  const fmtN = n => Number(n).toLocaleString('en-US');
  const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtN(Math.abs(n));
  const sg = n => `<bdi dir="ltr">${signed(n)}</bdi>`;   // a signed number inside Arabic text keeps its sign in front
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const AMMAN = { timeZone: 'Asia/Amman' };
  const dayKey = t => new Date(t).toLocaleDateString('en-CA', AMMAN);                       // 2026-11-03
  const dShort = t => new Date(t).toLocaleDateString('ar-JO-u-nu-latn', { ...AMMAN, day: 'numeric', month: 'numeric' });
  const dLong = t => new Date(t).toLocaleString('ar-JO-u-nu-latn', { ...AMMAN, weekday: 'long', day: 'numeric', month: 'numeric', hour: 'numeric', minute: '2-digit' });
  const WIN = { '24h': ['آخر 24 ساعة', 24], '7d': ['آخر 7 أيام', 168], all: ['منذ بدء التتبع', Infinity] };
  const PANEL_C = { move: '#901d23', units: '#4a5bd4', act: '#c0392b', fast: '#0f8b8d' };

  function writeURL() {
    const p = new URLSearchParams(location.search);
    ['fac', 'dept', 'win', 'tab'].forEach(k => { if (st[k] && !(k === 'win' && st[k] === '24h')) p.set(k, st[k]); else p.delete(k); });
    history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : ''));
  }
  // every section's value at every snapshot (the last point at or before it)
  function buildValues() {
    VAL = {};
    const T = H.times.length;
    Object.entries(H.series).forEach(([k, ser]) => {
      const a = new Array(T).fill(null);
      let j = 0, cur = null;
      for (let ti = 0; ti < T; ti++) { while (j < ser.length && ser[j][0] <= ti) cur = ser[j++]; a[ti] = cur ? [cur[1], cur[2]] : null; }
      VAL[k] = a;
    });
  }

  // ------------------------------------------------------------------ charts (SVG, time on a true scale, hover read-out)
  function niceTicks(lo, hi, n) {
    const span = Math.max(1, hi - lo), raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) || raw;
    const a = Math.floor(lo / step) * step, out = [];
    for (let v = a; v <= hi + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
    if (out[out.length - 1] < hi) out.push(out[out.length - 1] + step);
    return out;
  }
  let CH = 0;
  const CHARTS = {};
  function tsChart(pts, o) {
    // pts: [{t, v}] — a line (with a soft area) over real time, y ticks, a tick at each day boundary that fits
    o = Object.assign({ h: 260, color: '#901d23', fmt: fmtN, unit: '' }, o);
    if (pts.length < 2) return '<p class="db-empty"><i class="bi bi-graph-up"></i> تظهر الحركة بعد لقطتين على الأقل.</p>';
    const W = 860, Hh = o.h, L = 58, R = 18, T = 16, B = 34;
    const ys = pts.map(p => p.v);
    let lo = Math.min(...ys), hi = Math.max(...ys);
    if (o.zero) lo = Math.min(0, lo);
    if (lo === hi) { lo -= 1; hi += 1; }
    const ticks = niceTicks(lo - (hi - lo) * 0.08, hi + (hi - lo) * 0.08, 4), y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const t0 = +new Date(pts[0].t), t1 = +new Date(pts[pts.length - 1].t);
    const X = t => L + (W - L - R) * ((+new Date(t) - t0) / Math.max(1, t1 - t0));
    const Y = v => T + (Hh - T - B) * (1 - (v - y0) / Math.max(1e-9, y1 - y0));
    // day ticks: at most 8, evenly spaced over the days covered
    const days = [];
    for (let d = new Date(dayKey(t0) + 'T00:00:00+03:00'); +d <= t1; d = new Date(+d + 864e5)) if (+d >= t0) days.push(+d);
    const every = Math.max(1, Math.ceil(days.length / 8));
    const xt = days.filter((d, i) => i % every === 0);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join(' ');
    const area = `${line} L${X(pts[pts.length - 1].t).toFixed(1)},${Y(y0).toFixed(1)} L${X(pts[0].t).toFixed(1)},${Y(y0).toFixed(1)} Z`;
    const id = 'trc' + (++CH);
    CHARTS[id] = { pts, X, Y, fmt: o.fmt, unit: o.unit, W, Hh, T, B, color: o.color };
    const last = pts[pts.length - 1];
    return `<div class="tr-chartbox" data-chart="${id}"><svg class="tr-chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label || '')}">
      <defs><linearGradient id="${id}g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${o.color}" stop-opacity=".22"/><stop offset="1" stop-color="${o.color}" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="tr-grid"/><text x="${L - 8}" y="${(Y(v) + 4).toFixed(1)}" class="tr-ytick">${esc(o.fmt(v))}</text>`).join('')}
      ${xt.map(d => `<line x1="${X(d).toFixed(1)}" x2="${X(d).toFixed(1)}" y1="${T}" y2="${Hh - B}" class="tr-vgrid"/><text x="${X(d).toFixed(1)}" y="${Hh - 12}" class="tr-xtick" text-anchor="middle">${esc(dShort(d))}</text>`).join('')}
      <path d="${area}" fill="url(#${id}g)"/>
      <path d="${line}" fill="none" stroke="${o.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${X(last.t).toFixed(1)}" cy="${Y(last.v).toFixed(1)}" r="5" fill="${o.color}" stroke="#fff" stroke-width="2.5"/>
      <g class="tr-hover" visibility="hidden"><line class="tr-cross" y1="${T}" y2="${Hh - B}"/><circle r="5.5" fill="#fff" stroke="${o.color}" stroke-width="3"/></g>
      <rect class="tr-hit" x="${L}" y="${T}" width="${W - L - R}" height="${Hh - T - B}" fill="transparent"/></svg></div>`;
  }
  function bars(items, o) {
    // daily net change: positive up (green), negative down (red), value on every bar, a zero baseline
    o = Object.assign({ h: 220 }, o);
    if (!items.length) return '<p class="db-empty"><i class="bi bi-bar-chart"></i> لا أيام كاملة بعد.</p>';
    const W = 520, Hh = o.h, L = 10, R = 10, T = 22, B = 30;
    const hi = Math.max(1, ...items.map(x => x.v)), lo = Math.min(0, ...items.map(x => x.v));
    const Y = v => T + (Hh - T - B) * (hi - v) / Math.max(1, hi - lo);
    const bw = (W - L - R) / items.length, gap = Math.min(10, bw * 0.28);
    const every = Math.max(1, Math.ceil(items.length / 7));
    return `<svg class="tr-chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label || '')}">
      <line x1="${L}" x2="${W - R}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="tr-zero"/>
      ${items.map((x, i) => {
        const x0 = L + i * bw + gap / 2, w = bw - gap, y = Math.min(Y(x.v), Y(0)), h = Math.max(1.5, Math.abs(Y(x.v) - Y(0)));
        return `<g class="tr-bar" data-tip="${esc(x.tip)}"><rect x="${x0.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" class="${x.v < 0 ? 'neg' : 'pos'}"/>
          ${items.length <= 16 || x.v === hi ? `<text x="${(x0 + w / 2).toFixed(1)}" y="${(x.v < 0 ? Y(x.v) + 13 : Y(x.v) - 6).toFixed(1)}" class="tr-bv" text-anchor="middle" direction="ltr">${x.v ? signed(x.v) : '0'}</text>` : ''}
          ${i % every === 0 ? `<text x="${(x0 + w / 2).toFixed(1)}" y="${Hh - 10}" class="tr-xtick" text-anchor="middle">${esc(x.label)}</text>` : ''}</g>`;
      }).join('')}</svg>`;
  }
  const spark = (vals, color) => {
    const v = vals.filter(x => x != null);
    if (v.length < 2) return '';
    const lo = Math.min(...v), hi = Math.max(...v);
    return `<svg viewBox="0 0 120 30" class="tr-spark"><polyline fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" points="${v.map((x, i) =>
      `${(i / (v.length - 1) * 116 + 2).toFixed(1)},${(27 - (x - lo) / Math.max(1, hi - lo) * 24).toFixed(1)}`).join(' ')}"/></svg>`;
  };
  const panel = (c, icon, title, sub, body, extra) => `<section class="db-panel" style="--c:${c}"><header><span class="db-ic"><i class="bi ${icon}"></i></span>
      <div><h3>${title}</h3>${sub ? `<small>${sub}</small>` : ''}</div>${extra || ''}</header><div class="db-body">${body}</div></section>`;

  // ------------------------------------------------------------------ freshness
  // A snapshot is saved when a review of the portal finds the timetable changed (scripts/build_extras.py), so its time is
  // the last change, not the last check. The last check is the last run of the update workflow (GitHub's public API).
  // A semester the portal no longer shows is a kept copy: its tracking stopped at its last snapshot.
  let IXT = null, RUN = null;
  const RUNS = 'https://api.github.com/repos/marafah/uopstaff/actions/workflows/update-data.yml/runs?per_page=1&exclude_pull_requests=true';
  function freshness(lastT, T) {
    const cur = window.UOP_TERM && UOP_TERM.current, kept = IXT && IXT.portal && cur && cur !== IXT.portal;
    const portal = kept && IXT.terms.find(t => t.id === IXT.portal);
    const n = U.count(T, 'لقطة واحدة', 'لقطتان', 'لقطات', 'لقطة');
    if (kept) return `<div class="tr-fresh kept"><span class="tr-dot"></span><span><b>نسخة محفوظة</b> · توقّف التتبع عند آخر لقطة ${esc(dLong(lastT))}
        <br><small>بوابة الجامعة لم تعد تعرض هذا الفصل، فلا تصل تغيّراته · ${n} منذ ${esc(dShort(H.times[0]))}</small></span>
        ${portal ? `<a class="btn btn-sm tr-go" href="?term=${esc(portal.id)}"><i class="bi bi-arrow-left-circle"></i> ${esc(portal.term)}</a>` : ''}</div>`;
    const running = RUN && RUN.status !== 'completed';
    return `<div class="tr-fresh"><span class="tr-dot${running ? ' live' : ''}"></span><span>آخر تغيّر في المسجلين <b>${esc(U.ago(lastT))}</b> · ${esc(dLong(lastT))}
        <br><small>${running ? 'مراجعة البوابة جارية الآن' : RUN ? `آخر مراجعة للبوابة ${esc(U.ago(RUN.ended))}` : 'تُراجَع البوابة عدة مرات يومياً'} · ${n} منذ ${esc(dShort(H.times[0]))} (لقطة عند كل تغيّر)</small></span></div>`;
  }

  // ------------------------------------------------------------------ page
  function render() {
    writeURL();
    const inScope = s => (!st.fac || s.faculty === st.fac) && (!st.dept || s.department === st.dept)
      && (!st.q || norm(s.code + ' ' + s.name + ' ' + s.department + ' ' + s.instructor).includes(st.q));
    const secs = S.filter(inScope);
    const T = H.times.length, last = T - 1;
    // the window's starting snapshot
    const [winName, winH] = WIN[st.win] || WIN['24h'];
    const from = +new Date(H.times[last]) - winH * 3600e3;
    let base = 0;
    if (winH !== Infinity) H.times.forEach((t, i) => { if (+new Date(t) <= from) base = i; });
    const vals = s => VAL[U.sectionKey(s)] || [];
    // totals at every snapshot for the scope
    const tot = H.times.map((t, ti) => {
      let reg = 0, cap = 0, full = 0;
      secs.forEach(s => { const v = vals(s)[ti]; if (v) { reg += v[0]; cap += v[1]; if (v[1] && v[0] >= v[1]) full++; } });
      return { t, reg, cap, full };
    });
    const now = tot[last];
    // change over the window, counted only for sections that already existed at its start (a new section is not growth)
    const dSec = s => { const a = vals(s)[base], b = vals(s)[last]; return a && b ? b[0] - a[0] : 0; };
    const dReg = secs.reduce((a, s) => a + dSec(s), 0);
    const reg = secs.reduce((a, s) => a + s.registered, 0), cap = secs.reduce((a, s) => a + s.capacity, 0);
    const seatsLeft = secs.reduce((a, s) => a + Math.max(0, s.capacity - s.registered), 0);
    const full = secs.filter(s => s.capacity && s.registered >= s.capacity);
    const over = secs.filter(s => s.registered > s.capacity);
    const near = secs.filter(s => s.capacity && s.registered < s.capacity && s.registered / s.capacity >= 0.9);
    const low = secs.filter(s => s.capacity >= 10 && s.registered / s.capacity < 0.25);
    const noReg = cap > 0 && reg === 0;

    // courses (code + theory/lab + degree)
    const C = {};
    secs.forEach(s => {
      const k = [s.code, s.activity, s.degree].join('|');
      const c = C[k] || (C[k] = { k, code: s.code, name: s.name, act: s.activity, deg: s.degree, dept: s.department, fac: s.faculty, n: 0, reg: 0, cap: 0, left: 0, over: 0, d: 0, secs: [] });
      c.n++; c.reg += s.registered; c.cap += s.capacity; c.left += Math.max(0, s.capacity - s.registered); c.over += Math.max(0, s.registered - s.capacity); c.d += dSec(s);
      c.secs.push(s);
    });
    const courses = Object.values(C);
    const needAll = courses.filter(c => c.cap && c.left === 0).sort((a, b) => b.over - a.over || b.d - a.d || b.reg - a.reg);
    const up = courses.filter(c => c.d > 0).sort((a, b) => b.d - a.d);
    const down = courses.filter(c => c.d < 0).sort((a, b) => a.d - b.d);

    // per day: the last snapshot of each Amman day, and the change from the day before
    const byDay = [];
    tot.forEach(x => { const k = dayKey(x.t); if (byDay.length && byDay[byDay.length - 1].k === k) byDay[byDay.length - 1] = { k, ...x }; else byDay.push({ k, ...x }); });
    const daily = byDay.slice(1).map((d, i) => ({ label: dShort(d.t), v: d.reg - byDay[i].reg, tip: `${new Date(d.t).toLocaleDateString('ar-JO-u-nu-latn', { ...AMMAN, weekday: 'long', day: 'numeric', month: 'numeric' })}\nصافي التغيّر: ${signed(d.reg - byDay[i].reg)} طالب\nالمجموع آخر اليوم: ${fmtN(d.reg)}` }));
    const daily14 = daily.slice(-14);
    const bestDay = daily.reduce((a, x) => (!a || x.v > a.v ? x : a), null);
    const avgDay = daily.length ? daily.reduce((a, x) => a + x.v, 0) / daily.length : 0;

    // units: faculties, or the departments of the chosen faculty
    const byDept = !!st.fac;
    const unitOf = s => byDept ? s.department : s.faculty;
    const UN = {};
    secs.forEach(s => { const k = unitOf(s); (UN[k] || (UN[k] = [])).push(s); });
    const units = Object.entries(UN).map(([k, ss]) => {
      const r = ss.reduce((a, s) => a + s.registered, 0), c = ss.reduce((a, s) => a + s.capacity, 0);
      const trend = H.times.map((t, ti) => ss.reduce((a, s) => a + ((vals(s)[ti] || [0])[0]), 0));
      return { k, n: ss.length, r, c, f: pct(r, c), d: ss.reduce((a, s) => a + dSec(s), 0), full: ss.filter(s => s.capacity && s.registered >= s.capacity).length, trend };
    }).sort((a, b) => b.r - a.r);

    // ---- header: filters and the freshness of the data
    const facs = [...new Set(S.map(s => s.faculty))].sort((a, b) => a.localeCompare(b, 'ar'));
    const depts = [...new Set(S.filter(s => !st.fac || s.faculty === st.fac).map(s => s.department))].sort((a, b) => a.localeCompare(b, 'ar'));
    const lastT = H.times[last];
    const head = `<div class="tr-bar">
        <div class="tr-filters">${window.UOP_TERM ? UOP_TERM.select('form-select-sm') : ''}
          <select class="form-select form-select-sm" id="tr-fac"><option value="">كل الكليات</option>${facs.map(f => `<option ${f === st.fac ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select>
          <select class="form-select form-select-sm" id="tr-dept"><option value="">كل الأقسام</option>${depts.map(d => `<option ${d === st.dept ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select></div>
        <div class="tr-seg" role="group" aria-label="فترة المقارنة">${Object.entries(WIN).map(([k, [t]]) => `<button type="button" class="${k === st.win ? 'on' : ''}" data-win="${k}">${t}</button>`).join('')}</div>
        ${freshness(lastT, T)}
      </div>`;

    // ---- KPI band
    const kpi = (c, icon, label, value, sub, extra) => `<div class="db-kpi" style="--c:${c}"><span class="db-kic"><i class="bi ${icon}"></i></span>
      <div class="db-kt"><span class="db-kl">${label}</span><b>${value}</b>${extra || ''}<small>${sub}</small></div></div>`;
    const deltaTag = (d, unit) => `<span class="tr-dl ${d > 0 ? 'up' : d < 0 ? 'down' : ''}"><i class="bi ${d > 0 ? 'bi-arrow-up-right' : d < 0 ? 'bi-arrow-down-right' : 'bi-dash'}"></i> ${sg(d)}${unit || ''} · ${winName}</span>`;
    const kpis = `<div class="db-kpis tr-kpis5">
      ${kpi('#901d23', 'bi-people-fill', 'المسجلون الآن', fmtN(reg), noReg ? 'لم يبدأ التسجيل لهذا الفصل بعد' : `في ${fmtN(secs.length)} شعبة`, noReg ? '' : deltaTag(dReg))}
      ${kpi('#2f6fbf', 'bi-speedometer2', 'نسبة الامتلاء', noReg ? '—' : pct(reg, cap) + '%', `${fmtN(reg)} من ${fmtN(cap)} مقعداً`, noReg ? '' : `<span class="db-km"><i style="width:${Math.min(100, pct(reg, cap))}%"></i></span>`)}
      ${kpi('#2e8540', 'bi-door-open-fill', 'مقاعد متاحة', fmtN(seatsLeft), `في ${fmtN(secs.filter(s => s.registered < s.capacity).length)} شعبة لم تمتلئ`)}
      ${kpi('#c0392b', 'bi-lock-fill', 'شعب ممتلئة', fmtN(full.length), `${fmtN(over.length)} منها تجاوزت السعة بـ${fmtN(over.reduce((a, s) => a + s.registered - s.capacity, 0))} طالباً`)}
      ${kpi('#e07a1f', 'bi-plus-square-fill', 'مقررات تحتاج شعبة', fmtN(needAll.length), 'كل شعبها ممتلئة')}
    </div>`;

    // ---- tab 1: movement
    const regPts = tot.map(x => ({ t: x.t, v: x.reg })), fillPts = tot.map(x => ({ t: x.t, v: x.cap ? 100 * x.reg / x.cap : 0 })), fullPts = tot.map(x => ({ t: x.t, v: x.full }));
    const moveTab = noReg && !tot.some(x => x.reg)
      ? `<div class="tr-empty"><i class="bi bi-hourglass-split"></i><b>لم يبدأ التسجيل لهذا الفصل بعد</b><span>السعة المطروحة ${fmtN(cap)} مقعداً في ${fmtN(secs.length)} شعبة. تبدأ المنحنيات مع أول تسجيل يظهر على بوابة الجامعة.</span></div>`
      : `<div class="tr-g21">
        ${panel('#901d23', 'bi-graph-up-arrow', 'عدد المسجلين عبر الوقت', `من ${fmtN(tot[0].reg)} إلى ${fmtN(now.reg)} · مرّر المؤشر على المنحنى لقراءة أي لقطة`, tsChart(regPts, { label: 'عدد المسجلين عبر الوقت' }),
          `<span class="db-tag">${sg(now.reg - tot[0].reg)} منذ البداية</span>`)}
        ${panel('#2e8540', 'bi-bar-chart-fill', 'صافي التسجيل اليومي', 'الفرق بين آخر لقطة في اليوم واليوم الذي قبله · آخر 14 يوماً', bars(daily14, { label: 'صافي التسجيل اليومي' })
          + `<div class="db-figs tr-figs"><div><b>${bestDay ? sg(bestDay.v) : '—'}</b><span>أعلى يوم${bestDay ? ` (${esc(bestDay.label)})` : ''}</span></div>
             <div><b>${sg(Math.round(avgDay))}</b><span>المتوسط اليومي</span></div><div><b>${sg(dReg)}</b><span>${winName}</span></div></div>`)}
      </div>
      <div class="tr-g11">
        ${panel('#2f6fbf', 'bi-speedometer2', 'نسبة الامتلاء عبر الوقت', 'المسجلون ÷ السعة المطروحة في كل لقطة', tsChart(fillPts, { color: '#2f6fbf', h: 220, fmt: v => (Math.round(v * 10) / 10) + '%', label: 'نسبة الامتلاء عبر الوقت' }))}
        ${panel('#c0392b', 'bi-lock-fill', 'الشعب الممتلئة عبر الوقت', 'الشعب التي بلغ مسجلوها سعتها أو تجاوزوها', tsChart(fullPts, { color: '#c0392b', h: 220, label: 'الشعب الممتلئة عبر الوقت' }))}
      </div>`;

    // ---- tab 2: units
    const unitsTab = panel('#4a5bd4', 'bi-bank2', byDept ? `الأقسام · ${esc(st.fac)}` : 'الكليات', `الامتلاء والتغيّر (${winName}) والمنحنى منذ بدء التتبع · انقر الاسم للتصفية`,
      `<table class="db-table tr-units"><thead><tr><th>${byDept ? 'القسم' : 'الكلية'}</th><th class="n">الشعب</th><th class="n">المسجلون / السعة</th><th class="f">الامتلاء</th><th class="n">ممتلئة</th><th class="n">${winName}</th><th class="n">المنحنى</th></tr></thead>
      <tbody>${units.map(u => `<tr><td><a href="#" data-unit="${esc(u.k)}">${esc(u.k)}</a></td><td class="n">${fmtN(u.n)}</td><td class="n"><bdi dir="ltr">${fmtN(u.r)} / ${fmtN(u.c)}</bdi></td>
        <td class="f"><span class="db-fill"><i class="${u.f >= 100 ? 'full' : u.f >= 90 ? 'near' : ''}" style="width:${Math.min(100, u.f)}%"></i></span><b>${u.f}%</b></td>
        <td class="n">${fmtN(u.full)}</td><td class="n"><b class="tr-d ${u.d > 0 ? 'up' : u.d < 0 ? 'down' : ''}">${sg(u.d)}</b></td><td class="n">${spark(u.trend, '#4a5bd4')}</td></tr>`).join('')}</tbody></table>`);

    // ---- tab 3: needs action
    const WL = 12;
    const courseRow = (c, right) => `<a href="#" class="tr-row" data-course="${esc(c.k)}"><span class="tr-rn"><b dir="ltr">${esc(c.code)}</b> ${esc(c.name)}
        <small>${esc(c.act)} · ${esc(c.dept)} · ${c.n} شعبة</small></span>${right}</a>`;
    const secRow = (s, right) => `<a href="#" class="tr-row" data-sec="${S.indexOf(s)}"><span class="tr-rn"><b dir="ltr">${esc(s.code)}</b> ${esc(s.name)} <em>ش${esc(s.section)}</em>
        <small>${esc(U.shortName(s.instructor))} · ${esc(s.department)}</small></span>${right}</a>`;
    const more = (n, t) => n > WL ? `<p class="db-more">و${fmtN(n - WL)} ${t} أخرى</p>` : '';
    const ok = t => `<p class="db-empty ok"><i class="bi bi-check-circle-fill"></i> ${t}</p>`;
    const actTab = `<div class="tr-g111">
      ${panel('#e07a1f', 'bi-plus-square-fill', 'مقررات تحتاج شعبة إضافية', `${fmtN(needAll.length)} مقرراً كل شعبها ممتلئة · الأكثر تجاوزاً أولاً`,
        needAll.length ? needAll.slice(0, WL).map(c => courseRow(c, `<bdi dir="ltr" class="tr-rv">${c.reg}/${c.cap}</bdi><span class="db-pill ${c.over ? 'over' : 'near'}">${c.over ? sg(c.over) : 'ممتلئ'}</span>`)).join('') + more(needAll.length, 'مقررات')
          : ok('لا مقرر ممتلئة كل شعبه.'))}
      ${panel('#c0392b', 'bi-exclamation-triangle-fill', 'شعب تجاوزت السعة', `${fmtN(over.length)} شعبة · ${fmtN(near.length)} أخرى قاربت (90% فأكثر)`,
        over.length || near.length ? over.slice().sort((a, b) => (b.registered - b.capacity) - (a.registered - a.capacity)).concat(near.slice().sort((a, b) => b.registered / b.capacity - a.registered / a.capacity))
          .slice(0, WL).map(s => secRow(s, `<bdi dir="ltr" class="tr-rv">${s.registered}/${s.capacity}</bdi><span class="db-pill ${s.registered > s.capacity ? 'over' : 'near'}">${s.registered > s.capacity ? sg(s.registered - s.capacity) : pct(s.registered, s.capacity) + '%'}</span>`)).join('')
          + more(over.length + near.length, 'شعب') : ok(noReg ? 'لم يبدأ التسجيل بعد.' : 'لا شعب تجاوزت سعتها أو قاربتها.'))}
      ${panel('#7b4bb0', 'bi-person-dash-fill', 'شعب قليلة التسجيل', `${fmtN(low.length)} شعبة امتلأ أقل من ربعها (سعة 10 فأكثر) · قد تُدمج أو تُراجع`,
        noReg ? ok('لم يبدأ التسجيل بعد.') : low.length ? low.slice().sort((a, b) => a.registered / a.capacity - b.registered / b.capacity).slice(0, WL)
          .map(s => secRow(s, `<bdi dir="ltr" class="tr-rv">${s.registered}/${s.capacity}</bdi><span class="db-pill low">${pct(s.registered, s.capacity)}%</span>`)).join('') + more(low.length, 'شعب')
          : ok('كل الشعب امتلأ ربعها على الأقل.'))}
    </div>`;

    // ---- tab 4: fastest movers
    const maxUp = Math.max(1, ...up.slice(0, 12).map(c => c.d)), maxDown = Math.max(1, ...down.slice(0, 12).map(c => -c.d));
    const mover = (c, max, cls) => `<a href="#" class="db-hbar click" data-course="${esc(c.k)}" data-tip="${esc(`${c.code} ${c.name}\n${c.reg}/${c.cap} مسجّل/سعة · ${c.left} مقعد متبقٍ`)}">
        <span class="db-hl"><span dir="ltr">${esc(c.code)}</span> ${esc(c.name)}<small>${esc(c.act)} · ${c.left ? c.left + ' مقعد متبقٍ' : 'ممتلئ'}</small></span>
        <span class="db-ht"><i class="${cls}" style="width:${(100 * Math.abs(c.d) / max).toFixed(1)}%"></i></span><b class="db-hv">${sg(c.d)}</b></a>`;
    const fastTab = `<div class="tr-g11">
      ${panel('#0f8b8d', 'bi-lightning-charge-fill', 'الأسرع امتلاءً', `أكثر المقررات زيادة في المسجلين · ${winName}`,
        up.length ? `<div class="db-hbars">${up.slice(0, 12).map(c => mover(c, maxUp, '')).join('')}</div>` : '<p class="db-empty"><i class="bi bi-dash-circle"></i> لم يزد عدد المسجلين في أي مقرر خلال هذه الفترة.</p>')}
      ${panel('#9b1c1c', 'bi-arrow-down-right-circle-fill', 'أكبر انخفاض', `انسحاب أو نقل بين الشعب · ${winName}`,
        down.length ? `<div class="db-hbars">${down.slice(0, 12).map(c => mover(c, maxDown, 'neg')).join('')}</div>` : '<p class="db-empty ok"><i class="bi bi-check-circle-fill"></i> لا انخفاض في أي مقرر خلال هذه الفترة.</p>')}
    </div>`;

    // ---- tabs
    let tab = st.tab;
    if (!tab) { try { tab = localStorage.getItem('tr-tab') || ''; } catch (e) { /* not kept */ } }
    if (!['move', 'units', 'act', 'fast'].includes(tab)) tab = 'move';
    const TABS = [['move', 'bi-graph-up-arrow', 'الحركة عبر الوقت', ''], ['units', 'bi-bank2', byDept ? 'الأقسام' : 'الكليات', fmtN(units.length)],
      ['act', 'bi-exclamation-diamond-fill', 'تحتاج إجراء', needAll.length + over.length ? fmtN(needAll.length) : ''], ['fast', 'bi-lightning-charge-fill', 'الأسرع حركة', up.length ? fmtN(up.length) : '']];
    const pane = (k, html) => `<div class="tr-pane" data-tpane="${k}" ${k === tab ? '' : 'hidden'}>${html}</div>`;

    $('#tr-app').innerHTML = `<div class="db tr">${head}${kpis}
      <div class="db-tabs" role="tablist">${TABS.map(([k, icon, t, n]) => `<button type="button" role="tab" class="db-tab${k === tab ? ' on' : ''}" data-ttab="${k}" aria-selected="${k === tab}" style="--c:${PANEL_C[k]}">
        <i class="bi ${icon}"></i><span>${t}</span>${n ? `<em>${n}</em>` : ''}</button>`).join('')}</div>
      ${pane('move', moveTab)}${pane('units', unitsTab)}${pane('act', actTab)}${pane('fast', fastTab)}
      <p class="db-note"><i class="bi bi-info-circle"></i> تُحفظ لقطة مع كل مراجعة لبوابة الجامعة (عدة مرات يومياً)، ونقطة للشعبة فقط عند تغيّر مسجليها أو سعتها. التغيّر يُحسب للشعب الموجودة في بداية الفترة فقط، فالشعبة الجديدة لا تُعدّ زيادة.</p>
    </div>`;
    bind(C);
  }

  // ------------------------------------------------------------------ interaction
  function tipEl() {
    let tip = $('#db-tip');
    if (!tip) { document.body.insertAdjacentHTML('beforeend', '<div id="db-tip" role="tooltip"></div>'); tip = $('#db-tip'); addEventListener('scroll', () => { tip.style.display = 'none'; }, { passive: true }); }
    return tip;
  }
  function showTip(text, x, y) {
    const tip = tipEl();
    tip.textContent = text; tip.style.display = 'block';
    const w = tip.offsetWidth;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px';
    tip.style.top = (y - tip.offsetHeight - 14) + 'px';
  }
  const hideTip = () => { const t = $('#db-tip'); if (t) t.style.display = 'none'; };
  function bind(C) {
    $('#tr-fac').addEventListener('change', e => { st.fac = e.target.value; st.dept = ''; render(); });
    $('#tr-dept').addEventListener('change', e => { st.dept = e.target.value; render(); });
    document.querySelectorAll('[data-win]').forEach(b => b.addEventListener('click', () => { st.win = b.dataset.win; render(); }));
    document.querySelectorAll('[data-ttab]').forEach(b => b.addEventListener('click', () => {
      st.tab = b.dataset.ttab;
      document.querySelectorAll('[data-ttab]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
      document.querySelectorAll('[data-tpane]').forEach(p => { p.hidden = p.dataset.tpane !== st.tab; });
      try { localStorage.setItem('tr-tab', st.tab); } catch (e) { /* not kept */ }
      writeURL();
    }));
    document.querySelectorAll('[data-unit]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      if (st.fac) st.dept = a.dataset.unit; else { st.fac = a.dataset.unit; st.dept = ''; }
      render();
    }));
    document.querySelectorAll('[data-course]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); courseModal(C[el.dataset.course]); }));
    document.querySelectorAll('[data-sec]').forEach(el => el.addEventListener('click', e => {
      e.preventDefault();
      const s = S[+el.dataset.sec], c = C[[s.code, s.activity, s.degree].join('|')];
      if (c) courseModal(c);
    }));
    document.querySelectorAll('.tr [data-tip]').forEach(el => {
      el.addEventListener('mousemove', e => { if (el.dataset.tip) showTip(el.dataset.tip, e.clientX, e.clientY); });
      el.addEventListener('mouseleave', hideTip);
    });
    // charts: a cross-hair on the nearest snapshot, with its time and value
    document.querySelectorAll('[data-chart]').forEach(box => {
      const ch = CHARTS[box.dataset.chart], svg = box.querySelector('svg'), g = svg.querySelector('.tr-hover');
      const move = e => {
        const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * ch.W / r.width;
        let best = ch.pts[0], bd = Infinity;
        ch.pts.forEach(p => { const d = Math.abs(ch.X(p.t) - x); if (d < bd) { bd = d; best = p; } });
        const px = ch.X(best.t), py = ch.Y(best.v);
        g.setAttribute('visibility', 'visible');
        g.querySelector('line').setAttribute('x1', px); g.querySelector('line').setAttribute('x2', px);
        g.querySelector('circle').setAttribute('cx', px); g.querySelector('circle').setAttribute('cy', py);
        const i = ch.pts.indexOf(best), prev = ch.pts[i - 1];
        showTip(`${dLong(best.t)}\n${ch.fmt(best.v)}${prev ? `  (${signed(Math.round(best.v - prev.v))} عن اللقطة السابقة)` : ''}`, r.left + px * r.width / ch.W, r.top + py * r.height / ch.Hh);
      };
      svg.addEventListener('mousemove', move);
      svg.addEventListener('mouseleave', () => { g.setAttribute('visibility', 'hidden'); hideTip(); });
    });
  }
  function courseModal(c) {
    const rows = c.secs.slice().sort((a, b) => +a.section - +b.section).map(s => {
      const v = (VAL[U.sectionKey(s)] || []).map(x => x && x[0]);
      return `<tr><td class="text-center"><span class="tt-sec">${esc(s.section)}</span></td><td>${esc(U.shortName(s.instructor))}</td>
        <td class="text-center"><bdi dir="ltr">${s.registered}/${s.capacity}</bdi></td><td>${spark(v, '#901d23') || '—'}</td>
        <td><span class="tt-seats ${s.status === 'مغلقة' ? 'full' : 'open'}"><span class="tt-st">${esc(s.status)}</span></span></td></tr>`;
    }).join('');
    U.modal(`<span dir="ltr">${esc(c.code)}</span> ${esc(c.name)} <small class="text-muted">(${esc(c.act)})</small>`,
      `<p class="small text-muted">${esc(c.dept)} · ${c.n} شعبة · ${c.reg}/${c.cap} مسجّل/سعة · ${c.left} مقعد متبقٍ${c.over ? ` · ${c.over} فوق السعة` : ''}</p>
      <table class="table table-sm align-middle tt-table"><thead><tr><th>الشعبة</th><th>المدرس</th><th class="text-center">مسجّل/سعة</th><th>الحركة منذ بدء التتبع</th><th>الحالة</th></tr></thead><tbody>${rows}</tbody></table>
      <a class="btn btn-sm btn-outline-primary" href="timetable.html?q=${encodeURIComponent(c.code)}"><i class="bi bi-table"></i> عرض الشعب في الجدول الدراسي</a>`);
  }

  Promise.all([U.getJSON('data/timetable.json'), U.getJSON('data/seats_history.json')]).then(([tt, h]) => {
    TT = tt; S = tt.sections; H = h;
    U.setDays(tt.days);
    buildValues();
    if (window.UOP_TERM) UOP_TERM.index.then(ix => { IXT = ix; render(); }).catch(() => {});
    fetch(RUNS, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => {
      const r = d && d.workflow_runs && d.workflow_runs[0];
      if (r) { RUN = { status: r.status, ended: r.updated_at }; render(); }
    }).catch(() => {});
    $('#foot-count').textContent = `${U.count(H.times.length, 'لقطة واحدة', 'لقطتان', 'لقطات', 'لقطة')} · ${tt.term}`;
    U.updatedLine(tt.updated, 'لقطة عند كل تغيّر في البوابة');
    render();
    let t;
    $('#pg-q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { st.q = norm(e.target.value.trim()); render(); }, 250); });
  }).catch(e => { $('#tr-app').innerHTML = `<div class="alert alert-danger mt-3">تعذّر التحميل (${esc(e.message)}).</div>`; });
})();
