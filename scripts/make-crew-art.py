import random
random.seed(7)

W, H = 1600, 900
INK = "#141010"


def head(cx, cy, s, paint, hat, tone, tilt=0, wide=1.0, prop="", jaw=1.0):
    """One bust: shoulders, neck, head, paint, hat, optional prop."""
    out = [f'<g transform="rotate({tilt} {cx} {cy + 60})">']
    hw = 72 * s * wide
    # shoulders / torso wedge, cropped by the frame bottom
    out.append(
        f'<path d="M{cx - 205 * s * wide} {H} L{cx - 158 * s} {cy + 150 * s} '
        f'Q{cx} {cy + 96 * s} {cx + 158 * s} {cy + 150 * s} L{cx + 205 * s * wide} {H} Z" '
        f'fill="{tone[0]}" stroke="{INK}" stroke-width="{7 * s}"/>'
    )
    # rim light along the shoulder line
    out.append(f'<path d="M{cx - 158 * s} {cy + 150 * s} Q{cx} {cy + 96 * s} {cx + 158 * s} {cy + 150 * s}" fill="none" stroke="#ffd9a0" stroke-width="{4 * s}" opacity=".55"/>')
    # neck
    out.append(f'<rect x="{cx - 34 * s}" y="{cy + 60 * s}" width="{68 * s}" height="{70 * s}" fill="{tone[1]}" stroke="{INK}" stroke-width="{5 * s}"/>')
    # head block
    out.append(f'<rect x="{cx - hw}" y="{cy - 80 * s}" width="{hw * 2}" height="{160 * s * jaw}" rx="{14 * s}" fill="{tone[1]}" stroke="{INK}" stroke-width="{6 * s}"/>')
    out.append(f'<path d="M{cx - hw + 6 * s} {cy - 74 * s} h{14 * s} v{150 * s * jaw} q-{10 * s} 0 -{14 * s} -{10 * s} Z" fill="{INK}" opacity=".18"/>')
    # paint mask — white field with black geometry
    out.append(f'<path d="M{cx - 70 * s} {cy - 74 * s} h{140 * s} v{92 * s} q0 {40 * s} -{70 * s} {40 * s} q-{70 * s} 0 -{70 * s} -{40 * s} Z" fill="#f7f1e4" stroke="{INK}" stroke-width="{4 * s}"/>')
    if paint == "mask":
        out.append(f'<path d="M{cx - 52 * s} {cy - 40 * s} l{22 * s} {10 * s} l-{22 * s} {12 * s} Z" fill="{INK}"/>')
        out.append(f'<path d="M{cx + 52 * s} {cy - 40 * s} l-{22 * s} {10 * s} l{22 * s} {12 * s} Z" fill="{INK}"/>')
        out.append(f'<rect x="{cx - 50 * s}" y="{cy + 4 * s}" width="{100 * s}" height="{6 * s}" fill="{INK}"/>')
    elif paint == "cross":
        out.append(f'<rect x="{cx - 9 * s}" y="{cy - 72 * s}" width="{18 * s}" height="{104 * s}" fill="{INK}"/>')
        out.append(f'<rect x="{cx - 60 * s}" y="{cy - 30 * s}" width="{120 * s}" height="{14 * s}" fill="{INK}"/>')
    elif paint == "teeth":
        out.append(f'<rect x="{cx - 56 * s}" y="{cy + 18 * s}" width="{112 * s}" height="{34 * s}" fill="{INK}"/>')
        for i in range(6):
            out.append(f'<rect x="{cx - 50 * s + i * 18 * s}" y="{cy + 18 * s}" width="{6 * s}" height="{34 * s}" fill="#f7f1e4"/>')
    else:  # blaze
        out.append(f'<path d="M{cx - 62 * s} {cy + 56 * s} L{cx - 30 * s} {cy - 40 * s} L{cx} {cy + 6 * s} L{cx + 30 * s} {cy - 40 * s} L{cx + 62 * s} {cy + 56 * s} Z" fill="{INK}"/>')
    # eyes on the paint
    out.append(f'<circle cx="{cx - 26 * s}" cy="{cy - 18 * s}" r="{7 * s}" fill="{INK}"/>')
    out.append(f'<circle cx="{cx + 26 * s}" cy="{cy - 18 * s}" r="{7 * s}" fill="{INK}"/>')
    # red lips
    out.append(f'<ellipse cx="{cx}" cy="{cy + 40 * s}" rx="{30 * s}" ry="{9 * s}" fill="#c42a2c" stroke="{INK}" stroke-width="{3 * s}"/>')
    # hat
    if hat == "bandana":
        out.append(f'<path d="M{cx - 74 * s} {cy - 74 * s} h{148 * s} v{26 * s} h-{148 * s} Z" fill="#c42a2c" stroke="{INK}" stroke-width="{5 * s}"/>')
        out.append(f'<path d="M{cx + 70 * s} {cy - 66 * s} l{40 * s} {18 * s} l-{44 * s} {10 * s} Z" fill="#c42a2c" stroke="{INK}" stroke-width="{4 * s}"/>')
    elif hat == "dcap":
        out.append(f'<path d="M{cx - 74 * s} {cy - 80 * s} h{148 * s} v{32 * s} h-{148 * s} Z" fill="{INK}"/>')
        out.append(f'<path d="M{cx - 74 * s} {cy - 48 * s} h{190 * s} v{12 * s} h-{190 * s} Z" fill="#1c1714" stroke="{INK}" stroke-width="{4 * s}"/>')
        out.append(f'<text x="{cx}" y="{cy - 56 * s}" font-family="Georgia,serif" font-size="{30 * s}" fill="#e8b53c" text-anchor="middle">D</text>')
    elif hat == "beanie":
        out.append(f'<path d="M{cx - 72 * s} {cy - 76 * s} q{72 * s} -{44 * s} {144 * s} 0 v{20 * s} h-{144 * s} Z" fill="#3f8a45" stroke="{INK}" stroke-width="{5 * s}"/>')
    elif hat == "hair":
        out.append(f'<path d="M{cx - 76 * s} {cy - 70 * s} q{18 * s} -{40 * s} {60 * s} -{38 * s} q{44 * s} -2 {60 * s} {38 * s} q-{30 * s} -{14 * s} -{60 * s} -8 q-{30 * s} -6 -{60 * s} 8 Z" fill="#2a1f18" stroke="{INK}" stroke-width="{5 * s}"/>')
    propout = []
    if prop == "point":
        propout.append(f'<g transform="rotate(-20 {cx + 120 * s} {cy + 210 * s})"><rect x="{cx + 60 * s}" y="{cy + 150 * s}" width="{150 * s}" height="{48 * s}" rx="{22 * s}" fill="{tone[0]}" stroke="{INK}" stroke-width="{6 * s}"/><circle cx="{cx + 208 * s}" cy="{cy + 174 * s}" r="{34 * s}" fill="{tone[1]}" stroke="{INK}" stroke-width="{5 * s}"/></g>')
    elif prop == "cup":
        propout.append(f'<g transform="rotate(12 {cx + 110 * s} {cy + 190 * s})"><rect x="{cx + 66 * s}" y="{cy + 120 * s}" width="{44 * s}" height="{86 * s}" rx="{8 * s}" fill="#c42a2c" stroke="{INK}" stroke-width="{5 * s}"/><ellipse cx="{cx + 88 * s}" cy="{cy + 122 * s}" rx="{22 * s}" ry="{7 * s}" fill="#e2453a" stroke="{INK}" stroke-width="{4 * s}"/><rect x="{cx + 70 * s}" y="{cy + 116 * s}" width="{36 * s}" height="{12 * s}" rx="{6 * s}" fill="{tone[1]}" stroke="{INK}" stroke-width="{4 * s}"/></g>')
    elif prop == "chain":
        for i in range(5):
            propout.append(f'<circle cx="{cx - 40 * s + i * 20 * s}" cy="{cy + 150 * s + (i % 2) * 10 * s}" r="{9 * s}" fill="none" stroke="#e8b53c" stroke-width="{4 * s}"/>')
        propout.append(f'<circle cx="{cx}" cy="{cy + 186 * s}" r="{14 * s}" fill="#e8b53c" stroke="{INK}" stroke-width="{4 * s}"/>')
    elif prop == "faygo":
        propout.append(f'<g transform="rotate(-8 {cx - 120 * s} {cy + 180 * s})"><rect x="{cx - 150 * s}" y="{cy + 110 * s}" width="{46 * s}" height="{110 * s}" rx="{10 * s}" fill="#7fd7ff" stroke="{INK}" stroke-width="{5 * s}"/><rect x="{cx - 150 * s}" y="{cy + 150 * s}" width="{46 * s}" height="{26 * s}" fill="#c42a2c"/><rect x="{cx - 138 * s}" y="{cy + 88 * s}" width="{22 * s}" height="{26 * s}" fill="#e8e2cf" stroke="{INK}" stroke-width="{4 * s}"/><rect x="{cx - 142 * s}" y="{cy + 80 * s}" width="{30 * s}" height="{12 * s}" rx="{4 * s}" fill="#c42a2c" stroke="{INK}" stroke-width="{4 * s}"/></g>')
    elif prop == "arm":
        propout.append(f'<rect x="{cx - 190 * s}" y="{cy + 150 * s}" width="{140 * s}" height="{46 * s}" rx="{22 * s}" fill="{tone[0]}" stroke="{INK}" stroke-width="{6 * s}"/>')
    out.append('</g>')
    return "".join(out), "".join(propout)


parts = []
parts.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">')
parts.append('''<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#f5b04a"/><stop offset=".35" stop-color="#ee9430"/>
  <stop offset=".68" stop-color="#e07a22"/><stop offset="1" stop-color="#c85e18"/>
</linearGradient>
<linearGradient id="car" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#7d4dbb"/><stop offset="1" stop-color="#4a2a6b"/>
</linearGradient>
</defs>''')
parts.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
# cloud bands
for y, w in ((120, 900), (200, 1200), (300, 700)):
    parts.append(f'<path d="M0 {y} q{w * .25} -34 {w * .5} 0 q{w * .25} 34 {w * .5} 0" fill="none" stroke="#f7c878" stroke-width="26" opacity=".35"/>')
# sun
parts.append('<circle cx="1240" cy="250" r="130" fill="#ffd27a" opacity=".55"/>')
# skyline
for i, (x, h) in enumerate(((1180, 210), (1225, 320), (1272, 260), (1318, 380), (1370, 240), (1420, 300), (1470, 190))):
    parts.append(f'<rect x="{x}" y="{520 - h}" width="40" height="{h}" fill="#8a4a1c" opacity=".85"/>')
# overpass
parts.append('<path d="M1380 520 L1600 430 L1600 490 L1400 560 Z" fill="#7d4420" stroke="#5c3116" stroke-width="6"/>')
for x in (1420, 1470, 1520, 1570):
    parts.append(f'<rect x="{x}" y="{520 - (x - 1380) * 0.36}" width="14" height="90" fill="#5c3116"/>')
# palms
def palm(x, base, s):
    return (f'<path d="M{x} {base} q{8 * s} -{90 * s} {-6 * s} -{170 * s}" fill="none" stroke="#6b3a17" stroke-width="{10 * s}"/>'
            + "".join(f'<path d="M{x - 6 * s} {base - 170 * s} q{dx * s} {dy * s} {(dx + 46) * s} {(dy + 10) * s}" fill="none" stroke="#4e7a3a" stroke-width="{9 * s}" stroke-linecap="round"/>'
                      for dx, dy in ((-60, -34), (-46, 10), (-16, -44), (10, -38), (34, 4))))
parts.append(palm(300, 560, 1.15))
parts.append(palm(760, 520, 1.0))
parts.append(palm(1040, 540, 0.9))
parts.append(palm(1520, 600, 0.8))
# helicopter
parts.append('<g transform="translate(1330 120)"><rect x="0" y="0" width="96" height="34" rx="16" fill="#241a17" stroke="#141010" stroke-width="4"/><rect x="70" y="8" width="70" height="9" fill="#241a17"/><rect x="30" y="-14" width="8" height="18" fill="#241a17"/><rect x="-30" y="-16" width="86" height="6" fill="#1c1411"/><circle cx="96" cy="20" r="7" fill="#c42a2c"/><text x="88" y="26" font-family="Arial" font-size="11" font-weight="700" fill="#f7f1e4">LSPD</text></g>')
# billboard (smaller, clear of heads)
parts.append('<g transform="translate(52 44) scale(.82)"><rect x="0" y="0" width="330" height="150" fill="#f6efe2" stroke="#141010" stroke-width="7"/>'
             '<text x="22" y="54" font-family="Georgia,serif" font-style="italic" font-size="28" fill="#141010">Welcome to</text>'
             '<text x="18" y="112" font-family="Impact,Haettenschweiler,sans-serif" font-size="54" letter-spacing="1" fill="#141010">THE UNDERGROUND</text>'
             '<rect x="18" y="122" width="286" height="3" fill="#141010"/>'
             '<text x="18" y="142" font-family="Arial" font-size="14" letter-spacing="5" fill="#8a5533">SMOKERZ SEKTION</text>'
             '<rect x="240" y="150" width="14" height="130" fill="#4a3b34" stroke="#141010" stroke-width="5"/></g>')
# graffiti wall
parts.append('<path d="M0 420 L150 400 L150 620 L0 640 Z" fill="#c9b7a4" stroke="#141010" stroke-width="6"/>')
for i, (x, y, r) in enumerate(((36, 470, 16), (78, 500, 22), (46, 540, 12), (104, 556, 18))):
    parts.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="#c42a2c" stroke-width="6"/>')
FIG = []
TONES = [("#1c1714", "#b87a4e"), ("#2a1f2a", "#8a5533"), ("#c42a2c", "#b87a4e"),
         ("#4a2a6b", "#8a5533"), ("#f0c33c", "#d9a06b"), ("#1c1714", "#c98d63"),
         ("#2f3b46", "#b87a4e"), ("#3f8a45", "#8a5533"), ("#1c1714", "#b87a4e")]

# back tier
FIG.append(head(430, 262, 0.66, "cross", "hair", TONES[0], tilt=-5, wide=1.03, prop="arm"))
FIG.append(head(760, 250, 0.64, "teeth", "hair", TONES[1], tilt=4, jaw=.97, prop="faygo"))
# mid tier
FIG.append(head(236, 372, 0.84, "mask", "beanie", TONES[2], tilt=-4, wide=1.05, prop="cup"))
FIG.append(head(452, 358, 0.86, "blaze", "dcap", TONES[3], tilt=3, jaw=1.07, prop="point"))
FIG.append(head(648, 386, 0.84, "mask", "bandana", TONES[4], tilt=-3, wide=1.03, prop="chain"))
FIG.append(head(842, 366, 0.86, "cross", "hair", TONES[5], tilt=5, jaw=0.94, prop="cup"))
FIG.append(head(1036, 392, 0.84, "teeth", "dcap", TONES[6], tilt=-4, wide=1.06, prop="point"))
# front tier (bigger, thrust hands)
FIG.append(head(470, 610, 1.16, "mask", "bandana", TONES[7], tilt=-2, wide=1.06, prop="point"))
FIG.append(head(786, 620, 1.14, "blaze", "beanie", TONES[8], tilt=3, jaw=1.05, prop="faygo"))
FIG.append(head(1120, 606, 1.1, "mask", "dcap", TONES[0], tilt=-4, wide=1.08, prop="arm"))

# lowrider
parts.append('<g transform="translate(1010 560) scale(1.25)"><path d="M0 120 L0 70 q10 -40 70 -46 l90 -10 q46 -22 96 0 l40 46 q20 6 20 40 l0 20 Z" fill="url(#car)" stroke="#141010" stroke-width="7"/>'
             '<path d="M60 70 q40 -22 90 -8 l30 30 h-140 Z" fill="#8fdcff" opacity=".7" stroke="#141010" stroke-width="5"/>'
             '<circle cx="70" cy="140" r="30" fill="#221a1a" stroke="#141010" stroke-width="6"/><circle cx="70" cy="140" r="13" fill="#d9d2c4"/>'
             '<circle cx="240" cy="140" r="30" fill="#221a1a" stroke="#141010" stroke-width="6"/><circle cx="240" cy="140" r="13" fill="#d9d2c4"/>'
             '<circle cx="330" cy="96" r="14" fill="#ffe9a8" stroke="#141010" stroke-width="5"/></g>')


parts.extend(b for b, _ in FIG)

parts.extend(pp for _, pp in FIG)

# crew emblem (hatchetman-ish)
parts.append('<g transform="translate(1400 640) scale(.95)" opacity=".95">'
             '<circle cx="0" cy="0" r="86" fill="none" stroke="#141010" stroke-width="7"/>'
             '<path d="M0 -58 l16 34 l38 6 l-28 26 l7 38 l-33 -18 l-33 18 l7 -38 l-28 -26 l38 -6 Z" fill="#141010"/>'
             '<text x="0" y="8" font-family="Impact,sans-serif" font-size="26" fill="#f0c33c" text-anchor="middle">SZ</text></g>')
# title lockup
parts.append('<g transform="translate(44 690)"><rect x="-30" y="-86" width="560" height="150" fill="#1c1714" opacity=".88" rx="12" stroke="#141010" stroke-width="5"/>'
             '<text x="0" y="0" font-family="Impact,Haettenschweiler,sans-serif" font-size="86" fill="#141010" letter-spacing="1">SMOKERZ</text>'
             '<text x="0" y="0" font-family="Impact,Haettenschweiler,sans-serif" font-size="86" fill="#f0c33c" letter-spacing="1" transform="translate(-3 -3)">SMOKERZ</text>'
             '<text x="4" y="42" font-family="Arial" font-size="20" letter-spacing="13" fill="#f7f1e4">S E K T I O N</text>'
             '<text x="4" y="70" font-family="Arial" font-size="13" letter-spacing="7" fill="#141010" opacity=".8">THE UNDERGROUND · CREW SINCE DAY ONE</text></g>')
# vignette
parts.append('<rect width="1600" height="900" fill="none" stroke="#3a1c07" stroke-width="120" opacity=".35"/>')
parts.append('<rect width="1600" height="900" fill="url(#sky)" opacity=".16"/>')
parts.append('</svg>')

open("/home/hermes/underground/assets/hero-crew.svg", "w").write("".join(parts))
print("written")
