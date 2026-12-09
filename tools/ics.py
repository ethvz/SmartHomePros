#!/usr/bin/env python3
"""Build connect/shp.ics, the Smart Home Pros calendar feed people subscribe to (Outlook, iPhone, Google).

It reads the same events the SHP page shows (EVENTS and the announcements' cal dates in index.html), so after
editing the calendar run:  python3 tools/ics.py
(it also writes connect/cal-base.json, the built-in dates the live feed reads: Supabase function shp-ics, see supabase/functions/shp-ics)
Titles with a time ("TNT 8pm", "Sales Training 10am") become 1-hour events in Mountain time; the rest are all-day.
Subscribed calendars refresh on their own (Outlook and Apple every few hours), so changes reach everyone."""
import hashlib, os, re, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'index.html'), os.path.join(ROOT, 'connect', 'shp.ics')
KIND = {'post': 'Posts', 'due': 'Deadlines', 'race': 'Incentives & competitions', 'blitz': 'Blitz', 'tnt': 'Training', 'train': 'Training', 'event': 'Events', 'pay': 'Pay & key dates', 'hol': 'Holidays'}

html = open(SRC, encoding='utf-8').read()
ev_re = re.compile(r"\{\s*(?:d:\s*'(?P<d>[\d-]+)'|s:\s*'(?P<s>[\d-]+)',\s*e:\s*'(?P<e>[\d-]+)')\s*,\s*t:\s*'(?P<t>[^']*)'\s*,\s*k:\s*'(?P<k>\w+)'\s*\}")
start = html.index('var EVENTS = [')
block = html[start:html.index('];', start)]
posts = html[html.index('var POSTS'):start] if 'var POSTS' in html[:start] else ''
events, seen, base = [], set(), []
ids = [(m.start(), m.group(1)) for m in re.finditer(r"\{ id: '([^']+)'", posts)]
for src in (block, posts):
    for m in ev_re.finditer(src):
        a = m.group('d') or m.group('s'); b = m.group('d') or m.group('e'); key = (a, b, m.group('t'))
        if key in seen: continue
        seen.add(key); events.append((a, b, m.group('t'), m.group('k')))
        pid = [i for at, i in ids if at < m.start()][-1:] if src is posts else []
        base.append({'s': a, 'e': b, 't': m.group('t'), 'k': m.group('k'), **({'a': pid[0]} if pid else {})})
# Constructors races: cal: race(n, [[start, end], ...]) -> 'Race n · Qj' weeks (as race() in index.html)
for m in re.finditer(r"cal: race\((\d+), \[(.*?)\]\) \}", posts):
    pid = [i for at, i in ids if at < m.start()][-1:]
    for j, w in enumerate(re.findall(r"\['([\d-]+)', '([\d-]+)'\]", m.group(2))):
        t = 'Race %s \u00b7 Q%d' % (m.group(1), j + 1); key = (w[0], w[1], t)
        if key in seen: continue
        seen.add(key); events.append((w[0], w[1], t, 'race'))
        base.append({'s': w[0], 'e': w[1], 't': t, 'k': 'race', **({'a': pid[0]} if pid else {})})
# the live feed (Supabase function shp-ics) reads these built-in dates and adds what admins add or remove in the app
import json
json.dump(base, open(os.path.join(ROOT, 'connect', 'cal-base.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))

def esc(s): return s.replace('\\', '\\\\').replace(';', '\\;').replace(',', '\\,').replace('\n', '\\n')
def fold(line):
    out, b = [], line.encode('utf-8')
    while len(b) > 74:
        cut = 74
        while (b[cut] & 0xC0) == 0x80: cut -= 1
        out.append(b[:cut].decode('utf-8')); b = b' ' + b[cut:]
    out.append(b.decode('utf-8')); return '\r\n'.join(out)
def day(s): return datetime.date.fromisoformat(s)

stamp = '20260101T000000Z'   # fixed, so the file only changes when the events do
L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Smart Home Pros//SHP Calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
     'X-WR-CALNAME:Smart Home Pros', 'X-WR-CALDESC:Season dates\\, trainings\\, blitzes and pay dates', 'X-WR-TIMEZONE:America/Denver',
     'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H',
     'BEGIN:VTIMEZONE', 'TZID:America/Denver',
     'BEGIN:DAYLIGHT', 'TZOFFSETFROM:-0700', 'TZOFFSETTO:-0600', 'TZNAME:MDT', 'DTSTART:19700308T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU', 'END:DAYLIGHT',
     'BEGIN:STANDARD', 'TZOFFSETFROM:-0600', 'TZOFFSETTO:-0700', 'TZNAME:MST', 'DTSTART:19701101T020000', 'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU', 'END:STANDARD',
     'END:VTIMEZONE']
tm = re.compile(r'\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b', re.I)
for a, b, t, k in sorted(events):
    uid = hashlib.sha1(f'{a}|{b}|{t}'.encode()).hexdigest()[:20] + '@smarthomepros'
    L += ['BEGIN:VEVENT', f'UID:{uid}', f'DTSTAMP:{stamp}', 'SUMMARY:' + esc(t), 'CATEGORIES:' + esc(KIND.get(k, 'Events')), 'TRANSP:TRANSPARENT']
    m = tm.search(t)
    if m and a == b:
        h = int(m.group(1)) % 12 + (12 if m.group(3).lower() == 'pm' else 0); mi = int(m.group(2) or 0)
        st = datetime.datetime.combine(day(a), datetime.time(h, mi)); en = st + datetime.timedelta(hours=1)
        L += [f'DTSTART;TZID=America/Denver:{st:%Y%m%dT%H%M%S}', f'DTEND;TZID=America/Denver:{en:%Y%m%dT%H%M%S}']
    else:
        L += [f'DTSTART;VALUE=DATE:{day(a):%Y%m%d}', f'DTEND;VALUE=DATE:{day(b) + datetime.timedelta(days=1):%Y%m%d}']
    L.append('END:VEVENT')
L.append('END:VCALENDAR')
open(OUT, 'w', encoding='utf-8', newline='').write('\r\n'.join(fold(x) for x in L) + '\r\n')
print(f'{OUT}: {len(events)} events')
