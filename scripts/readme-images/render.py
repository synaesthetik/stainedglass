import json, re, sys, html
snap, start_re, end_re, c0, c1, out = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
NAMED = {'default': '#c8ccd4', 'white': '#c8ccd4', 'brightwhite': '#ffffff', 'green': '#46a758', 'brightgreen': '#5bd46e', 'brown': '#f5d90a', 'brightbrown': '#f5d90a',
         'red': '#e5484d', 'brightred': '#ff6369', 'cyan': '#05a2c2', 'brightcyan': '#3ec2e0', 'blue': '#3e63dd', 'brightblue': '#5b8def', 'magenta': '#d6409f',
         'brightmagenta': '#e93d82', 'black': '#1e2127', 'brightblack': '#2c313a'}
BG = '#1e2127'
col = lambda c, d: NAMED.get(c, d if c == 'default' else ('#' + c if re.fullmatch(r'[0-9a-fA-F]{6}', c) else d))
rows = json.load(open(snap))
text = [''.join(ch for ch, *_ in r) for r in rows]
start = next(i for i, t in enumerate(text) if re.search(start_re, t[c0:c1]))
end = next(i for i, t in enumerate(text) if i >= start and re.search(end_re, t[c0:c1])) + (int(sys.argv[7]) if len(sys.argv) > 7 else 0)
CW, LH, X0, Y0 = 8.4, 18, 18, 53
sel = [r[c0:c1] for r in rows[start:end + 1]]
used = max((max((i for i, cell in enumerate(r) if cell[0].strip() or cell[2] not in ('default',)), default=0) for r in sel), default=0) + 1
W = int(X0 * 2 + used * CW)
H = int(Y0 + len(sel) * LH)
out_lines = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
             f'<rect width="100%" height="100%" rx="10" fill="{BG}"/>',
             '<circle cx="20" cy="18" r="6" fill="#ff5f57"/>', '<circle cx="38" cy="18" r="6" fill="#febc2e"/>', '<circle cx="56" cy="18" r="6" fill="#28c840"/>',
             '<g font-family="SF Mono, Menlo, Monaco, Consolas, monospace" font-size="14" xml:space="preserve">']
for y, r in enumerate(sel):
    ty = Y0 + y * LH
    x = 0
    while x < used:
        bg = r[x][2] if x < len(r) else 'default'
        if bg != 'default':
            x2 = x
            while x2 < used and r[x2][2] == bg: x2 += 1
            out_lines.append(f'<rect x="{X0 + x * CW:.1f}" y="{ty - 13}" width="{(x2 - x) * CW:.1f}" height="{LH}" fill="{col(bg, BG)}"/>')
            x = x2
        else:
            x += 1
    x = 0
    while x < len(r):
        ch, fg, bg, bold, rev = r[x]
        if not ch.strip():
            x += 1; continue
        x2 = x
        while x2 < len(r) and r[x2][0].strip() and r[x2][1] == fg and r[x2][3] == bold: x2 += 1
        run = ''.join(c[0] for c in r[x:x2])
        weight = ' font-weight="bold"' if bold else ''
        out_lines.append(f'<text x="{X0 + x * CW:.1f}" y="{ty}" fill="{col(fg, "#c8ccd4")}"{weight} textLength="{(x2 - x) * CW:.1f}" lengthAdjust="spacingAndGlyphs">{html.escape(run)}</text>')
        x = x2
out_lines += ['</g>', '</svg>']
open(out, 'w').write('\n'.join(out_lines))
print(out, W, H, len(sel), 'rows')
