# Petit moteur de dessin isométrique au pixel près (2 pixels en largeur pour 1 en hauteur).
from math import floor, sqrt, hypot
from PIL import Image
import numpy as np

W, H, OX, OY = 640, 508, 304, 180
OUT = (34, 22, 30)


def rgb(c):
    if isinstance(c, str):
        return (int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16))
    return tuple(int(x) for x in c[:3])


def sh(c, f):
    r, g, b = rgb(c)
    if f < 1:  # ombres un peu violettes
        return (int(r * f), int(g * f * .97), int(min(255, b * f * 1.06)))
    k = f - 1
    return (int(r + (255 - r) * k), int(g + (255 - g) * k), int(b + (255 - b) * k * .8))


def mix(a, b, t):
    a, b = rgb(a), rgb(b)
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


def al(*a):
    v = 0
    for i, x in enumerate(a):
        v = v * 31 + int(x) * (73856093 if i % 2 == 0 else 19349663) + 1013
        v &= 0x7fffffff
    v = (v ^ (v >> 13)) * 1274126177 & 0x7fffffff
    return ((v ^ (v >> 16)) & 0xffff) / 65535


def P(u, v, z=0):
    return (OX + u - v, OY + (u + v) / 2 - z)


class Calque:
    def __init__(self, w=W, h=H):
        self.w, self.h = w, h
        self.im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.px = self.im.load()

    def p(self, x, y, c, a=255):
        x, y = int(x), int(y)
        if 0 <= x < self.w and 0 <= y < self.h and c is not None:
            self.px[x, y] = rgb(c) + (a,)


def contour(lay, col=OUT):
    a = np.array(lay.im)
    m = a[:, :, 3] > 0
    d = np.zeros_like(m)
    d[1:, :] |= m[:-1, :]
    d[:-1, :] |= m[1:, :]
    d[:, 1:] |= m[:, :-1]
    d[:, :-1] |= m[:, 1:]
    ring = d & ~m
    a[ring] = rgb(col) + (255,)
    lay.im = Image.fromarray(a)
    lay.px = lay.im.load()


def _bbox(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return max(0, floor(min(xs)) - 1), min(W, int(max(xs)) + 2), max(0, floor(min(ys)) - 1), min(H, int(max(ys)) + 2)


def fv(l, v, u0, u1, z0, z1, f):  # face dans le plan v = constante (pente qui descend à droite)
    x0, x1, y0, y1 = _bbox([P(u0, v, z0), P(u1, v, z0), P(u0, v, z1), P(u1, v, z1)])
    for y in range(y0, y1):
        for x in range(x0, x1):
            u = x + .5 - OX + v
            z = (u + v) / 2 - (y + .5 - OY)
            if u0 <= u < u1 and z0 <= z < z1:
                c = f(u, z)
                if c is not None:
                    l.p(x, y, c)


def fu(l, u, v0, v1, z0, z1, f):  # face dans le plan u = constante (pente qui descend à gauche)
    x0, x1, y0, y1 = _bbox([P(u, v0, z0), P(u, v1, z0), P(u, v0, z1), P(u, v1, z1)])
    for y in range(y0, y1):
        for x in range(x0, x1):
            v = u - (x + .5 - OX)
            z = (u + v) / 2 - (y + .5 - OY)
            if v0 <= v < v1 and z0 <= z < z1:
                c = f(v, z)
                if c is not None:
                    l.p(x, y, c)


def top(l, z, u0, u1, v0, v1, f):
    x0, x1, y0, y1 = _bbox([P(u0, v0, z), P(u1, v0, z), P(u0, v1, z), P(u1, v1, z)])
    for y in range(y0, y1):
        for x in range(x0, x1):
            dx = x + .5 - OX
            s = 2 * (y + .5 - OY + z)
            u, v = (s + dx) / 2, (s - dx) / 2
            if u0 <= u < u1 and v0 <= v < v1:
                c = f(u, v)
                if c is not None:
                    l.p(x, y, c)


# ---- volumes : une empreinte au sol (rectangle arrondi ou rond) montée de z0 à z1 ----
def rect(u0, u1, v0, v1, r=0):
    return ('r', u0, u1, v0, v1, r)


def rond(cu, cv, R):
    return ('c', cu, cv, R)


def _intervalle(fp, c):
    if fp[0] == 'c':
        _, cu, cv, R = fp
        a, b = c / 2 - cu, -c / 2 - cv
        B, C = 2 * (a + b), a * a + b * b - R * R
        D = B * B - 8 * C
        if D <= 0:
            return None
        return (2 * (-B - sqrt(D)) / 4, 2 * (-B + sqrt(D)) / 4)
    _, u0, u1, v0, v1, r = fp
    lo, hi = max(2 * u0 - c, 2 * v0 + c), min(2 * u1 - c, 2 * v1 + c)
    if hi <= lo:
        return None
    if r <= 0:
        return (lo, hi)

    def dedans(s):
        u, v = (s + c) / 2, (s - c) / 2
        return hypot(u - min(max(u, u0 + r), u1 - r), v - min(max(v, v0 + r), v1 - r)) <= r
    n = 48
    bons = [lo + (hi - lo) * i / n for i in range(n + 1) if dedans(lo + (hi - lo) * i / n)]
    if not bons:
        return None

    def bord(a, b):
        for _ in range(12):
            m = (a + b) / 2
            if dedans(m):
                a = m
            else:
                b = m
        return a
    return (bord(bons[0], lo), bord(bons[-1], hi))


def _face(fp, u, v):
    if fp[0] == 'c':
        nu, nv = u - fp[1], v - fp[2]
    else:
        _, u0, u1, v0, v1, r = fp
        if r <= 0:
            return 'R' if u >= u1 - .6 else 'L'
        nu, nv = u - min(max(u, u0 + r), u1 - r), v - min(max(v, v0 + r), v1 - r)
    if nu > 2.2 * nv:
        return 'R'
    if nv > 2.2 * nu:
        return 'L'
    return 'C'


def bloc(l, fp, z0, z1, col, dessus=None, cote=None, lis=True, tons=None):
    """col : couleur de base. dessus(u,v) et cote(face,u,v,z) peuvent ajouter des motifs."""
    t = tons or {'T': sh(col, 1.14), 'L': rgb(col), 'C': sh(col, .88), 'R': sh(col, .74)}
    for x in range(W):
        c = x + .5 - OX
        iv = _intervalle(fp, c)
        if not iv:
            continue
        smin, smax = iv
        ya, yb, yc = OY + smin / 2 - z1, OY + smax / 2 - z1, OY + smax / 2 - z0
        for y in range(floor(ya + .5), floor(yb + .5)):
            s = 2 * (y + .5 - OY + z1)
            u, v = (s + c) / 2, (s - c) / 2
            l.p(x, y, dessus(u, v) if dessus else t['T'])
        u, v = (smax + c) / 2, (smax - c) / 2
        f = _face(fp, u, v)
        y0, y1 = floor(yb + .5), floor(yc + .5)
        for y in range(y0, y1):
            z = smax / 2 - (y + .5 - OY)
            k = cote(f, u, v, z) if cote else t[f]
            if lis and y == y0 and z1 - z0 > 4:
                k = sh(k, 1.3)
            elif lis and y == y1 - 1 and z1 - z0 > 6:
                k = sh(k, .84)
            l.p(x, y, k)


def tour(l, cu, cv, profil, col, f=None):
    """objet tourné : liste de (z, rayon) du bas vers le haut."""
    for (za, ra), (zb, rb) in zip(profil, profil[1:]):
        for i in range(int(zb - za)):
            z = za + i
            r = ra + (rb - ra) * i / max(1, zb - za)
            dern = z >= profil[-1][0] - 1
            x0, x1 = floor(OX + cu - cv - r * 1.42) - 1, int(OX + cu - cv + r * 1.42) + 2
            for x in range(x0, x1):
                c = x + .5 - OX
                iv = _intervalle(rond(cu, cv, r), c)
                if not iv:
                    continue
                k = (c - (cu - cv)) / (r * 1.415)  # -1 à gauche, 1 à droite
                ton = sh(col, 1.28) if -.72 < k < -.45 else sh(col, 1.08) if k < -.1 else rgb(col) if k < .35 else sh(col, .84) if k < .7 else sh(col, .68)
                if f:
                    ton = f(k, z, ton)
                ys = OY + (iv[0] / 2 - z), OY + (iv[1] / 2 - z)
                # tout le disque, pas seulement son bord : sinon un objet qui se resserre laisse des trous
                for y in range(floor(ys[0] + .5), floor(ys[1] - .5)):
                    l.p(x, y, ton)
                if dern:
                    for y in range(floor(ys[0] + .5), floor(ys[1] + .5)):
                        l.p(x, y, sh(col, 1.16))
                l.p(x, floor(ys[1] - .5), ton)
                l.p(x, floor(ys[1] - .5) + 1, ton)


# ---- formes à plat (feuilles, personnages, petits objets) ----
def dans_poly(pts, x, y):
    n, ok = len(pts), False
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            ok = not ok
        j = i
    return ok


def poly(l, pts, col):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    for y in range(floor(min(ys)), int(max(ys)) + 1):
        for x in range(floor(min(xs)), int(max(xs)) + 1):
            if dans_poly(pts, x + .5, y + .5):
                l.p(x, y, col(x, y) if callable(col) else col)


def ligne(l, a, b, col):
    (x0, y0), (x1, y1) = a, b
    n = int(max(abs(x1 - x0), abs(y1 - y0))) or 1
    for i in range(n + 1):
        l.p(floor(x0 + (x1 - x0) * i / n + .5), floor(y0 + (y1 - y0) * i / n + .5), col)


def masque(w, h, forme):
    """forme : liste de points (polygone) ou ('e', cx, cy, a, b, exposant)."""
    m = np.zeros((h, w), bool)
    if forme and forme[0] == 'e':
        _, cx, cy, a, b, n = forme
        yy, xx = np.mgrid[0:h, 0:w] + .5
        return (np.abs((xx - cx) / a) ** n + np.abs((yy - cy) / b) ** n) <= 1
    for y in range(h):
        for x in range(w):
            if dans_poly(forme, x + .5, y + .5):
                m[y, x] = True
    return m


def piece(l, forme, col, ombre=3, clair=2, trait=None, bord=True, motif=None):
    """une partie de personnage : aplat, ombre à droite, reflet en haut à gauche, contour."""
    m = masque(l.w, l.h, forme) if not isinstance(forme, np.ndarray) else forme
    base, om, lu = rgb(col), sh(col, .72), sh(col, 1.2)
    ring = trait or mix(col, OUT, .72)

    def d(x, y):
        return 0 <= x < l.w and 0 <= y < l.h and m[y, x]
    ys, xs = np.nonzero(m)
    if bord:
        for y, x in zip(ys, xs):
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if not d(x + dx, y + dy):
                    l.p(x + dx, y + dy, ring)
    for y, x in zip(ys, xs):
        k, f = base, 1
        if motif:
            k = rgb(motif(x, y) or col)
        if ombre and (not d(x + ombre, y) or not d(x + ombre // 2 + 1, y + ombre // 2 + 1)):
            k = sh(k, .72) if motif else om
        elif clair and (not d(x - clair, y - 1) or not d(x, y - clair)):
            k = sh(k, 1.2) if motif else lu
        l.p(x, y, k)
