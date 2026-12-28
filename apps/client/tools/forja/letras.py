# The game's own capitals: every stroke is a blade, waisted and cut at the ends, and there are no curves, only facets.
#   python tools/forja/letras.py   -> public/realm/ui/vorna.ttf
# Small letters are the same capitals at four fifths, a little heavier for their size.
import math, struct, time
from pathlib import Path

EM, ASC, DESC, CAP = 1000, 940, -260, 700
OUT = Path(__file__).resolve().parents[2] / 'public/realm/ui/vorna.ttf'


def area(p): return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1])) / 2
def solid(p): return p if area(p) < 0 else p[::-1]
def hole(p): return p if area(p) > 0 else p[::-1]


class Pen:
    """Strokes in units of the capital; `s` is the size and `k` what the weight keeps of it."""
    def __init__(o, s=1.0): o.s, o.k, o.c = s, s ** 0.62, []; o.W, o.T = 112, 50
    def add(o, p, cut=False): o.c.append((hole if cut else solid)([(x * o.s, y * o.s) for x, y in p]))
    def w(o, v): return v * o.k / o.s
    def bar(o, x0, y0, x1, y1, w, f0=15.0, f1=None, notch=11.0):
        """A blade from one point to another: flared by f0 and f1 at its ends, each end hollowed by `notch`."""
        f1 = f0 if f1 is None else f1; w = o.w(w) / 2; l = math.hypot(x1 - x0, y1 - y0); tx, ty = (x1 - x0) / l, (y1 - y0) / l; nx, ny = -ty, tx
        at = lambda d, h: (x0 + tx * d + nx * h, y0 + ty * d + ny * h); e = min(86, l * 0.24)
        n0, n1 = (notch if f0 else 0), (notch if f1 else 0)
        o.add([at(0, w + f0), at(e, w), at(l / 2, w * 0.95), at(l - e, w), at(l, w + f1), at(l - n1, 0), at(l, -w - f1), at(l - e, -w), at(l / 2, -w * 0.95), at(e, -w), at(0, -w - f0), at(n0, 0)])
    def way(o, pts, ws):
        """A faceted ribbon through the points, each with its own width."""
        L, R = [], []; n = len(pts)
        for i, (x, y) in enumerate(pts):
            a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]; d = []
            for p, q in ((a, (x, y)), ((x, y), b)):
                l = math.hypot(q[0] - p[0], q[1] - p[1])
                if l: d.append(((q[0] - p[0]) / l, (q[1] - p[1]) / l))
            u, v = d[0], d[-1]; mx, my = -(u[1] + v[1]), u[0] + v[0]; m = math.hypot(mx, my); mx, my = mx / m, my / m; k = o.w(ws[i]) / 2 / max(0.5, mx * -u[1] + my * u[0])
            L.append((x + mx * k, y + my * k)); R.append((x - mx * k, y - my * k))
        o.add(L + R[::-1])
    def tip(o, p): o.add(p)


def ring(o, x0, x1, y0=-12, y1=712, side=112, thin=56):
    cx, cy, a, b = (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2; f = lambda a, b: [(cx - a, cy), (cx - a * 0.8, cy + b * 0.66), (cx, cy + b), (cx + a * 0.8, cy + b * 0.66), (cx + a, cy), (cx + a * 0.8, cy - b * 0.66), (cx, cy - b), (cx - a * 0.8, cy - b * 0.66)]
    o.add(f(a, b)); o.add(f(a - o.w(side), b - o.w(thin)), True)


def bowl(o, x, x1, y0, y1, side=106, thin=48):
    """The belly of B, D, P and R: outside and hole, against a stem at x."""
    m = (y0 + y1) / 2; h = (y1 - y0) / 2; s, t = o.w(side), o.w(thin)
    o.add([(x, y0), (x, y1), (x1 - (x1 - x) * 0.42, y1), (x1, m + h * 0.34), (x1, m - h * 0.34), (x1 - (x1 - x) * 0.42, y0)])
    o.add([(x + 14, y0 + t), (x + 14, y1 - t), (x1 - (x1 - x) * 0.42 - s * 0.36, y1 - t), (x1 - s, m + h * 0.26), (x1 - s, m - h * 0.26), (x1 - (x1 - x) * 0.42 - s * 0.36, y0 + t)], True)


def arm(o, x0, x1, y, up=0, w=50):
    """A thin arm that ends in a wedge: up, down or both."""
    h = o.w(w) / 2; q = o.w(40)
    o.add([(x0, y + h), (x1 - 52, y + h), (x1 - 4, y + h + (q if up >= 0 else 0)), (x1 + 12, y), (x1 - 4, y - h - (q if up <= 0 else 0)), (x1 - 52, y - h), (x0, y - h)])


W, N = 112, 50
def A(o): o.bar(318, 700, 96, 0, 50, 0, 20); o.bar(300, 716, 560, 0, W, 0, 22); arm_ = o.w(46) / 2; o.add([(170, 214 + arm_), (470, 214 + arm_), (486, 214 - arm_), (155, 214 - arm_)]); o.tip([(232, 668), (322, 742), (372, 640)]); return 640
def B(o): bowl(o, 100, 452, 366, 700, 98); bowl(o, 100, 500, 0, 412, 108); o.bar(120, 0, 120, 700, W); return 552
def C(o): o.way([(560, 566), (392, 676), (190, 590), (106, 350), (190, 110), (392, 24), (566, 136)], [44, 58, 92, 116, 92, 58, 34]); o.tip([(520, 500), (590, 640), (596, 500)]); return 636
def D(o): bowl(o, 100, 600, 0, 700, 114, 52); o.bar(120, 0, 120, 700, W); return 664
def E(o): o.bar(120, 0, 120, 700, W); arm(o, 110, 470, 672, -1); arm(o, 110, 420, 360, 0); arm(o, 110, 490, 28, 1); return 548
def F(o): o.bar(120, 0, 120, 700, W); arm(o, 110, 476, 672, -1); arm(o, 110, 420, 352, 0); return 508
def G(o): o.way([(560, 580), (392, 676), (190, 590), (106, 350), (190, 110), (392, 24), (556, 104)], [40, 58, 92, 116, 92, 58, 60]); o.tip([(520, 510), (586, 646), (594, 510)]); o.bar(556, 40, 556, 330, 100, 4, 14); arm(o, 430, 620, 318, 0, 40); return 670
def H(o): o.bar(120, 0, 120, 700, W); o.bar(540, 0, 540, 700, W); o.bar(130, 360, 530, 360, N, 0); return 660
def I_(o): o.bar(120, 0, 120, 700, W, 18); return 240
def J(o): o.bar(246, 60, 246, 700, W, 0, 15); o.way([(250, 110), (190, 0), (60, -70), (-10, -50)], [108, 84, 52, 26]); return 356
def K(o): o.bar(120, 0, 120, 700, W); o.bar(150, 330, 510, 700, N, 0, 20); o.bar(232, 424, 560, 0, W, 0, 24); return 610
def L(o): o.bar(120, 0, 120, 700, W); arm(o, 110, 480, 28, 1); return 520
def M(o): o.bar(150, 700, 96, 0, 54, 10, 18); o.bar(140, 716, 400, 60, W, 0, 0); o.bar(660, 706, 392, 40, N, 0, 0); o.bar(652, 700, 706, 0, W, 10, 18); o.tip([(70, 700), (170, 736), (210, 640)]); o.tip([(340, 120), (396, -10), (450, 120)]); return 800
def N_(o): o.bar(116, 0, 116, 690, 54, 18, 0); o.bar(112, 716, 566, -6, W, 0, 0); o.bar(570, 0, 570, 700, 54, 0, 18); o.tip([(40, 700), (140, 738), (190, 640)]); return 686
def O(o): ring(o, 48, 652); return 700
def P(o): bowl(o, 100, 500, 306, 700, 108); o.bar(120, 0, 120, 700, W); return 536
def Q(o): ring(o, 48, 652); o.bar(360, 150, 668, -120, 84, 0, 18); return 700
def R(o): bowl(o, 100, 486, 336, 700, 106); o.bar(120, 0, 120, 700, W); o.bar(276, 366, 560, 0, W, 0, 24); return 602
def S(o): o.way([(452, 572), (296, 672), (124, 588), (136, 452), (400, 288), (430, 128), (262, 26), (70, 128)], [36, 56, 88, 106, 110, 92, 56, 36]); o.tip([(414, 512), (470, 640), (488, 516)]); o.tip([(36, 190), (52, 64), (110, 186)]); return 520
def T_(o): o.bar(290, 0, 290, 690, W, 18, 0); o.add([(24, 700), (556, 700), (580, 560), (520, 640), (60, 640), (0, 560)]); return 580
def U(o): o.way([(120, 640), (120, 230), (210, 70), (330, 22), (460, 70), (552, 230), (552, 640)], [W, W, 104, 58, 54, 54, 54]); o.bar(120, 400, 120, 700, W, 0, 15); o.bar(552, 400, 552, 700, 54, 0, 18); return 660
def V_(o): o.bar(84, 700, 330, 0, W, 22, 0); o.bar(556, 700, 322, 0, N, 20, 0); o.tip([(270, 90), (326, -42), (384, 100)]); return 636
def Wx(o): o.bar(84, 700, 290, 0, W, 22, 0); o.bar(470, 660, 284, 0, N, 0, 0); o.bar(450, 700, 650, 0, W, 12, 0); o.bar(862, 700, 644, 0, N, 20, 0); o.tip([(232, 90), (286, -42), (342, 100)]); o.tip([(592, 90), (646, -42), (702, 100)]); return 940
def X(o): o.bar(90, 700, 540, 0, W, 22, 24); o.bar(524, 700, 96, 0, N, 20, 20); return 630
def Y_(o): o.bar(84, 700, 312, 330, W, 22, 0); o.bar(550, 700, 306, 320, N, 20, 0); o.bar(308, 0, 308, 372, W, 18, 0); return 620
def Z(o): o.add([(60, 700), (520, 700), (520, 660), (490, 640), (110, 640), (50, 560)]); o.bar(462, 668, 112, 30, W, 0, 0); arm(o, 60, 530, 28, 1); return 580
def Enye(o): w = N_(o); o.way([(190, 800), (270, 846), (400, 794), (490, 846)], [30, 58, 58, 26]); return w

def d0(o): ring(o, 40, 520, side=104); return 560
def d1(o): o.bar(190, 0, 190, 690, 108, 18, 0); o.tip([(40, 560), (190, 716), (244, 700), (150, 560)]); return 350
def d2(o): o.way([(66, 552), (210, 676), (390, 600), (396, 470), (240, 260), (90, 60)], [40, 60, 92, 106, 80, 60]); arm(o, 60, 480, 34, 1, 64); return 530
def d3(o): o.add([(60, 700), (456, 700), (456, 660), (180, 636), (110, 640), (52, 566)]); o.way([(430, 668), (250, 430)], [54, 52]); o.way([(236, 420), (380, 380), (420, 230), (340, 60), (180, 20), (50, 110)], [44, 78, 110, 86, 56, 34]); return 510
def d4(o): o.bar(360, 0, 360, 700, 104, 16, 0); o.bar(340, 700, 60, 220, 52, 0, 0); o.bar(40, 206, 510, 206, 54, 0, 12); return 550
def d5(o): o.bar(110, 390, 130, 690, 54, 0, 0); o.add([(104, 700), (430, 700), (462, 760), (446, 628), (116, 628)]); o.way([(110, 400), (290, 430), (414, 340), (416, 180), (320, 50), (170, 20), (46, 110)], [44, 66, 96, 108, 84, 56, 34]); return 510
def d6(o): ring(o, 44, 500, -12, 430, 104, 52); o.way([(430, 690), (220, 590), (98, 360), (100, 200)], [28, 66, 102, 104]); return 540
def d7(o): o.add([(40, 700), (480, 700), (480, 660), (450, 630), (100, 630), (34, 556)]); o.bar(436, 668, 200, 0, 104, 0, 18); return 500
def d8(o): ring(o, 74, 466, 370, 712, 92, 50); ring(o, 44, 496, -12, 410, 104, 52); return 540
def d9(o): ring(o, 44, 500, 270, 712, 104, 52); o.way([(114, 10), (324, 110), (446, 340), (444, 500)], [28, 66, 102, 104]); return 540

def gem(o, x, y, r=66): r = o.w(r); o.add([(x - r, y), (x, y + r * 1.12), (x + r, y), (x, y - r * 1.12)])
def dot(o): gem(o, 100, 56); return 200
def comma(o): gem(o, 100, 56); o.add([(66, 40), (150, 50), (70, -130), (54, -120)]); return 200
def colon(o): gem(o, 100, 70); gem(o, 100, 400); return 200
def semi(o): comma(o); gem(o, 100, 400); return 200
def mid(o): gem(o, 100, 340); return 200
def bang(o): gem(o, 110, 56); o.add([(48, 700), (110, 716), (172, 700), (128, 200), (92, 200)]); return 220
def gnab(o): gem(o, 110, 644); o.add([(48, 0), (110, -16), (172, 0), (128, 500), (92, 500)]); return 220
def quest(o): gem(o, 214, 56); o.way([(40, 560), (190, 676), (360, 590), (360, 450), (214, 330), (212, 190)], [36, 60, 92, 100, 76, 34]); return 430
def tseuq(o): gem(o, 216, 644); o.way([(390, 140), (240, 24), (70, 110), (70, 250), (216, 370), (218, 510)], [36, 60, 92, 100, 76, 34]); return 430
def dash(o): o.bar(50, 320, 310, 320, 56, 10); return 360
def ndash(o): o.bar(50, 320, 510, 320, 50, 10); return 560
def plus(o): o.bar(50, 320, 410, 320, 62, 10); o.bar(230, 140, 230, 500, 62, 10); return 460
def slash(o): o.bar(60, -40, 330, 740, 58, 10); return 390
def apos(o): o.add([(60, 720), (150, 720), (112, 500), (90, 500)]); return 210
def quot(o): apos(o); o.add([(190, 720), (280, 720), (242, 500), (220, 500)]); return 340
def paren(o): o.way([(220, 780), (110, 560), (84, 320), (110, 80), (220, -120)], [22, 60, 78, 60, 22]); return 260
def nerap(o): o.way([(40, 780), (150, 560), (176, 320), (150, 80), (40, -120)], [22, 60, 78, 60, 22]); return 260
def times(o): o.bar(80, 170, 390, 480, 62, 10); o.bar(80, 480, 390, 170, 62, 10); return 470
def pct(o): ring(o, 30, 290, 390, 712, 66, 44); ring(o, 410, 670, -12, 310, 66, 44); o.bar(540, 740, 160, -40, 46, 8); return 700
def ell(o): gem(o, 100, 56); gem(o, 300, 56); gem(o, 500, 56); return 600

BASE = dict(A=A, B=B, C=C, D=D, E=E, F=F, G=G, H=H, I=I_, J=J, K=K, L=L, M=M, N=N_, O=O, P=P, Q=Q, R=R, S=S, T=T_, U=U, V=V_, W=Wx, X=X, Y=Y_, Z=Z)
def acute(f, x):
    def g(o): w = f(o); o.add([(x - 60, 760), (x + 20, 772), (x + 130, 930), (x + 20, 916)]); return w
    return g
def twodots(f, x):
    def g(o): w = f(o); gem(o, x - 110, 826, 58); gem(o, x + 110, 826, 58); return w
    return g
CAPS = {**BASE, 'Ñ': Enye, 'Á': acute(A, 320), 'É': acute(E, 270), 'Í': acute(I_, 110), 'Ó': acute(O, 350), 'Ú': acute(U, 330), 'Ü': twodots(U, 336)}
SIGNS = {'.': dot, ',': comma, ':': colon, ';': semi, '·': mid, '!': bang, '¡': gnab, '?': quest, '¿': tseuq, '-': dash, '–': ndash, '—': ndash, '+': plus, '/': slash, "'": apos, '’': apos, '"': quot, '(': paren, ')': nerap, '×': times, '%': pct, '…': ell, **{str(i): f for i, f in enumerate([d0, d1, d2, d3, d4, d5, d6, d7, d8, d9])}}

SIDE = 34
glyphs = {}  # char -> (advance, contours)
def make(ch, f, s=1.0):
    o = Pen(s); w = f(o) * s; b = SIDE * s ** 0.5; glyphs[ch] = (round(w + b * 2 - 34 * s), [[(round(x + b - 17 * s), round(y)) for x, y in c] for c in o.c])
for ch, f in CAPS.items(): make(ch, f); make(ch.lower(), f, 0.8)
for ch, f in SIGNS.items(): make(ch, f)
glyphs[' '] = (250, []); glyphs['\u00a0'] = (250, [])

KERN = {}
def pair(a, b, v):
    for x, s in ((a, 1), (a.lower(), 0.8)):
        for y in (b, b.lower()): KERN[(x, y)] = round(v * s)
for a, b, v in [('A', 'V', -82), ('V', 'A', -82), ('A', 'Y', -86), ('Y', 'A', -96), ('A', 'T', -80), ('T', 'A', -84), ('A', 'W', -64), ('W', 'A', -64), ('L', 'T', -92), ('L', 'Y', -92), ('L', 'V', -82), ('F', 'A', -84), ('P', 'A', -88), ('R', 'Y', -40), ('R', 'T', -30), ('R', 'V', -40), ('T', 'O', -34), ('O', 'T', -30), ('O', 'V', -30), ('V', 'O', -34), ('Y', 'O', -48), ('O', 'Y', -40), ('O', 'A', -34), ('A', 'O', -30), ('L', 'O', -30), ('D', 'A', -34), ('R', 'O', -20), ('A', 'C', -30), ('A', 'G', -30), ('K', 'O', -36), ('R', 'A', -10), ('L', 'A', 10), ('M', 'Y', -30), ('Y', 'T', 10)]: pair(a, b, v)


def ttf():
    pad = lambda b: b + b'\0' * (-len(b) % 4); chars = sorted(glyphs); n = len(chars) + 1; idx = {c: i + 1 for i, c in enumerate(chars)}
    def outline(cs):
        if not cs: return b'', (0, 0, 0, 0)
        p = [q for c in cs for q in c]; bb = (min(x for x, _ in p), min(y for _, y in p), max(x for x, _ in p), max(y for _, y in p)); e = -1; ends = []
        for c in cs: e += len(c); ends.append(e)
        xs, ys, px, py = [], [], 0, 0
        for x, y in p: xs.append(x - px); ys.append(y - py); px, py = x, y
        return pad(struct.pack('>h4h', len(cs), *bb) + struct.pack(f'>{len(ends)}HH', *ends, 0) + bytes([65] + [1] * (len(p) - 1)) + struct.pack(f'>{len(p) * 2}h', *xs, *ys)), bb   # bit 6: strokes overlap
    data = [outline([])] + [outline(glyphs[c][1]) for c in chars]; loca = [0]
    for d, _ in data: loca.append(loca[-1] + len(d))
    bbs = [b for d, b in data if d]; box = [min(b[0] for b in bbs), min(b[1] for b in bbs), max(b[2] for b in bbs), max(b[3] for b in bbs)]; codes = [ord(c) for c in chars] + [0xffff]; m = len(codes); r = 2 ** int(math.log2(m))
    sub = struct.pack(f'>7H{m}HH{m}H{m}H{m}H', 4, 16 + m * 8, 0, m * 2, r * 2, int(math.log2(r)), (m - r) * 2, *codes, 0, *codes, *[(i + 1 - c) & 0xffff if i < m - 1 else 1 for i, c in enumerate(codes)], *[0] * m)
    words = [(1, 'Vorna'), (2, 'Regular'), (3, 'Vorna 1'), (4, 'Vorna'), (5, 'Version 1.000'), (6, 'Vorna-Regular')]; at = 0; rec = blob = b''
    for i, t in words: b = t.encode('utf-16-be'); rec += struct.pack('>6H', 3, 1, 0x409, i, len(b), at); at += len(b); blob += b
    ks = sorted((idx[a], idx[b], v) for (a, b), v in KERN.items() if a in idx and b in idx); kr = 2 ** int(math.log2(len(ks))); kern = struct.pack('>4H', 0, 1, 0, 14 + len(ks) * 6) + struct.pack('>5H', 1, len(ks), kr * 6, int(math.log2(kr)), (len(ks) - kr) * 6) + b''.join(struct.pack('>HHh', *k) for k in ks)
    adv = [500] + [glyphs[c][0] for c in chars]
    T = {
        'OS/2': struct.pack('>H3hH11h', 4, 560, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, 50, 300, 0) + bytes(10) + struct.pack('>4I', 3, 0, 0, 0) + b'FMR ' + struct.pack('>3H3hHH', 0x40, 32, 0x2026, ASC, DESC, 0, ASC, -DESC) + struct.pack('>2I2h3H', 1, 0, 560, CAP, 0, 32, 2),
        'cmap': struct.pack('>4HI', 0, 1, 3, 1, 12) + sub, 'glyf': b''.join(d for d, _ in data),
        'head': struct.pack('>4I2H2q4h2H3h', 0x10000, 0x10000, 0, 0x5f0f3cf5, 3, EM, 0, 0, *box, 0, 8, 2, 1, 0),
        'hhea': struct.pack('>I3hH3h8hH', 0x10000, ASC, DESC, 0, max(adv), box[0], 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, n),
        'hmtx': b''.join(struct.pack('>Hh', a, b[0]) for a, (_, b) in zip(adv, data)), 'kern': kern, 'loca': struct.pack(f'>{len(loca)}I', *loca),
        'maxp': struct.pack('>I14H', 0x10000, n, max(sum(map(len, glyphs[c][1])) for c in chars), max(len(glyphs[c][1]) for c in chars), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0),
        'name': struct.pack('>3H', 0, len(words), 6 + len(words) * 12) + rec + blob, 'post': struct.pack('>I i 2h 5I', 0x30000, 0, -100, 50, 0, 0, 0, 0, 0)}
    check = lambda b: sum(struct.unpack(f'>{len(pad(b)) // 4}I', pad(b))) & 0xffffffff; k = len(T); near = 2 ** int(math.log2(k)); o = 12 + k * 16; d = body = b''; where = 0
    for t, b in T.items():
        if t == 'head': where = o
        d += struct.pack('>4s3I', t.encode(), check(b), o, len(b)); body += pad(b); o += len(pad(b))
    f = bytearray(struct.pack('>I4H', 0x10000, k, near * 16, int(math.log2(near)), (k - near) * 16) + d + body); struct.pack_into('>I', f, where + 8, (0xb1b0afba - check(bytes(f))) & 0xffffffff); return bytes(f)


if __name__ == '__main__': OUT.write_bytes(ttf()); print(OUT.name, OUT.stat().st_size, 'bytes', len(glyphs), 'glyphs')
