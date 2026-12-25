# Quatre salons proposés à la place du chalet : « python3 build/salon/propositions.py DOSSIER [numéros] ».
# Chaque salon a la même taille et la même projection que le salon actuel : celui qui sera choisi se branche
# dans genere.py. Le script signale aussi tout ce qui se rentre dedans (meubles, cadres, visages cachés).
import os
import sys
from contextlib import contextmanager
from math import floor, hypot, sin, cos, pi, sqrt

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import grand as g  # noqa: E402  (fixe les dimensions de l'image)
from pix import *  # noqa: E402,F403
from avatar import hasard, FAMILLE  # noqa: E402

U, V, HM, W, H = g.U, g.V, g.HM, g.W, g.H

# ------------------------------------------------------------------ contrôle des chevauchements
OBJETS = []
courant = None
_compose = Image.Image.alpha_composite


def compose(self, im, *a, **k):
    if courant is not None and self is g.fond:
        m = np.asarray(im)[:, :, 3] > 0
        if m.shape != (H, W):  # un personnage posé à un endroit précis
            x, y = a[0] if a else (0, 0)
            grand_ = np.zeros((H, W), bool)
            ya, xa = max(0, -y), max(0, -x)
            yb, xb = min(m.shape[0], H - y), min(m.shape[1], W - x)
            grand_[y + ya:y + yb, x + xa:x + xb] = m[ya:yb, xa:xb]
            m = grand_
        courant['masques'].append(m)
    return _compose(self, im, *a, **k)


Image.Image.alpha_composite = compose


@contextmanager
def objet(nom, genre='meuble'):
    global courant
    avant = courant
    courant = {'nom': nom, 'genre': genre, 'boites': [], 'masques': []}
    OBJETS.append(courant)
    try:
        yield
    finally:
        courant = avant


def noter(b):
    if courant is not None and courant['genre'] == 'meuble':
        courant['boites'].append(b)


_boite, _cyl, _toit, _assis, _debout = g.boite, g.cyl, g.toit, g.assis, g.debout


def boite(u0, u1, v0, v1, z0, z1, col, *a, **k):
    noter((u0, u1, v0, v1, z0, z1))
    _boite(u0, u1, v0, v1, z0, z1, col, *a, **k)


def cyl(cu, cv, R, z0, z1, col, *a, **k):
    noter((cu - R * .8, cu + R * .8, cv - R * .8, cv + R * .8, z0, z1))
    _cyl(cu, cv, R, z0, z1, col, *a, **k)


def toit(cu, cv, z, prof, col, *a, **k):
    R = max(r for _, r in prof) * .8
    noter((cu - R, cu + R, cv - R, cv + R, z + prof[0][0], z + prof[-1][0]))
    _toit(cu, cv, z, prof, col, *a, **k)


def assis(spec, u, v, z, vers='u'):
    if spec:
        with objet(f'assis({u:.0f},{v:.0f})', 'perso'):
            _assis(spec, u, v, z, vers)


def debout(spec, u, v, z=0, miroir=False, ombre_=True):
    with objet(f'debout({u:.0f},{v:.0f})', 'perso'):
        courant['pied'] = (u - 9, u + 9, v - 9, v + 9, z, z + 70)
        _debout(spec, u, v, z, miroir, ombre_)


g.boite, g.cyl, g.toit, g.assis, g.debout = boite, cyl, toit, assis, debout


def controle():
    """renvoie la liste des défauts : meubles qui se traversent, visages ou cadres cachés."""
    pb = []

    def coupe(x, y):
        return min(x[1], y[1]) - max(x[0], y[0]) > 1.5 and min(x[3], y[3]) - max(x[2], y[2]) > 1.5 and min(x[5], y[5]) - max(x[4], y[4]) > 1.5
    meubles = [o for o in OBJETS if o['genre'] == 'meuble']
    for i, a in enumerate(meubles):
        for b in meubles[i + 1:]:
            if any(coupe(x, y) for x in a['boites'] for y in b['boites']):
                pb.append(f"se traversent : {a['nom']} / {b['nom']}")
    for p in OBJETS:
        if 'pied' in p:
            for a in meubles:
                if a['nom'] != 'jacuzzi' and any(coupe(p['pied'], x) for x in a['boites']):
                    pb.append(f"{p['nom']} est dans {a['nom']}")
    vide = np.zeros((H, W), bool)
    for i, o in enumerate(OBJETS):
        if o['genre'] not in ('perso', 'mur') or not o['masques']:
            continue
        m = np.logical_or.reduce(o['masques'])
        if o['genre'] == 'perso':
            ys = np.nonzero(m)[0]
            m = m.copy()
            m[int(ys.min() + (ys.max() - ys.min()) * .45):] = False
        total = max(1, m.sum())
        devant = [(q['nom'], (m & np.logical_or.reduce(q['masques'] or [vide])).sum() / total) for q in OBJETS[i + 1:] if q['genre'] != 'sol']
        gros = [(n, round(float(f), 2)) for n, f in devant if f > (.1 if o['genre'] == 'perso' else .04)]
        if gros:
            pb.append(f"{o['nom']} caché par {gros}")
    return pb


# ------------------------------------------------------------------ pièce, lumière, textes
def structure(mur_d, mur_g, sol, haut=HM, arete='#f6ecd6', flanc=('#b9a98a', '#9d8d70'), socle=('#8a5530', '#6e4125')):
    l = g.neuf()
    fv(l, 0, 0, U, 0, haut, mur_d)
    fu(l, 0, 0, V, 0, haut, mur_g)
    top(l, haut, -10, 0, -10, V, lambda u, v: rgb(arete))
    top(l, haut, 0, U, -10, 0, lambda u, v: rgb(arete))
    fv(l, V, -10, 0, -12, haut, lambda u, z: rgb(flanc[0]))
    fu(l, U, -10, 0, -12, haut, lambda v, z: rgb(flanc[1]))
    g.poser(l)
    l = g.neuf()
    top(l, 0, 0, U, 0, V, sol)
    fv(l, V, 0, U, -13, 0, lambda u, z: rgb(socle[0]) if z >= -4 else rgb(socle[1]))
    fu(l, U, 0, V, -13, 0, lambda v, z: sh(socle[0], .86) if z >= -4 else sh(socle[1], .8))
    g.poser(l)
    g.ombrer(lambda u, v: u < 7 or v < 7, 0, (.82, .79, .87))


def lumiere(cu, cv, R, teinte, force=.22):
    """halo doux sur le sol, à appeler avant de poser les meubles."""
    px = g.fond.load()
    t = rgb(teinte)
    for y in range(max(0, int(OY + (cu + cv) / 2 - R)), min(H, int(OY + (cu + cv) / 2 + R) + 1)):
        for x in range(max(0, int(OX + cu - cv - R * 1.5)), min(W, int(OX + cu - cv + R * 1.5) + 1)):
            dx, s = x + .5 - OX, 2 * (y + .5 - OY)
            u, v = (s + dx) / 2, (s - dx) / 2
            if not (0 <= u < U and 0 <= v < V):
                continue
            f = force * max(0, 1 - hypot(u - cu, v - cv) / R)
            if f:
                r, gg, b, a = px[x, y]
                px[x, y] = (int(r + (t[0] - r) * f), int(gg + (t[1] - gg) * f), int(b + (t[2] - b) * f), a)


FONTE = {
    'A': '01110 10001 10001 11111 10001 10001 10001', 'B': '11110 10001 10001 11110 10001 10001 11110',
    'C': '01111 10000 10000 10000 10000 10000 01111', 'E': '11111 10000 10000 11110 10000 10000 11111',
    'J': '00111 00010 00010 00010 00010 10010 01100', 'L': '10000 10000 10000 10000 10000 10000 11111',
    'N': '10001 11001 10101 10101 10011 10001 10001', 'O': '01110 10001 10001 10001 10001 10001 01110',
    'R': '11110 10001 10001 11110 10100 10010 10001', 'U': '10001 10001 10001 10001 10001 10001 01110',
    'X': '10001 10001 01010 00100 01010 10001 10001', '2': '01110 10001 00001 00110 01000 10000 11111',
    '1': '00100 01100 00100 00100 00100 00100 01110', '-': '00000 00000 00000 11111 00000 00000 00000',
    ' ': '000 000 000 000 000 000 000',
}


def texte(s):
    lignes = [[] for _ in range(7)]
    for i, ch in enumerate(s):
        for k, rang in enumerate(FONTE[ch].split()):
            lignes[k] += [c == '1' for c in rang] + ([False] if i < len(s) - 1 else [])
    return np.array(lignes)


def enseigne(plan, a0, z0, s, col, ech=3, fonds='#1c1824'):
    """panneau lumineux sur un mur : plan 'v' (mur de droite) ou 'u' (mur de gauche)."""
    t = texte(s)
    h_, w_ = t.shape
    a1, z1 = a0 + w_ * ech, z0 + h_ * ech
    f = fv if plan == 'v' else fu

    def peindre(a, z):
        x = (a - a0) / ech if plan == 'v' else (a1 - a) / ech
        y = (z1 - z) / ech
        i, j = floor(x), floor(y)
        if 0 <= i < w_ and 0 <= j < h_ and t[j, i]:
            return rgb('#fff6e0') if (x % 1 > .3 and y % 1 > .3) else rgb(col)
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                k, m = floor(x + di * .45), floor(y + dj * .45)
                if 0 <= k < w_ and 0 <= m < h_ and t[m, k]:
                    return mix(col, fonds, .45)
        return rgb(fonds)
    l = g.neuf()
    f(l, 3, a0 - 8, a1 + 8, z0 - 7, z1 + 7, peindre)
    g.poser(l, mix(col, OUT, .5))


def pastille(x, y, r, col, trait=None, ry=None, ombre_=1, clair=1):
    l = g.neuf()
    piece(l, ('e', x, y, r, ry or r, 2), col, ombre_, clair, trait=trait)
    g.fond.alpha_composite(l.im)


def forme(pts, col, ombre_=2, clair=1, trait=None):
    l = g.neuf()
    piece(l, pts, col, ombre_, clair, trait=trait)
    g.fond.alpha_composite(l.im)


def trait_(a, b, col, ep=1, contour_=True):
    l = g.neuf()
    for d in range(ep):
        ligne(l, (a[0] + d, a[1]), (b[0] + d, b[1]), col)
    if contour_:
        g.poser(l)
    else:
        g.fond.alpha_composite(l.im)


def bistro(u, v, R=21, z=33, col='#c98a4f'):
    cyl(u, v, 10, 0, 3, '#3a3f52')
    cyl(u, v, 3, 3, z - 5, '#575a72')
    cyl(u, v, R, z - 5, z, col)


def table_ronde(u, v, objets=(), R=21, z=33, col='#c98a4f'):
    bistro(u, v, R, z, col)
    for quoi, du, dv in objets:
        getattr(g, quoi)(u + du, v + dv, z)


# ================================================================== 1. LE BAR
def brique_mur(a, z, sombre=1.0):
    r = int(z // 11)
    q = a + (r % 2) * 13
    if z >= HM - 9:
        return sh('#5a3420', sombre * (1.2 if z >= HM - 3 else 1))
    if z % 11 < 1.4 or q % 26 < 1.4:
        return sh('#6e4a44', sombre)
    c = sh('#a4503c', (.86 + .26 * al(int(q // 26), r, 3)) * sombre)
    return sh(c, 1.12) if z % 11 >= 9.5 else c


def boiserie(a, z):
    if z >= HM - 9:
        return sh('#5a3420', 1.2 if z >= HM - 3 else 1)
    if z < 66:
        if z >= 61:
            return rgb('#c98a4f')
        q = a % 34
        base = '#6b3f22'
        if 6 <= q < 28 and 10 <= z < 52:
            return sh(base, .8) if (z >= 49 or q < 8) else sh(base, 1.25) if (z < 12 or q >= 26) else rgb(base)
        return sh(base, 1.12)
    q = a % 28
    return rgb('#2c5a4c') if q < 2 else rgb('#3a7260') if (12 <= q < 16 and (z % 20) < 4) else rgb('#336653')


def sol_bar(u, v):
    r = int(v // 14)
    a = u + al(r, 7) * 70
    if v % 14 < 1.1 or a % 66 < 1.1:
        return rgb('#3c2418')
    base = ['#8a5433', '#7e4a2c', '#95603c', '#845031'][int(al(r, int(a // 66), 3) * 4) % 4]
    return sh(base, 1.16) if v % 14 < 2.2 else rgb(base)


def panneaux(face, u, v, z):
    a = v if face == 'R' else u
    base = sh('#7e4a25', .82 if face == 'R' else 1.0)
    q = a % 36
    if 6 <= q < 30 and 8 <= z < 36:
        return sh(base, .72) if (z >= 33 or q < 8) else sh(base, 1.3) if (z < 10 or q >= 28) else base
    return sh(base, 1.14)


def applique(plan, a, z):
    x, y = P(a, 4, z) if plan == 'v' else P(4, a, z)
    forme([(x - 8, y), (x + 8, y), (x + 5, y - 11), (x - 5, y - 11)], '#ffd98a', 2, 2, trait=(150, 90, 30))
    pastille(x, y + 3, 3, '#d9a84a')


def match_tele(x, y):
    if y > .8:
        if .06 < x < .34 and .83 < y < .97:
            t = texte('2-1')
            i, j = int((x - .06) / .28 * t.shape[1]), int((.97 - y) / .14 * t.shape[0])
            return '#ffffff' if t[min(j, 6), min(i, t.shape[1] - 1)] else '#1c2c5c'
        return '#27407a' if int(x * 60 + y * 30) % 3 else '#c4454f'
    if abs(x - .5) < .006 or abs(hypot((x - .5) * 1.7, y - .4) - .2) < .012 or y < .03 or y > .77 or x < .015 or x > .985:
        return '#eefbe8'
    for jx, jy, c in ((.2, .55, '#e0475a'), (.34, .3, '#e0475a'), (.45, .62, '#f4f1f8'), (.63, .42, '#f4f1f8'), (.72, .2, '#e0475a'), (.82, .58, '#f4f1f8')):
        if abs(x - jx) < .022 and jy - .02 < y < jy + .1:
            return '#e9b18c' if y > jy + .055 else c
    if hypot((x - .52) * 1.7, y - .36) < .03:
        return '#ffffff'
    return '#4fa45a' if int(x * 10) % 2 else '#46964f'


def tele(u0, u1, z0, z1, image):
    boite(u0 - 5, u1 + 5, 0, 6, z0 - 5, z1 + 5, '#23222e')
    l = g.neuf()
    fv(l, 6.5, u0, u1, z0, z1, lambda u, z: rgb(image((u - u0) / (u1 - u0), (z - z0) / (z1 - z0))))
    g.poser(l, (10, 10, 18))


def flechettes(u, z):
    def f(a, zz):
        d = hypot(a - u, zz - z)
        if d > 22:
            return None
        if d > 17:
            return rgb('#23222e')
        if d < 2.5:
            return rgb('#e0475a')
        if d < 5:
            return rgb('#3f9a4c')
        secteur = int((__import__('math').atan2(zz - z, a - u) + pi) / (pi / 8)) % 2
        if 9 < d < 12 or 14.5 < d:
            return rgb('#e0475a') if secteur else rgb('#3f9a4c')
        return rgb('#23222e') if secteur else rgb('#f4ead4')
    l = g.neuf()
    fv(l, 3, u - 24, u + 24, z - 24, z + 24, f)
    g.poser(l)
    x, y = P(u + 3, 3, z + 2)
    trait_((x, y), (x - 7, y + 5), '#ffd34a', 2)


def jukebox(u0):
    u1 = u0 + 42
    cu = (u0 + u1) / 2
    boite(u0, u1, 6, 32, 0, 62, '#8a2430', r=2)

    def arche(a, z):
        if z >= 62 + sqrt(max(0, 21 ** 2 - (a - cu) ** 2)):
            return None
        d = hypot(a - cu, max(0, z - 62))
        if d > 16:
            return rgb('#ffd34a') if int((z + a) / 5) % 2 else rgb('#ff8a5a')
        if d > 12:
            return rgb('#4fd0e8')
        if z > 50:
            return rgb('#f4ead4') if int(a) % 5 else rgb('#8a2430')
        if z > 14 and 4 < a - u0 < 38:
            return rgb('#23222e') if int(z / 4) % 2 else rgb('#d9a84a')
        return rgb('#b8323e')
    l = g.neuf()
    for v in range(6, 33):
        fv(l, v, u0, u1, 62, 84, lambda a, z: rgb('#d9a84a') if z < 62 + sqrt(max(0, 21 ** 2 - (a - cu) ** 2)) else None)
    fv(l, 33, u0 + 1, u1 - 1, 4, 84, arche)
    g.poser(l)


def billard(u0, v0, u1, v1):
    for u, v in ((u0 + 4, v0 + 4), (u1 - 12, v0 + 4), (u0 + 4, v1 - 12), (u1 - 12, v1 - 12)):
        boite(u, u + 8, v, v + 8, 0, 25, '#4a2a18')
    boite(u0, u1, v0, v1, 25, 40, '#6b3f22', r=3)

    def tapis_vert(u, v):
        d = min(u - u0, u1 - u, v - v0, v1 - v)
        if d < 5:
            return rgb('#a5673a')
        for tu, tv in ((u0, v0), (u1, v0), (u0, v1), (u1, v1), ((u0 + u1) / 2, v0), ((u0 + u1) / 2, v1)):
            if hypot(u - tu, v - tv) < 9:
                return rgb('#1a141c')
        return rgb('#2f8f5c') if d > 8 else rgb('#267a4c')
    l = g.neuf()
    top(l, 40.5, u0, u1, v0, v1, tapis_vert)
    g.poser(l)
    mu, mv = (u0 + u1) / 2, (v0 + v1) / 2
    for du, dv, c in ((-28, 0, '#f4f1f8'), (14, -2, '#e0475a'), (21, -7, '#ffd34a'), (21, 3, '#3f66a8'), (28, -12, '#8a5fa8'), (28, -2, '#23222e'), (28, 8, '#f29a2e')):
        x, y = P(mu + du, mv + dv, 44)
        pastille(x, y, 3.2, c)
    trait_(P(mu - 50, mv + 5, 52), P(mu - 31, mv + 1, 46), '#e8bd6c', 2)


def bouteilles():
    cols = ['#e0475a', '#f29a2e', '#8cc04a', '#5aa7e0', '#d9a84a', '#cc5f86', '#eef0f8', '#8a5fa8']
    for k, z in enumerate((66, 100, 134)):
        boite(0, 17, 62, 258, z - 5, z, '#a5673a')
        for i, v in enumerate(range(74, 252, 16)):
            c = cols[(i * 3 + k * 5) % 8]
            h = 12 + (i + k) % 3 * 2
            corps = lambda f, a, b, zz, c=c, z=z: rgb('#f4ead4') if z + 4 <= zz < z + 8 else sh(c, .74 if f == 'R' else .9 if f == 'C' else 1.12)
            cyl(8, v, 3.8, z, z + h, c, cote=corps)
            toit(8, v, z + h, [(0, 3.8), (3, 1.6)], c)
            cyl(8, v, 1.4, z + h + 3, z + h + 9, sh(c, .85))
            cyl(8, v, 1.7, z + h + 9, z + h + 11, '#e8bd6c')


def salon_bar():
    g.fond = Image.new('RGBA', (W, H), (22, 24, 34, 255))
    structure(brique_mur, boiserie, sol_bar, socle=('#6b3f22', '#4a2a18'), flanc=('#8a5a44', '#6e4030'))
    with objet('tapis billard', 'sol'):
        g.tapis(250, 410, 180, 280, '#7c2430', '#4a1a22', '#2f5670')
        g.tapis(120, 250, 290, 410, '#2f5f70', '#1f3f4a', '#8a3a4a', 1.2)
    for c, r, t, f in ((180, 100, '#ffd98a', .28), (90, 160, '#ffd98a', .24), (330, 232, '#ffe9b0', .2), (170, 345, '#ffd98a', .2), (340, 370, '#ffd98a', .24), (440, 60, '#ff8ac0', .3)):
        lumiere(c, r, 90 if f > .25 else 75, t, f)
    with objet('enseigne', 'mur'):
        enseigne('u', 92, 178, 'LE COCON', '#ff5a9a')
    with objet('enseigne BAR', 'mur'):
        enseigne('v', 46, 150, 'BAR', '#4fd0e8', 4)
    with objet('télé', 'mur'):
        tele(158, 280, 108, 184, match_tele)
    with objet('fléchettes', 'mur'):
        flechettes(342, 128)
    with objet('applique 1', 'mur'):
        applique('v', 22, 110)
    with objet('applique 2', 'mur'):
        applique('v', 386, 128)
    with objet('applique 3', 'mur'):
        applique('u', 350, 120)
    with objet('applique 4', 'mur'):
        applique('u', 30, 160)
    with objet('étagères'):
        bouteilles()
    debout(hasard(4), 33, 164)
    with objet('comptoir'):
        boite(52, 78, 52, 270, 0, 44, '#7e4a25', cote=panneaux)
        boite(48, 84, 48, 274, 44, 50, '#e0b070', r=4)
        for v in (112, 126):
            cyl(62, v, 3, 50, 66, '#d9a84a')
            boite(60, 70, v - 2, v + 2, 62, 65, '#d9a84a')
            boite(60, 64, v - 1, v + 1, 66, 74, '#23222e')
        for v in (72, 190, 204):
            g.verre(70, v, 50)
        g.fruits(66, 250, 50)
        toit(66, 160, 50, [(0, 5), (4, 9), (6, 9)], '#f4ead4')
        x, y = P(66, 160, 58)
        for dx, dy in ((-3, 0), (2, -1), (0, 1), (4, 1), (-5, 1)):
            pastille(x + dx, y + dy, 2.2, '#c98a4f')
    for i, (v, spec) in enumerate(((68, hasard(2)), (114, None), (160, FAMILLE['Papy Jac']), (206, None), (252, hasard(9)))):
        with objet(f'tabouret {i}'):
            g.tabouret(104, v, spec, '#c4453f')
    with objet('banquette'):
        g.canape_v(150, 292, 10, '#a8323e', [FAMILLE['Julie'], None, hasard(21)])
    with objet('table banquette'):
        table_ronde(222, 100, (('verre', -8, 2), ('verre', 8, -4), ('fruits', 0, 4)), 22)
    with objet('juke-box'):
        jukebox(424)
    debout(hasard(30), 436, 74, 0, True)
    debout(hasard(16), 344, 76, 0, False)
    debout(hasard(13), 236, 240)
    with objet('billard'):
        billard(268, 196, 392, 264)
    debout(hasard(17), 420, 226, 0, True)
    with objet('banquette du coin'):
        g.canape_u(4, 302, 424, '#3f66a8', [hasard(11), None])
    with objet('table basse du coin'):
        table_ronde(88, 366, (('tasse', -4, -2), ('tasse', 6, 6)), 18, 24)
    with objet('chaise A'):
        g.chaise_u(124, 331, FAMILLE['Maxime'])
    with objet('chaise B'):
        g.chaise_v(172, 286, None)
    with objet('table A'):
        table_ronde(184, 345, (('verre', -6, -4), ('tasse', 6, 4)))
    with objet('chaise C'):
        g.chaise_u(278, 361, None)
    with objet('chaise D'):
        g.chaise_v(326, 314, FAMILLE['Moumoune'])
    with objet('table B'):
        table_ronde(339, 374, (('carafe', -4, -4), ('verre', 9, 4)))
    with objet('mange-debout'):
        table_ronde(440, 322, (('verre', -5, 0), ('verre', 6, 3)), 17, 52)
    debout(hasard(26), 406, 334)
    debout(hasard(40), 446, 284, 0, True)
    with objet('plante 1'):
        g.plante(462, 418, 13, 28, 1.0, '#e9dfc4', 4)
    return g.fond


# ================================================================== 2. SOIRÉE TÉLÉ ET JEUX
def mur_cine(a, z, f=1.0):
    if z >= HM - 8:
        return sh('#4a3a7a', f)
    if HM - 16 <= z < HM - 12:
        return rgb('#ff7ad0') if f == 1.0 else rgb('#5ad8ff')
    if HM - 20 <= z < HM - 8:
        return mix('#ff7ad0' if f == 1.0 else '#5ad8ff', '#2a2450', .6)
    if z < 10:
        return sh('#17132a', f)
    q = a % 30
    return sh('#2a2450' if q >= 3 else '#342c62', f)


def moquette(u, v):
    k = al(int(u // 4), int(v // 4), 7)
    if k > .965:
        return rgb(['#ff7ad0', '#5ad8ff', '#ffd34a'][int(al(int(u // 4), int(v // 4), 3) * 3) % 3])
    return rgb('#3a2c5c') if (int(u // 40) + int(v // 40)) % 2 else rgb('#352854')


def film(x, y):
    if y < .22 + .1 * sin(x * 9) and y < .34:
        return '#1f4a58'
    if y < .42 - .5 * abs(x - .32):
        return '#2f5f70' if x < .32 else '#27505f'
    if hypot((x - .72) * 1.6, y - .42) < .17:
        return '#ffd35a'
    fx, fy = x - .26, y - .7
    if abs(fx) < .035 and abs(fy) < .14:
        return '#e0475a' if fy > .08 else '#5ad8ff' if abs(fy - .02) < .03 and abs(fx) < .018 else '#f4f1f8'
    if abs(fx) < .075 and -.16 < fy < -.07 and abs(fx) > .02:
        return '#e0475a'
    if abs(fx) < .02 and -.26 < fy < -.14:
        return '#ff9a2e'
    if y > .72 and al(int(x * 70), int(y * 40)) > .95:
        return '#ffffff'
    return '#f59a52' if y < .4 else '#e86a62' if y < .52 else '#9a5a8c' if y < .68 else '#4a3a7a' if y < .84 else '#2a2450'


def affiche(a0, z0, dessin):
    l = g.neuf()
    fu(l, 2, a0, a0 + 44, z0, z0 + 58, lambda v, z: rgb('#d9a84a') if v - a0 < 3 or a0 + 44 - v < 3 or z - z0 < 3 or z0 + 58 - z < 3 else rgb(dessin((a0 + 44 - v) / 44, (z - z0) / 58)))
    g.poser(l)


def planete(x, y):
    d = hypot(x - .5, (y - .55) * 1.3)
    if abs(hypot((x - .5) * .9, (y - .55 + (x - .5) * .35) * 3.6) - .42) < .05 and not (d < .24 and y > .55):
        return '#ffd34a'
    if d < .24:
        return '#f59a52' if y > .6 else '#e86a62'
    return '#ffffff' if al(int(x * 22), int(y * 28), 5) > .94 else '#1d2c5c'


def fusee(x, y):
    if hypot(x - .5, y - .5) < .3:
        return '#5ad8ff' if (x - .5) + (y - .5) > 0 else '#3f96cc'
    if y < .2:
        return '#ff7ad0' if int(x * 8) % 2 else '#f4f1f8'
    return '#2a2450'


def enceinte(u0, u1):
    boite(u0, u1, 4, 26, 0, 84, '#23222e', r=2)
    m = (u0 + u1) / 2
    for z, r in ((24, 8), (56, 6)):
        l = g.neuf()
        fv(l, 26.6, u0 + 1, u1 - 1, z - 10, z + 10, lambda a, zz: rgb('#5ad8ff') if r - 1.6 < hypot(a - m, zz - z) < r else rgb('#44475c') if hypot(a - m, zz - z) < r - 1.6 else None)
        g.fond.alpha_composite(l.im)


def borne(v0, col, jeu):
    boite(4, 34, v0, v0 + 34, 0, 96, col, r=2)
    boite(32, 46, v0 + 2, v0 + 32, 34, 42, '#23222e', r=2)
    l = g.neuf()

    def ecran(v, z):
        x, y = (v0 + 30 - v) / 26, (z - 50) / 30
        if jeu == 0:
            if y < .12:
                return rgb('#5ad8ff') if abs(x - .5) < .14 else rgb('#14122a')
            return rgb(['#e0475a', '#ffd34a', '#8cc04a'][int(x * 5) % 3]) if y > .45 and int(x * 6) % 2 == int(y * 6) % 2 else rgb('#14122a')
        if (abs(x - .3) < .12 and .2 < y < .5) or (abs(x - .7) < .1 and .2 < y < .42):
            return rgb('#ffd34a') if x < .5 else rgb('#ff7ad0')
        return rgb('#8cc04a') if y < .2 else rgb('#27407a')
    fu(l, 34.6, v0 + 4, v0 + 30, 50, 80, ecran)
    fu(l, 34.6, v0 + 3, v0 + 31, 83, 93, lambda v, z: rgb('#ffd34a') if int(v / 4) % 2 else rgb('#ff7ad0'))
    g.poser(l)
    x, y = P(40, v0 + 11, 45)
    trait_((x, y), (x, y - 7), '#c8ccda', 2)
    pastille(x, y - 8, 3, '#e0475a')
    for dv, c in ((21, '#ffd34a'), (27, '#5ad8ff')):
        x, y = P(40, v0 + dv, 43)
        pastille(x, y, 2.6, c, ry=2)


def chariot_popcorn(u, v):
    for du in (4, 26):
        x, y = P(u + du, v + 30, 9)
        pastille(x, y, 8, '#23222e', ry=9)
        pastille(x, y, 3, '#d9a84a')
    boite(u, u + 32, v, v + 28, 14, 38, '#c4343e', r=2)
    boite(u + 2, u + 30, v + 2, v + 26, 38, 70, '#cfeefb', cote=lambda f, a, b, z: rgb('#ffe27a') if z < 52 + 5 * al(int((a + b) // 4), 3) and al(int((a + b) // 3), int(z // 3)) > .2 else rgb('#fff6c8') if z < 54 else sh('#bfe8fb', 1.12 if int(a + b) % 17 < 3 else .98))
    boite(u - 2, u + 34, v - 2, v + 30, 70, 78, '#c4343e', r=3, cote=lambda f, a, b, z: rgb('#f4f1f8') if int((a + b) / 6) % 2 else rgb('#c4343e'))


def bureau_jeu(u, v):
    for du, dv in ((2, 2), (28, 2), (2, 46), (28, 46)):
        boite(u + du, u + du + 4, v + dv, v + dv + 4, 0, 30, '#44475c')
    boite(u, u + 34, v, v + 52, 30, 35, '#e9dfc4', r=2)
    boite(u + 18, u + 26, v + 20, v + 32, 35, 38, '#23222e')
    boite(u + 20, u + 24, v + 8, v + 44, 38, 62, '#23222e', r=1)
    boite(u + 4, u + 12, v + 12, v + 38, 35, 37, '#5ad8ff')


def salon_tele():
    g.fond = Image.new('RGBA', (W, H), (22, 24, 34, 255))
    structure(lambda u, z: mur_cine(u, z, 1.0), lambda v, z: mur_cine(v, z, .9), moquette, arete='#5a4a8a', flanc=('#3a2c6a', '#2c2250'), socle=('#4a3a7a', '#2a2450'))
    with objet('tapis', 'sol'):
        g.tapis(92, 330, 66, 196, '#4a3a8a', '#2a2050', '#c4457a')
        l = g.neuf()
        cols = ['#ff7ad0', '#5ad8ff', '#ffd34a', '#8cc04a', '#b88aff']
        top(l, 1, 130, 250, 300, 408, lambda u, v: rgb('#23222e') if (u - 130) % 24 < 2 or (v - 300) % 27 < 2 else sh(cols[(int((u - 130) // 24) * 2 + int((v - 300) // 27) * 3) % 5], 1.25 if (u - 130) % 24 < 9 and (v - 300) % 27 < 9 else 1))
        g.poser(l)
    for c, r, t, f in ((220, 40, '#9fd8ff', .35), (190, 354, '#ff7ad0', .2), (60, 140, '#ffd98a', .2), (400, 40, '#b88aff', .25)):
        lumiere(c, r, 110, t, f)
    with objet('télé', 'mur'):
        tele(136, 294, 66, 178, film)
    with objet('affiche 1', 'mur'):
        affiche(52, 132, planete)
    with objet('affiche 2', 'mur'):
        affiche(146, 132, fusee)
    with objet('enseigne JEUX', 'mur'):
        enseigne('u', 252, 170, 'JEUX', '#ffd34a', 4)
    with objet('meuble télé'):
        boite(148, 282, 4, 28, 0, 26, '#5a4a8a', r=2)
        boite(196, 232, 10, 24, 26, 34, '#23222e', r=2)
        boite(166, 180, 12, 22, 26, 30, '#f4f1f8', r=3)
        boite(248, 262, 12, 22, 26, 30, '#f4f1f8', r=3)
    with objet('enceinte g'):
        enceinte(102, 126)
    with objet('enceinte d'):
        enceinte(300, 322)
    with objet('canapé violet'):
        g.canape_u(4, 62, 232, '#6a55b8', [hasard(5), FAMILLE['Maxime'], None])
    with objet('table basse'):
        g.table(84, 122, 104, 192, 20, '#e9dfc4', '#44475c')
        toit(102, 124, 20, [(0, 7), (5, 11), (7, 11)], '#e0475a')
        x, y = P(102, 124, 29)
        for dx, dy in ((-5, 0), (0, -3), (5, 0), (-2, 2), (3, 2), (1, -1)):
            pastille(x + dx, y + dy, 3, '#fff0b0')
        g.verre(108, 154, 20)
        g.verre(96, 172, 20)
        boite(98, 106, 140, 150, 20, 23, '#23222e')
    for i, (u, v, c, spec) in enumerate(((168, 112, '#ff7ad0', FAMILLE['Julie']), (228, 140, '#ffd34a', None), (290, 108, '#5ad8ff', hasard(9)))):
        with objet(f'pouf {i}'):
            g.pouf(u, v, c, spec)
    with objet('canapé rouge'):
        g.canape_v(374, 478, 8, '#c4454f', [hasard(2), None])
    with objet('borne 1'):
        borne(264, '#3f66a8', 0)
    debout(hasard(17), 68, 284, 0, False)
    with objet('borne 2'):
        borne(314, '#8a3a9a', 1)
    debout(hasard(26), 68, 334, 0, False)
    with objet('chariot pop-corn'):
        chariot_popcorn(438, 164)
    debout(hasard(18), 448, 238, 0, True)
    debout(hasard(30), 242, 252)
    with objet('baby-foot'):
        g.babyfoot(266, 250)
    debout(hasard(32), 390, 262, 0, True)
    debout(hasard(8), 150, 356, 0, False)
    debout(hasard(23), 224, 334, 0, True)
    with objet('pouf coin'):
        g.pouf(58, 418, '#8cc04a', hasard(21))
    with objet('pouf coin 2'):
        g.pouf(110, 418, '#f29a2e', None)
    with objet('chaise gamer'):
        g.chaise_u(356, 362, hasard(14), '#c4343e')
    with objet('bureau'):
        bureau_jeu(400, 348)
    return g.fond


# ================================================================== 3. TERRASSE ET PISCINE
PISCINE = (176, 388, 128, 290)


def muret(a, z):
    if z >= 42:
        return rgb('#d9805a')
    if z >= 38:
        return rgb('#b8603f')
    q = a % 46
    return rgb('#e8dcc8') if (z % 19 < 1.5 or q < 1.5) else rgb('#f8efdd')


def terrasse(u, v):
    r = int(u // 15)
    a = v + al(r, 5) * 60
    if u % 15 < 1.2 or a % 70 < 1.2:
        return rgb('#9a6c44')
    base = ['#d9ac72', '#cfa068', '#e0b57c', '#d4a56c'][int(al(r, int(a // 70), 3) * 4) % 4]
    return sh(base, 1.14) if u % 15 < 2.4 else rgb(base)


def eau(u, v):
    s = sin(u / 11 + sin(v / 9) * 2) + sin(v / 8 + sin(u / 13) * 2)
    c = rgb('#3fb4e0')
    if s > 1.25:
        c = rgb('#a8e8f8')
    elif s > .8:
        c = rgb('#6fd0ee')
    elif s < -1.3:
        c = rgb('#2f9ccc')
    return c


def piscine():
    u0, u1, v0, v1 = PISCINE
    l = g.neuf()
    top(l, .5, u0 - 12, u1 + 12, v0 - 12, v1 + 12, lambda u, v: rgb('#c9c0b0') if (u - u0 + 12) % 26 < 1.4 or (v - v0 + 12) % 26 < 1.4 else rgb('#f4eee0'))
    g.poser(l)
    trou = g.neuf()
    top(trou, .5, u0, u1, v0, v1, lambda u, v: (0, 0, 0))
    m = np.asarray(trou.im)[:, :, 3] > 0
    l = g.neuf()
    top(l, -10, u0 - 30, u1, v0 - 30, v1, eau)
    carreau = lambda a, z: rgb('#dff4fb') if a % 14 < 1.2 or z > -2 else rgb('#8fd0e8')
    fv(l, v0, u0, u1, -10, 1, carreau)
    fu(l, u0, v0, v1, -10, 1, lambda a, z: sh(carreau(a, z), .86))
    arr = np.asarray(l.im).copy()
    arr[~m] = 0
    bord_ = m & ~(np.roll(m, 1, 0) & np.roll(m, -1, 0) & np.roll(m, 1, 1) & np.roll(m, -1, 1))
    arr[bord_] = OUT + (255,)
    g.fond.alpha_composite(Image.fromarray(arr))
    return m


def anneau(cx, cy, col, devant):
    """bouée : la moitié arrière avant le nageur, la moitié avant après."""
    l = g.neuf()
    for y in range(int(cy) - 14, int(cy) + 15):
        for x in range(int(cx) - 26, int(cx) + 27):
            e = ((x + .5 - cx) / 23) ** 2 + ((y + .5 - cy) / 11.5) ** 2
            i = ((x + .5 - cx) / 13) ** 2 + ((y + .5 - cy) / 6) ** 2
            if e <= 1 < i and (y + .5 >= cy) == devant:
                ang = __import__('math').atan2((y - cy) * 2, x - cx)
                c = col if int((ang + pi) / (pi / 4)) % 2 else '#f8f6fc'
                l.p(x, y, sh(c, 1.15) if e < .55 else sh(c, .85) if e > .82 else c)
    g.poser(l, mix(col, OUT, .6))


def nageur(spec, u, v, col, m_piscine):
    x, y = P(u, v, -10)
    anneau(x, y, col, False)
    if spec:
        debout(spec, u, v, -10 - 44, False, False)
        # l'eau repasse devant tout ce qui est sous la surface
        l = g.neuf()
        for yy in range(int(y), int(y) + 56):
            for xx in range(int(x) - 30, int(x) + 31):
                courbe = y + 6 * sqrt(max(0, 1 - ((xx - x) / 24) ** 2))
                if 0 <= xx < W and 0 <= yy < H and yy >= courbe and m_piscine[yy, xx]:
                    s = 2 * (yy + .5 - OY - 10)
                    a, b = (s + xx + .5 - OX) / 2, (s - xx - .5 + OX) / 2
                    l.p(xx, yy, eau(a, b))
        with objet('eau', 'sol'):
            g.fond.alpha_composite(l.im)
    anneau(x, y, col, True)


def jacuzzi(cu, cv, R, gens):
    cote = lambda f, u, v, z: sh('#a5673a', (.78 if f == 'R' else .9 if f == 'C' else 1.0) * (.8 if int((u - v) // 9) % 2 else 1)) if not (20 < z < 24 or 6 < z < 10) else rgb('#575a72')
    cyl(cu, cv, R, 0, 30, '#a5673a', cote=cote, dessus=lambda u, v: eau(u * 2, v * 2) if hypot(u - cu, v - cv) < R - 7 else rgb('#e0b070'))
    for spec, du, dv in gens:
        if spec:
            debout(spec, cu + du, cv + dv, 30 - 37, False, False)
    x, y = P(cu, cv, 30)
    rx, ry = (R - 7) * 1.414, (R - 7) * .707
    l = g.neuf()
    for yy in range(int(y) - 2, int(y + ry) + 3):
        for xx in range(int(x - rx) - 1, int(x + rx) + 2):
            if ((xx + .5 - x) / rx) ** 2 + ((yy + .5 - y) / ry) ** 2 <= 1 and yy >= y - 2 + .15 * (yy - y):
                s = 2 * (yy + .5 - OY + 30)
                a, b = (s + xx + .5 - OX) / 2, (s - xx - .5 + OX) / 2
                bulle = al(xx // 3, yy // 2, 4) > .86
                l.p(xx, yy, rgb('#e8fbff') if bulle else eau(a * 2, b * 2))
    with objet('eau jacuzzi', 'sol'):
        g.fond.alpha_composite(l.im)
    # le bord avant de la cuve repasse devant les baigneurs
    l = g.neuf()
    bloc(l, rond(cu, cv, R), 0, 30, '#a5673a', cote=cote, dessus=lambda u, v: None if hypot(u - cu, v - cv) < R - 7 else rgb('#e0b070'))
    g.contour(l)
    arr = np.asarray(l.im).copy()
    yy, xx = np.mgrid[0:H, 0:W] + .5
    dedans = ((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2 <= 1
    arr[(yy < y) | dedans] = 0
    with objet('bord jacuzzi', 'sol'):
        g.fond.alpha_composite(Image.fromarray(arr))


def transat(u, v, col, spec):
    for du, dv in ((2, 2), (60, 2), (2, 26), (60, 26)):
        boite(u + du, u + du + 4, v + dv, v + dv + 4, 0, 12, '#8a5530')
    boite(u, u + 68, v, v + 32, 12, 17, '#c98a4f', r=2)
    boite(u + 8, u + 66, v + 3, v + 29, 17, 22, col, r=3, dessus=lambda a, b: rgb('#f8f6fc') if int(a / 9) % 2 else rgb(col))
    boite(u, u + 10, v + 2, v + 30, 17, 48, sh(col, 1.05), r=3)
    if spec:
        assis(spec, u + 24, v + 16, 24, 'u')


def parasol(u, v, c1, c2, h=112, R=40):
    cyl(u, v, 8, 0, 4, '#8a90a8')
    cyl(u, v, 2.4, 4, h, '#c8ccda')
    toit(u, v, h - 8, [(0, R), (4, R - 2), (14, R * .55), (22, 4)], c1, lambda k, z, c: sh(c2, c[0] / max(1, rgb(c1)[0]) if rgb(c1)[0] else 1) if int((k + 1.05) * 3.4) % 2 else c)
    x, y = P(u, v, h + 16)
    pastille(x, y, 3, '#ffd34a')


def palmier(u, v, h=150, graine=1):
    for i in range(int(h // 16)):
        du = 5 * sin(i / 6)
        cyl(u + du, v, 6.5 - i * .22, i * 16, i * 16 + 16, '#a5764a' if i % 2 else '#8a5f38')
    x, y = P(u + 5 * sin(h // 16 / 6), v, h)
    for i, a in enumerate((2.95, 2.2, 1.6, .95, .2, -.45, 3.6)):
        l = g.neuf()
        g.feuille(l, x, y, a, 46 + al(i, graine) * 12, 9.5, ['#2f8a4c', '#3fa25c', '#57b457'][i % 3])
        g.fond.alpha_composite(l.im)
    for dx, dy in ((-5, 4), (4, 5), (0, 9)):
        pastille(x + dx, y + dy, 5, '#8a5530')


def haie():
    for plan in ('v', 'u'):
        for i, a in enumerate(range(8, U if plan == 'v' else V, 17)):
            x, y = P(a, -4, 52) if plan == 'v' else P(-4, a, 52)
            pastille(x, y - al(i, 3) * 5, 12, ['#2f8245', '#3f9a4c', '#57b457'][i % 3], trait=(24, 62, 40), ry=11, ombre_=3, clair=3)
            if al(i, 9, len(plan)) > .55:
                for dx, dy in ((-4, -3), (3, 1), (-1, 4)):
                    pastille(x + dx, y + dy - al(i, 3) * 5, 2.4, '#ff6a9a' if plan == 'v' else '#ffd34a', ombre_=0)


def barbecue(u, v):
    for du, dv in ((2, 2), (28, 2), (2, 46), (28, 46)):
        boite(u + du, u + du + 3, v + dv, v + dv + 3, 0, 30, '#575a72')
    boite(u, u + 34, v, v + 52, 30, 44, '#2c2a38', r=4)

    def grille(a, b):
        d = min(a - u, u + 34 - a, b - v, v + 52 - b)
        return rgb('#c8ccda') if d < 3 else rgb('#8a90a8') if int(b / 4) % 2 else rgb('#e8481c') if al(int(a // 4), int(b // 4)) > .5 else rgb('#3a2420')
    l = g.neuf()
    top(l, 44.5, u + 1, u + 33, v + 1, v + 51, grille)
    g.poser(l)
    for dv in (10, 20, 30, 40):
        boite(u + 9, u + 26, v + dv, v + dv + 5, 45, 49, '#b8503c' if dv % 20 else '#c98a4f', r=2)
    x, y = P(u + 16, v + 24, 66)
    for i, (dx, dy, r) in enumerate(((0, 0, 4), (6, -9, 5), (1, -19, 6))):
        pastille(x + dx, y + dy, r, '#e8e6f0', trait=(150, 150, 170))


def paillote(u, v):
    for du, dv in ((0, 0), (86, 0), (0, 44), (86, 44)):
        boite(u + du, u + du + 6, v + dv, v + dv + 6, 0, 150, '#a5764a')
    debout(hasard(30), u + 46, v + 22)
    boite(u + 8, u + 84, v + 40, v + 58, 0, 42, '#c9a24a', r=2, cote=lambda f, a, b, z: sh('#c9a24a', (.8 if f == 'R' else 1) * (1.15 if int((a + b) / 6) % 2 else .92)))
    boite(u + 6, u + 86, v + 36, v + 62, 42, 48, '#8a5530', r=2)
    g.fruits(u + 22, v + 50, 48)
    g.verre(u + 58, v + 50, 48)
    g.verre(u + 72, v + 48, 48)


def toit_paille(u, v):
    cu, cv = u + 46, v + 26
    l = g.neuf()
    tour(l, cu, cv, [(150, 62), (156, 58), (182, 6)], '#d9b45a', lambda k, z, c: sh(c, .78) if (int((k + 1) * 14) + int(z // 6)) % 3 == 0 else c)
    g.poser(l, (90, 60, 24))


def serviette(u0, v0, c1, c2):
    l = g.neuf()
    top(l, 1, u0, u0 + 40, v0, v0 + 66, lambda u, v: rgb(c1) if int((v - v0) / 11) % 2 else rgb(c2))
    g.poser(l)


def salon_piscine():
    g.fond = Image.new('RGBA', (W, H), (22, 24, 34, 255))
    structure(muret, lambda v, z: sh(muret(v, z), .9), terrasse, haut=46, arete='#d9805a', flanc=('#d8cbb0', '#c4b496'), socle=('#b9895a', '#8a5f38'))
    with objet('haie', 'sol'):
        haie()
    with objet('piscine', 'sol'):
        m = piscine()
    with objet('serviette', 'sol'):
        serviette(18, 196, '#e0475a', '#f8f6fc')
        g.tapis(330, 458, 330, 424, '#3f7f9f', '#2a5468', '#d9804a', 1.2)
    nageur(FAMILLE['Julie'], 222, 176, '#e0475a', m)
    nageur(hasard(9), 326, 190, '#ffb02e', m)
    nageur(hasard(21), 254, 250, '#3fa25c', m)
    x, y = P(212, 266, -6)
    pastille(x, y, 13, '#ffd34a', ry=9)
    pastille(x + 7, y - 11, 7, '#ffd34a')
    forme([(x + 12, y - 12), (x + 21, y - 9), (x + 12, y - 7)], '#f29a2e', 1, 0)
    pastille(x + 9, y - 13, 1.4, '#23222e', ombre_=0, clair=0)
    with objet('palmier 1'):
        palmier(30, 30, 160, 3)
    with objet('barbecue'):
        barbecue(72, 24)
    debout(FAMILLE['Papy Jac'], 130, 52, 0, True)
    with objet('paillote'):
        paillote(330, 14)
    with objet('toit paillote', 'sol'):
        toit_paille(330, 14)
    for i, (u, spec) in enumerate(((356, FAMILLE['Maxime']), (404, None))):
        with objet(f'tabouret {i}'):
            g.tabouret(u, 96, spec, '#f29a2e')
    with objet('parasol 1'):
        parasol(28, 132, '#e0475a', '#f8f6fc')
    with objet('transat 1'):
        transat(52, 98, '#3f9ad0', hasard(2))
    with objet('transat 2'):
        transat(52, 150, '#e86a62', None)
    with objet('table transats'):
        table_ronde(140, 142, (('verre', -3, -3), ('verre', 4, 4)), 12, 24)
    debout(hasard(17), 34, 228, 0, False)
    with objet('jacuzzi'):
        jacuzzi(90, 342, 52, ((hasard(5), -22, 2), (hasard(11), 2, -22), (None, 0, 0)))
    debout(hasard(13), 196, 340)
    debout(hasard(26), 250, 372, 0, True)
    with objet('parasol 2'):
        parasol(412, 186, '#ffb02e', '#f8f6fc', 120)
    with objet('chaise jardin 2'):
        g.chaise_v(424, 164, None, '#e9dfc4')
    with objet('table jardin'):
        table_ronde(436, 214, (('carafe', -5, -5), ('verre', 8, 2), ('fruits', -2, 8)), 24, 34, '#f4f0e8')
    with objet('chaise jardin'):
        g.chaise_u(386, 204, FAMILLE['Moumoune'], '#e9dfc4')
    debout(hasard(8), 416, 300, 0, True)
    with objet('pouf plage 1'):
        g.pouf(356, 372, '#3fa894', hasard(1))
    with objet('pouf plage 2'):
        g.pouf(424, 386, '#e86a9a', None)
    with objet('table plage'):
        table_ronde(394, 398, (('tasse', 0, 0),), 13, 20)
    with objet('palmier 2'):
        palmier(26, 420, 132, 8)
    return g.fond


# ================================================================== 4. SOUS LA MER
def poisson(a, z, cx, cz, t, col, sens):
    dx, dz = (a - cx) * sens, z - cz
    if (dx / t) ** 2 + (dz / (t * .56)) ** 2 < 1:
        if hypot(dx - t * .55, dz - t * .14) < max(1.4, t * .13):
            return rgb('#14122a')
        return sh(col, 1.25) if dz > t * .2 else rgb('#f8f6fc') if abs(dx + t * .05) < t * .12 else sh(col, .8) if dz < -t * .2 else rgb(col)
    if -t * 1.55 < dx <= -t * .85 and abs(dz) < (-dx - t * .7) * .75:
        return sh(col, .8)
    return None


def mer(a, z, graine, poissons):
    if z >= HM - 10:
        return rgb('#e8bd6c') if z >= HM - 4 else rgb('#a8803c')
    if a % 120 < 9 or a % 120 > 117:
        return rgb('#7a5a28') if a % 120 > 117 else rgb('#e8bd6c') if (z % 26) < 4 and 3 < a % 120 < 7 else rgb('#c4963c')
    if z < 9:
        return rgb('#c4963c') if z >= 6 else rgb('#7a5a28')
    for p in poissons:
        c = poisson(a, z, *p)
        if c:
            return c
    fond_ = 20 + 7 * sin(a / 23 + graine) + 4 * sin(a / 9)
    if z < fond_:
        return rgb('#e8d49a') if al(int(a // 3), int(z // 3), graine) > .2 else rgb('#c9b070')
    for k in range(14):
        s = k * 37 + al(k, graine) * 22 + 12
        haut = 40 + al(k, graine, 3) * 62
        if z < haut and abs(a - s - 5 * sin(z / 13 + k)) < 2.6 * (1 - (z - 20) / (haut * 1.4)) + .8:
            return rgb('#3f9a6c') if k % 2 else rgb('#2f7f58')
    for k in range(7):
        s = k * 74 + 40 + al(k, graine, 9) * 20
        for du, dz_, r in ((0, 24, 12), (11, 31, 8), (-10, 33, 7)):
            if hypot(a - s - du, z - dz_) < r:
                return sh(['#e86a62', '#cc5f9a', '#f29a2e'][k % 3], 1.2 if al(int(a // 3), int(z // 3), 2) > .7 else 1)
    k = max(0, min(4, int((HM - z) / 50)))
    eaux = ['#4fc4e0', '#38a6d0', '#2a86bc', '#1f6aa4', '#18528a']
    c = rgb(eaux[k])
    if (HM - z) % 50 > 44 and k < 4 and (int(a) + int(z)) % 2:
        c = rgb(eaux[k + 1])
    if ((a + z * .55) % 83) < 12 and z > 70:
        c = sh(c, 1.14)
    if al(int(a // 4), int(z // 4), graine + 1) > .985:
        c = rgb('#dff8ff')
    return c


def mosaique(u, v):
    d = hypot(u - 250, v - 230)
    if d < 118:
        if 108 < d or 72 < d < 80:
            return rgb('#e8bd6c')
        a = __import__('math').atan2(v - 230, u - 250)
        if d > 80:
            return rgb('#2a86bc') if int((a + pi) / (pi / 14)) % 2 else rgb('#4fc4e0')
        if d < 26 + 30 * max(0, cos(5 * a)) ** 2:
            return rgb('#f29a7a') if d > 8 else rgb('#ffd34a')
        return rgb('#f4ead4')
    if u % 22 < 1.2 or v % 22 < 1.2:
        return rgb('#1f5a6c')
    return rgb(['#2f7f8c', '#368c98', '#2a7482'][int(al(int(u // 22), int(v // 22), 2) * 3) % 3])


def coquille(x, y, r, col):
    """dossier en coquille Saint-Jacques, centré en bas."""
    pts = [(x, y + 8)]
    n = 7
    for i in range(n * 4 + 1):
        a = pi * (1.04 - 1.08 * i / (n * 4))
        k = 1 + .09 * abs(sin(i * pi / 4))
        pts.append((x + cos(a) * r * k, y - sin(a) * r * k))
    forme(pts, col, 4, 3)
    for i in range(1, n):
        a = pi * (1.04 - 1.08 * i / n)
        trait_((x, y + 4), (x + cos(a) * r * .88, y - sin(a) * r * .88), sh(col, .8), 1, False)


def siege_coquille(u, v, col, spec, dx=-7):
    x, y = P(u, v, 30)
    coquille(x + dx, y - 6, 30, col)
    toit(u, v, 0, [(0, 13), (5, 16), (17, 19), (22, 17)], sh(col, .9))
    cyl(u, v, 16, 22, 27, sh(col, 1.3))
    if spec:
        assis(spec, u, v, 27, 'u')


def lampe_bulle(u, v, h=84):
    cyl(u, v, 9, 0, 4, '#7a5a28')
    cyl(u, v, 2, 4, h, '#c4963c')
    toit(u, v, h, [(0, 5), (4, 11), (10, 14), (16, 11), (20, 5)], '#bff4ff', lambda k, z, c: sh(c, 1.2) if -.7 < k < -.35 else c, (40, 100, 140))


def pieuvre(u, v):
    x, y = P(u, v, 0)
    col = '#9a5fc4'
    for i, (dx, dy, courbe) in enumerate(((-30, 2, -1), (-20, 9, 1), (-8, 12, -1), (8, 12, 1), (20, 9, -1), (30, 2, 1))):
        for k in range(14):
            t = k / 13
            px_ = x + dx * t + courbe * sin(t * 4.2) * 6
            py_ = y - 26 + (26 + dy) * t - 5 * sin(t * pi) * (1 if i in (0, 5) else 0)
            pastille(px_, py_, 7 - 4.6 * t, col, trait=mix(col, OUT, .55), ombre_=1, clair=1)
    forme([(x - 20, y - 26), (x - 22, y - 46), (x - 14, y - 60), (x, y - 66), (x + 14, y - 60), (x + 22, y - 46), (x + 20, y - 26), (x, y - 18)], col, 5, 4)
    for ex in (-8, 8):
        pastille(x + ex, y - 38, 6, '#ffffff', ry=7)
        pastille(x + ex + 1.5, y - 37, 3, '#2a1a3e', ombre_=0, clair=0)
        pastille(x + ex + .5, y - 39, 1.2, '#ffffff', ombre_=0, clair=0)
    for q in range(-5, 6):
        l = g.neuf()
        l.p(x + q, y - 28 + 3 - q * q / 8, '#4a2060')
        l.p(x + q, y - 28 + 4 - q * q / 8, '#4a2060')
        g.fond.alpha_composite(l.im)
    pastille(x - 14, y - 30, 3.4, '#ff9ac4', ry=2.4, ombre_=0)
    pastille(x + 14, y - 30, 3.4, '#ff9ac4', ry=2.4, ombre_=0)


def perle_geante(u, v):
    toit(u, v, 0, [(0, 26), (8, 34), (12, 32)], '#c4963c')
    x, y = P(u, v, 14)
    coquille(x, y - 8, 46, '#f2b8c8')
    forme([(x - 44, y - 2), (x - 26, y + 14), (x, y + 19), (x + 26, y + 14), (x + 44, y - 2), (x, y + 6)], '#e89ab0', 4, 2)
    pastille(x, y - 12, 17, '#f4f1f8', ombre_=6, clair=4)
    pastille(x - 6, y - 19, 4, '#ffffff', ombre_=0, clair=0)


def coffre(u, v):
    boite(u, u + 30, v, v + 48, 0, 22, '#8a5530', r=2)
    for dv in (5, 39):
        boite(u - .5, u + 31, v + dv, v + dv + 4, 0, 23, '#d9a84a')
    boite(u - 8, u - 1, v, v + 48, 10, 46, '#a5673a', r=3)
    for dv in (5, 39):
        boite(u - 8.5, u - .5, v + dv, v + dv + 4, 40, 47, '#d9a84a')
    x, y = P(u + 15, v + 24, 24)
    for i in range(34):
        dx, dy = (al(i, 1) - .5) * 40, (al(i, 2) - .5) * 14
        pastille(x + dx, y + dy + abs(dx) * .1 - 2, 3.4, '#ffd34a' if i % 6 else '#5ad8ff', trait=(150, 100, 20), ry=2.6)


def corail(u, v, col, k=1.0):
    toit(u, v, 0, [(0, 13), (8, 11)], '#c9b070')
    x, y = P(u, v, 8)

    def branche(x0, y0, a, lg, ep):
        x1, y1 = x0 + cos(a) * lg, y0 - sin(a) * lg
        for i in range(int(lg) + 1):
            t = i / max(1, lg)
            pastille(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, ep, col, trait=mix(col, OUT, .5), ombre_=1, clair=1)
        if ep > 2:
            branche(x1, y1, a + .55, lg * .72, ep - .9)
            branche(x1, y1, a - .5, lg * .66, ep - .9)
    branche(x, y, pi / 2, 20 * k, 4.4 * k)


def salon_mer():
    g.fond = Image.new('RGBA', (W, H), (22, 24, 34, 255))
    bancs_d = [(60, 172, 13, '#ff9a2e', 1), (96, 154, 9, '#ff9a2e', 1), (44, 140, 9, '#ff9a2e', 1), (300, 190, 16, '#ffd34a', -1), (420, 130, 11, '#ff6a9a', -1), (448, 150, 8, '#ff6a9a', -1), (180, 100, 10, '#8cf0c0', 1), (206, 214, 8, '#f4f1f8', 1)]
    bancs_g = [(80, 196, 12, '#ff6a9a', 1), (210, 160, 22, '#3fa894', -1), (340, 190, 12, '#ffd34a', 1), (372, 172, 8, '#ffd34a', 1), (300, 96, 9, '#ff9a2e', -1)]

    def meduse(a, z, ca, cz, r, col):
        if z >= cz and (a - ca) ** 2 + ((z - cz) * 1.2) ** 2 < r * r:
            return sh(col, 1.25) if a - ca < -r * .3 else rgb(col)
        if cz - r * 2 < z < cz and abs(a - ca) < r * .8 and (a - ca + 2.2 * sin((cz - z) / 6)) % (r * .5) < 1.6:
            return sh(col, 1.15)
        return None

    def tortue(a, z, ca, cz):
        if ((a - ca) / 30) ** 2 + ((z - cz) / 17) ** 2 < 1:
            return rgb('#3f8f5c') if (int((a - ca + 40) / 10) + int((z - cz + 40) / 9)) % 2 else rgb('#57a86c')
        if hypot(a - ca - 37, z - cz - 2) < 10:
            return rgb('#14122a') if hypot(a - ca - 41, z - cz - 5) < 2.2 else rgb('#9fd88a')
        for fa, fz in ((18, -16), (-18, -16), (16, 15)):
            if ((a - ca - fa) / 14) ** 2 + ((z - cz - fz) / 6) ** 2 < 1:
                return rgb('#8ac878')
        return None

    def mur_d(u, z):
        for c in (meduse(u, z, 396, 190, 17, '#ff9ae0'), meduse(u, z, 140, 196, 12, '#c8a8ff'), tortue(u, z, 318, 118)):
            if c and HM - 12 > z and not (u % 120 < 9 or u % 120 > 117):
                return c
        return mer(u, z, 2, bancs_d)

    def mur_g(v, z):
        c = meduse(v, z, 160, 196, 15, '#9ae8ff') or meduse(v, z, 420, 150, 13, '#ff9ae0')
        if c and HM - 12 > z and not (v % 120 < 9 or v % 120 > 117):
            return c
        return sh(mer(v, z, 5, bancs_g), .93)
    with objet('vitres', 'sol'):
        structure(mur_d, mur_g, mosaique, arete='#e8bd6c', flanc=('#a8803c', '#7a5a28'), socle=('#c4963c', '#7a5a28'))
    for c, r, f in ((250, 230, .16), (60, 60, .3), (440, 60, .3), (40, 300, .25), (420, 400, .2)):
        lumiere(c, r, 110, '#bff4ff', f)
    with objet('banc de nage'):
        g.canape_v(126, 298, 12, '#cc5f86', [FAMILLE['Julie'], hasard(9), hasard(2)])
    with objet('lampe 1'):
        lampe_bulle(58, 16)
    with objet('lampe 2'):
        lampe_bulle(318, 30)
    with objet('pieuvre'):
        pieuvre(392, 54)
    with objet('comptoir pieuvre'):
        boite(350, 446, 80, 100, 0, 30, '#3fa894', r=8, cote=lambda f, u, v, z: sh('#3fa894', (.8 if f == 'R' else 1) * (1.18 if hypot((u + v) % 16 - 8, z % 12 - 6) < 4 else 1)))
        boite(346, 450, 76, 104, 30, 36, '#f4ead4', r=8)
        for u, c in ((362, '#ff7ad0'), (398, '#ffd34a'), (434, '#5ad8ff')):
            toit(u, 90, 36, [(0, 3), (10, 5.5)], c)
    debout(hasard(32), 196, 128, 0, False)
    for i, (u, spec) in enumerate(((372, FAMILLE['Maxime']), (424, None))):
        with objet(f'tabouret {i}'):
            g.tabouret(u, 128, spec, '#f29a7a')
    with objet('corail 1'):
        corail(24, 54, '#e86a62', 1.3)
    with objet('coquille g1'):
        siege_coquille(46, 112, '#f2a0b4', hasard(5))
    with objet('coquille g2'):
        siege_coquille(46, 178, '#8ad0e8', None)
    with objet('coquille g3'):
        siege_coquille(46, 244, '#c8a8ff', hasard(11))
    with objet('table nacre'):
        table_ronde(112, 180, (('carafe', -4, -6), ('verre', 8, 2), ('tasse', -6, 8)), 24, 30, '#f4ead4')
    with objet('perle'):
        perle_geante(250, 230)
    debout(hasard(23), 186, 250)
    debout(hasard(17), 318, 212, 0, True)
    with objet('coffre'):
        coffre(440, 188)
    debout(hasard(40), 408, 222, 0, True)
    with objet('méridienne'):
        g.canape_u(4, 298, 420, '#3f96cc', [hasard(21), None])
    with objet('coquille a1'):
        siege_coquille(136, 334, '#ffd07a', FAMILLE['Moumoune'])
    with objet('coquille a2'):
        siege_coquille(206, 362, '#8ae0c0', None)
    with objet('guéridon'):
        table_ronde(150, 394, (('fruits', 0, 0),), 18, 26, '#f4ead4')
    with objet('corail 2'):
        corail(92, 422, '#cc5f9a', 1.0)
    debout(hasard(26), 250, 396)
    debout(hasard(8), 300, 384, 0, True)
    with objet('fauteuil anémone'):
        g.pouf(356, 388, '#ff7a9a', hasard(1))
    with objet('fauteuil anémone 2'):
        g.pouf(416, 340, '#8a7ae0', None)
    with objet('table anémone'):
        table_ronde(410, 396, (('verre', -3, -3), ('verre', 5, 4)), 17, 24, '#f4ead4')
    with objet('lampe 3'):
        lampe_bulle(464, 340, 70)
    return g.fond


SALONS = [('1-le-bar', salon_bar), ('2-soiree-tele', salon_tele), ('3-terrasse-piscine', salon_piscine), ('4-sous-la-mer', salon_mer)]

if __name__ == '__main__':
    dossier = sys.argv[1]
    os.makedirs(dossier, exist_ok=True)
    for i, (nom, dessin_) in enumerate(SALONS, 1):
        if len(sys.argv) > 2 and str(i) not in sys.argv[2:]:
            continue
        OBJETS.clear()
        im = dessin_()
        im.resize((W * 2, H * 2), Image.NEAREST).convert('RGB').save(os.path.join(dossier, nom + '.png'))
        print(nom, 'personnages', sum(o['genre'] == 'perso' for o in OBJETS))
        for p in controle():
            print('  ', p)
