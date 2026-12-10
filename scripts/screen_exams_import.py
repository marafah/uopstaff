"""An exam timetable for the screens' «جدول امتحانات» post: the committee's Excel file (day header rows,
then: day, date, time «8:30 AM–9:30 AM», course no., section, course name, exam, room «9001 · 9002», students)
-> data/screens/exams/<post id>.json (read by assets/screen-posts.js).

    python scripts/screen_exams_import.py Petra-Mid.xlsx data/screens/exams/<post id>.json
"""
import json, re, sys, openpyxl, collections
src, out = sys.argv[1], sys.argv[2]
ws = openpyxl.load_workbook(src, data_only=True).active
def t24(s):
    m = re.match(r'\s*(\d{1,2}):(\d{2})\s*([AP]M)', s); h, mi, ap = int(m[1]), int(m[2]), m[3]
    if ap == 'PM' and h != 12: h += 12
    if ap == 'AM' and h == 12: h = 0
    return f'{h:02d}:{mi:02d}'
day = None; G = collections.OrderedDict(); bad = []
for i, r in enumerate(ws.iter_rows(min_row=2, values_only=True), 2):
    if r[0] and r[1] is None and r[2] is None and r[3] is None: continue
    if r[1]: day = r[1].date().isoformat()
    if not r[3]: continue
    a, b = re.split(r"[–-]", str(r[2]).replace("—", "–"), maxsplit=1)
    f, t = t24(a), t24(b)
    code = str(r[3]).strip(); name = re.sub(r'\s+', ' ', str(r[5] or '')).strip()
    k = (day, f, t, code, name)
    g = G.setdefault(k, {'d': day, 'f': f, 't': t, 'c': code, 'n': name, 'r': [], 's': [], 'k': 0})
    for rm in re.split(r'\s*[·,،]\s*', str(r[7] or '')):
        rm = rm.strip()
        if rm and rm not in g['r']: g['r'].append(rm)
    sec = str(r[4] or '').strip()
    if sec and sec not in g['s']: g['s'].append(sec)
    g['k'] += int(r[8] or 0)
    if not r[7]: bad.append(i)
E = sorted(G.values(), key=lambda e: (e['d'], e['f'], e['c']))
days = sorted({e['d'] for e in E})
doc = {'v': 1, 'title': 'امتحانات منتصف الفصل', 'term': 'الفصل الأول 2026/2027', 'from': days[0], 'to': days[-1], 'days': days,
       'source': 'Petra-Mid-2026-12-07-filtered.xlsx', 'exams': E}
json.dump(doc, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(E), 'exams;', len(days), 'days', days[0], days[-1], 'no-room rows', bad)
print(collections.Counter(e['d'] for e in E))
print(E[0], E[-1], sep='\n')
