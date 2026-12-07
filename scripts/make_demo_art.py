#!/usr/bin/env python3
"""Generate the demo travel-poster artwork used by the journal.

The illustrations are intentionally abstract so the template ships without
third-party photography. Re-run this script after changing palettes or shapes:

    python scripts/make_demo_art.py
"""

from __future__ import annotations

import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "assets" / "images"
OUT.mkdir(parents=True, exist_ok=True)

PAPER = "#fffaf0"


def lg(gid: str, stops: list[tuple[float, str, float]], x1=0, y1=0, x2=0, y2=1) -> str:
    body = "".join(
        f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops
    )
    return (
        f'<linearGradient id="{gid}" x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}">'
        f"{body}</linearGradient>"
    )


def rg(gid: str, stops: list[tuple[float, str, float]], cx="50%", cy="50%", r="75%") -> str:
    body = "".join(
        f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops
    )
    return f'<radialGradient id="{gid}" cx="{cx}" cy="{cy}" r="{r}">{body}</radialGradient>'


def wrap(body: str, defs: str, w: int = 1200, h: int = 900) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}">
<defs>
  {defs}
  <filter id="grain" x="-20%" y="-20%" width="140%" height="140%">
    <feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="3" seed="9" stitchTiles="stitch"/>
    <feColorMatrix type="saturate" values="0"/>
    <feComponentTransfer><feFuncA type="linear" slope=".55"/></feComponentTransfer>
  </filter>
  <filter id="soft" x="-20%" y="-20%" width="140%" height="140%">
    <feGaussianBlur stdDeviation="2.2"/>
  </filter>
  <filter id="soft-lg" x="-30%" y="-30%" width="160%" height="160%">
    <feGaussianBlur stdDeviation="9"/>
  </filter>
  <radialGradient id="vignette" cx="50%" cy="44%" r="76%">
    <stop offset=".52" stop-color="#000" stop-opacity="0"/>
    <stop offset="1" stop-color="#19110c" stop-opacity=".26"/>
  </radialGradient>
</defs>
{body}
<rect width="{w}" height="{h}" fill="url(#vignette)"/>
<rect width="{w}" height="{h}" filter="url(#grain)" opacity=".17" style="mix-blend-mode:multiply"/>
<rect x="17" y="17" width="{w-34}" height="{h-34}" fill="none" stroke="{PAPER}" stroke-opacity=".16"/>
</svg>'''


def leaf(x: float, y: float, s: float, color: str, rot: float = 0, op: float = 1) -> str:
    # A stylised five-point maple leaf centred on (0, 0).
    d = (
        "M0 -38 L7 -14 L26 -23 L17 -3 L39 3 L17 10 L26 31 L7 21 L0 42 "
        "L-7 21 L-26 31 L-17 10 L-39 3 L-17 -3 L-26 -23 L-7 -14 Z"
    )
    return (
        f'<g transform="translate({x} {y}) rotate({rot}) scale({s})" opacity="{op}">'
        f'<path d="{d}" fill="{color}"/>'
        f'<path d="M0 38 L0 -30" stroke="#5d2118" stroke-opacity=".28" stroke-width="1.3"/>'
        f"</g>"
    )


def torii(x: float, y: float, s: float, body="#a33829", light="#c0543e", dark="#78251d", op="1") -> str:
    return f'''<g transform="translate({x} {y}) scale({s})" opacity="{op}">
  <path d="M-8 10 L6 10 L18 150 L3 150 Z" fill="{body}"/>
  <path d="M126 10 L140 10 L134 150 L119 150 Z" fill="{body}"/>
  <path d="M-8 10 L-1 10 L11 150 L3 150 Z" fill="{light}" opacity=".55"/>
  <path d="M132 10 L140 10 L134 150 L127 150 Z" fill="{dark}" opacity=".55"/>
  <path d="M-32 0 Q66 -13 164 0 L160 14 Q66 3 -28 14 Z" fill="{body}"/>
  <path d="M-32 0 Q66 -13 164 0 L163 4 Q66 -8 -31 4 Z" fill="{light}" opacity=".4"/>
  <path d="M-18 29 L148 29 L145 39 L-15 39 Z" fill="{body}"/>
  <rect x="-5" y="65" width="140" height="8" fill="{dark}" opacity=".35"/>
</g>'''


def birds(points: list[tuple[float, float, float]], color="#3c3c34", op=.45) -> str:
    out = []
    for x, y, s in points:
        out.append(
            f'<path d="M{x} {y} q {7*s} {-6*s} {14*s} 0 q {7*s} {-6*s} {14*s} 0" '
            f'fill="none" stroke="{color}" stroke-width="{1.8*s}" stroke-linecap="round" opacity="{op}"/>'
        )
    return "".join(out)


# --------------------------------------------------------------------------
# Kyoto
# --------------------------------------------------------------------------
def kyoto_hero() -> str:
    rnd = random.Random(11)
    defs = (
        lg("sky", [(0, "#f2d4bf", 1), (.55, "#e8b294", 1), (1, "#cf8468", 1)])
        + lg("path", [(0, "#7c5749", 1), (1, "#4b3732", 1)])
        + lg("ground", [(0, "#5c4138", 1), (1, "#2d211e", 1)])
        + rg("sun", [(0, "#fff0ce", .95), (.55, "#f7d9a7", .5), (1, "#f7d9a7", 0)])
    )
    b = [f'<rect width="1200" height="900" fill="url(#sky)"/>']
    b.append('<circle cx="900" cy="218" r="190" fill="url(#sun)"/>')
    b.append('<circle cx="900" cy="218" r="74" fill="#fae7c1" opacity=".92"/>')
    # soft clouds
    b.append('<g fill="#f8e4d1" opacity=".34" filter="url(#soft)">'
             '<ellipse cx="230" cy="160" rx="190" ry="23"/><ellipse cx="360" cy="190" rx="130" ry="16"/>'
             '<ellipse cx="1030" cy="120" rx="150" ry="15"/></g>')
    # far mountains
    b.append('<path d="M0 430 L90 380 L180 425 L300 338 L405 425 L520 372 L650 438 L780 390 L900 438 L1050 386 L1200 430 L1200 520 L0 520 Z" fill="#9b665a" opacity=".55" filter="url(#soft)"/>')
    b.append('<path d="M0 478 L150 438 L300 480 L470 442 L640 492 L810 452 L980 495 L1140 458 L1200 472 L1200 580 L0 580 Z" fill="#7c4e45" opacity=".55"/>')
    b.append('<path d="M0 900 L0 560 Q300 520 610 545 Q900 568 1200 530 L1200 900 Z" fill="url(#ground)"/>')
    # perspective path
    b.append('<path d="M375 900 L520 900 L655 470 L590 470 Z" fill="url(#path)" opacity=".9"/>')
    b.append('<path d="M420 900 L470 900 L620 500 L592 500 Z" fill="#a37a63" opacity=".13"/>')
    # torii gates, far to near
    for i, (y, s) in enumerate([(468, .38), (502, .48), (553, .62), (625, .8), (722, 1.03), (842, 1.32)]):
        b.append(torii(612 + i * 3, y, s, op="1" if i > 2 else ".88"))
    # maples
    branches = [
        (0, 250, 360, 470), (0, 340, 300, 560), (1200, 300, 920, 430), (1200, 430, 960, 580),
    ]
    for x1, y1, x2, y2 in branches:
        b.append(f'<path d="M{x1} {y1} C {(x1+x2)/2} {y1+40}, {(x1+x2)/2} {y2-60}, {x2} {y2}" fill="none" stroke="#3b2a24" stroke-width="7" opacity=".55"/>')
    for cx, cy, rx, ry in [(80, 320, 170, 150), (245, 415, 150, 130), (1080, 330, 180, 150), (940, 470, 150, 120)]:
        for _ in range(28):
            a = rnd.random() * math.tau
            r = rnd.random() ** .6
            x = cx + math.cos(a) * rx * r
            y = cy + math.sin(a) * ry * r
            color = rnd.choice(["#a63a2b", "#c25335", "#d97845", "#e0a15d", "#8d3024"])
            b.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.randint(7, 18)}" fill="{color}" opacity="{rnd.uniform(.55,.95):.2f}"/>')
    # stone lantern
    b.append('<g transform="translate(270 742)" fill="#3d302a" opacity=".9">'
             '<rect x="-11" y="0" width="22" height="86"/><rect x="-24" y="-8" width="48" height="12"/>'
             '<rect x="-18" y="-40" width="36" height="34"/><rect x="-28" y="-48" width="56" height="9"/>'
             '<path d="M-34 -48 L0 -76 L34 -48 Z"/><circle cx="0" cy="-22" r="9" fill="#e1b477" opacity=".55"/></g>')
    # falling leaves
    for _ in range(26):
        x, y = rnd.randint(60, 1140), rnd.randint(240, 820)
        b.append(leaf(x, y, rnd.uniform(.16, .34), rnd.choice(["#b8432e", "#d46b3e", "#e3a35e"]), rnd.randint(0, 360), rnd.uniform(.5, .9)))
    # foreground grasses
    for i in range(40):
        x = rnd.randint(0, 1200)
        h = rnd.randint(30, 90)
        b.append(f'<path d="M{x} 900 q {rnd.randint(-18,18)} {-h*.6} {rnd.randint(-30,30)} {-h}" stroke="#241a17" stroke-width="{rnd.uniform(1,2.4):.1f}" fill="none" opacity=".55"/>')
    return wrap("".join(b), defs)


def kyoto_detail() -> str:
    rnd = random.Random(23)
    defs = (
        lg("bg", [(0, "#8e342a", 1), (.6, "#72261f", 1), (1, "#4d1815", 1)])
        + rg("glow", [(0, "#f6cf93", .55), (1, "#f6cf93", 0)])
    )
    b = ['<rect width="1000" height="1250" fill="url(#bg)"/>']
    b.append('<circle cx="720" cy="340" r="330" fill="url(#glow)"/>')
    # branch
    b.append('<path d="M-40 210 C 220 260, 330 170, 520 230 S 800 330, 1040 260" fill="none" stroke="#3a1512" stroke-width="13" opacity=".8"/>')
    b.append('<path d="M180 232 C 220 330, 260 420, 330 470" fill="none" stroke="#3a1512" stroke-width="7" opacity=".7"/>')
    b.append('<path d="M640 260 C 610 360, 620 470, 700 540" fill="none" stroke="#3a1512" stroke-width="6" opacity=".6"/>')
    for i in range(45):
        x = rnd.randint(20, 980)
        y = rnd.randint(80, 1180)
        color = rnd.choice(["#e8ae62", "#d97742", "#f0cf92", "#c95a36", "#f3dcae"])
        b.append(leaf(x, y, rnd.uniform(.45, 1.3), color, rnd.randint(0, 360), rnd.uniform(.55, .95)))
    # light shafts
    b.append('<g opacity=".12" fill="#ffe8bf"><path d="M620 0 L760 0 L560 1250 L420 1250 Z"/><path d="M830 0 L890 0 L720 1250 L660 1250 Z"/></g>')
    return wrap("".join(b), defs, 1000, 1250)


# --------------------------------------------------------------------------
# Dali
# --------------------------------------------------------------------------
def dali_hero() -> str:
    defs = (
        lg("sky", [(0, "#c9dfe3", 1), (.5, "#e6eee9", 1), (1, "#f6edda", 1)])
        + lg("lake", [(0, "#8fb0ac", 1), (1, "#5d8585", 1)])
        + lg("mtn", [(0, "#6f8e8c", 1), (1, "#476a69", 1)])
    )
    b = ['<rect width="1200" height="900" fill="url(#sky)"/>']
    b.append('<circle cx="300" cy="210" r="150" fill="#fbeccb" opacity=".35" filter="url(#soft-lg)"/>')
    b.append('<circle cx="300" cy="210" r="56" fill="#fdf0d1" opacity=".9"/>')
    b.append('<g fill="#fffaf0" opacity=".4" filter="url(#soft)">'
             '<ellipse cx="760" cy="155" rx="190" ry="28"/><ellipse cx="910" cy="185" rx="120" ry="18"/>'
             '<ellipse cx="560" cy="110" rx="130" ry="16"/></g>')
    # mountains with snow
    b.append('<path d="M0 480 L85 400 L165 455 L285 305 L390 442 L500 360 L615 465 L735 345 L850 450 L965 390 L1080 465 L1200 405 L1200 620 L0 620 Z" fill="url(#mtn)" opacity=".85"/>')
    b.append('<path d="M285 305 L335 365 L305 368 L285 345 L265 370 L245 365 Z" fill="#f4f0e4" opacity=".8"/>')
    b.append('<path d="M735 345 L778 402 L750 398 L735 382 L718 405 L700 400 Z" fill="#f4f0e4" opacity=".75"/>')
    b.append('<path d="M0 520 L120 468 L250 512 L390 475 L540 530 L700 488 L860 532 L1020 492 L1200 525 L1200 640 L0 640 Z" fill="#5d7f7d" opacity=".55"/>')
    # lake
    b.append('<rect y="600" width="1200" height="300" fill="url(#lake)"/>')
    b.append('<g opacity=".22" filter="url(#soft)"><path d="M0 650 L90 606 L190 648 L300 612 L420 660 L540 620 L660 662 L790 624 L920 664 L1060 626 L1200 660 L1200 700 L0 700 Z" fill="#dbe7df"/></g>')
    for y in (690, 720, 760, 805, 855):
        b.append(f'<path d="M0 {y} Q 300 {y-7} 600 {y} T 1200 {y}" stroke="#d6e5df" stroke-width="1.2" fill="none" opacity=".25"/>')
    # pier from right
    b.append('<g fill="#4a3a30"><path d="M780 665 L1200 610 L1200 640 L780 700 Z"/><path d="M810 700 L828 700 L838 860 L820 860 Z"/><path d="M980 680 L998 680 L1004 840 L986 840 Z"/><path d="M1140 650 L1158 650 L1162 820 L1144 820 Z"/></g>')
    # boat
    b.append('<g transform="translate(300 690)"><path d="M-70 0 Q0 42 78 0 Q48 28 0 30 Q-40 28 -70 0 Z" fill="#3c3029"/><path d="M0 0 L0 -78" stroke="#3c3029" stroke-width="3"/><path d="M3 -76 L58 -18 L3 -18 Z" fill="#f3e4c8" opacity=".85"/><circle cx="-2" cy="-84" r="6" fill="#2f2722"/></g>')
    b.append(birds([(520, 250, 1.2), (575, 225, .8), (820, 285, 1), (870, 260, .7)]))
    # foreground reeds
    rnd = random.Random(4)
    for _ in range(55):
        x = rnd.randint(0, 1200)
        h = rnd.randint(60, 170)
        b.append(f'<path d="M{x} 900 q {rnd.randint(-20,20)} {-h*.55} {rnd.randint(-30,30)} {-h}" stroke="#3e4a3c" stroke-width="{rnd.uniform(1,2.2):.1f}" fill="none" opacity=".55"/>')
    return wrap("".join(b), defs)


def dali_detail() -> str:
    rnd = random.Random(31)
    defs = (
        lg("night", [(0, "#0e2029", 1), (.6, "#1c3540", 1), (1, "#2f4d52", 1)])
        + rg("moon", [(0, "#f8efd2", 1), (.62, "#f2e4c1", 1), (.67, "#f2e4c1", .35), (1, "#f2e4c1", 0)])
        + lg("water", [(0, "#27464c", 1), (1, "#112127", 1)])
    )
    b = ['<rect width="1000" height="1250" fill="url(#night)"/>']
    for _ in range(90):
        x, y = rnd.randint(0, 1000), rnd.randint(0, 620)
        b.append(f'<circle cx="{x}" cy="{y}" r="{rnd.choice([.7,1,1.3])}" fill="#f5ecd6" opacity="{rnd.uniform(.2,.8):.2f}"/>')
    b.append('<circle cx="680" cy="290" r="245" fill="url(#moon)"/>')
    b.append('<circle cx="680" cy="290" r="95" fill="#f6eccf"/>')
    for cx, cy, r in [(650, 260, 15), (710, 320, 10), (670, 335, 7), (725, 250, 6)]:
        b.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#d8c8a5" opacity=".22"/>')
    b.append('<path d="M0 650 L90 590 L180 640 L300 570 L420 650 L540 600 L660 665 L790 610 L900 660 L1000 625 L1000 760 L0 760 Z" fill="#0b171c"/>')
    b.append('<rect y="740" width="1000" height="510" fill="url(#water)"/>')
    b.append('<path d="M640 760 L720 760 L790 1250 L560 1250 Z" fill="#e9d9b6" opacity=".1"/>')
    for i in range(11):
        y = 790 + i * 36
        w = 40 + i * 6
        b.append(f'<path d="M{680-w} {y} Q 680 {y-7} {680+w} {y}" stroke="#f3e6c8" stroke-width="2" fill="none" opacity="{.24-i*.015:.2f}"/>')
    b.append('<g transform="translate(300 820) scale(1.1)"><path d="M-55 0 Q0 30 60 0 Q36 22 0 24 Q-32 22 -55 0 Z" fill="#091216"/><path d="M0 0 L0 -55" stroke="#091216" stroke-width="2.4"/><path d="M2 -55 L40 -12 L2 -12 Z" fill="#d7c9a9" opacity=".5"/><circle cx="-1" cy="-60" r="4.5" fill="#091216"/></g>')
    b.append(birds([(280, 300, .7), (320, 282, .55), (840, 470, .6)], "#d9d2bd", .35))
    return wrap("".join(b), defs, 1000, 1250)


# --------------------------------------------------------------------------
# Lisbon
# --------------------------------------------------------------------------
def lisbon_hero() -> str:
    rnd = random.Random(7)
    defs = (
        lg("sky", [(0, "#f6dcbe", 1), (.55, "#efc29b", 1), (1, "#dfa07c", 1)])
        + lg("river", [(0, "#8aa9ae", 1), (1, "#5d838d", 1)])
        + lg("roof", [(0, "#cf7955", 1), (1, "#a9543b", 1)])
    )
    b = ['<rect width="1200" height="900" fill="url(#sky)"/>']
    b.append('<circle cx="940" cy="190" r="150" fill="#fbe6c2" opacity=".38" filter="url(#soft-lg)"/>')
    b.append('<circle cx="940" cy="190" r="55" fill="#fdecc9" opacity=".9"/>')
    b.append('<g fill="#fff3dd" opacity=".3" filter="url(#soft)"><ellipse cx="300" cy="140" rx="170" ry="20"/><ellipse cx="430" cy="165" rx="110" ry="14"/></g>')
    # far hill and castle
    b.append('<path d="M0 470 Q 180 390 380 455 T 760 440 T 1200 425 L1200 560 L0 560 Z" fill="#b79b80" opacity=".55"/>')
    b.append('<g fill="#8f765f" opacity=".7"><rect x="905" y="360" width="120" height="95"/><rect x="895" y="342" width="22" height="30"/><rect x="940" y="334" width="22" height="38"/><rect x="990" y="342" width="22" height="30"/><path d="M895 360 L965 330 L1035 360 Z"/></g>')
    # river
    b.append('<rect y="545" width="1200" height="355" fill="url(#river)"/>')
    for y in (590, 620, 655, 700, 760):
        b.append(f'<path d="M0 {y} Q 300 {y-6} 600 {y} T 1200 {y}" stroke="#d6e1dc" stroke-width="1.2" fill="none" opacity=".22"/>')
    # city blocks, left to centre
    b.append('<g>')
    blocks = [
        (0, 465, 120, 95, "#e7cfae"), (110, 445, 95, 115, "#d9b892"), (195, 475, 140, 85, "#edd8b9"),
        (325, 430, 105, 130, "#d8b28d"), (420, 460, 85, 100, "#e9d0ad"), (495, 445, 120, 115, "#cf9f7c"),
    ]
    for x, y, w, h, col in blocks:
        b.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{col}"/>')
        b.append(f'<path d="M{x-8} {y} L{x+w/2} {y-34} L{x+w+8} {y} Z" fill="url(#roof)"/>')
        for wx in range(int(x) + 14, int(x + w) - 9, 23):
            for wy in range(int(y) + 18, int(y + h) - 12, 28):
                b.append(f'<rect x="{wx}" y="{wy}" width="7" height="12" fill="#6e5748" opacity=".55"/>')
    b.append('</g>')
    # church tower
    b.append('<g transform="translate(350 340)"><rect x="0" y="20" width="58" height="130" fill="#efe0c6"/><rect x="-6" y="8" width="70" height="14" fill="#d9c1a1"/><path d="M-6 8 L29 -42 L64 8 Z" fill="#b9654a"/><rect x="20" y="48" width="18" height="26" rx="9" fill="#6f5745"/><rect x="20" y="94" width="18" height="26" rx="9" fill="#6f5745"/></g>')
    # foreground street and wall
    b.append('<path d="M0 900 L0 690 L520 610 L780 640 L1200 560 L1200 900 Z" fill="#c9a887"/>')
    b.append('<path d="M0 900 L0 790 L520 700 L820 730 L1200 660 L1200 900 Z" fill="#b78f6f"/>')
    # tram
    b.append('<g transform="translate(690 700) rotate(-13)">'
             '<rect x="-95" y="-52" width="190" height="92" rx="8" fill="#e9b94f"/>'
             '<rect x="-88" y="-44" width="176" height="34" fill="#f3d27a"/>'
             '<rect x="-80" y="-38" width="30" height="22" fill="#5d6d6d"/><rect x="-42" y="-38" width="30" height="22" fill="#5d6d6d"/>'
             '<rect x="-4" y="-38" width="30" height="22" fill="#5d6d6d"/><rect x="34" y="-38" width="30" height="22" fill="#5d6d6d"/>'
             '<rect x="-95" y="0" width="190" height="12" fill="#b9822f"/>'
             '<circle cx="-55" cy="43" r="13" fill="#34302b"/><circle cx="55" cy="43" r="13" fill="#34302b"/>'
             '<path d="M0 -52 L-42 -98 M0 -52 L42 -98" stroke="#4a453d" stroke-width="3"/><path d="M-52 -98 L52 -98" stroke="#4a453d" stroke-width="3"/>'
             '<rect x="-8" y="-70" width="16" height="18" fill="#4a453d"/></g>')
    # wall tiles bottom
    b.append('<g opacity=".8">')
    for row in range(3):
        for col in range(14):
            x = col * 88 - 20
            y = 810 + row * 44
            b.append(f'<rect x="{x}" y="{y}" width="86" height="42" fill="#e8e0cd" stroke="#9db3b8" stroke-width="1"/>')
            b.append(f'<path d="M{x+43} {y+8} l 7 12 -7 12 -7 -12 Z" fill="#4f7e96" opacity=".7"/>')
            b.append(f'<circle cx="{x+18}" cy="{y+21}" r="4" fill="none" stroke="#4f7e96" stroke-width="1.2" opacity=".55"/>')
            b.append(f'<circle cx="{x+68}" cy="{y+21}" r="4" fill="none" stroke="#4f7e96" stroke-width="1.2" opacity=".55"/>')
    b.append('</g>')
    b.append(birds([(560, 245, 1), (610, 222, .75), (760, 300, .9), (810, 280, .6)], "#57493d", .55))
    return wrap("".join(b), defs)


def lisbon_detail() -> str:
    defs = lg("tile", [(0, "#f0ece0", 1), (1, "#ded8c7", 1)])
    b = ['<rect width="1000" height="1250" fill="url(#tile)"/>']
    # soft light
    b.append('<rect width="1000" height="1250" fill="#fff8e8" opacity=".18"/>')
    cols, rows = 5, 6
    tw, th = 200, 208
    for r in range(rows):
        for c in range(cols):
            x = c * tw
            y = r * th
            b.append(f'<rect x="{x+7}" y="{y+7}" width="{tw-14}" height="{th-14}" fill="#f4f0e5" stroke="#2f5f86" stroke-opacity=".45"/>')
            # corner acanthus
            for sx, sy in [(0, 0), (1, 0), (0, 1), (1, 1)]:
                cx = x + 22 + sx * (tw - 44)
                cy = y + 22 + sy * (th - 44)
                b.append(f'<path d="M{cx} {cy} q {18 if sx==0 else -18} 6 {16 if sx==0 else -16} 24" fill="none" stroke="#2f5f86" stroke-width="4" stroke-opacity=".55"/>')
                b.append(f'<circle cx="{cx}" cy="{cy}" r="6" fill="#2f5f86" opacity=".55"/>')
            # central flower
            cx, cy = x + tw / 2, y + th / 2
            b.append(f'<g transform="translate({cx} {cy})" stroke="#2f5f86" fill="none" stroke-opacity=".7">')
            for k in range(8):
                b.append(f'<ellipse cx="0" cy="-27" rx="9" ry="21" transform="rotate({k*45})" stroke-width="2.5"/>')
            b.append('<circle r="12" fill="#2f5f86" fill-opacity=".55" stroke="none"/>')
            b.append('<circle r="27" stroke-width="2"/></g>')
            # small diamonds between
            if (r + c) % 2 == 0:
                b.append(f'<path d="M{x+tw/2} {y+18} l 8 12 -8 12 -8 -12 Z" fill="#c49a4e" opacity=".7"/>')
            b.append(f'<path d="M{x+7} {y+7} h 26 M{x+7} {y+7} v 26" stroke="#2f5f86" stroke-width="2" opacity=".4"/>')
            b.append(f'<path d="M{x+tw-7} {y+th-7} h -26 M{x+tw-7} {y+th-7} v -26" stroke="#2f5f86" stroke-width="2" opacity=".4"/>')
    # diagonal light wash
    b.append('<path d="M0 0 L420 0 L0 620 Z" fill="#fffaf0" opacity=".13"/>')
    return wrap("".join(b), defs, 1000, 1250)


# --------------------------------------------------------------------------
# Chengdu
# --------------------------------------------------------------------------
def chengdu_hero() -> str:
    rnd = random.Random(17)
    defs = (
        lg("mist", [(0, "#dfe8da", 1), (.55, "#bfd0ba", 1), (1, "#8ea78d", 1)])
        + lg("roof", [(0, "#4c5f51", 1), (1, "#2f4037", 1)])
        + lg("floor", [(0, "#6f7b64", 1), (1, "#414a3c", 1)])
    )
    b = ['<rect width="1200" height="900" fill="url(#mist)"/>']
    b.append('<g fill="#f6faf0" opacity=".35" filter="url(#soft-lg)"><ellipse cx="600" cy="210" rx="460" ry="100"/><ellipse cx="280" cy="330" rx="280" ry="70"/><ellipse cx="980" cy="380" rx="250" ry="60"/></g>')
    # bamboo framing
    for x, w in [(70, 13), (120, 8), (1040, 12), (1100, 9)]:
        b.append(f'<rect x="{x}" y="0" width="{w}" height="900" fill="#5b7357" opacity=".65"/>')
        for y in range(100, 900, 120):
            b.append(f'<rect x="{x-2}" y="{y}" width="{w+4}" height="5" fill="#3e523d" opacity=".6"/>')
    for _ in range(30):
        x = rnd.choice([40, 90, 150, 1010, 1060, 1120])
        y = rnd.randint(40, 700)
        b.append(f'<path d="M{x} {y} q {rnd.choice([-1,1])*60} {-20} {rnd.choice([-1,1])*105} {-6} q -50 28 -105 6 Z" fill="#4f6a4c" opacity="{rnd.uniform(.4,.7):.2f}"/>')
    # distant buildings
    b.append('<g fill="#8ea18b" opacity=".5"><rect x="180" y="390" width="150" height="130"/><rect x="870" y="380" width="150" height="140"/><path d="M170 390 L255 340 L340 390 Z"/><path d="M860 380 L945 330 L1030 380 Z"/></g>')
    # teahouse
    b.append('<g transform="translate(600 470)">'
             '<path d="M-330 20 Q -300 -55 -210 -62 L210 -62 Q 300 -55 330 20 Q 300 -8 250 -14 L-250 -14 Q -300 -8 -330 20 Z" fill="url(#roof)"/>'
             '<path d="M-330 20 Q -360 32 -390 18 Q -350 48 -310 40 Z" fill="#2f4037"/>'
             '<path d="M330 20 Q 360 32 390 18 Q 350 48 310 40 Z" fill="#2f4037"/>'
             '<rect x="-260" y="20" width="18" height="250" fill="#5b4a3a"/><rect x="242" y="20" width="18" height="250" fill="#5b4a3a"/>'
             '<rect x="-205" y="48" width="410" height="180" fill="#2b332a" opacity=".72"/>'
             '<rect x="-185" y="70" width="370" height="140" fill="#e7c58f" opacity=".22"/>'
             '<g fill="#c85a3e"><circle cx="-150" cy="82" r="14"/><circle cx="150" cy="82" r="14"/><circle cx="0" cy="78" r="17"/></g>'
             '<g stroke="#f2c987" stroke-width="2" opacity=".55"><path d="M-150 96 L-150 116"/><path d="M150 96 L150 116"/><path d="M0 95 L0 118"/></g>'
             '</g>')
    # steam
    b.append('<g stroke="#f4f6ea" stroke-width="3" fill="none" opacity=".28" filter="url(#soft)">'
             '<path d="M560 790 C 530 730, 590 690, 560 630"/><path d="M590 790 C 620 720, 560 680, 600 610"/>'
             '<path d="M620 790 C 590 740, 650 700, 620 650"/></g>')
    # stone table
    b.append('<path d="M330 900 Q 330 790 600 782 Q 870 790 870 900 Z" fill="url(#floor)"/>')
    b.append('<ellipse cx="600" cy="800" rx="275" ry="42" fill="#8a9278"/>')
    b.append('<ellipse cx="600" cy="796" rx="250" ry="32" fill="#6d765f"/>')
    # teapot and cups
    b.append('<g transform="translate(600 760)"><ellipse cx="0" cy="28" rx="78" ry="16" fill="#2f362b" opacity=".35"/>'
             '<path d="M-52 -6 Q -55 -48 0 -48 Q 55 -48 52 -6 Q 48 32 0 32 Q -48 32 -52 -6 Z" fill="#8a5a43"/>'
             '<path d="M-52 -18 Q -78 -16 -86 4 Q -70 6 -62 -4" fill="#8a5a43"/>'
             '<path d="M50 -16 Q 80 -30 86 -6 Q 82 8 62 2" fill="none" stroke="#8a5a43" stroke-width="9"/>'
             '<ellipse cx="0" cy="-46" rx="22" ry="7" fill="#5f3c2d"/><circle cx="0" cy="-48" r="5" fill="#c99a6b"/>'
             '<path d="M-34 -2 Q 0 10 34 -2" stroke="#6b4231" stroke-width="2" fill="none" opacity=".6"/></g>')
    b.append('<g transform="translate(455 800)"><ellipse cx="0" cy="0" rx="33" ry="10" fill="#5d4b3a"/><path d="M-31 -4 Q -28 -28 0 -28 Q 28 -28 31 -4 Z" fill="#d7c6a4"/><ellipse cx="0" cy="-27" rx="31" ry="7" fill="#b9a47e"/></g>')
    b.append('<g transform="translate(745 800)"><ellipse cx="0" cy="0" rx="33" ry="10" fill="#5d4b3a"/><path d="M-31 -4 Q -28 -28 0 -28 Q 28 -28 31 -4 Z" fill="#d7c6a4"/><ellipse cx="0" cy="-27" rx="31" ry="7" fill="#b9a47e"/></g>')
    # rain
    for _ in range(60):
        x, y = rnd.randint(0, 1200), rnd.randint(0, 760)
        b.append(f'<path d="M{x} {y} l -5 24" stroke="#eef3e6" stroke-width="1" opacity="{rnd.uniform(.12,.3):.2f}"/>')
    return wrap("".join(b), defs)


def chengdu_detail() -> str:
    defs = (
        lg("table", [(0, "#5b4332", 1), (1, "#33251d", 1)])
        + rg("spot", [(0, "#f7e6c0", .35), (1, "#f7e6c0", 0)])
    )
    b = ['<rect width="1000" height="1250" fill="#2a201a"/>']
    b.append('<circle cx="500" cy="560" r="470" fill="url(#table)"/>')
    b.append('<circle cx="500" cy="560" r="470" fill="url(#spot)"/>')
    for r in (470, 430, 390):
        b.append(f'<circle cx="500" cy="560" r="{r}" fill="none" stroke="#8a6a4c" stroke-width="1" opacity=".22"/>')
    # bamboo shadow leaves
    b.append('<g fill="#0f0b08" opacity=".28">')
    for i in range(16):
        x = 90 + i * 58
        y = 120 + (i % 5) * 90
        b.append(f'<path d="M{x} {y} q 45 -18 86 -2 q -44 26 -86 2 Z" transform="rotate({-25 + (i%4)*18} {x} {y})"/>')
    b.append('</g>')
    # teapot top view
    b.append('<g transform="translate(500 520)">'
             '<ellipse cx="0" cy="0" rx="205" ry="205" fill="#9d6a4d"/>'
             '<ellipse cx="0" cy="-6" rx="185" ry="185" fill="#b07a58"/>'
             '<ellipse cx="0" cy="-6" rx="130" ry="130" fill="#8d5b40"/>'
             '<ellipse cx="0" cy="-10" rx="55" ry="55" fill="#5b3828"/>'
             '<circle cx="0" cy="-10" r="18" fill="#c99a6b"/>'
             '<path d="M185 -6 Q 285 -18 300 60 Q 275 92 235 78" fill="none" stroke="#9d6a4d" stroke-width="30" stroke-linecap="round"/>'
             '<path d="M-185 -6 Q -285 -18 -300 60 Q -275 92 -235 78" fill="none" stroke="#9d6a4d" stroke-width="30" stroke-linecap="round"/>'
             '<path d="M-120 -155 Q 0 -205 120 -155" fill="none" stroke="#c08a61" stroke-width="14" stroke-linecap="round" opacity=".75"/>'
             '</g>')
    # cups
    for cx, cy in [(255, 780), (745, 780)]:
        b.append(f'<g transform="translate({cx} {cy})"><ellipse cx="0" cy="0" rx="72" ry="72" fill="#d8c7a5"/><ellipse cx="0" cy="-4" rx="58" ry="58" fill="#6b4631"/><ellipse cx="0" cy="-4" rx="46" ry="46" fill="#8f5c3d"/><ellipse cx="0" cy="-4" rx="30" ry="30" fill="#b57950" opacity=".55"/></g>')
    # steam
    b.append('<g stroke="#f4ead5" fill="none" stroke-width="3" opacity=".32" filter="url(#soft)">'
             '<path d="M430 330 C 390 260, 460 220, 420 150"/><path d="M500 310 C 540 240, 470 190, 520 120"/>'
             '<path d="M565 330 C 530 260, 600 220, 560 140"/></g>')
    return wrap("".join(b), defs, 1000, 1250)


# --------------------------------------------------------------------------
# Hangzhou
# --------------------------------------------------------------------------
def hangzhou_hero() -> str:
    defs = (
        lg("mist", [(0, "#e9eee5", 1), (.55, "#cfdcd4", 1), (1, "#9db5ae", 1)])
        + lg("lake", [(0, "#9db8b2", 1), (1, "#557d7b", 1)])
    )
    b = ['<rect width="1200" height="900" fill="url(#mist)"/>']
    b.append('<g fill="#fbfcf6" opacity=".35" filter="url(#soft-lg)"><ellipse cx="600" cy="190" rx="520" ry="100"/><ellipse cx="300" cy="350" rx="330" ry="75"/></g>')
    # hills
    b.append('<path d="M0 520 L150 420 L300 505 L470 405 L650 520 L820 440 L1000 520 L1200 455 L1200 620 L0 620 Z" fill="#8fa79e" opacity=".55"/>')
    b.append('<path d="M0 570 L200 505 L400 565 L600 500 L800 570 L1000 515 L1200 565 L1200 650 L0 650 Z" fill="#6f8d84" opacity=".5"/>')
    # pagoda
    b.append('<g transform="translate(920 330)"><rect x="-5" y="0" width="10" height="80" fill="#4f5b4b"/>'
             '<g fill="#6f5742"><path d="M-58 10 L58 10 L44 0 L-44 0 Z"/><path d="M-50 38 L50 38 L38 28 L-38 28 Z"/><path d="M-42 64 L42 64 L31 54 L-31 54 Z"/></g>'
             '<g fill="#8b6d4f"><rect x="-26" y="10" width="52" height="18"/><rect x="-22" y="38" width="44" height="16"/><rect x="-18" y="64" width="36" height="14"/></g>'
             '<path d="M0 0 L0 -16" stroke="#4f5b4b" stroke-width="3"/></g>')
    # lake
    b.append('<rect y="610" width="1200" height="290" fill="url(#lake)"/>')
    for y in (650, 690, 740, 800, 860):
        b.append(f'<path d="M0 {y} Q 300 {y-8} 600 {y} T 1200 {y}" stroke="#e6efe7" stroke-width="1.3" fill="none" opacity=".22"/>')
    # bridge
    b.append('<g><path d="M250 700 Q 480 470 750 700 L720 700 Q 490 520 282 700 Z" fill="#8b8577"/>'
             '<path d="M250 700 L282 700 L312 650 L344 650 L312 700 L720 700 L688 650 L656 650 L688 700 Z" fill="#a29b8a" opacity=".35"/>'
             '<path d="M300 700 Q 480 520 700 700" fill="none" stroke="#e9eee3" stroke-width="2" opacity=".25"/>'
             '<g stroke="#6b6559" stroke-width="5" opacity=".55"><path d="M330 700 L330 760"/><path d="M420 700 L420 780"/><path d="M580 700 L580 780"/><path d="M670 700 L670 760"/></g></g>')
    # willow
    b.append('<g stroke="#5c7455" fill="none" opacity=".8">'
             '<path d="M-20 40 C 200 80, 320 150, 390 300" stroke-width="8"/>'
             '<path d="M40 70 C 150 170, 180 360, 150 520" stroke-width="2.5"/>'
             '<path d="M160 120 C 240 240, 250 430, 220 600" stroke-width="2.5"/>'
             '<path d="M280 180 C 340 300, 340 460, 310 620" stroke-width="2.5"/>'
             '<path d="M350 260 C 400 350, 400 480, 380 580" stroke-width="2"/></g>')
    for x, y in [(70, 180), (130, 300), (210, 260), (260, 390), (330, 350), (390, 430), (110, 460), (300, 510), (360, 520)]:
        b.append(f'<path d="M{x} {y} q 10 42 4 76" stroke="#6f865f" stroke-width="2" fill="none" opacity=".55"/>')
        for k in range(4):
            b.append(f'<ellipse cx="{x+4}" cy="{y+16+k*17}" rx="3" ry="8" fill="#7d946d" opacity=".65"/>')
    # lotus
    b.append('<g opacity=".9">')
    for cx, cy, r in [(210, 830, 58), (330, 860, 44), (920, 820, 64), (1030, 860, 46), (760, 875, 38)]:
        b.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r*.38}" fill="#5e7c63"/>')
        b.append(f'<path d="M{cx-r} {cy} A {r} {r*.38} 0 0 1 {cx+r} {cy}" fill="none" stroke="#3f5c49" stroke-width="1" opacity=".5"/>')
    b.append('<g transform="translate(600 800)">')
    for ang, col in [(-40, "#e6a4ac"), (-15, "#f0bcc0"), (10, "#e8a9b1"), (35, "#d98f9a")]:
        b.append(f'<ellipse cx="0" cy="-22" rx="9" ry="24" fill="{col}" transform="rotate({ang})"/>')
    b.append('<circle r="7" fill="#e8c56a"/></g></g>')
    # rain
    rnd = random.Random(14)
    for _ in range(70):
        x, y = rnd.randint(0, 1200), rnd.randint(0, 740)
        b.append(f'<path d="M{x} {y} l -4 22" stroke="#eef3eb" stroke-width="1" opacity="{rnd.uniform(.1,.26):.2f}"/>')
    return wrap("".join(b), defs)


def hangzhou_detail() -> str:
    rnd = random.Random(41)
    defs = (
        lg("pond", [(0, "#38584c", 1), (1, "#142b26", 1)])
        + rg("light", [(0, "#dcebcf", .3), (1, "#dcebcf", 0)])
    )
    b = ['<rect width="1000" height="1250" fill="url(#pond)"/>']
    b.append('<circle cx="500" cy="420" r="430" fill="url(#light)"/>')
    # rain rings
    for _ in range(26):
        x, y = rnd.randint(20, 980), rnd.randint(720, 1220)
        r = rnd.randint(12, 55)
        b.append(f'<ellipse cx="{x}" cy="{y}" rx="{r}" ry="{r*.26}" fill="none" stroke="#c5d8c3" stroke-width="1" opacity="{rnd.uniform(.1,.3):.2f}"/>')
    # lotus leaves
    leaves = [(240, 880, 150), (480, 990, 190), (760, 900, 160), (900, 1080, 130), (120, 1120, 120), (650, 1160, 150)]
    for cx, cy, r in leaves:
        b.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{r}" ry="{r*.5}" fill="#4f7259"/>')
        b.append(f'<path d="M{cx-r} {cy} A {r} {r*.5} 0 0 1 {cx+r} {cy} Q {cx} {cy-r*.22} {cx-r} {cy} Z" fill="#63876a" opacity=".55"/>')
        for k in range(10):
            a = math.pi + k * math.pi / 10
            b.append(f'<path d="M{cx} {cy} L{cx+math.cos(a)*r*.9:.0f} {cy+math.sin(a)*r*.45:.0f}" stroke="#3c5a46" stroke-width="1" opacity=".28"/>')
    # lotus flower
    b.append('<g transform="translate(700 760)">')
    for ang, col, ry in [(-58, "#e3a0aa", 70), (-32, "#efbcc1", 82), (-8, "#f4cdcf", 88), (18, "#eeb3bb", 80), (44, "#dc949f", 68)]:
        b.append(f'<ellipse cx="0" cy="{-ry/2:.0f}" rx="22" ry="{ry/2:.0f}" fill="{col}" opacity=".9" transform="rotate({ang})"/>')
    b.append('<circle r="16" fill="#eac76e"/>')
    for k in range(9):
        a = k * math.tau / 9
        b.append(f'<circle cx="{math.cos(a)*11:.0f}" cy="{math.sin(a)*7:.0f}" r="2.2" fill="#b58a3f"/>')
    b.append('</g>')
    # stems
    b.append('<g stroke="#6d8e69" stroke-width="3" fill="none" opacity=".6"><path d="M700 820 Q 690 980 720 1120"/><path d="M240 930 Q 250 1050 230 1180"/><path d="M480 1040 Q 500 1150 490 1250"/></g>')
    # dragonfly
    b.append('<g transform="translate(260 520)" stroke="#c9d9c0" fill="none" opacity=".55"><path d="M0 0 L80 0"/><ellipse cx="48" cy="-10" rx="30" ry="6" transform="rotate(-18 48 -10)"/><ellipse cx="48" cy="10" rx="30" ry="6" transform="rotate(18 48 10)"/><circle cx="0" cy="0" r="5" fill="#c9d9c0"/></g>')
    return wrap("".join(b), defs, 1000, 1250)


def favicon() -> str:
    return '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<rect width="64" height="64" fill="#f3eee3"/>
<rect x="7" y="7" width="50" height="50" fill="none" stroke="#1e2922" stroke-width="2"/>
<path d="M18 20h28M18 31h28M18 42h28" stroke="#b4553a" stroke-width="2"/>
<text x="32" y="46" font-family="Songti SC, SimSun, serif" font-size="30" text-anchor="middle" fill="#1e2922">旅</text>
</svg>'''


def main() -> None:
    files = {
        "demo-kyoto-hero.svg": kyoto_hero(),
        "demo-kyoto-detail.svg": kyoto_detail(),
        "demo-dali-hero.svg": dali_hero(),
        "demo-dali-detail.svg": dali_detail(),
        "demo-lisbon-hero.svg": lisbon_hero(),
        "demo-lisbon-detail.svg": lisbon_detail(),
        "demo-chengdu-hero.svg": chengdu_hero(),
        "demo-chengdu-detail.svg": chengdu_detail(),
        "demo-hangzhou-hero.svg": hangzhou_hero(),
        "demo-hangzhou-detail.svg": hangzhou_detail(),
        "favicon.svg": favicon(),
    }
    for name, content in files.items():
        (OUT / name).write_text(content, encoding="utf-8")
        print(f"wrote {name}")


if __name__ == "__main__":
    main()
