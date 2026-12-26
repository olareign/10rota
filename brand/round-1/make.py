"""Draws the logo options. Letters are outlines of Plus Jakarta Sans (SIL Open Font License). Usage: make.py font.ttf"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

def font(w):
    return instantiateVariableFont(TTFont(sys.argv[1]), {"wght": w})

def word(f, text, x, base, size, track=-0.02):
    """Outlines for a word, and where each letter starts and ends."""
    gs, cmap, s = f.getGlyphSet(), f.getBestCmap(), size / f["head"].unitsPerEm
    out, at = [], []
    for c in text:
        g = gs[cmap[ord(c)]]
        b = BoundsPen(gs); g.draw(b)
        p = SVGPathPen(gs, lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
        g.draw(TransformPen(p, (s, 0, 0, -s, x, base)))
        out.append(p.getCommands())
        at.append((x + b.bounds[0] * s, x + b.bounds[2] * s, base - b.bounds[3] * s, base - b.bounds[1] * s))
        x += g.width * s + track * size
    return out, at

ROW = '<circle cx="42" cy="62" r="29"/><path d="M110 34H214A28 28 0 0 1 214 90H156V196A28 28 0 0 1 100 196V89.400A28 28 0 0 1 110 34Z"/>'
TEN = '<path fill-rule="evenodd" d="M78 62H178A66 66 0 0 1 178 194H78A66 66 0 0 1 78 62ZM66 105V151A12 12 0 0 0 90 151V105A12 12 0 0 0 66 105ZM130 128A48 48 0 1 0 226 128A48 48 0 1 0 130 128ZM157 128A21 21 0 1 1 199 128A21 21 0 1 1 157 128Z"/>'
WHEEL = '<path fill-rule="evenodd" d="M12 128A116 116 0 1 1 244 128A116 116 0 1 1 12 128ZM56 98H200A78 78 0 0 0 56 98ZM50.900 140A78 78 0 0 0 106 202.800V140ZM205.100 140H150V202.800A78 78 0 0 0 205.100 140Z"/>'

def save(name, body, w=256, h=256):
    open(name, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h}"><title>Tenrota</title>{body}</svg>\n')

save("a-symbol.svg", ROW); save("b-symbol.svg", TEN); save("c-symbol.svg", WHEEL)
bold, heavy = font(700), font(800)

# A: the row is the T of the name.
size = 226
paths, at = word(bold, "enrota", 0, 224, size)
shift = 181 - at[0][0]
paths, at = word(bold, "enrota", shift, 224, size)
save("a-lockup.svg", ROW + "".join(f'<path d="{d}"/>' for d in paths), at[-1][1] + 14)
# B: the switch beside the name.
paths, at = word(heavy, "tenrota", 280, 194, 190)
save("b-lockup.svg", TEN + "".join(f'<path d="{d}"/>' for d in paths), at[-1][1] + 12)
# C: the wheel is the o of the name.
paths, at = word(heavy, "tenrota", 12, 204, 230)
l, r, t, b = at[4]
grow = 1.06  # a round shape with heavy spokes needs a little more room than the letter it replaces
k = (b - t) * grow / 232
cx, cy = (l + r) / 2, (t + b) / 2
del paths[4]
save("c-lockup.svg", "".join(f'<path d="{d}"/>' for d in paths) + f'<g transform="translate({cx - 128 * k:.1f} {cy - 128 * k:.1f}) scale({k:.3f})">{WHEEL}</g>', at[-1][1] + 12)
