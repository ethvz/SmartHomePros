#!/usr/bin/env python3
"""Build the "More contacts" vCards from connect/contacts.json.

  python3 tools/vcf.py

Writes
  connect/vcf/<slug>.vcf             one card per department ("Vivint – <Department>", ORG Vivint Smart Home, the house photo)
  connect/vcf/vivint-sales-contacts.vcf   one consolidated card holding every number and email, labelled by department
and refreshes the data block in connect/contacts.js (between the DATA markers) so the sheet works offline and can
fall back to an in-page Blob when the static file can't be opened (claude.ai artifact copy, offline without cache).

contacts.json: "call" = call-only numbers, "text" = text-only numbers, "email" = addresses,
"about" = what to contact them for, "press" = keys after dialing a shared number, "web" = website. Edit that file, then rerun.
"""
import base64, io, json, os, re

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'connect', 'contacts.json')
OUT = os.path.join(ROOT, 'connect', 'vcf')
JS = os.path.join(ROOT, 'connect', 'contacts.js')
ALL = 'vivint-sales-contacts'
ORG = 'Vivint Smart Home'

# Contact photo: the white Vivint house (the mark from the Vivint logo) on black, drawn here so a rebuild always matches.
HOUSE = ['M1343.07 303.45c-21.88 0-39.58 17.52-39.58 39.15 0 21.62 17.69 39.15 39.58 39.15 21.82 0 39.58-17.53 39.58-39.15 0-21.63-17.76-39.15-39.58-39.15z',
         'M1462.07 45l-155.72 141.25v52.92c57.67-20.1 120.93 9.9 141.22 67 4.19 11.7 6.32 24.03 6.32 36.43 0 12.74-2.26 24.93-6.32 36.34h134.03c20.02 0 36.25-16.04 36.25-35.84v-156.85L1462.07 45z']
def poly(d):
    toks = re.findall(r'[MmLlHhVvCcZz]|-?\d*\.?\d+(?:e-?\d+)?', d); i = 0; cmd = None; x = y = 0; pts = []
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        if re.match(r'[A-Za-z]', toks[i]): cmd = toks[i]; i += 1
        if cmd in 'Zz': continue
        if cmd in 'Mm': a, b = num(), num(); x, y = (x + a, y + b) if cmd == 'm' else (a, b); pts.append((x, y)); cmd = 'l' if cmd == 'm' else 'L'
        elif cmd in 'Ll': a, b = num(), num(); x, y = (x + a, y + b) if cmd == 'l' else (a, b); pts.append((x, y))
        elif cmd in 'Hh': a = num(); x = x + a if cmd == 'h' else a; pts.append((x, y))
        elif cmd in 'Vv': a = num(); y = y + a if cmd == 'v' else a; pts.append((x, y))
        elif cmd in 'Cc':
            c = [num() for _ in range(6)]
            if cmd == 'c': c = [c[0] + x, c[1] + y, c[2] + x, c[3] + y, c[4] + x, c[5] + y]
            p0 = (x, y)
            for k in range(1, 25):
                t = k / 24; u = 1 - t
                pts.append((u**3*p0[0] + 3*u*u*t*c[0] + 3*u*t*t*c[2] + t**3*c[4], u**3*p0[1] + 3*u*u*t*c[1] + 3*u*t*t*c[3] + t**3*c[5]))
            x, y = c[4], c[5]
    return pts
def photo(size=300, frac=.46, ss=4):
    S = size * ss; im = Image.new('L', (S, S), 0); dr = ImageDraw.Draw(im)
    vx, vy, vw, vh = 1296, 36, 312, 352; h = S * frac; k = h / vh; w = vw * k; ox, oy = (S - w) / 2 - vx * k, (S - h) / 2 - vy * k
    for d in HOUSE: dr.polygon([(ox + px * k, oy + py * k) for px, py in poly(d)], fill=255)
    im = im.resize((size, size), Image.LANCZOS).convert('RGB'); b = io.BytesIO(); im.save(b, 'JPEG', quality=88); return b.getvalue()


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower().replace('&', 'and')).strip('-')


def digits(p):
    d = re.sub(r'\D', '', p)
    return d[1:] if len(d) == 11 and d[0] == '1' else d


def e164(p):
    return '+1' + digits(p)


def esc(s):  # vCard 3.0 text escaping
    return s.replace('\\', '\\\\').replace(',', '\\,').replace(';', '\\;').replace('\n', '\\n')


def fold(line):  # RFC 6350/2426 folding at 75 octets, never splitting a UTF-8 sequence
    b = line.encode('utf-8')
    if len(b) <= 75:
        return line
    out, cur = [], b''
    for ch in line:
        e = ch.encode('utf-8')
        if len(cur) + len(e) > (75 if not out else 74):
            out.append(cur.decode('utf-8')); cur = b''
        cur += e
    out.append(cur.decode('utf-8'))
    return '\r\n '.join(out)


PHOTO = 'PHOTO;ENCODING=b;TYPE=JPEG:' + base64.b64encode(photo()).decode('ascii')


def card(name, org, entries, note='', url=''):
    """entries: list of (kind, value, label) with kind in tel/email."""
    L = ['BEGIN:VCARD', 'VERSION:3.0', 'PRODID:-//Smart Home Pros//Contacts//EN',
         'N:%s;;;;' % esc(name), 'FN:%s' % esc(name), 'ORG:%s' % esc(org), PHOTO]
    if url:
        L.append('URL:%s' % url)
    if note:
        L.append('NOTE:%s' % esc(note))
    for i, (kind, val, label) in enumerate(entries, 1):
        if kind == 'tel':
            L.append('item%d.TEL;type=%s:%s' % (i, 'CELL' if 'text' in label.lower() else 'VOICE', e164(val)))
        else:
            L.append('item%d.EMAIL;type=INTERNET;type=WORK:%s' % (i, val))
        L.append('item%d.X-ABLabel:%s' % (i, esc(label)))
    L.append('END:VCARD')
    return '\r\n'.join(fold(l) for l in L) + '\r\n'


def main():
    data = json.load(open(SRC, encoding='utf-8'))['contacts']
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith('.vcf'):
            os.remove(os.path.join(OUT, f))
    rows, vcf, every = [], {}, []
    for c in data:
        n, s = c['name'], slug(c['name'])
        call, text, mail = c.get('call', []), c.get('text', []), c.get('email', [])
        press, about, web = c.get('press', ''), c.get('about', ''), c.get('web', '')
        then = ', then ' + press if press else ''
        own = [('tel', p, 'Call' + then) for p in call] + [('tel', p, 'Text only') for p in text] + [('email', m, 'Email') for m in mail]
        vcf[s] = card('Vivint – ' + n, ORG, own, about, web)
        every += [('tel', p, n + then) for p in call] + [('tel', p, n + ' (text only)') for p in text] + [('email', m, n) for m in mail]
        row = {'n': n, 'f': s, 'c': [digits(p) for p in call], 't': [digits(p) for p in text], 'e': mail}
        if about:
            row['d'] = about
        if press:
            row['p'] = press
        if web:
            row['w'] = web
        if c.get('star'):
            row['s'] = 1
        rows.append(row)
    vcf[ALL] = card('Vivint Sales Contacts', ORG, every)
    for s, t in vcf.items():
        with open(os.path.join(OUT, s + '.vcf'), 'w', encoding='utf-8', newline='') as fh:
            fh.write(t)
    block = ('/* DATA:start (generated by tools/vcf.py from connect/contacts.json; do not hand-edit) */\n'
             'var DEPTS = ' + json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + ';\n'
             'var VCF_PHOTO = ' + json.dumps(fold(PHOTO)) + ';\n'   # the photo once; blob() puts it back where '@PHOTO' stands
             'var VCF = ' + json.dumps({k: v.replace(fold(PHOTO), '@PHOTO') for k, v in vcf.items()}, ensure_ascii=False, separators=(',', ':')) + ';\n'
             '/* DATA:end */')
    js = open(JS, encoding='utf-8').read()
    new, k = re.subn(r'/\* DATA:start.*?/\* DATA:end \*/', lambda m: block, js, flags=re.S)
    if k != 1:
        raise SystemExit('DATA markers not found in connect/contacts.js')
    with open(JS, 'w', encoding='utf-8') as fh:
        fh.write(new)
    print('%d department cards + %s.vcf (%d entries) -> connect/vcf/; data refreshed in connect/contacts.js' % (len(data), ALL, len(every)))


if __name__ == '__main__':
    main()
