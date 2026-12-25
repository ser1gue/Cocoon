# La grande maison à demi-niveaux (plage, appartement, terrasse) en trois styles :
# « python3 build/salon/maison.py DOSSIER [numéros] ».
# Même taille d'image et même projection que le salon actuel. Le script signale ce qui se rentre dedans.
import os
import sys
from contextlib import contextmanager
from math import floor, hypot, sin, cos, pi, sqrt

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import propositions as p  # noqa: E402  (fixe les dimensions de l'image et surveille les chevauchements)
import grand as g  # noqa: E402
import pix  # noqa: E402
from pix import rgb, sh, mix, al, P, fv, fu, top, bloc, rect, rond, tour, piece, ligne, OUT  # noqa: E402
from avatar import avatar, hasard, FAMILLE  # noqa: E402

W, H, OX = pix.W, pix.H, pix.OX
OY0 = pix.OY
U, V = 480, 440
NA, NT = 54, 108        # hauteurs de l'appartement et de la terrasse
PLEIN = False           # genere.py le met à True : chaque siège doit être relevé, même vide
HA = 142                # hauteur des murs de l'appartement
objet, forme, pastille, trait_, table_ronde = p.objet, p.forme, p.pastille, p.trait_, p.table_ronde
boite, cyl, toit, assis, debout = g.boite, g.cyl, g.toit, g.assis, g.debout

# ------------------------------------------------------------------ niveaux
NIVEAU = 0
_noter = p.noter


def noter(b):
    _noter((b[0], b[1], b[2], b[3], b[4] + NIVEAU, b[5] + NIVEAU))


p.noter = noter


@contextmanager
def niveau(z):
    """tout ce qui est dessiné dedans est posé à la hauteur z."""
    global NIVEAU
    avant, debut = NIVEAU, len(p.OBJETS)
    NIVEAU = z
    pix.OY = g.OY = p.OY = OY0 - z
    try:
        yield
    finally:
        for o in p.OBJETS[debut:]:
            if 'pied' in o and not o.get('pose'):
                a = o['pied']
                o['pied'], o['pose'] = a[:4] + (a[4] + z, a[5] + z), True
        NIVEAU = avant
        pix.OY = g.OY = p.OY = OY0 - avant


def calque():
    return g.neuf()


def peindre(l, col=OUT, trait=True):
    g.poser(l, col, trait)


def coller(l):
    g.fond.alpha_composite(l.im)


# ------------------------------------------------------------------ ciels et mers
HZ = 318


def bandes(tab, cols, y0, y1):
    """dégradé en bandes tramées, comme dans les jeux en pixels."""
    n = len(cols)
    yy, xx = np.mgrid[0:H, 0:W]
    pas = (y1 - y0) / n
    for i, c in enumerate(cols):
        a = y0 + i * pas
        tab[(yy >= a) & (yy < a + pas + 1)] = rgb(c)
        if i + 1 < n:
            trame = (yy >= a + pas - 9) & (yy < a + pas + 1) & (((xx // 2 + yy // 2) % 2) == 0)
            tab[trame] = rgb(cols[i + 1])


def fond_de_base(ciel, mer, reflet, graine=1):
    tab = np.zeros((H, W, 3), np.uint8)
    bandes(tab, ciel, 0, HZ)
    bandes(tab, mer, HZ, H)
    for i in range(520):
        y = HZ + 4 + int(al(i, graine) ** 1.4 * (H - HZ - 8))
        x = int(al(i, graine, 3) * W)
        lg = 4 + int((y - HZ) / 24) + int(al(i, graine, 5) * 8)
        tab[y:y + 2, x:x + lg] = rgb(reflet if al(i, graine, 7) > .25 else '#ffffff') if al(i, graine, 11) > .2 else rgb(mer[0])
    g.fond = Image.fromarray(tab).convert('RGBA')


def nuage(x, y, k=1.0, col='#ffffff', ombre_='#d8ecf8'):
    l = calque()
    for dx, dy, r in ((-30, 4, 14), (-12, -5, 20), (10, -8, 24), (30, 2, 17), (0, 6, 22), (46, 8, 10)):
        piece(l, ('e', x + dx * k, y + dy * k, r * k, r * k * .8, 2), col, 0, 0, bord=False)
    a = np.array(l.im)
    bas = np.zeros((H, W), bool)
    bas[int(y + 6 * k):] = True
    a[(a[:, :, 3] > 0) & bas] = rgb(ombre_) + (255,)
    a[int(y + 17 * k):] = 0
    g.fond.alpha_composite(Image.fromarray(a))


def voilier(x, y, voile='#f8f6fc', coque='#c4453f'):
    forme([(x - 2, y - 34), (x - 2, y - 4), (x - 22, y - 4)], voile, 2, 2)
    forme([(x + 2, y - 28), (x + 2, y - 4), (x + 17, y - 4)], sh(voile, .9), 2, 1)
    forme([(x - 26, y - 2), (x + 24, y - 2), (x + 16, y + 7), (x - 18, y + 7)], coque, 3, 1)


def ile(x, y):
    forme(('e', x, y, 42, 11, 2), '#e8d08a', 3, 2)
    forme(('e', x - 4, y - 6, 28, 10, 2), '#3f9a4c', 3, 2)
    for dx, h in ((-10, 30), (12, 22)):
        trait_((x + dx, y - 6), (x + dx + 4, y - 6 - h), '#8a5f38', 3)
        for i, a in enumerate((3.0, 2.0, 1.1, .2, -.5)):
            l = calque()
            g.feuille(l, x + dx + 5, y - 6 - h, a, 17, 4, ['#2f8a4c', '#3fa25c'][i % 2])
            coller(l)


def ville(y, graine=3):
    x = -5
    i = 0
    while x < W:
        lg = 18 + int(al(i, graine) * 30)
        hh = 14 + int(al(i, graine, 3) * 62) + (24 if al(i, graine, 9) > .86 else 0)
        col = ['#141236', '#1a1644', '#100e2c'][i % 3]
        tab = np.array(g.fond)
        tab[y - hh:y, max(0, x):min(W, x + lg)] = rgb(col) + (255,)
        for wy in range(y - hh + 5, y - 4, 8):
            for wx in range(max(2, x + 3), min(W - 4, x + lg - 3), 7):
                if al(wx, wy, graine) > .58:
                    c = ['#ffd98a', '#5ad8ff', '#ff7ad0'][int(al(wx, wy, 9) * 3) % 3]
                    tab[wy:wy + 3, wx:wx + 3] = rgb(c) + (255,)
                    # reflet dans l'eau
                    ry = 2 * y - wy
                    if ry + 2 < H and al(wx, wy, 13) > .5:
                        tab[ry:ry + 2, wx - 1:wx + 4] = rgb(mix(c, '#141a44', .45)) + (255,)
        g.fond = Image.fromarray(tab)
        x += lg + 1
        i += 1


def torii(x, y):
    """grande porte rouge plantée dans l'eau, avec son reflet."""
    for i in range(18):
        for dx in (-34, 34):
            trait_((x + dx - 5 + 3 * sin(i * 1.7 + dx), y + 4 + i * 3), (x + dx + 5 + 3 * sin(i * 1.7 + dx), y + 4 + i * 3), '#8a3a62', 1, False)
    for dx in (-34, 34):
        forme([(x + dx - 5, y - 92), (x + dx + 5, y - 92), (x + dx + 6, y + 2), (x + dx - 6, y + 2)], '#d0402c', 3, 2)
        forme(('e', x + dx, y + 2, 11, 4, 2), '#3a2420', 0, 1)
    forme([(x - 47, y - 68), (x + 47, y - 68), (x + 47, y - 60), (x - 47, y - 60)], '#d0402c', 2, 2)
    forme([(x - 5, y - 88), (x + 5, y - 88), (x + 5, y - 68), (x - 5, y - 68)], '#d0402c', 2, 1)
    forme([(x - 52, y - 94), (x + 52, y - 94), (x + 49, y - 86), (x - 49, y - 86)], '#e85a3c', 2, 2)
    forme([(x - 62, y - 108), (x - 40, y - 102), (x + 40, y - 102), (x + 62, y - 108), (x + 56, y - 94), (x - 56, y - 94)], '#3a2420', 0, 2)


def fuji(cx, y):
    forme([(cx - 200, y), (cx - 40, y - 164), (cx + 40, y - 164), (cx + 200, y)], '#6a4a86', 0, 0, trait=(90, 60, 112))
    forme([(cx - 86, y - 117), (cx - 40, y - 164), (cx + 40, y - 164), (cx + 86, y - 117), (cx + 60, y - 126), (cx + 40, y - 108), (cx + 18, y - 130), (cx - 6, y - 110), (cx - 30, y - 130), (cx - 58, y - 112)], '#fbeef4', 0, 3, trait=(150, 110, 160))


def pagode(x, y):
    for i, (lg, z) in enumerate(((34, 0), (27, 24), (20, 48))):
        forme([(x - lg * .55, y - z - 16), (x + lg * .55, y - z - 16), (x + lg * .55, y - z), (x - lg * .55, y - z)], '#4a2c5a', 0, 0, trait=(50, 30, 62))
        forme([(x - lg, y - z - 14), (x - lg * .5, y - z - 25), (x + lg * .5, y - z - 25), (x + lg, y - z - 14)], '#35204a', 0, 2, trait=(30, 18, 44))
    trait_((x, y - 73), (x, y - 96), '#35204a', 3)


# ------------------------------------------------------------------ petites pièces communes
def fenetre(plan, a0, a1, z0, z1, vue, bois):
    """fenêtre sur un mur de l'appartement ; plan 'u' (mur de gauche) ou 'v' (mur de droite)."""
    f = fv if plan == 'v' else fu
    l = calque()

    def peint(a, z):
        x = (a - a0) / (a1 - a0) if plan == 'v' else (a1 - a) / (a1 - a0)
        y = (z - z0) / (z1 - z0)
        bord = min(a - a0, a1 - a, z - z0, z1 - z)
        if bord < 4:
            return sh(bois, 1.2 if z1 - z < 2 else 1)
        if abs(a - (a0 + a1) / 2) < 1.6 or abs(z - (z0 + z1) / 2) < 1.4:
            return rgb(bois)
        return rgb(vue(x, y))
    f(l, 2.5, a0, a1, z0, z1, peint)
    peindre(l, mix(bois, OUT, .6))
    if plan == 'v':
        boite(a0 - 4, a1 + 4, 0, 9, z0 - 5, z0, sh(bois, 1.15))
    else:
        boite(0, 9, a0 - 4, a1 + 4, z0 - 5, z0, sh(bois, 1.15))


def cadre_tv(v0, v1, z0, z1, image):
    """écran plat accroché au mur de gauche."""
    boite(0, 6, v0 - 5, v1 + 5, z0 - 5, z1 + 5, '#23222e')
    l = calque()
    fu(l, 6.5, v0, v1, z0, z1, lambda v, z: rgb(image((v1 - v) / (v1 - v0), (z - z0) / (z1 - z0))))
    peindre(l, (10, 10, 18))


def coussin_pouf(u, v, col, spec):
    g.pouf(u, v, col, spec)


def rampe(a, b, fixe, axe, poteau, main, verre=None):
    """garde-corps le long d'un bord : axe 'u' (u va de a à b, v fixe) ou 'v'."""
    if verre:
        l = calque()

        def vitre(x, z):
            return rgb('#dff8ff') if (x + z * 1.6) % 46 < 6 else rgb(verre)
        (fv if axe == 'u' else fu)(l, fixe, a, b, 4, 27, vitre)
        arr = np.array(l.im)
        arr[:, :, 3] = (arr[:, :, 3] > 0) * 90
        g.fond.alpha_composite(Image.fromarray(arr))
    n = max(1, int((b - a) // (44 if verre else 20)))
    for i in range(n + 1):
        t = a + (b - a) * i / n
        u, v = (t, fixe) if axe == 'u' else (fixe, t)
        boite(u - 2, u + 2, v - 2, v + 2, 0, 29, poteau)
    if axe == 'u':
        boite(a - 3, b + 3, fixe - 3, fixe + 3, 29, 34, main)
    else:
        boite(fixe - 3, fixe + 3, a - 3, b + 3, 29, 34, main)


def guirlande(a, b, fleche, cols, pas=16, r=2.6):
    """fil d'ampoules entre deux points (u, v, z)."""
    pa, pb = P(*a), P(*b)
    n = max(2, int(hypot(pb[0] - pa[0], pb[1] - pa[1]) // pas))
    pts = [(pa[0] + (pb[0] - pa[0]) * i / (n * 4), pa[1] + (pb[1] - pa[1]) * i / (n * 4) + fleche * sin(pi * i / (n * 4))) for i in range(n * 4 + 1)]
    for x, y in zip(pts, pts[1:]):
        trait_(x, y, '#3a3040', 1, False)
    for k in range(1, n):
        x, y = pts[k * 4]
        c = cols[k % len(cols)]
        pastille(x, y + 3, r, c, trait=rgb(mix(c, OUT, .35)))


def lanterne(x, y, col='#e0473a', r=9):
    trait_((x, y - r - 9), (x, y - r - 2), '#3a2420', 1, False)
    forme(('e', x, y, r, r * 1.15, 2.2), col, 3, 2)
    for dy in (-r * .45, 0, r * .45):
        trait_((x - r * .8, y + dy), (x + r * .8, y + dy), sh(col, .8), 1, False)
    for dy in (-r * 1.12, r * 1.12):
        forme([(x - r * .55, y + dy - 2), (x + r * .55, y + dy - 2), (x + r * .55, y + dy + 2), (x - r * .55, y + dy + 2)], '#3a2420', 0, 1)


def surf(u, v, z, h, col, raie):
    """planche de surf plantée ou posée contre un mur."""
    x, y = P(u, v, z)
    forme(('e', x, y - h / 2, 8, h / 2, 2.3), col, 3, 2)
    trait_((x, y - h + 6), (x, y - 6), raie, 2, False)
    for dy in (.62, .7):
        trait_((x - 6, y - h * dy), (x + 6, y - h * dy), raie, 2, False)


def palmier(u, v, h, tronc=('#a5764a', '#8a5f38'), feuilles=('#2f8a4c', '#3fa25c', '#57b457'), noix='#8a5530'):
    for i in range(int(h // 16)):
        du = 5 * sin(i / 6)
        cyl(u + du, v, 6.5 - i * .22, i * 16, i * 16 + 16, tronc[i % 2])
    x, y = P(u + 5 * sin(h // 16 / 6), v, h // 16 * 16)
    for i, a in enumerate((2.95, 2.2, 1.6, .95, .2, -.45, 3.6)):
        l = calque()
        g.feuille(l, x, y, a, 40 + al(i, u) * 12, 8.5, feuilles[i % 3])
        coller(l)
    for dx, dy in ((-5, 4), (4, 5), (0, 8)):
        pastille(x + dx, y + dy, 4.6, noix)


def cerisier(u, v, h, k=1.0, graine=1):
    for i in range(int(h // 12)):
        cyl(u + 3 * sin(i / 2 + graine), v, 7 - i * .5, i * 12, i * 12 + 12, '#6b4030' if i % 2 else '#5a3428')
    x, y = P(u, v, h)
    for dx, dy in ((-24, 6), (22, 2), (-6, -14), (10, -8)):
        trait_((x, y + 12), (x + dx * k, y + dy * k), '#5a3428', 3)
    touffes = ((-30, 6, 19), (28, 2, 20), (-14, -14, 23), (16, -16, 22), (0, -30, 19), (-2, 2, 24), (38, 14, 13), (-40, 18, 12))
    roses = ['#f7a8c4', '#ffc4d8', '#ee8fb4', '#ffd8e6']
    for i, (dx, dy, r) in enumerate(touffes):
        pastille(x + dx * k, y + dy * k, r * k, roses[(i + graine) % 3], trait=(168, 76, 118), ry=r * k * .82, ombre_=5, clair=4)
    for i in range(60):
        a, d = al(i, graine) * 2 * pi, sqrt(al(i, graine, 3))
        px_, py_ = x + cos(a) * 40 * d * k, y - 6 + sin(a) * 26 * d * k
        pastille(px_, py_, 1.8, roses[int(al(i, graine, 5) * 4) % 4], trait=(214, 120, 160), ombre_=0, clair=0)


def petales(n, graine, x0, x1, y0, y1):
    l = calque()
    for i in range(n):
        x, y = int(x0 + al(i, graine) * (x1 - x0)), int(y0 + al(i, graine, 3) * (y1 - y0))
        for dx, dy in ((0, 0), (1, 0), (1, 1), (2, 1)):
            l.p(x + dx, y + dy, '#ffc4d8' if i % 3 else '#f7a8c4')
    coller(l)


def bain(cu, cv, R, gens, bois, bord, eau, vapeur=False):
    def cote(f, u, v, z):
        c = sh(bois, (.78 if f == 'R' else .9 if f == 'C' else 1.0) * (.82 if int((u - v) // 9) % 2 else 1))
        return rgb('#575a72') if (20 < z < 24 or 6 < z < 10) else c
    cyl(cu, cv, R, 0, 30, bois, cote=cote, dessus=lambda u, v: rgb(eau(u, v)) if hypot(u - cu, v - cv) < R - 7 else rgb(bord))
    for spec, du, dv in gens:
        debout(spec, cu + du, cv + dv, 30 - 37, False, False)
    x, y = P(cu, cv, 30)
    rx, ry = (R - 7) * 1.414, (R - 7) * .707
    l = calque()
    for yy in range(int(y) - 2, int(y + ry) + 3):
        for xx in range(int(x - rx) - 1, int(x + rx) + 2):
            if ((xx + .5 - x) / rx) ** 2 + ((yy + .5 - y) / ry) ** 2 <= 1 and yy >= y - 2 + .15 * (yy - y):
                s = 2 * (yy + .5 - pix.OY + 30)
                a, b = (s + xx + .5 - OX) / 2, (s - xx - .5 + OX) / 2
                l.p(xx, yy, rgb('#e8fbff') if al(xx // 3, yy // 2, 4) > .9 else rgb(eau(a, b)))
    with objet('eau du bain', 'sol'):
        coller(l)
    l = calque()
    bloc(l, rond(cu, cv, R), 0, 30, bois, cote=cote, dessus=lambda u, v: None if hypot(u - cu, v - cv) < R - 7 else rgb(bord))
    pix.contour(l)
    arr = np.asarray(l.im).copy()
    yy, xx = np.mgrid[0:H, 0:W] + .5
    dedans = ((xx - x) / rx) ** 2 + ((yy - y) / ry) ** 2 <= 1
    arr[(yy < y) | dedans] = 0
    with objet('bord du bain', 'sol'):
        g.fond.alpha_composite(Image.fromarray(arr))
    if vapeur:
        for i, (dx, dy, r) in enumerate(((-34, -54, 5), (-27, -68, 7), (30, -60, 4), (37, -74, 6))):
            a = calque()
            piece(a, ('e', x + dx, y + dy, r, r * .8, 2), '#f6f2fa', 0, 0, bord=False)
            arr = np.array(a.im)
            arr[:, :, 3] = arr[:, :, 3] // 2
            g.fond.alpha_composite(Image.fromarray(arr))


def nageur(spec, u, v, col):
    x, y = P(u, v, -4)
    p.anneau(x, y, col, False)
    baigneur(spec, u, v)
    p.anneau(x, y, col, True)


def baigneur(spec, u, v):
    """baigneur dans sa bouée : on ne garde que ce qui dépasse de l'eau."""
    x, y = P(u, v, -4)
    im, a = avatar(spec, 'debout', False)
    arr = np.array(im)
    x0, y0 = int(x - a[0]), int(y - a[1] + 40)
    for i in range(arr.shape[1]):
        xx = x0 + i
        courbe = y + 6 * sqrt(max(0, 1 - ((xx - x) / 24) ** 2))
        arr[max(0, int(courbe) - y0):, i] = 0
    with objet(f'nageur({u},{v})', 'perso'):
        g.fond.alpha_composite(Image.fromarray(arr), (x0, y0))


def marches(u_haut, v0, v1, n, prof, haut, col, dessus, sens='u'):
    """escalier plein. sens 'u' : descend vers la droite (+u) depuis u_haut."""
    for i in range(n):
        h = haut * (n - i) / n
        a = u_haut + i * prof
        boite(a, a + prof, v0, v1, 0, h, col, dessus=dessus)


# ================================================================== les trois styles
def motif_planches(base, lg=15, ton=1.14, joint=.66, sens='v'):
    def f(u, v):
        a, b = (u, v) if sens == 'v' else (v, u)
        r = int(a // lg)
        c = b + al(r, 7) * 60
        col = sh(base, [.96, 1.0, 1.05, .93][int(al(r, int(c // 70), 3) * 4) % 4])
        if a % lg < 1.2 or c % 70 < 1.2:
            return sh(base, joint)
        return sh(col, ton) if a % lg < 2.4 else col
    return f


# ---------------------------------------------------------------- 1. plage tropicale
class Tropical:
    nom = '1-plage-tropicale'

    def debout_plage(self):
        debout(hasard(33), 372, 304, 0, True)
        debout(hasard(23), 424, 272)

    sofa, sofa2 = '#2f9c9c', '#e8705a'
    pouf1, pouf2 = '#ffb03a', '#4fb0e4'
    bois = '#b9794a'
    poteau, main = '#f4ead4', '#c98a4f'
    verre = None
    socle = ('#e0bc74', '#b8904a', '#8a6a38')

    def fond(self):
        fond_de_base(['#48a2e6', '#68b8ee', '#8ccff4', '#b4e2f8', '#dff3f6', '#fdeecb'], ['#45c6d4', '#30accc', '#2494bc', '#1b7cab', '#166a9c'], '#8fe4e8', 2)
        pastille(848, 74, 34, '#ffe36a', trait=(255, 204, 80), ombre_=0, clair=6)
        nuage(150, 92, 1.3)
        nuage(655, 46, .9)
        nuage(905, 178, .7)
        nuage(52, 214, .6)
        ile(92, 330)
        voilier(893, 350)
        voilier(62, 612, '#fbf3e2', '#3f66a8')
        for x, y in ((250, 70), (276, 58), (730, 96)):
            trait_((x - 9, y - 4), (x, y), '#3a4a6a', 2, False)
            trait_((x, y), (x + 9, y - 4), '#3a4a6a', 2, False)

    def mur(self, a, z):
        if z < 34:
            return rgb('#f4f0e4') if z >= 30 else rgb('#3f9aa4') if a % 26 > 1.5 else rgb('#2f7c88')
        return sh('#fbf1e0', .965) if al(int(a // 5), int(z // 4), 8) > .9 else rgb('#fbf1e0')

    def toiture(self, a, t):
        q = a % 18
        return sh('#d9643c', 1.22 if q < 4 else .74 if q > 15 else 1) if t % 9 > 1.5 else rgb('#a8462a')

    def sol_appart(self, u, v):
        return motif_planches('#e2b87e', 16)(u, v)

    def sol_terrasse(self, u, v):
        return motif_planches('#b9794a', 14, sens='u')(u, v)

    def sol_plage(self, u, v):
        if al(int(u // 4), int(v // 4), 1) > .988:
            return rgb('#fbf3e2')
        n = al(int(u // 2), int(v // 2), 2)
        return rgb('#efd596') if n > .9 else rgb('#fbe6b0') if n < .07 else rgb('#f6dea0')

    rive = ('#d9b772', '#f8fdff')

    def eau(self, u, v):
        s = sin(u / 11 + sin(v / 9) * 2) + sin(v / 8 + sin(u / 13) * 2)
        return '#a8eef4' if s > 1.25 else '#6fdbe4' if s > .8 else '#2fb0cc' if s < -1.3 else '#3fc6da'

    def facade(self, face, a, z):
        ombre_ = .82 if face == 'R' else 1
        if z < 16:
            return sh('#c4b49a', ombre_ * (.8 if (z % 8 < 1.3 or (a + int(z // 8) * 9) % 19 < 1.3) else 1))
        return sh('#f8eeda', ombre_ * (.95 if al(int(a // 4), int(z // 4), 3) > .9 else 1))

    def arbre_plage(self, u, v):
        palmier(u, v, 132)

    def arbre_terrasse(self, u, v):
        palmier(u, v, 96)

    def tv(self, x, y):
        if y < .28:
            return '#f6de9c' if y < .2 + .03 * sin(x * 18) else '#ffffff'
        if y < .55:
            d = .42 + .09 * sin(x * 9)
            if y > d:
                return '#dff8ff'
            if abs(x - .55) < .05 and y > .34:
                return '#e9b18c' if y > .48 else '#e0475a'
            return '#2fb0cc' if int(y * 40 + x * 6) % 5 else '#8fe4e8'
        return '#ffe36a' if hypot((x - .8) * 1.5, y - .78) < .13 else '#8ccff4' if y < .75 else '#68b8ee'

    def vue(self, x, y):
        if y < .34:
            return '#2494bc' if int(y * 30) % 3 else '#8fe4e8'
        return '#ffffff' if hypot((x - .6) * 1.6, y - .72) < .14 else '#8ccff4' if y < .68 else '#68b8ee'

    def deco_fond(self):
        # planche de surf et bouée au mur
        x, y = P(112, 2, 90)
        forme(('e', x, y, 9, 40, 2.3), '#ffb03a', 3, 2)
        trait_((x, y - 34), (x, y + 34), '#e0475a', 2, False)
        x, y = P(72, 2, 100)
        p.anneau(x, y, '#e0475a', False)
        p.anneau(x, y, '#e0475a', True)

    def facade_droite(self):
        surf(481, 118, 2, 78, '#ffb03a', '#e0475a')
        surf(481, 86, 2, 88, '#4fb0e4', '#f8f6fc')
        surf(481, 54, 2, 70, '#e8705a', '#fbf3e2')

    def bain(self, cu, cv, R, gens):
        bain(cu, cv, R, gens, '#a5673a', '#e0b070', self.eau)

    def parasol(self, u, v, h, i=0):
        p.parasol(u, v, *[('#e0475a', '#f8f6fc'), ('#ffb03a', '#f8f6fc')][i], h=h, R=36)

    def foyer(self, u, v):
        for i in range(9):
            a = i / 9 * 2 * pi
            cyl(u + cos(a) * 14, v + sin(a) * 14, 4.5, 0, 7, '#8a8a9a')
        boite(u - 9, u + 9, v - 3, v + 3, 3, 8, '#6b3f22')
        x, y = P(u, v, 8)
        forme([(x - 11, y + 2), (x - 6, y - 16), (x - 2, y - 7), (x + 2, y - 27), (x + 7, y - 10), (x + 11, y - 17), (x + 11, y + 2), (x, y + 7)], '#ff8c24', 3, 1, trait=(190, 70, 30))
        forme([(x - 5, y + 2), (x, y - 13), (x + 5, y + 2), (x, y + 5)], '#ffe27a', 0, 0, trait=(255, 190, 60))

    def haut_terrasse(self):
        for u, v in ((188, 6), (474, 6), (474, 142)):
            cyl(u, v, 2.6, 0, 112, '#8a5f38')
        cols = ['#ffd98a', '#ff8a7a', '#8fe4e8']
        guirlande((188, 6, 110), (474, 6, 110), 20, cols)
        guirlande((474, 6, 110), (474, 142, 110), 12, cols)

    def extras_plage(self):
        with objet('ballon'):
            x, y = P(392, 262, 12)
            noter((382, 402, 252, 272, 0, 24))
            pastille(x, y, 12, '#f8f6fc', ombre_=3, clair=3)
            forme([(x - 11, y - 3), (x, y - 12), (x + 4, y - 10), (x - 3, y + 11), (x - 9, y + 7)], '#e0475a', 1, 1)
        with objet('château de sable'):
            for du, dv, r, h in ((0, 0, 11, 24), (22, 4, 8, 16), (2, 24, 8, 16)):
                toit(352 + du, 392 + dv, 0, [(0, r), (h, r * .85)], '#efd08a')
                toit(352 + du, 392 + dv, h, [(0, r), (9, 1)], '#d9b45a')
        for u, v in ((436, 232), (300, 424), (230, 262)):
            x, y = P(u, v, 1)
            forme([(x - 6, y), (x - 2, y - 3), (x, y - 9), (x + 2, y - 3), (x + 7, y - 2), (x + 3, y + 1), (x + 4, y + 6), (x, y + 3), (x - 4, y + 6), (x - 3, y + 1)], '#f08a6a', 1, 1)


# ---------------------------------------------------------------- 2. nuit néon
class Neon:
    nom = '2-nuit-neon'

    def debout_plage(self):
        debout(hasard(33), 372, 276, 0, True)
        assis(hasard(23), 286, 310, 24, 'u')
        with objet('platines'):
            boite(346, 410, 296, 320, 0, 36, '#23203c', r=3, cote=lambda f, a, b, z: rgb(['#ff4fc0', '#5ad8ff', '#ffd34a', '#b88aff'][int(a // 9) % 4]) if 8 < z < 10 + 20 * al(int(a // 9), int(b // 40), 6) and a % 9 > 2 else sh('#23203c', .8 if f == 'R' else 1.1))
            for u in (362, 394):
                cyl(u, 308, 10, 36, 39, '#0f0d1e')
                cyl(u, 308, 3.5, 39, 40, '#ff4fc0')
    sofa, sofa2 = '#8a3fd0', '#e0408a'
    pouf1, pouf2 = '#2fd0e0', '#ff5ab0'
    bois = '#3a3458'
    poteau, main = '#8a90b8', '#ff4fc0'
    verre = '#5ad8ff'
    socle = ('#3a2a5c', '#2a1c46', '#181030')

    def fond(self):
        fond_de_base(['#0a0b22', '#12113a', '#1d1750', '#321d64', '#53247a', '#83307e'], ['#2a2466', '#1c1c52', '#141844', '#0f1236', '#0a0c28'], '#4a3a8a', 5)
        tab = np.array(g.fond)
        for i in range(150):
            x, y = int(al(i, 21) * (W - 3)), int(al(i, 22) * 250)
            tab[y:y + 2, x:x + 2] = rgb('#ffffff' if i % 3 else '#8ad8ff') + (255,)
        g.fond = Image.fromarray(tab)
        pastille(842, 78, 36, '#fbf2d0', trait=(160, 130, 200), ombre_=7, clair=0)
        for dx, dy, r in ((-10, -8, 7), (8, 10, 5), (-4, 14, 3)):
            pastille(842 + dx, 78 + dy, r, '#e4d8b4', trait=(228, 216, 180), ombre_=0, clair=0)
        ville(HZ, 3)
        voilier(893, 372, '#ff7ad0', '#2a2450')

    def mur(self, a, z):
        if z < 6 or 34 <= z < 37:
            return rgb('#ff4fc0') if z >= 34 else rgb('#5ad8ff')
        if z < 34:
            return rgb('#1c1838') if a % 30 > 1.5 else rgb('#100e24')
        c = rgb('#322a5c')
        if a % 44 < 2:
            return rgb('#28224c')
        return sh(c, 1.1) if al(int(a // 6), int(z // 6), 8) > .92 else c

    def toiture(self, a, t):
        if t > 13:
            return rgb('#ff4fc0') if int(a // 14) % 2 else rgb('#ff8ad8')
        return rgb('#1c1a34') if a % 20 > 2 else rgb('#2c2850')

    def sol_appart(self, u, v):
        if u % 44 < 1.6 or v % 44 < 1.6:
            return rgb('#5a3f9a')
        return rgb('#2a2248') if (int(u // 44) + int(v // 44)) % 2 else rgb('#362a5c')

    def sol_terrasse(self, u, v):
        return motif_planches('#3a3050', 14, 1.18, .66, 'u')(u, v)

    def sol_plage(self, u, v):
        n = al(int(u // 3), int(v // 3), 2)
        if n > .993:
            return rgb('#7af0ff')
        return rgb('#54447a') if n > .9 else rgb('#44366a') if n < .08 else rgb('#4c3d72')

    rive = ('#3a2c60', '#7af0ff')

    def eau(self, u, v):
        s = sin(u / 11 + sin(v / 9) * 2) + sin(v / 8 + sin(u / 13) * 2)
        return '#a8fbff' if s > 1.25 else '#3fdcf0' if s > .8 else '#146a9c' if s < -1.3 else '#1c8cc0'

    def facade(self, face, a, z):
        ombre_ = .8 if face == 'R' else 1
        q = a + (int(z // 10) % 2) * 11
        if z % 10 < 1.3 or q % 22 < 1.3:
            return sh('#2a1c3c', ombre_)
        return sh('#55386a', ombre_ * (.86 + .26 * al(int(q // 22), int(z // 10), 3)))

    def arbre_plage(self, u, v):
        palmier(u, v, 132, ('#5a3a8a', '#46286e'), ('#ff4fc0', '#ff7ad0', '#c43f9a'), '#5ad8ff')

    def arbre_terrasse(self, u, v):
        palmier(u, v, 96, ('#2a5a8a', '#1c446e'), ('#2fd0e0', '#5ae8f0', '#22a8c0'), '#ff7ad0')

    def tv(self, x, y):
        return p.match_tele(x, y)

    def vue(self, x, y):
        col = int(x * 7)
        h = .25 + .45 * al(col, 77)
        if y < h:
            return '#ffd98a' if al(int(x * 21), int(y * 18), 5) > .7 else '#141236'
        return '#fbf2d0' if hypot((x - .7) * 1.4, y - .8) < .1 else '#321d64'

    def deco_fond(self):
        p.enseigne('v', 36, 96, 'BAR', '#5ad8ff', 3)

    def facade_droite(self):
        l = calque()
        for k, (z, c) in enumerate(((84, '#ff4fc0'), (64, '#5ad8ff'), (44, '#ffd34a'))):
            fu(l, 481, 14 + k * 6, 136 - k * 6, z, z + 4, lambda v, zz, c=c: rgb(c))
        peindre(l, (40, 16, 60))

    def bain(self, cu, cv, R, gens):
        bain(cu, cv, R, gens, '#4a4270', '#ff7ad0', self.eau)

    def parasol(self, u, v, h, i=0):
        p.parasol(u, v, *[('#ff4fc0', '#2a2450'), ('#2fd0e0', '#2a2450')][i], h=h, R=36)

    def foyer(self, u, v):
        cyl(u, v, 20, 0, 12, '#23203c')
        cyl(u, v, 15, 12, 14, '#5ad8ff')
        x, y = P(u, v, 14)
        forme([(x - 10, y + 2), (x - 6, y - 14), (x - 2, y - 6), (x + 2, y - 26), (x + 7, y - 10), (x + 11, y - 17), (x + 10, y + 2), (x, y + 6)], '#b44aff', 3, 1, trait=(80, 30, 150))
        forme([(x - 5, y + 2), (x, y - 13), (x + 5, y + 2), (x, y + 5)], '#7af0ff', 0, 0, trait=(90, 200, 240))

    def haut_terrasse(self):
        for u, v in ((188, 6), (474, 6), (474, 142)):
            cyl(u, v, 2.6, 0, 112, '#575a92')
        cols = ['#ff4fc0', '#5ad8ff', '#ffd34a', '#b88aff']
        guirlande((188, 6, 110), (474, 6, 110), 20, cols)
        guirlande((474, 6, 110), (474, 142, 110), 12, cols)

    def extras_plage(self):
        for u, v, c in ((448, 236, '#5ad8ff'), (318, 424, '#ff4fc0'), (232, 262, '#ffd34a')):
            with objet('borne lumineuse'):
                cyl(u, v, 4, 0, 26, '#23203c')
                toit(u, v, 26, [(0, 7), (6, 8), (11, 4)], c)


# ---------------------------------------------------------------- 3. jardin japonais
class Japon:
    nom = '3-jardin-japonais'

    def debout_plage(self):
        debout(hasard(33), 372, 304, 0, True)
        debout(hasard(23), 394, 266)

    sofa, sofa2 = '#3a4a8a', '#c4343e'
    pouf1, pouf2 = '#c4343e', '#4a7a5a'
    bois = '#6b3f22'
    poteau, main = '#d0402c', '#e85a3c'
    verre = None
    socle = ('#a89a90', '#80746e', '#5a504c')

    def fond(self):
        fond_de_base(['#5c448e', '#8a4e9a', '#c25e94', '#ea7882', '#f89c74', '#ffcb88'], ['#c47892', '#9a5e94', '#73508c', '#574280', '#43366c'], '#f0a488', 9)
        pastille(806, 128, 50, '#ffe08a', trait=(255, 188, 110), ombre_=0, clair=8)
        nuage(150, 110, 1.2, '#f8b4a8', '#dc8a9a')
        nuage(880, 208, .9, '#f8b4a8', '#dc8a9a')
        nuage(330, 52, .7, '#e89ab0', '#c87aa0')
        fuji(104, HZ)
        torii(96, 704)
        pagode(872, HZ - 4)
        forme(('e', 872, HZ + 2, 58, 9, 2), '#4a2c5a', 0, 0, trait=(50, 30, 62))
        for x, y in ((420, 66), (446, 52), (474, 70)):
            trait_((x - 9, y - 5), (x, y), '#3a2450', 2, False)
            trait_((x, y), (x + 9, y - 5), '#3a2450', 2, False)

    def mur(self, a, z):
        if z < 30:
            return rgb('#8a5530') if z >= 26 else rgb('#5a3420') if a % 30 < 2.5 else rgb('#7a482a')
        if a % 62 < 4 or z >= HA - 10:
            return rgb('#5a3420')
        if a % 21 < 1.4 or (z - 30) % 26 < 1.4:
            return rgb('#a07a52')
        return rgb('#f6eeda')

    def toiture(self, a, t):
        q = a % 16
        if t < 4:
            return rgb('#e8bd5c') if 5 < q < 11 else rgb('#2a3048')
        return sh('#465272', 1.25 if q < 4 else .72 if q > 12 else 1)

    def sol_appart(self, u, v):
        a, b = (u, v) if (int(u // 60) + int(v // 110)) % 2 == 0 else (v, u)
        if v % 110 < 4 or u % 60 < 4:
            return rgb('#3f5a3c') if (u + v) % 6 > 2 else rgb('#4a6a46')
        return rgb('#cdc47e') if int(a // 3) % 2 else rgb('#c2b872')

    def sol_terrasse(self, u, v):
        r = int(u // 34)
        d = v + (r % 2) * 17
        if u % 34 < 1.8 or d % 34 < 1.8:
            return rgb('#5f7a50') if al(int(u // 5), int(v // 5), 4) > .55 else rgb('#7a7480')
        return sh('#b6aeb4', .9 + .18 * al(r, int(d // 34), 6))

    def sol_plage(self, u, v):
        # gravier ratissé
        for cu, cv, R in ((392, 262, 34), (318, 424, 24)):
            d = hypot(u - cu, v - cv)
            if d < R:
                return rgb('#c8bcae') if d % 8 < 2.5 else rgb('#ece4d4')
        if al(int(u // 2), int(v // 2), 2) > .93:
            return rgb('#d6ccbc')
        return rgb('#cabfb0') if v % 11 < 2.5 else rgb('#ece4d4')

    rive = ('#8a7a72', '#e8c4a8')

    def eau(self, u, v):
        s = sin(u / 17 + sin(v / 12) * 2) + sin(v / 13 + sin(u / 19) * 2)
        return '#8ac4bc' if s > 1.35 else '#4f9a9c' if s > .7 else '#2f6478' if s < -1.3 else '#3a7a88'

    def facade(self, face, a, z):
        ombre_ = .8 if face == 'R' else 1
        if z < 12:
            return sh('#8a807c', ombre_ * (.8 if (a + int(z // 6) * 11) % 23 < 2 or z % 6 < 1.2 else 1))
        if a % 58 < 6 or z % 46 > 40:
            return sh('#5a3420', ombre_)
        return sh('#f4ecd8', ombre_)

    def arbre_plage(self, u, v):
        cerisier(u, v, 84, .9, 2)

    def arbre_terrasse(self, u, v):
        cerisier(u, v, 66, .85, 4)

    def tv(self, x, y):
        if y < .22:
            return '#5a8a4c'
        if y < .22 + .5 * (1 - abs(x - .4) / .42):
            return '#fbeef4' if y > .52 else '#6a4a86'
        return '#ffd35a' if hypot((x - .8) * 1.4, y - .74) < .13 else '#f89c74' if y < .6 else '#c25e94'

    def vue(self, x, y):
        if y < .25 + .18 * sin(x * 4 + 1) ** 2:
            return '#4a2c5a'
        return '#ffe08a' if hypot((x - .66) * 1.5, y - .66) < .16 else '#ea7882' if y < .66 else '#8a4e9a'

    def deco_fond(self):
        # rouleau peint : une branche de cerisier
        l = calque()

        def rouleau(u, z):
            if not 4 < z - 56 < 70:
                return rgb('#8a2430')
            x, y = (u - 44) / 46, (z - 60) / 66
            if abs(y - (.25 + .55 * x + .08 * sin(x * 9))) < .035:
                return rgb('#5a3428')
            for cx, cy in ((.2, .45), (.38, .5), (.56, .68), (.74, .66), (.86, .84), (.5, .46)):
                if hypot((x - cx) * .9, y - cy) < .075:
                    return rgb('#f7a8c4') if hypot((x - cx) * .9, y - cy) > .03 else rgb('#ffd35a')
            return rgb('#fbf3e2')
        fv(l, 2.5, 44, 90, 56, 130, rouleau)
        peindre(l, (50, 24, 30))
        for z in (54, 130):
            boite(40, 94, 1, 6, z, z + 4, '#3a2420')

    def facade_droite(self):
        for v in (116, 74, 32):
            x, y = P(486, v, 70)
            lanterne(x, y)

    def bain(self, cu, cv, R, gens):
        bain(cu, cv, R, gens, '#8a807c', '#c4bcb8', lambda u, v: '#d8f4ee' if sin(u / 7) + sin(v / 9) > 1.3 else '#8accc4', True)

    def parasol(self, u, v, h, i=0):
        p.parasol(u, v, *[('#d0402c', '#f4ecd8'), ('#3a4a8a', '#f4ecd8')][i], h=h, R=36)

    def foyer(self, u, v):
        # lanterne de pierre
        cyl(u, v, 13, 0, 8, '#8a8890')
        cyl(u, v, 5, 8, 30, '#a4a2aa')
        boite(u - 10, u + 10, v - 10, v + 10, 30, 35, '#b4b2ba', r=3)
        boite(u - 7, u + 7, v - 7, v + 7, 35, 49, '#a4a2aa', cote=lambda f, a, b, z: rgb('#ffd35a') if 38 < z < 46 and (a % 7 < 4) else sh('#a4a2aa', .8 if f == 'R' else 1))
        toit(u, v, 49, [(0, 18), (5, 15), (13, 3)], '#6a6874')
        x, y = P(u, v, 66)
        pastille(x, y, 4, '#8a8890')

    def haut_terrasse(self):
        for u, v in ((188, 6), (474, 6), (474, 142)):
            cyl(u, v, 3, 0, 112, '#d0402c')
            cyl(u, v, 4.5, 112, 116, '#3a2420')
        for a, b, n in (((188, 6, 108), (474, 6, 108), 6), ((474, 6, 108), (474, 142, 108), 3)):
            pa, pb = P(*a), P(*b)
            trait_(pa, pb, '#3a2420', 2, False)
            for i in range(1, n):
                lanterne(pa[0] + (pb[0] - pa[0]) * i / n, pa[1] + (pb[1] - pa[1]) * i / n + 19, r=8)

    def extras_plage(self):
        with objet('table à thé'):
            boite(368, 412, 204, 236, 0, 16, '#6b3f22', r=4)
            toit(386, 218, 16, [(0, 5), (4, 8), (9, 5), (11, 2)], '#4a7a5a')
            g.tasse(402, 226, 16, '#f4ecd8')
        for u, v in ((346, 220), (424, 214)):
            with objet('coussin'):
                boite(u, u + 20, v - 10, v + 10, 0, 6, '#c4343e', r=7)
        for u, v, r in ((446, 236, 13), (462, 254, 8), (232, 262, 9)):
            with objet('rocher'):
                toit(u, v, 0, [(0, r), (r * .6, r * .95), (r * 1.2, r * .4)], '#7a7884')
                pastille(*P(u - 2, v - 2, r * 1.15), r * .45, '#5f8a4c', ombre_=1)



# ================================================================== la maison
def base(T):
    """le socle de l'île et le sol de la plage avec son eau."""
    def mouille(u, v):
        return u + v > 764 + 9 * sin((u - v) / 27)
    # écume autour de l'île
    l = calque()
    for d, c in ((30, T.rive[1]), (22, T.rive[1])):
        for a, b in ((P(0, V, -18), P(U, V, -18)), (P(U, V, -18), P(U, 0, -18))):
            for i in range(0, 260):
                if (i + d) % 9 < 6:
                    t = i / 260
                    x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + d / 3 + 2 * sin(i / 4 + d)
                    for k in range(3):
                        l.p(x + k, y, c)
    coller(l)
    l = calque()
    s0, s1, s2 = T.socle
    fv(l, V, 0, U, -18, 0, lambda u, z: rgb(s0 if z >= -5 else s1 if al(int(u // 8), int(z // 5), 3) > .3 else s2))
    fu(l, U, 0, V, -18, 0, lambda v, z: sh(s0 if z >= -5 else s1 if al(int(v // 8), int(z // 5), 4) > .3 else s2, .84))
    peindre(l)
    l = calque()

    def sol(u, v):
        d = u + v - (764 + 9 * sin((u - v) / 27))
        if d > 0:
            if d < 5:
                return rgb(T.rive[1])
            return rgb(T.eau(u, v))
        if d > -12:
            return rgb(T.rive[0]) if d > -8 else mix(T.sol_plage(u, v), T.rive[0], .5)
        return T.sol_plage(u, v)
    top(l, 0, 0, U, 0, V, sol)
    peindre(l)
    return mouille


def volume_appartement(T):
    l = calque()
    top(l, NA, 0, 180, 0, V, T.sol_appart)
    fv(l, V, 0, 180, -18, NA, lambda u, z: T.facade('L', u, z) if z >= 0 else rgb(T.socle[1]))
    fu(l, 180, 0, V, 0, NA, lambda v, z: T.facade('R', v, z) if z < NA - 6 else sh(T.bois, 1.15 if z >= NA - 2 else .9))
    fv(l, V, 0, 180, NA - 6, NA, lambda u, z: sh(T.bois, 1.3 if z >= NA - 2 else 1.05))
    peindre(l)
    with niveau(NA):
        g.ombrer(lambda u, v: u < 7 or v < 7, 0, (.84, .80, .88), (0, 180, 0, V))


def murs(T):
    with niveau(NA):
        l = calque()
        fv(l, 0, 0, 180, 0, HA, lambda u, z: T.mur(u, z))
        fu(l, 0, 0, V, 0, HA, lambda v, z: sh(T.mur(v, z), .9))
        fv(l, V, -10, 0, -12, HA, lambda u, z: sh(T.bois, .9))
        peindre(l)
        # avancées de toit : deux pans en pente au-dessus des murs
        for plan in ('v', 'u'):
            l = calque()
            for t in range(17):
                z, d = HA + 12 - t, -12 + t * 1.5
                if plan == 'u':
                    fu(l, d, -12, V + 4, z - 3, z, lambda v, zz, t=t: rgb(T.toiture(v, 16 - t)))
                    top(l, z, d, d + 2.2, -12, V + 4, lambda u, v, t=t: rgb(T.toiture(v, 16 - t)))
                else:
                    fv(l, d, -12, 182, z - 3, z, lambda u, zz, t=t: rgb(T.toiture(u, 16 - t)))
                    top(l, z, -12, 182, d, d + 2.2, lambda u, v, t=t: rgb(T.toiture(u, 16 - t)))
            peindre(l)


def appartement(T):
    with niveau(NA):
        with objet('tapis', 'sol'):
            g.tapis(30, 150, 164, 296, sh(T.sofa2, .86), sh(T.sofa2, .55), sh(T.sofa, .9))
        with objet('fenêtre 1', 'mur'):
            fenetre('u', 36, 94, 46, 108, T.vue, T.bois)
        with objet('fenêtre 2', 'mur'):
            fenetre('u', 362, 430, 46, 108, T.vue, T.bois)
        with objet('enseigne', 'mur'):
            p.enseigne('u', 108, 107, 'LE COCON', ['#e8705a', '#ff5ab0', '#c4343e'][[Tropical, Neon, Japon].index(type(T))], 2, ['#2a5a6a', '#1c1824', '#3a2420'][[Tropical, Neon, Japon].index(type(T))])
        with objet('télé', 'mur'):
            cadre_tv(188, 266, 36, 90, T.tv)
        with objet('décor du fond', 'mur'):
            T.deco_fond()
        with objet('frigo'):
            boite(4, 36, 4, 34, 0, 88, '#dfe6f0', r=3)
            trait_(P(36.5, 29, 70), P(36.5, 29, 48), '#8a90a8', 2)
            trait_(P(36.5, 29, 38), P(36.5, 29, 20), '#8a90a8', 2)
        with objet('cuisine'):
            boite(38, 112, 3, 27, 0, 36, T.bois, cote=p.panneaux if isinstance(T, Japon) else None)
            boite(36, 114, 2, 30, 36, 41, '#e9e4da', r=2)
            g.fruits(56, 15, 41)
            g.carafe(84, 15, 41)
            g.tasse(100, 16, 41)
        debout(hasard(4), 70, 60, 0, True)
        with objet('table de cuisine'):
            table_ronde(34, 72, (('tasse', -5, -3), ('verre', 6, 5)), 17, 30, T.bois)
        with objet('escalier du haut'):
            boite(122, 180, 98, 150, 0, NT - NA, T.bois, dessus=lambda u, v: rgb(sh(T.bois, 1.25)))
            for i in range(6):
                boite(126, 176, 150 + i * 12, 162 + i * 12, 0, (NT - NA) * (6 - i) / 6, T.bois,
                      dessus=lambda u, v: rgb(sh(T.bois, 1.4)) if 132 < u < 170 else rgb(sh(T.bois, 1.12)))
        with objet('canapé'):
            g.canape_v(6, 106, 108, T.sofa, [FAMILLE['Julie'], hasard(21)])
        with objet('meuble télé'):
            boite(2, 22, 190, 268, 0, 24, T.bois, r=2)
            boite(6, 18, 202, 224, 24, 30, '#23222e')
        with objet('table basse'):
            table_ronde(76, 210, (('verre', -6, 3), ('fruits', 5, -3)), 18, 22, T.bois)
        with objet('pouf 1'):
            g.pouf(124, 266, T.pouf1, FAMILLE['Papy Jac'])
        with objet('pouf 2'):
            g.pouf(68, 282, T.pouf2, hasard(9))
        with objet('lampadaire'):
            g.lampadaire(16, 176, 0, 82)
        with objet("borne d'arcade"):
            p.borne(316, T.sofa2, 0)
        debout(hasard(16), 72, 336)
        debout(hasard(13), 140, 340, 0, True)
        with objet('billard'):
            p.billard(56, 366, 156, 422)
        with objet('plante'):
            g.plante(166, 428, 10, 20, .7, '#e9dfc4' if not isinstance(T, Neon) else '#5ad8ff', 4)
        with objet('plante 2'):
            g.plante(16, 428, 11, 24, .8, T.pouf1, 2)
    with niveau(NA):
        with objet('rampe', 'decor'):
            rampe(154, 282, 176, 'v', T.poteau, T.main, T.verre)
            rampe(350, 436, 176, 'v', T.poteau, T.main, T.verre)


def terrasse(T):
    with objet('terrasse', 'decor'):
        l = calque()
        top(l, NT, 180, U, 0, 150, T.sol_terrasse)
        rebord = lambda z: sh(T.bois, 1.3 if z >= NT - 2 else .95)
        fv(l, 150, 180, U, 0, NT, lambda u, z: T.facade('L', u, z) if z < NT - 8 else rebord(z))
        fu(l, U, 0, 150, -18, NT, lambda v, z: (T.facade('R', v, z) if z >= 0 else sh(T.socle[1], .8)) if z < NT - 8 else sh(rebord(z), .84))
        peindre(l)


def facade_terrasse(T):
    # le bar creusé sous la terrasse
    cu, demi, haut = 248, 52, 88
    l = calque()

    def arche(u, z):
        d = abs(u - cu)
        plafond = haut - demi * .5 + sqrt(max(0, demi ** 2 - d * d)) * .5
        if d >= demi or z >= plafond:
            return None
        if d >= demi - 6 or z >= plafond - 6:
            a = int(u // 12) + int(z // 12)
            return sh(T.bois, 1.25 if a % 2 else 1.05)
        if 45 <= z < 48 or 65 <= z < 68:
            return sh(T.bois, 1.1)
        q = u % 10
        for z0 in (48, 68):
            teinte = ['#e0475a', '#8cc04a', '#5aa7e0', '#ffd34a', '#cc5f86', '#eef0f8'][(int(u // 10) * 5 + z0) % 6]
            if z0 <= z < z0 + 9 and 2 < q < 8:
                return rgb('#fbf3e2') if z0 + 3 <= z < z0 + 6 else sh(teinte, 1.3 if q < 4 else 1)
            if z0 + 9 <= z < z0 + 14 and 4 < q < 6:
                return rgb('#e8bd5c') if z >= z0 + 12 else sh(teinte, .85)
        return sh(T.bois, .42 if d > demi - 18 else .5)
    fv(l, 150.5, cu - demi, cu + demi, 0, haut + 8, arche)
    peindre(l)
    # le grand aquarium
    u0, u1, z0, z1 = 322, 462, 18, 88
    l = calque()
    poissons = ((352, 66, 9, '#ff9a2e', 1), (392, 48, 7, '#ffd34a', -1), (428, 70, 8, '#ff6a7a', -1), (440, 40, 6, '#b88aff', 1), (372, 34, 6, '#5ae8c0', 1))

    def eau(u, z):
        bord = min(u - u0, u1 - u, z - z0, z1 - z)
        if bord < 6:
            return sh(T.bois, 1.3 if bord < 2 else 1.05)
        for q in poissons:
            c = p.poisson(u, z, *q)
            if c:
                return c
        if z < z0 + 14 + 3 * sin(u / 8):
            return rgb('#e8d49a') if al(int(u // 3), int(z // 3), 2) > .25 else rgb('#c9b070')
        for k in range(7):
            s = u0 + 14 + k * 20 + al(k, 5) * 10
            hh = z0 + 20 + al(k, 6) * 26
            if z < hh and abs(u - s - 3 * sin(z / 7 + k)) < 2.4:
                return rgb('#3f9a6c') if k % 2 else rgb('#cc5f9a')
        for bu, bz, r in ((366, 52, 2.6), (370, 64, 2), (365, 74, 1.6), (412, 56, 2), (416, 68, 2.6)):
            if r - 1.3 < hypot(u - bu, z - bz) < r:
                return rgb('#e8fbff')
        k = 0 if z > z1 - 20 else 1 if z > z1 - 44 else 2
        c = rgb(['#54c8e8', '#2f9ccc', '#2378aa'][k])
        return sh(c, 1.16) if (u + z * .7) % 41 < 7 else c
    fv(l, 150.5, u0, u1, z0, z1, eau)
    peindre(l)
    boite(u0 - 4, u1 + 4, 150, 158, z0 - 6, z0, sh(T.bois, 1.2))
    T.facade_droite()


def haut(T):
    with niveau(NT):
        T.haut_terrasse()
        with objet('arbre terrasse'):
            cyl(198, 20, 13, 0, 14, T.sofa2)
            T.arbre_terrasse(198, 20)
        with objet('transat 1'):
            p.transat(228, 26, T.sofa2, FAMILLE['Moumoune'])
        with objet('transat 2'):
            p.transat(214, 88, T.sofa, hasard(11))
        with objet('parasol terrasse'):
            T.parasol(326, 36, 108, 0)
        debout(hasard(8), 318, 112, 0, True)
        with objet('mange-debout'):
            table_ronde(344, 100, (('verre', -5, 0), ('verre', 6, 3)), 14, 48, T.bois)
        debout(hasard(17), 372, 118)
        with objet('jacuzzi'):
            T.bain(418, 62, 44, [(hasard(2), -15, 4), (hasard(26), 8, -15)])
        with objet('rampe terrasse', 'decor'):
            rampe(4, 146, 477, 'v', T.poteau, T.main, T.verre)
            rampe(184, 474, 147, 'u', T.poteau, T.main, T.verre)


def plage(T):
    # le serveur d'abord, le comptoir devant lui
    debout(hasard(30), 250, 150, 0, False, False)
    with objet('comptoir'):
        boite(202, 294, 162, 182, 0, 38, T.bois, cote=p.panneaux if not isinstance(T, Neon) else None)
        boite(198, 298, 160, 186, 38, 44, '#e0b070' if not isinstance(T, Neon) else '#ff7ad0', r=4)
    for u, v in ((216, 170), (232, 174), (284, 170)):
        g.verre(u, v, 44)
    g.fruits(266, 170, 44)
    with objet('tabouret 1'):
        g.tabouret(218, 202, hasard(40), T.pouf1)
    with objet('tabouret 2'):
        g.tabouret(272, 204, FAMILLE['Maxime'], T.pouf2)
    with objet('escalier de la plage'):
        marches(180, 286, 346, 6, 11, NA, T.bois, lambda u, v: rgb(sh(T.bois, 1.35)) if 292 < v < 340 else rgb(sh(T.bois, 1.1)))
    with objet('transat plage 1'):
        p.transat(262, 232, T.sofa, hasard(5))
    with objet('transat plage 2'):
        p.transat(262, 294, T.sofa2, hasard(3) if PLEIN else None)
    T.extras_plage()
    T.debout_plage()
    with objet('banc 1'):
        boite(204, 220, 368, 424, 0, 14, '#8a5530', r=5)
    assis(hasard(19), 214, 398, 14, 'u')
    with objet('banc 2'):
        boite(236, 292, 354, 370, 0, 14, '#8a5530', r=5)
    assis(hasard(24), 264, 362, 14, 'v')
    with objet('foyer'):
        T.foyer(258, 402)
    with objet('arbre plage'):
        T.arbre_plage(466, 266)


def bord_de_mer(T):
    if isinstance(T, Japon):
        # petit pont rouge au-dessus du bassin, avec des carpes et des nénuphars
        for u, v in ((432, 362), (452, 344), (372, 426)):
            x, y = P(u, v, 0)
            forme(('e', x, y, 13, 6.5, 2), '#3f8a5c', 2, 1)
            if u != 452:
                forme(('e', x + 3, y - 3, 5, 4, 2), '#f7a8c4', 1, 1)
        for u, v, c in ((448, 372, '#ff8c3a'), (404, 432, '#f8f6fc'), (466, 318, '#ff8c3a')):
            x, y = P(u, v, -1)
            forme(('e', x, y, 10, 3.6, 2), c, 1, 1)
            forme([(x - 9, y), (x - 17, y - 4), (x - 17, y + 4)], c, 0, 0)

        def z_pont(u):
            return 6 + 22 * sin(pi * min(1, max(0, (u - 344) / 132)))
        us = list(range(344, 476, 11))
        for u in us[::2]:
            boite(u + 2, u + 7, 388, 393, 0, z_pont(u + 5) + 24, '#d0402c')
        for u in us:
            boite(u, u + 11, 390, 420, max(0, z_pont(u + 5) - 6), z_pont(u + 5), '#c4824a')
        for u in us:
            boite(u, u + 11, 388, 392, z_pont(u + 5) + 20, z_pont(u + 5) + 24, '#d0402c')
        debout(hasard(1), 396, 406, z_pont(396), False, False)
        debout(hasard(6), 436, 406, z_pont(436), True, False)
        for u in us[1::3]:
            boite(u + 2, u + 7, 418, 423, z_pont(u + 5) - 4, z_pont(u + 5) + 22, '#d0402c')
        for u in us:
            boite(u, u + 11, 418, 422, z_pont(u + 5) + 20, z_pont(u + 5) + 24, '#e85a3c')
    else:
        nageur(hasard(1), 434, 384, '#e0475a')
        nageur(hasard(6), 390, 416, '#3f9a4c')
        x, y = P(458, 342, 0)
        forme(('e', x, y - 5, 13, 9, 2), '#ffd34a', 3, 2)
        forme(('e', x + 9, y - 16, 8, 8, 2), '#ffd34a', 2, 2)
        forme([(x + 15, y - 17), (x + 22, y - 15), (x + 15, y - 12)], '#f29a2e', 1, 0)
        forme(('e', x + 10, y - 18, 1.6, 1.6, 2), '#23222e', 0, 0, trait=(20, 16, 24))


def dessiner(T):
    T.fond()
    base(T)
    volume_appartement(T)
    murs(T)
    appartement(T)
    terrasse(T)
    haut(T)
    facade_terrasse(T)
    plage(T)
    bord_de_mer(T)
    if isinstance(T, Japon):
        petales(150, 3, 40, 920, 60, 720)
    return g.fond


STYLES = [Tropical, Neon, Japon]

if __name__ == '__main__':
    dossier = sys.argv[1]
    os.makedirs(dossier, exist_ok=True)
    for i, style in enumerate(STYLES, 1):
        if len(sys.argv) > 2 and str(i) not in sys.argv[2:]:
            continue
        p.OBJETS.clear()
        T = style()
        im = dessiner(T)
        im.resize((W * 2, H * 2), Image.NEAREST).convert('RGB').save(os.path.join(dossier, T.nom + '.png'))
        print(T.nom, 'personnages', sum(o['genre'] == 'perso' for o in p.OBJETS))
        for pb in p.controle():
            print('  ', pb)
