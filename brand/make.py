"""Draws the 10rota logo options into options/. Letters are outlines of Plus Jakarta Sans (SIL Open Font License).
Usage: make.py font.ttf"""
import math, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

F = instantiateVariableFont(TTFont(sys.argv[1]), {"wght": 800})
GS, CMAP = F.getGlyphSet(), F.getBestCmap()
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "options"))
n = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")

def bounds(c):
    p = BoundsPen(GS); GS[CMAP[ord(c)]].draw(p); return p.bounds
TALL = bounds("1")[3]  # figure height, the measure for everything else

def glyph(c, left, base, scale):
    """One letter with its ink starting exactly at `left`. Returns its outline and right edge."""
    b = bounds(c); p = SVGPathPen(GS, n)
    GS[CMAP[ord(c)]].draw(TransformPen(p, (scale, 0, 0, -scale, left - b[0] * scale, base)))
    return p.getCommands(), left + (b[2] - b[0]) * scale

def word(text, left, base, scale, track=-0.015):
    x, out = left - bounds(text[0])[0] * scale, []
    for c in text:
        g, b = GS[CMAP[ord(c)]], bounds(c)
        d, right = glyph(c, x + b[0] * scale, base, scale)
        out.append(f'<path d="{d}"/>')
        x += (g.width + track * F["head"].unitsPerEm) * scale
    return "".join(out), right

def circle(cx, cy, r):
    return f"M{n(cx-r)} {n(cy)}A{n(r)} {n(r)} 0 1 0 {n(cx+r)} {n(cy)}A{n(r)} {n(r)} 0 1 0 {n(cx-r)} {n(cy)}Z"

def switch(x, cy, h):
    """A switch turned on. The bar is a real 1, the knob is a real 0, both cut out of the pill."""
    r, w = h / 2, h * 1.72
    k = h * 0.52 / TALL
    one, _ = glyph("1", x + h * 0.36, cy + h * 0.26, k)
    kx = x + w - r
    pill = f"M{n(x+r)} {n(cy-r)}H{n(x+w-r)}A{n(r)} {n(r)} 0 0 1 {n(x+w-r)} {n(cy+r)}H{n(x+r)}A{n(r)} {n(r)} 0 0 1 {n(x+r)} {n(cy-r)}Z"
    return f'<path class="k" fill-rule="evenodd" d="{pill}{one}{circle(kx, cy, h*.37)}{circle(kx, cy, h*.165)}"/>', x + w

def wheel(cx, cy, r):
    """A zero that is a steering wheel: rim, bar and column."""
    i, top, low, half = r * .69, -r * .22, r * .13, r * .17
    X = lambda y: math.sqrt(i * i - y * y)
    a = f"A{n(i)} {n(i)} 0 0"
    y = X(half)
    holes = (f"M{n(cx-X(top))} {n(cy+top)}{a} 1 {n(cx+X(top))} {n(cy+top)}Z"
             f"M{n(cx-half)} {n(cy+low)}V{n(cy+y)}{a} 1 {n(cx-X(low))} {n(cy+low)}Z"
             f"M{n(cx+half)} {n(cy+low)}V{n(cy+y)}{a} 0 {n(cx+X(low))} {n(cy+low)}Z")
    return f'<path class="k" fill-rule="evenodd" d="{circle(cx, cy, r)}{holes}"/>'

def crew(cx, cy, r, dot):
    """A zero made of ten people, one of them on duty."""
    out = ""
    for j in range(10):
        a = math.radians(-54 + 36 * j)
        out += f'<circle{" class=\"k\"" if j == 0 else ""} cx="{n(cx + (r - dot) * math.cos(a))}" cy="{n(cy + (r - dot) * math.sin(a))}" r="{n(dot)}"/>'
    return out

def save(name, body, w=256):
    open(name, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(w)} 256"><title>10rota</title>{body}</svg>\n')

base, h = 200, 150          # shared baseline and figure height for the names
s, mid, R = h / TALL, 200 - 75, 78

pill, right = switch(12, mid, 160)
rota, end = word("rota", right + 30, base, s)
save("a-lockup.svg", pill + rota, end + 12)
save("a-symbol.svg", switch(12, 128, 134.8)[0])

one, x = glyph("1", 14, base, s)
rota, end = word("rota", x + 14 + R * 2 + 20, base, s)
save("b-lockup.svg", f'<path d="{one}"/>' + wheel(x + 14 + R, mid, R) + rota, end + 12)
k = 142 / TALL
one, x = glyph("1", 14, 199, k)
r = (242 - x - 10) / 2
save("b-symbol.svg", f'<path d="{one}"/>' + wheel(242 - r, 128, r))

one, x = glyph("1", 14, base, s)
rota, end = word("rota", x + 14 + R * 2 + 20, base, s)
save("c-lockup.svg", f'<path d="{one}"/>' + crew(x + 14 + R, mid, R, 16.5) + rota, end + 12)
k = 104 / TALL
b = bounds("1"); one, _ = glyph("1", 128 - (b[2] - b[0]) * k / 2 - 4, 180, k)
save("c-symbol.svg", f'<path d="{one}"/>' + crew(128, 128, 118, 25))
