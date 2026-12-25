from math import floor, sqrt, hypot, sin, cos, pi
from PIL import Image
import pix

U, V, HM, MZ = 480, 440, 250, 126
pix.OX, pix.OY = V + 20, HM + 26
pix.W, pix.H = V + U + 40, pix.OY + (U + V) // 2 + 30
from pix import *  # noqa: E402  (les dimensions doivent être fixées avant)
from avatar import avatar, FAMILLE, hasard  # noqa: E402

fond = Image.new('RGBA', (W, H), (22, 24, 34, 255))


def neuf():
    return Calque(W, H)


def poser(l, col=OUT, trait=True):
    if trait:
        contour(l, col)
    fond.alpha_composite(l.im)


def boite(u0, u1, v0, v1, z0, z1, col, r=0, trait=OUT, **k):
    l = neuf()
    bloc(l, rect(u0, u1, v0, v1, r), z0, z1, col, **k)
    poser(l, trait)


def cyl(cu, cv, R, z0, z1, col, trait=OUT, **k):
    l = neuf()
    bloc(l, rond(cu, cv, R), z0, z1, col, **k)
    poser(l, trait)


def toit(cu, cv, z, prof, col, f=None, trait=OUT):
    l = neuf()
    tour(l, cu, cv, [(z + a, r) for a, r in prof], col, f)
    poser(l, trait)


def ombrer(forme, z=0.6, f=(.74, .70, .82), bornes=(0, 480, 0, 440)):
    px = fond.load()
    u0, u1, v0, v1 = bornes
    x0, x1 = max(0, int(OX + u0 - v1) - 2), min(W, int(OX + u1 - v0) + 2)
    y0, y1 = max(0, int(OY + (u0 + v0) / 2 - z) - 2), min(H, int(OY + (u1 + v1) / 2 - z) + 2)
    for y in range(y0, y1):
        for x in range(x0, x1):
            dx = x + .5 - OX
            s = 2 * (y + .5 - OY + z)
            u, v = (s + dx) / 2, (s - dx) / 2
            if u0 <= u < u1 and v0 <= v < v1 and forme(u, v):
                r, g, b, a = px[x, y]
                px[x, y] = (int(r * f[0]), int(g * f[1]), int(b * f[2]), a)


def ombre(u0, u1, v0, v1, z=0.6, d=5, r=6):
    u0, u1, v0, v1 = u0 + d, u1 + d, v0 + d, v1 + d
    ombrer(lambda u, v: hypot(u - min(max(u, u0 + r), u1 - r), v - min(max(v, v0 + r), v1 - r)) <= r, z, bornes=(u0, u1, v0, v1))


# ------------------------------------------------------------------ murs et sol
def papier(a, z, gauche):
    f = .9 if gauche else 1
    if z >= HM - 10:
        return sh('#fbf3e2', f) if z >= HM - 4 else sh('#d9cbb0', f) if z >= HM - 7 else sh('#efe3ca', f)
    if MZ - 10 <= z < MZ:
        return sh('#8a5530', f) if z >= MZ - 2 or z < MZ - 8 else sh('#a5673a', f)
    bas = z < MZ
    base_z = z if bas else z - MZ
    if base_z < 7:
        return sh('#8a5530', f * (1.16 if base_z >= 5 else .9))
    if 40 <= base_z < 45:
        return sh('#fbf3e2', f) if base_z >= 43 else sh('#c9b794', f)
    if base_z < 40:
        q = a % 40
        lam = '#efe2c4' if bas else '#e9d8c8'
        if 6 <= q < 34 and 12 <= base_z < 35:
            if base_z >= 33 or q < 8:
                return sh(lam, f * .84)
            if base_z < 14 or q >= 32:
                return sh(lam, f * 1.2)
        return sh(lam, f)
    q = a % 22
    mur, clair, motif = ('#7fa7b0', '#92b8bf', '#a9c9c6') if bas else ('#b06a70', '#bd7a7c', '#d39a94')
    if q < 2:
        return sh(clair, f)
    if 10 <= q < 14 and abs((z % 18) - 9) <= 3 - abs(q - 12):
        return sh(motif, f)
    return sh(mur, f * (.95 if q >= 20 else 1))


def parquet(u, v):
    r = int(v // 13)
    a = u + al(r, 7) * 70
    t = int(a // 62)
    base = ['#c98a4f', '#bf8047', '#d29458', '#c4854b'][int(al(r, t, 3) * 4) % 4]
    if v % 13 < 1.1 or a % 62 < 1.1:
        return rgb('#8d5733')
    if v % 13 < 2.2:
        return sh(base, 1.17)
    g = al(int(a // 7), int(v // 3), r)
    return sh(base, .9) if g < .07 else sh(base, 1.1) if g > .955 else rgb(base)


def carrelage(u, v):
    if u % 24 < 1.2 or v % 24 < 1.2:
        return rgb('#a89c8c')
    if (int(u // 24) + int(v // 24)) % 2:
        return rgb('#c9765a') if (u % 24) > 3 and (v % 24) > 3 else rgb('#dc8a6c')
    return rgb('#f0e4cc') if (u % 24) > 3 and (v % 24) > 3 else rgb('#fbf3e0')


def structure():
    l = neuf()
    fv(l, 0, 0, U, 0, HM, lambda u, z: papier(u, z, False))
    fu(l, 0, 0, V, 0, HM, lambda v, z: papier(v, z, True))
    top(l, HM, -10, 0, -10, V, lambda u, v: rgb('#f6ecd6'))
    top(l, HM, 0, U, -10, 0, lambda u, v: rgb('#f6ecd6'))
    fv(l, V, -10, 0, -12, HM, lambda u, z: rgb('#b9a98a'))
    fu(l, U, -10, 0, -12, HM, lambda v, z: rgb('#9d8d70'))
    poser(l)
    l = neuf()
    top(l, 0, 0, U, 0, V, lambda u, v: carrelage(u, v) if u < 118 and v < 300 else parquet(u, v))
    fv(l, V, 0, U, -13, 0, lambda u, z: rgb('#8a5530') if z >= -4 else rgb('#6e4125'))
    fu(l, U, 0, V, -13, 0, lambda v, z: rgb('#744527') if z >= -4 else rgb('#59331d'))
    poser(l)
    ombrer(lambda u, v: u < 7 or v < 7, 0, (.82, .79, .87))


def tapis(u0, u1, v0, v1, fonds='#a8323e', bord='#7c2430', centre='#2f5670', z=1.5):
    def f(u, v):
        d = min(u - u0, u1 - u, v - v0, v1 - v)
        if d < 2:
            return rgb(bord)
        if d < 8:
            return rgb('#e8bd6c') if (int((u + v) // 4) % 2 or d < 4 or d >= 6) else rgb(fonds)
        if d < 11:
            return rgb(bord)
        if d < 19:
            q = ((u - u0) % 14) - 7, ((v - v0) % 14) - 7
            return rgb('#f0d091') if abs(q[0]) + abs(q[1]) < 4 else rgb(centre)
        if d < 21:
            return rgb('#e8bd6c')
        cu, cv = (u0 + u1) / 2, (v0 + v1) / 2
        m = abs(u - cu) / 1.15 + abs(v - cv)
        if m < 14:
            return rgb('#f0d091') if m < 7 else rgb(centre)
        if m < 36:
            return rgb('#e8bd6c') if 29 <= m < 32 else sh(fonds, 1.14)
        if m < 40:
            return rgb('#f0d091')
        q = ((u + 2) % 20) - 10, (v % 20) - 10
        return sh(fonds, 1.28) if abs(q[0]) + abs(q[1]) < 4 else rgb(fonds)
    l = neuf()
    top(l, z, u0, u1, v0, v1, f)
    poser(l, (70, 24, 34))


# ------------------------------------------------------------------ fenêtres, cadres
def haute_fenetre(u0, u1, z0, z1, lune=False):
    l = neuf()

    def vue(u, z):
        du, dz, lg, h = u - u0, z - z0, u1 - u0, z1 - z0
        ciel = ['#1d2c5c', '#27407a', '#355a99', '#4a78b8']
        i = max(0, min(3, int((z1 - z) // (h / 4.5))))
        c = rgb(ciel[i])
        if i < 3 and (z1 - z) % (h / 4.5) > h / 4.5 - 5 and (int(u) + int(z)) % 2:
            c = rgb(ciel[i + 1])
        if lune and hypot(du - lg * .7, dz - h * .8) < 9 and hypot(du - lg * .7 - 5, dz - h * .8 - 4) > 7:
            c = rgb('#fdf3c4')
        if al(int(du // 3), int(dz // 3), u0) > .965:
            c = rgb('#ffffff')
        h1 = h * .3 + 9 * sin(du / 17 + u0)
        h2 = h * .16 + 6 * sin(du / 11 + 2)
        if dz < h1:
            c = rgb('#b9cdf0') if dz < h1 - 2 else rgb('#dfe9ff')
        for sx, sh_ in ((lg * .22, h * .42), (lg * .48, h * .3), (lg * .82, h * .5)):
            if dz > h * .1 and sh_ + 6 - dz >= 0 and abs(du - sx) < (sh_ + 6 - dz) * .2 * (1 + .4 * ((int(dz) % 9) < 3)):
                c = rgb('#1f4a48') if du < sx else rgb('#163a3c')
        if dz < h2:
            c = rgb('#eef4ff') if dz >= h2 - 2 else rgb('#d3e0f8')
        return c
    fv(l, 2, u0, u1, z0, z1, vue)
    poser(l, (60, 40, 30))
    m = (u0 + u1) // 2
    for a, b, c, d in ((u0 - 5, u1 + 5, z0 - 5, z0), (u0 - 5, u1 + 5, z1, z1 + 5), (u0 - 5, u0, z0, z1), (u1, u1 + 5, z0, z1)) + (((m - 2, m + 2, z0, z1),) if u1 - u0 > 32 else ()) + tuple((u0, u1, z0 + (z1 - z0) * k // 3, z0 + (z1 - z0) * k // 3 + 4) for k in (1, 2)):
        boite(a, b, 0, 5, c, d, '#f4ead4', trait=(74, 50, 40))
    boite(u0 - 8, u1 + 8, 0, 10, z0 - 10, z0 - 5, '#fbf3e2')


def rideau(a, b, z0, z1):
    l = neuf()

    def pli(u, z):
        if z0 + (z1 - z0) * .3 <= z < z0 + (z1 - z0) * .3 + 7:
            return rgb('#f0c062')
        q = (u - a + 2 * sin(z / 15)) % 7
        return rgb('#d4545a') if q < 2 else rgb('#b83e45') if q < 4.5 else rgb('#8c2830')
    fv(l, 8, a, b, z0, z1, pli)
    poser(l)


def tableau(plan, c, a0, a1, z0, z1, dessin, bois='#8a5530'):
    l = neuf()
    f = fv if plan == 'v' else fu

    def toile(a, z):
        if a - a0 < 4 or a1 - a < 4 or z - z0 < 4 or z1 - z < 4:
            return sh(bois, 1.3) if (z1 - z < 2 or a - a0 < 2) else rgb(bois)
        du = (a - a0 - 4) / (a1 - a0 - 8)
        du = du if plan == 'v' else 1 - du
        return rgb(dessin(du, (z - z0 - 4) / (z1 - z0 - 8)))
    f(l, c, a0, a1, z0, z1, toile)
    poser(l)


def montagne(u, z):
    if z < .28:
        return '#5f9e58' if z < .2 else '#77b566'
    if z < .28 + .55 * (1 - abs(u - .42) / .42):
        return '#eef4ff' if z > .62 else '#6d7ea8'
    if z < .28 + .35 * (1 - abs(u - .78) / .3):
        return '#8b9bc4'
    return '#ffe27a' if hypot(u - .82, z - .8) < .11 else '#a9d6f4'


def coeur(u, z):
    x, y = (u - .5) * 2.6, (z - .45) * 2.6
    if (x * x + y * y - .7) ** 3 - x * x * y * y * y < 0:
        return '#e0475a' if x > -.2 else '#f0707e'
    return '#f6e7c4'


def famille_photo(u, z):
    for cx, h, c in ((.2, .5, '#3f66a8'), (.45, .62, '#4f9155'), (.68, .55, '#cc5f86'), (.86, .4, '#3fa894')):
        if hypot((u - cx) * 1.5, z - h) < .13:
            return '#e9b18c'
        if abs(u - cx) < .11 and z < h - .1:
            return c
    return '#f2d9a4' if z > .25 else '#c99a62'


def soleil(u, z):
    d = hypot(u - .5, z - .34)
    if z < .3:
        return '#2f6f8f' if int(z * 30) % 2 else '#3f86a8'
    return '#ffd35a' if d < .24 else '#f59a52' if z < .55 else '#e86a62' if z < .78 else '#9a5a8c'


# ------------------------------------------------------------------ cheminée
def brique(base, c_joint='#d8c4ac', H_=9, L_=20):
    def f(face, u, v, z):
        a = v if face == 'R' else u
        r = int(z // H_)
        col = sh(base, .86 + .28 * al(int((a + (r % 2) * L_ // 2) // L_), r, int(sum(rgb(base)))))
        if face == 'L':
            col = sh(col, 1.1)
        if z % H_ < 1.3 or (a + (r % 2) * L_ // 2) % L_ < 1.3:
            return sh(c_joint, .72 if face == 'R' else .84)
        return sh(col, 1.14) if z % H_ >= H_ - 1.5 else col
    return f


PIERRE = '#a89c98'


def cheminee():
    boite(334, 418, 0, 18, 80, HM + 4, PIERRE, cote=brique(PIERRE), dessus=lambda u, v: rgb('#d8ccc4'))
    boite(322, 430, 0, 32, 0, 72, PIERRE, cote=brique(PIERRE, L_=22))
    boite(316, 436, 0, 40, 72, 82, '#8a5030', r=2)
    l = neuf()

    def atre(u, z):
        cu, demi = 376, 33
        haut = 52 if abs(u - cu) < demi - 14 else 52 - (abs(u - cu) - (demi - 14)) ** 2 / 14
        if abs(u - cu) >= demi or z >= haut or z < 3:
            return None
        if abs(u - cu) >= demi - 3 or z >= haut - 3:
            return rgb('#4a2a22')
        lueur = hypot((u - cu) / 1.4, z - 6)
        c = rgb('#1c0f14')
        if lueur < 26:
            c = rgb('#4a1c18')
        elif lueur < 32 and (int(u) + int(z)) % 2:
            c = rgb('#4a1c18')
        for fc, h, lg in ((360, 27, 9), (376, 45, 12), (392, 30, 9), (368, 36, 8), (385, 38, 8)):
            t = (z - 8) / h
            if 0 <= t < 1:
                d = abs(u - fc - 4 * sin(t * 5 + fc) * t)
                w = lg * (1 - t) ** .7 * (.55 + min(1, t * 4) * .45)
                if d < w:
                    c = rgb('#e8481c') if c[0] < 232 else c
                    if d < w * .66 and t < .78:
                        c = rgb('#ff8c24')
                    if d < w * .42 and t < .52:
                        c = rgb('#ffc93a')
                    if d < w * .2 and t < .3:
                        c = rgb('#fff2a8')
        return c
    fv(l, 32.5, 342, 410, 0, 56, atre)
    poser(l, (48, 24, 22))
    for u0, u1, z in ((352, 400, 4), (360, 392, 10)):
        boite(u0, u1, 33, 40, z - 2, z + 4, '#7a4a28', r=3, dessus=lambda u, v: rgb('#96602f'))
    boite(316, 436, 32, 56, 0, 6, '#b4acaa', r=2)
    # chaussettes de Noël
    for u, col in ((329, '#d4343e'), (414, '#2f8a4c')):
        l = neuf()
        x, y = P(u, 41, 71)
        piece(l, [(x - 4, y), (x + 5, y + 4), (x + 5, y + 17), (x + 11, y + 21), (x + 9, y + 26), (x - 2, y + 22), (x - 4, y + 18)], col, 2, 1)
        piece(l, [(x - 5, y - 1), (x + 6, y + 4), (x + 6, y + 9), (x - 5, y + 4)], '#f8f6fc', 1, 0)
        fond.alpha_composite(l.im)
    # couronne de Noël sur le conduit
    l = neuf()
    x, y = P(376, 18.5, 168)
    for i in range(20):
        a = i / 20 * 2 * pi
        piece(l, ('e', x + cos(a) * 17, y + sin(a) * 19 + cos(a) * 3, 6, 6, 2), ['#2f8a4c', '#3fa25c', '#27703e'][i % 3], 2, 1, trait=(20, 56, 40))
    for i in (1, 5, 9, 13, 17):
        a = i / 20 * 2 * pi
        piece(l, ('e', x + cos(a) * 17, y + sin(a) * 19 + cos(a) * 3, 2.6, 2.6, 2), '#e0475a', 1, 1)
    for d in (-1, 1):
        piece(l, [(x, y + 19), (x + d * 10, y + 14), (x + d * 11, y + 23), (x + d * 3, y + 22), (x + d * 8, y + 34), (x + d * 2, y + 31)], '#c4343e', 1, 1)
    fond.alpha_composite(l.im)
    # tablette : horloge, bougies
    boite(367, 385, 24, 36, 82, 104, '#6b3f22', r=2)
    l = neuf()
    fv(l, 36.5, 369, 383, 85, 101, lambda u, z: rgb('#3a2a2a') if (abs(u - 376) < 1 and 93 < z < 99) or (abs(z - 93) < 1 and 376 < u < 381) else rgb('#fbf3e2') if hypot(u - 376, z - 93) < 6.5 else rgb('#e8bd5c') if hypot(u - 376, z - 93) < 8 else None)
    fond.alpha_composite(l.im)
    for u, h in ((330, 20), (340, 13), (422, 17)):
        cyl(u, 24, 3.6, 82, 82 + h, '#f2ead6')
        l = neuf()
        x, y = P(u, 24, 86 + h)
        piece(l, [(x, y - 7), (x + 3, y - 1), (x + 2, y + 3), (x - 2, y + 3), (x - 3, y - 1)], '#ffb02e', 1, 1, trait=(190, 80, 30))
        l.p(x, y, '#fff2a8')
        fond.alpha_composite(l.im)


# ------------------------------------------------------------------ plantes, objets
def feuille(l, x, y, ang, lg, ep, col):
    ca, sa = cos(ang), -sin(ang)
    pts = []
    for t, w in ((0, .1), (.18, .7), (.42, 1), (.68, .8), (.88, .42), (1, 0)):
        pts.append((x + ca * lg * t - sa * ep * w, y + sa * lg * t + ca * ep * w + lg * .16 * t * t))
    for t, w in ((.88, .42), (.68, .8), (.42, 1), (.18, .7), (0, .1)):
        pts.append((x + ca * lg * t + sa * ep * w, y + sa * lg * t - ca * ep * w + lg * .16 * t * t))
    piece(l, pts, col, 2, 1, trait=(24, 62, 40))
    for i in range(2, int(lg * .8)):
        t = i / lg
        l.p(x + ca * i, y + sa * i + lg * .16 * t * t, sh(col, 1.35))


def plante(u, v, r=12, h=24, taille=1.0, col='#c96f46', graine=1, z=0):
    toit(u, v, z, [(0, r * .7), (h - 5, r), (h - 4, r * 1.14), (h, r * 1.14)], col)
    l = neuf()
    top(l, z + h + .4, u - r, u + r, v - r, v + r, lambda a, b: rgb('#4a3020') if hypot(a - u, b - v) < r * .86 else None)
    poser(l)
    x, y = P(u, v, z + h)
    n = 13
    ordre = sorted(range(n), key=lambda i: sin((i + .5) / n * 2 * pi + graine))
    for i in ordre:
        a = (i + .5) / n * pi * 1.35 - pi * .175 + (al(i, graine) - .5) * .3
        lg = (24 + al(i, graine, 3) * 20) * taille
        l = neuf()
        feuille(l, x + cos(a) * 3, y - 2 - al(i, graine, 7) * 9 * taille, a, lg, (6.5 + al(i, graine, 9) * 2.5) * taille, ['#3f9a4c', '#57b457', '#2f8245'][(i + graine) % 3])
        fond.alpha_composite(l.im)


def carafe(u, v, z):
    toit(u, v, z, [(0, 6), (4, 8), (13, 7.5), (17, 4.5), (21, 4.5), (23, 5.5)], '#a9dcf2', lambda k, zz, c: rgb('#6fbfe8') if zz < z + 13 and -.4 < k < .75 else rgb('#f4fdff') if -.72 < k < -.45 else c, (50, 84, 120))
    l = neuf()
    x, y = P(u, v, z + 19)
    for q in ((8, -2), (10, -1), (11, 1), (11, 3), (10, 5), (9, 6), (7, 7)):
        l.p(x + q[0], y + q[1], '#e8f8ff')
        l.p(x + q[0], y + q[1] + 1, '#bfe4f6')
    poser(l, (50, 84, 120))


def verre(u, v, z):
    toit(u, v, z, [(0, 3.2), (10, 4.2)], '#cfeefb', lambda k, zz, c: rgb('#7cc6ea') if zz < z + 6 else c, (50, 84, 120))


def tasse(u, v, z, col='#d4545a'):
    cyl(u, v, 4, z, z + 8, col)


def fruits(u, v, z):
    toit(u, v, z, [(0, 6), (3, 11), (7, 13)], '#f4ead4')
    for du, dv, dz, c in ((-4, -3, 10, '#e0475a'), (5, -2, 10, '#f29a2e'), (0, 4, 9, '#8cc04a'), (1, -1, 15, '#f29a2e')):
        l = neuf()
        x, y = P(u + du, v + dv, z + dz)
        piece(l, ('e', x, y, 4.4, 4.4, 2.1), c, 2, 1)
        l.p(x - 2, y - 2, '#fff2d0')
        poser(l)


def table(u0, u1, v0, v1, z, col='#b9794a', pieds='#7e4a25', r=4, ep=6, z0=0):
    for u, v in ((u0 + 3, v0 + 3), (u1 - 9, v0 + 3), (u0 + 3, v1 - 9), (u1 - 9, v1 - 9)):
        boite(u, u + 6, v, v + 6, z0 + 1, z0 + z - ep + 1, pieds)
    boite(u0, u1, v0, v1, z0 + z - ep, z0 + z, col, r=r, dessus=lambda u, v: sh(col, 1.1) if (v % 15 > 1 and al(int(u // 9), int(v // 3)) > .08) else sh(col, .94))


def assis(spec, u, v, z, vers='u'):
    im, a = avatar(spec, 'assis', vers == 'v')
    x, y = P(u, v, z + 3)
    fond.alpha_composite(im, (int(x - a[0]), int(y - a[1])))


def debout(spec, u, v, z=0, miroir=False, ombre_=True):
    if ombre_:
        ombrer(lambda a, b: hypot(a - u - 2, b - v - 2) < 12, z + 1.6, (.76, .72, .82), (u - 14, u + 16, v - 14, v + 16))
    im, a = avatar(spec, 'debout', miroir)
    x, y = P(u, v, z)
    fond.alpha_composite(im, (int(x - a[0]), int(y - a[1])))


# ------------------------------------------------------------------ canapés et sièges
def canape_u(u0, v0, v1, col, gens, z0=0):
    """canapé dos au fond gauche, on regarde vers la droite. gens : liste (spec ou None) par place."""
    n = len(gens)
    larg = (v1 - v0 - 28) / n
    for u, v in ((u0 + 40, v0 + 4), (u0 + 40, v1 - 12)):
        boite(u, u + 8, v, v + 8, z0, z0 + 6, '#5a3820')
    boite(u0, u0 + 16, v0 + 6, v1 - 6, z0 + 5, z0 + 60, col, r=6)
    boite(u0 + 14, u0 + 52, v0 + 6, v1 - 6, z0 + 5, z0 + 22, sh(col, .84), r=3)
    for i in range(n):
        a = v0 + 14 + i * larg
        boite(u0 + 14, u0 + 24, a + 1, a + larg - 2, z0 + 30, z0 + 54, sh(col, 1.1), r=4)
        boite(u0 + 16, u0 + 54, a, a + larg - 1, z0 + 21, z0 + 30, sh(col, 1.1), r=6)
    boite(u0 + 2, u0 + 56, v0, v0 + 14, z0 + 5, z0 + 42, col, r=6)
    for i, g in enumerate(gens):
        if g:
            assis(g, u0 + 34, v0 + 14 + (i + .5) * larg, z0 + 30, 'u')
    boite(u0 + 2, u0 + 56, v1 - 14, v1, z0 + 5, z0 + 42, col, r=6)


def canape_v(u0, u1, v0, col, gens, z0=0):
    n = len(gens)
    larg = (u1 - u0 - 28) / n
    for u, v in ((u0 + 4, v0 + 40), (u1 - 12, v0 + 40)):
        boite(u, u + 8, v, v + 8, z0, z0 + 6, '#5a3820')
    boite(u0 + 6, u1 - 6, v0, v0 + 16, z0 + 5, z0 + 60, col, r=6)
    boite(u0 + 6, u1 - 6, v0 + 14, v0 + 52, z0 + 5, z0 + 22, sh(col, .84), r=3)
    for i in range(n):
        a = u0 + 14 + i * larg
        boite(a + 1, a + larg - 2, v0 + 14, v0 + 24, z0 + 30, z0 + 54, sh(col, 1.1), r=4)
        boite(a, a + larg - 1, v0 + 16, v0 + 54, z0 + 21, z0 + 30, sh(col, 1.1), r=6)
    boite(u0, u0 + 14, v0 + 2, v0 + 56, z0 + 5, z0 + 42, col, r=6)
    for i, g in enumerate(gens):
        if g:
            assis(g, u0 + 14 + (i + .5) * larg, v0 + 34, z0 + 30, 'v')
    boite(u1 - 14, u1, v0 + 2, v0 + 56, z0 + 5, z0 + 42, col, r=6)


def fauteuil_v(u0, v0, col, g, z0=0):
    canape_v(u0, u0 + 66, v0, col, [g], z0)


def chaise_u(u, v, g, col='#8a5530', z0=0):
    for du, dv in ((0, 0), (22, 0), (0, 22), (22, 22)):
        boite(u + du, u + du + 4, v + dv, v + dv + 4, z0, z0 + 24, sh(col, .85))
    boite(u - 1, u + 4, v - 1, v + 27, z0 + 24, z0 + 60, col, r=2)
    boite(u, u + 27, v, v + 26, z0 + 22, z0 + 28, sh(col, 1.2), r=3)
    if g:
        assis(g, u + 14, v + 13, z0 + 28, 'u')


def chaise_v(u, v, g, col='#8a5530', z0=0):
    for du, dv in ((0, 0), (22, 0), (0, 22), (22, 22)):
        boite(u + du, u + du + 4, v + dv, v + dv + 4, z0, z0 + 24, sh(col, .85))
    boite(u - 1, u + 27, v - 1, v + 4, z0 + 24, z0 + 60, col, r=2)
    boite(u, u + 26, v, v + 27, z0 + 22, z0 + 28, sh(col, 1.2), r=3)
    if g:
        assis(g, u + 13, v + 14, z0 + 28, 'v')


def pouf(u, v, col, g, z0=0):
    toit(u, v, z0, [(0, 17), (6, 21), (16, 19), (21, 13), (23, 9)], col)
    if g:
        assis(g, u, v, z0 + 24, 'u')


def tabouret(u, v, g, col='#3fa894', z0=0):
    cyl(u, v, 9, z0, z0 + 3, '#3a3f52')
    cyl(u, v, 2.6, z0 + 3, z0 + 30, '#575a72')
    cyl(u, v, 12, z0 + 30, z0 + 37, col)
    if g:
        assis(g, u, v, z0 + 37, 'u')


# ------------------------------------------------------------------ sapin, aquarium, piano, baby-foot
def sapin(u, v, k=1.45):
    toit(u, v, 0, [(0, 12), (17, 15), (20, 16)], '#b8433f')
    boite(u - 4, u + 4, v - 4, v + 4, 18, 32, '#6b4326')
    x, y = P(u, v, 0)
    for base, haut, demi in ((22, 56, 32), (40, 74, 28), (59, 93, 22), (78, 114, 16)):
        base, haut, demi = base * k, haut * k, demi * k
        l = neuf()
        yb, yh = y - base, y - haut
        pts = [(x, yh), (x + demi * .45, yh + (yb - yh) * .55), (x + demi * .34, yh + (yb - yh) * .55), (x + demi, yb)]
        for i in range(1, 10):
            pts.append((x + demi - 2 * demi * i / 10, yb + (8 if i % 2 else 1)))
        pts += [(x - demi, yb), (x - demi * .34, yh + (yb - yh) * .55), (x - demi * .45, yh + (yb - yh) * .55)]
        piece(l, pts, '#2f8a4c', 9, 5, trait=(20, 56, 40))
        for i in range(60):
            px_, py_ = x + (al(i, base) - .5) * demi * 1.7, yb - al(i, base, 2) * (yb - yh) * .8
            if l.px[int(px_), int(py_)][3]:
                l.p(px_, py_, '#44a85c')
                l.p(px_ + 1, py_ - 1, '#44a85c')
        fond.alpha_composite(l.im)
        for i, t in enumerate((-.7, -.36, 0, .34, .68)):
            b = neuf()
            bx, by = x + demi * t, yb - 4 - (1 - abs(t)) * 9 - (i % 2) * 5
            piece(b, ('e', bx, by, 4, 4, 2.1), ['#e0475a', '#ffc93a', '#5aa7e0', '#f4f1f8'][(i + int(base)) % 4], 1, 1)
            b.p(bx - 2, by - 2, '#ffffff')
            fond.alpha_composite(b.im)
    l = neuf()
    cy_ = y - 118 * k
    etoile = [(x + cos(-pi / 2 + i * pi / 5) * (13 if i % 2 == 0 else 5.6), cy_ + sin(-pi / 2 + i * pi / 5) * (13 if i % 2 == 0 else 5.6)) for i in range(10)]
    piece(l, etoile, '#ffd34a', 2, 2, trait=(150, 90, 20))
    fond.alpha_composite(l.im)


def cadeau(u, v, c, h, ruban):
    boite(u, u + c, v, v + c, 0, h, ruban[0])
    l = neuf()
    m = c / 2
    top(l, h + .5, u + m - 2, u + m + 2, v, v + c, lambda a, b: rgb(ruban[1]))
    top(l, h + .5, u, u + c, v + m - 2, v + m + 2, lambda a, b: rgb(ruban[1]))
    fv(l, v + c + .5, u + m - 2, u + m + 2, 0, h, lambda a, b: rgb(ruban[1]))
    fu(l, u + c + .5, v + m - 2, v + m + 2, 0, h, lambda a, b: sh(ruban[1], .8))
    x, y = P(u + m, v + m, h)
    for d in (-1, 1):
        piece(l, [(x, y - 1), (x + d * 7, y - 7), (x + d * 8, y - 2), (x + d * 3, y)], ruban[1], 1, 1)
    fond.alpha_composite(l.im)


def aquarium(u0, u1, v0, v1):
    boite(u0, u1, v0, v1, 0, 34, '#7e4a25', r=2)
    boite(u0 + 1, u1 - 1, v0 + 1, v1 - 1, 34, 37, '#3a3f52')
    l = neuf()
    z0, z1 = 36, 82

    def eau(a, z, cote):
        if z > z1 - 5:
            return rgb('#bfe8fb')
        c = rgb('#4fb0e4') if cote else rgb('#3f96cc')
        if z < z0 + 7:
            return rgb('#e8cf8a') if al(int(a // 2), int(z // 2)) > .3 else rgb('#c9a862')
        if al(int(a // 3), int(z // 3), 5) > .97:
            return rgb('#e8f8ff')
        if (a + z) % 37 < 3:
            return sh(c, 1.18)
        for k, (pa, pz, col) in enumerate(((18, 62, '#ff9a2e'), (46, 52, '#ffd34a'), (70, 66, '#ff6a7a'), (84, 48, '#ff9a2e'), (30, 49, '#8ad86a'))):
            if cote:
                d = a - (v0 + pa)
                if (d / 6.5) ** 2 + ((z - pz) / 4) ** 2 < 1:
                    return rgb('#2a1a1e') if 2 < d < 4 and z > pz else sh(col, 1.0)
                if 5 < d * -1 < 11 and abs(z - pz) < (-d - 4) * .8:
                    return sh(col, .82)
        if abs(a % 23 - 6) < 1.6 and z < z0 + 14 + 12 * al(int(a // 23), 3):
            return rgb('#3f9a4c')
        return c
    fu(l, u1 - 3, v0 + 3, v1 - 3, z0, z1, lambda v, z: eau(v, z, True))
    fv(l, v1 - 3, u0 + 3, u1 - 3, z0, z1, lambda u, z: eau(u, z, False))
    top(l, z1, u0 + 3, u1 - 3, v0 + 3, v1 - 3, lambda u, v: rgb('#d8f4ff') if (u + v) % 19 < 4 else rgb('#9fdcf6'))
    poser(l, (30, 50, 80))
    l = neuf()
    for a, b in ((P(u1 - 2, v1 - 2, z0), P(u1 - 2, v1 - 2, z1)), (P(u1 - 2, v0 + 2, z0), P(u1 - 2, v0 + 2, z1)), (P(u0 + 2, v1 - 2, z0), P(u0 + 2, v1 - 2, z1)), (P(u1 - 2, v0 + 2, z1), P(u1 - 2, v1 - 2, z1)), (P(u0 + 2, v1 - 2, z1), P(u1 - 2, v1 - 2, z1)), (P(u0 + 2, v0 + 2, z1), P(u1 - 2, v0 + 2, z1)), (P(u0 + 2, v0 + 2, z1), P(u0 + 2, v1 - 2, z1))):
        ligne(l, a, b, '#3a3f52')
    fond.alpha_composite(l.im)


def piano(u0, v0):
    boite(u0, u0 + 76, v0, v0 + 22, 0, 66, '#3a2420', r=2)
    boite(u0 - 2, u0 + 78, v0, v0 + 25, 66, 71, '#4a2e26', r=2)
    boite(u0 + 2, u0 + 74, v0 + 20, v0 + 36, 30, 36, '#3a2420', r=1)

    def touches(u, v):
        if (u - u0) % 5 < 1:
            return rgb('#6a6478')
        if v < v0 + 29 and int((u - u0) // 5) % 7 in (1, 2, 4, 5, 6) and (u - u0) % 5 > 3:
            return rgb('#1a141c')
        return rgb('#f8f4ea')
    l = neuf()
    top(l, 36.6, u0 + 5, u0 + 71, v0 + 23, v0 + 34, touches)
    poser(l)
    for u in (u0 + 3, u0 + 68):
        boite(u, u + 5, v0 + 28, v0 + 33, 0, 30, '#3a2420')
    l = neuf()
    fv(l, v0 + 22.5, u0 + 20, u0 + 56, 44, 62, lambda u, z: rgb('#6a6478') if int(z) % 4 == 0 and 3 < u - u0 - 20 < 33 and al(int(u // 3), int(z)) > .4 else rgb('#fbf3e2'))
    poser(l)
    plante(u0 + 66, v0 + 11, 5, 9, .34, '#4f9d8c', 3, z=71)


def babyfoot(u0, v0):
    u1, v1 = u0 + 84, v0 + 46
    for u, v in ((u0 + 3, v0 + 3), (u1 - 10, v0 + 3), (u0 + 3, v1 - 10), (u1 - 10, v1 - 10)):
        boite(u, u + 7, v, v + 7, 0, 28, '#5a3820')
    boite(u0, u1, v0, v1, 26, 44, '#3f66a8', r=2)
    l = neuf()
    top(l, 44.6, u0 + 4, u1 - 4, v0 + 4, v1 - 4, lambda u, v: rgb('#eef4e0') if abs(u - (u0 + u1) / 2) < 1 or abs(hypot(u - (u0 + u1) / 2, v - (v0 + v1) / 2) - 9) < 1 else rgb('#4fa45a') if int((u - u0) // 10) % 2 else rgb('#46964f'))
    poser(l)
    for i, (u, col) in enumerate(((u0 + 16, '#e0475a'), (u0 + 32, '#f4f1f8'), (u0 + 52, '#e0475a'), (u0 + 68, '#f4f1f8'))):
        l = neuf()
        a, b = P(u, v0 - 7, 54), P(u, v1 + 9, 54)
        ligne(l, a, b, '#c8ccda')
        ligne(l, (a[0], a[1] + 1), (b[0], b[1] + 1), '#8a90a8')
        poser(l)
        for v in (v0 + 12, v0 + 23, v0 + 34):
            boite(u - 2, u + 2, v - 2, v + 2, 47, 57, col)
        cyl(u, v1 + 10, 2.6, 52, 57, '#2c2a38')
    cyl(u0 + 43, v0 + 18, 2.6, 45, 49, '#fbf3e2')


def lampadaire(u, v, z=0, h=100):
    toit(u, v, z, [(0, 10), (4, 9), (6, 3.5)], '#44475c')
    toit(u, v, z, [(5, 2), (h, 2)], '#575a72')
    toit(u, v, z, [(h - 2, 18), (h + 22, 10), (h + 24, 9)], '#ffdc8a', lambda k, zz, c: sh(c, 1.18) if zz < z + h + 4 else c, (80, 56, 40))


def chat(u, v, z=0, O='#e8953f'):
    x, y = P(u, v, z + 1.5)
    l = neuf()
    B = '#fbeede'
    piece(l, [(x + 6, y - 2), (x + 15, y - 3), (x + 18, y - 9), (x + 16, y - 16), (x + 20, y - 16), (x + 22, y - 8), (x + 18, y), (x + 8, y + 3)], O, 2, 1)
    piece(l, ('e', x + 1, y - 9, 10, 11, 2.3), O, 3, 2)
    piece(l, ('e', x - 2, y - 7, 4.5, 8, 2), B, 0, 0, bord=False)
    for dx in (-6, 2):
        piece(l, ('e', x + dx + 1, y, 3.2, 2.6, 2.4), B, 1, 0)
    for pts in ([(x - 11, y - 24), (x - 10, y - 36), (x - 3, y - 29)], [(x + 2, y - 29), (x + 9, y - 36), (x + 10, y - 24)]):
        piece(l, pts, O, 1, 1)
    for q in ((-8, -31), (-8, -30), (7, -31), (7, -30)):
        l.p(x + q[0], y + q[1], '#f2a0a0')
    piece(l, ('e', x - .5, y - 23, 11.5, 9.5, 2.4), O, 3, 2)
    piece(l, ('e', x - 1, y - 19.5, 6, 4, 2), B, 0, 0, bord=False)
    for ex in (-6, 3):
        for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1), (0, 2), (1, 2)):
            l.p(x + ex + dx, y - 26 + dy, '#2a1a1e')
        l.p(x + ex, y - 26, '#ffffff')
    l.p(x - 2, y - 21, '#c4484a')
    l.p(x - 1, y - 21, '#c4484a')
    for q in ((-3, -19), (-2, -18), (-1, -19), (0, -18), (1, -19)):
        l.p(x + q[0], y + q[1], '#8a4a30')
    for q in (-4, -1, 2):
        for d in range(3):
            l.p(x + q, y - 32 + d, sh(O, .75))
    fond.alpha_composite(l.im)


def etageres(u0, v0, v1, z0, h, p=20):
    """bibliothèque contre le mur de gauche."""
    boite(u0, u0 + p, v0, v1, z0, z0 + h, '#a5673a')
    boite(u0, u0 + p + 3, v0 - 2, v1 + 2, z0 + h, z0 + h + 5, '#b9794a')
    cols = ['#c4453f', '#e0a43c', '#3f8f6a', '#3f66a8', '#8a5fa8', '#e9dfc4', '#2f7f8c', '#d4704a']

    def f(v, z):
        if not (v0 + 4 <= v < v1 - 4 and z0 + 5 <= z < z0 + h - 3):
            return None
        e = int((z - z0 - 5) // 27)
        dz = z - z0 - 5 - e * 27
        if dz < 4:
            return rgb('#c98a4f') if dz >= 2 else rgb('#8a5530')
        x, i = v0 + 4, 0
        while True:
            lg = 4 + int(al(i, e, 5) * 4)
            if x + lg > v:
                break
            x += lg
            i += 1
        hh = 15 + int(al(i, e, 9) * 8)
        if al(i, e, 11) > .86 or dz - 4 >= hh:
            return rgb('#4a281a')
        c = cols[int(al(i, e, 13) * 8) % 8]
        if v - x < 1:
            return sh(c, .55)
        if dz - 4 >= hh - 1:
            return sh(c, 1.3)
        return rgb('#f6e2a8') if (6 <= dz - 4 < 8) else sh(c, .9)
    l = neuf()
    fu(l, u0 + p + .5, v0, v1, z0, z0 + h, f)
    poser(l, (60, 34, 24))


def rambarde(a, b, z, col='#a5673a'):
    """garde-corps entre deux points du sol de l'étage (u, v)."""
    n = max(1, int(hypot(b[0] - a[0], b[1] - a[1]) // 18))
    for i in range(n + 1):
        u, v = a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n
        boite(u - 2, u + 2, v - 2, v + 2, z, z + 30, col)
    boite(min(a[0], b[0]) - 3, max(a[0], b[0]) + 3, min(a[1], b[1]) - 3, max(a[1], b[1]) + 3, z + 30, z + 35, sh(col, 1.2))


def escalier():
    n, prof, larg = 10, 13.6, 58
    for i in range(n):
        h = MZ * (n - i) / (n + 1)
        v0 = 300 + i * prof
        boite(0, larg, v0, v0 + prof, 0, h - 4, '#8a5530')
        boite(0, larg + 3, v0, v0 + prof + 2, h - 4, h, '#c98a4f')
        l = neuf()
        top(l, h + .5, 10, larg - 8, v0, v0 + prof + 2, lambda u, v: rgb('#b83e45') if 13 < u < larg - 11 else rgb('#e8bd6c'))
        fond.alpha_composite(l.im)
    for i in range(0, n, 3):
        h = MZ * (n - i) / (n + 1)
        v = 300 + i * prof + 6
        boite(larg - 5, larg - 1, v - 2, v + 2, h, h + 34, '#a5673a')
    boite(larg - 6, larg + 1, 300 + n * prof - 7, 300 + n * prof + 1, 0, 46, '#a5673a')
    l = neuf()
    for d in range(5):
        a, b = P(larg - 3, 298, MZ + 33 + d), P(larg - 3, 300 + n * prof - 2, 41 + d)
        ligne(l, a, b, '#c4824a' if d > 1 else '#8a5530')
    poser(l)


# ------------------------------------------------------------------ pose des lieux
PLACES = [
    # (nom, u, v, hauteur du repère)
    ('Canapé bleu, gauche', 206, 180, 44), ('Canapé bleu, milieu', 206, 222, 44), ('Canapé bleu, droite', 206, 264, 44),
    ('Canapé rouge, gauche', 306, 146, 44), ('Canapé rouge, milieu', 345, 146, 44), ('Canapé rouge, droite', 384, 146, 44),
    ('Fauteuil', 400, 238, 44), ('Devant la cheminée', 342, 78, 22), ('Près du sapin', 440, 120, 22), ('Devant l’aquarium', 424, 300, 22),
    ('Au baby-foot', 312, 338, 56), ('Table à manger, gauche', 114, 344, 46), ('Table à manger, milieu', 148, 344, 46), ('Table à manger, droite', 182, 344, 46),
    ('Au bar', 106, 176, 22), ('À la fontaine d’eau', 112, 270, 22), ('Près du piano', 252, 70, 22),
    ('Étage : banc de lecture', 54, 106, MZ + 40), ('Étage : pouf rouge', 84, 210, MZ + 34), ('Étage : pouf vert', 56, 264, MZ + 34),
    ('Étage : au balcon', 108, 160, MZ + 22), ('Étage : au bureau', 196, 66, MZ + 22), ('Étage : à la longue-vue', 244, 82, MZ + 22),
]


def dessiner(avec_gens=True):
    global fond
    fond = Image.new('RGBA', (W, H), (22, 24, 34, 255))

    def g(x):
        return x if avec_gens else None
    structure()
    # ombre sous l'étage, puis tapis et ombres des meubles
    ombrer(lambda u, v: (u < 124 and v < 300) or v < 110, 0, (.8, .76, .86), (0, 270, 0, 300))
    tapis(232, 430, 170, 340)
    tapis(86, 224, 318, 426, '#3f7f70', '#2a5448', '#c4704a', 1.2)
    for z in ((172, 228, 150, 300), (270, 420, 112, 168), (368, 434, 212, 268), (262, 338, 206, 268), (446, 478, 170, 256), (312, 396, 352, 398), (100, 214, 366, 410), (60, 88, 120, 240)):
        ombre(*z)
    # murs : fenêtres, cadres, guirlande
    haute_fenetre(272, 308, 40, 208, True)
    rideau(258, 270, 34, 216)
    rideau(310, 322, 34, 216)
    boite(254, 326, 6, 10, 215, 219, '#d9a84a')
    haute_fenetre(448, 476, 50, 184)
    tableau('v', 1, 160, 204, MZ + 56, MZ + 98, soleil)
    tableau('v', 1, 214, 244, MZ + 62, MZ + 94, coeur)
    tableau('u', 1, 206, 240, MZ + 50, MZ + 92, famille_photo)
    tableau('u', 1, 252, 292, MZ + 56, MZ + 88, montagne)
    l = neuf()
    for i in range(70):
        u = 6 + i * 6.8
        x, y = P(u, 3, HM - 16 - 9 * abs(sin(i / 70 * pi * 9)))
        piece(l, ('e', x, y, 2.4, 2.8, 2), ['#ffd98a', '#ff8a8a', '#9fd8ff', '#b8f0a0'][i % 4], 0, 1, trait=(60, 50, 40))
    for i in range(64):
        v = 6 + i * 6.8
        x, y = P(3, v, HM - 16 - 9 * abs(sin(i / 64 * pi * 8)))
        piece(l, ('e', x, y, 2.4, 2.8, 2), ['#ffd98a', '#ff8a8a', '#9fd8ff', '#b8f0a0'][i % 4], 0, 1, trait=(60, 50, 40))
    fond.alpha_composite(l.im)
    cheminee()
    # -------- sous l'étage
    piano(172, 4)
    if avec_gens:
        debout(hasard(31), 252, 70)
    # coin bar
    boite(58, 84, 120, 240, 0, 40, '#7e4a25', r=2)
    boite(55, 89, 116, 244, 40, 46, '#e8dccb', r=3)
    boite(60, 80, 130, 154, 46, 72, '#3a3f52', r=3)
    boite(79, 83, 136, 148, 58, 64, '#e0475a')
    tasse(72, 166, 46, '#d4545a')
    tasse(68, 180, 46, '#f2bd47')
    carafe(72, 200, 46)
    fruits(70, 224, 46)
    if avec_gens:
        debout(hasard(5), 106, 178, 0, True)
    # fontaine à eau
    boite(82, 104, 254, 278, 0, 40, '#eef0f8', r=3)
    boite(103, 106, 259, 273, 24, 32, '#8a90a8')
    for v, col in ((262, '#4a96d8'), (270, '#e0475a')):
        boite(104, 108, v - 2, v + 1, 33, 37, col)
    toit(93, 266, 40, [(0, 6), (3, 12), (24, 12), (29, 6)], '#8fd0f5', lambda k, z, c: rgb('#5ab4ea') if z < 58 and -.4 < k < .75 else c, (50, 84, 120))
    if avec_gens:
        debout(hasard(40), 114, 290, 0, False)
    # -------- poteaux et plancher de l'étage
    for u, v in ((115, 100), (50, 290)):
        boite(u, u + 9, v, v + 9, 0, MZ - 10, '#8a5530')
    l = neuf()

    def sol_etage(u, v):
        return parquet(v, u)
    top(l, MZ, 0, 124, 0, 300, sol_etage)
    top(l, MZ, 124, 270, 0, 110, sol_etage)
    bord = lambda a, z: rgb('#e8c890') if z >= MZ - 3 else rgb('#8a5530') if z >= MZ - 8 else rgb('#5c3418')
    fv(l, 300, 0, 124, MZ - 11, MZ, bord)
    fu(l, 124, 110, 300, MZ - 11, MZ, lambda a, z: sh(bord(a, z), .82))
    fv(l, 110, 124, 270, MZ - 11, MZ, bord)
    fu(l, 270, 0, 110, MZ - 11, MZ, lambda a, z: sh(bord(a, z), .82))
    poser(l)
    ombrer(lambda u, v: u < 6 or v < 6, MZ, (.82, .79, .87), (0, 270, 0, 300))
    tapis(30, 114, 164, 286, '#7a55b0', '#4a3470', '#3f8f8a', MZ + 1)
    # -------- à l'étage
    etageres(0, 20, 92, MZ, 86)
    etageres(0, 124, 196, MZ, 86)
    boite(166, 240, 6, 40, MZ + 30, MZ + 36, '#a5673a', r=2)
    for u in (170, 232):
        boite(u, u + 5, 10, 36, MZ, MZ + 30, '#7e4a25')
    boite(188, 222, 10, 14, MZ + 36, MZ + 64, '#2c2e3c', r=2)
    l = neuf()
    fv(l, 14.5, 191, 219, MZ + 40, MZ + 61, lambda u, z: rgb('#ffe27a') if hypot(u - 212, z - MZ - 56) < 4 else rgb('#5fae58') if z < MZ + 47 + 4 * sin(u / 6) else rgb('#8fd0f5'))
    fond.alpha_composite(l.im)
    tasse(234, 28, MZ + 36, '#f2bd47')
    lampadaire(160, 20, MZ, 74)
    plante(258, 18, 9, 20, .7, '#e9dfc4', 5, z=MZ)
    # longue-vue
    for du, dv in ((-10, -6), (10, -4), (0, 10)):
        l = neuf()
        ligne(l, P(250, 40, MZ + 40), P(250 + du, 40 + dv, MZ), '#7a4a28')
        ligne(l, (P(250, 40, MZ + 40)[0] + 1, P(250, 40, MZ + 40)[1]), (P(250 + du, 40 + dv, MZ)[0] + 1, P(250 + du, 40 + dv, MZ)[1]), '#5a3418')
        poser(l)
    l = neuf()
    x, y = P(250, 40, MZ + 44)
    piece(l, [(x - 14, y + 2), (x + 18, y - 17), (x + 24, y - 8), (x - 9, y + 9)], '#d9a84a', 3, 2)
    piece(l, [(x + 15, y - 17), (x + 22, y - 21), (x + 29, y - 9), (x + 22, y - 5)], '#8a6a30', 2, 1)
    poser(l)
    if avec_gens:
        debout(hasard(8), 244, 82, MZ)
        debout(hasard(11), 196, 66, MZ, True)
    # banc de lecture
    canape_u(16, 70, 140, '#3f8f6a', [g(FAMILLE['Papy Jac'])], MZ) if False else None
    boite(24, 34, 70, 142, MZ, MZ + 56, '#8a5530', r=3)
    boite(32, 72, 70, 142, MZ + 16, MZ + 24, '#8a5530', r=2)
    for u, v in ((36, 74), (64, 74), (36, 134), (64, 134)):
        boite(u, u + 5, v, v + 5, MZ, MZ + 16, '#5a3820')
    boite(34, 70, 72, 140, MZ + 23, MZ + 29, '#f2bd47', r=4)
    boite(33, 41, 76, 100, MZ + 29, MZ + 48, '#d4545a', r=4)
    boite(33, 41, 114, 138, MZ + 29, MZ + 48, '#4a96d8', r=4)
    if avec_gens:
        assis(hasard(3), 56, 106, MZ + 29, 'u')
    lampadaire(20, 150, MZ, 70)
    if avec_gens:
        debout(hasard(16), 108, 162, MZ)
    pouf(84, 210, '#d4545a', g(FAMILLE['Julie']), MZ)
    cyl(100, 246, 4, MZ, MZ + 18, '#7e4a25')
    cyl(100, 246, 14, MZ + 18, MZ + 23, '#c98a4f')
    tasse(96, 242, MZ + 23)
    verre(106, 250, MZ + 23)
    pouf(56, 264, '#3fa25c', None, MZ)
    plante(16, 284, 10, 20, .75, '#c96f46', 8, z=MZ)
    # garde-corps
    rambarde((267, 6), (267, 106), MZ)
    rambarde((126, 107), (266, 107), MZ)
    rambarde((121, 112), (121, 296), MZ)
    rambarde((64, 297), (120, 297), MZ)
    escalier()
    # -------- grande pièce
    for u, col in ((342, '#d4545a'), (414, '#f2bd47')):
        boite(u - 16, u + 16, 66, 94, 0, 9, col, r=9)
    if avec_gens:
        debout(dict(hasard(21), acc=()), 342, 78, 9, True, False)
    canape_v(270, 420, 112, '#b8424a', [g(FAMILLE['Julie'] and hasard(2)), None, g(FAMILLE['Papy Jac'])])
    sapin(462, 62)
    cadeau(440, 94, 18, 14, ('#3f66a8', '#ffd34a'))
    cadeau(465, 104, 13, 12, ('#c4453f', '#f4f1f8'))
    cadeau(438, 70, 13, 10, ('#3f8f5c', '#e0475a'))
    canape_u(172, 150, 300, '#4a7fb5', [g(hasard(9)), g(FAMILLE['Maxime']), None])
    chat(246, 186) if avec_gens else chat(246, 186)
    table(264, 338, 208, 268, 28)
    carafe(282, 226, 28)
    verre(298, 246, 28)
    verre(276, 250, 28)
    fruits(318, 232, 28)
    boite(296, 316, 252, 264, 28, 32, '#3f66a8')
    if avec_gens:
        debout(hasard(12), 440, 122, 0, True)
    fauteuil_v(366, 214, '#d98b3c', g(hasard(1)))
    aquarium(446, 478, 170, 256)
    if avec_gens:
        debout(hasard(26), 424, 302, 0, False)
        debout(FAMILLE['Scout'], 260, 330)
        debout(hasard(17), 312, 338)
    babyfoot(318, 352)
    # table à manger
    chaise_v(101, 318, g(hasard(14)))
    chaise_v(135, 318, g(FAMILLE['Moumoune']))
    chaise_v(169, 318, None)
    table(98, 214, 364, 410, 36)
    carafe(154, 386, 36)
    verre(132, 378, 36)
    verre(176, 394, 36)
    fruits(196, 384, 36)
    tasse(112, 396, 36, '#3f66a8')
    toit(118, 378, 36, [(0, 7), (2, 9), (3, 9)], '#f4f0e8')
    plante(262, 424, 14, 30, 1.05, '#c96f46', 4)
    plante(460, 420, 14, 30, 1.15, '#4f9d8c', 7)
    plante(462, 330, 11, 22, .7, '#e9dfc4', 9)
    lueur()
    return fond


def haute_fenetre_g():
    """petite fenêtre du coin repas, sur le mur de gauche."""
    v0, v1, z0, z1 = 216, 250, 40, 88
    l = neuf()
    fu(l, 2, v0, v1, z0, z1, lambda v, z: rgb('#ffffff') if al(int(v // 3), int(z // 3), 9) > .95 else rgb('#dfe9ff') if z < z0 + 12 + 4 * sin(v / 9) else rgb('#27407a') if z > z1 - 18 else rgb('#355a99'))
    poser(l, (60, 40, 30))
    for a, b, c, d in ((v0 - 4, v1 + 4, z0 - 4, z0), (v0 - 4, v1 + 4, z1, z1 + 4), (v0 - 4, v0, z0, z1), (v1, v1 + 4, z0, z1), (v0 + 16, v0 + 19, z0, z1), (v0, v1, z0 + 23, z0 + 26)):
        boite(0, 4, a, b, c, d, '#f4ead4', trait=(74, 50, 40))


def lueur():
    px = fond.load()
    for y in range(H):
        for x in range(W):
            dx = x + .5 - OX
            s = 2 * (y + .5 - OY)
            u, v = (s + dx) / 2, (s - dx) / 2
            if not (33 <= v < V and 0 <= u < U):
                continue
            d = hypot((u - 376) * .85, v - 40)
            f = .2 if d < 46 else .11 if d < 80 or (d < 94 and (x + y) % 2) else 0
            if f:
                r, g, b, a = px[x, y]
                px[x, y] = (min(255, int(r + 255 * f * .75)), min(255, int(g + 130 * f * .75)), int(b * (1 - f * .2)), a)


if __name__ == '__main__':
    dessiner(True).resize((W * 2, H * 2), Image.NEAREST).convert('RGB').save('grand.png')
    dessiner(False).save('grand-vide.png')
