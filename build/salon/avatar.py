# Générateur d'avatars pixel par pixel : chaque choix du menu est un morceau dessiné ici.
import json
import random
import numpy as np
from PIL import Image
import pix
from pix import rgb, sh, mix, OUT
from ajouts import tout

AJ = json.loads(json.dumps(tout()))  # les choix ajoutés, tels que le logiciel les lira

DX, DY = 14, 18
LW, LH = 84, 128
PIEDS, HANCHE = (28 + DX, 96 + DY), (28 + DX, 66 + DY)


class C:  # calque d'un avatar, en coordonnées « corps »
    def __init__(self):
        self.l = pix.Calque(LW, LH)

    def p(self, x, y, c):
        self.l.p(x + DX, y + DY, c)

    def get(self, x, y):
        return self.l.px[x + DX, y + DY]

    def piece(self, forme, col, ombre=3, clair=2, trait=None, bord=True, motif=None):
        if isinstance(forme, list):
            forme = [(x + DX, y + DY) for x, y in forme]
        elif isinstance(forme, tuple):
            forme = ('e', forme[1] + DX, forme[2] + DY) + tuple(forme[3:])
        pix.piece(self.l, forme, col, ombre, clair, trait, bord, (lambda x, y: motif(x - DX, y - DY)) if motif else None)

    def ligne(self, a, b, col):
        pix.ligne(self.l, (a[0] + DX, a[1] + DY), (b[0] + DX, b[1] + DY), col)

    def bande(self, a, b, r1, r2=None):
        r2 = r1 if r2 is None else r2
        yy, xx = np.mgrid[0:LH, 0:LW] + .5
        ax, ay, bx, by = a[0] + DX, a[1] + DY, b[0] + DX, b[1] + DY
        ux, uy = bx - ax, by - ay
        t = np.clip(((xx - ax) * ux + (yy - ay) * uy) / max(1e-6, ux * ux + uy * uy), 0, 1)
        return np.hypot(xx - (ax + ux * t), yy - (ay + uy * t)) <= r1 + (r2 - r1) * t


def E(cx, cy, a, b, n=2):
    return ('e', cx, cy, a, b, n)


# ------------------------------------------------------------------ CHEVEUX
def lum_(c, H, pts):
    for a, b in pts:
        c.ligne(a, b, sh(H, 1.36))
        c.ligne((a[0] + 1, a[1]), (b[0] + 1, b[1]), sh(H, 1.16))


def boucles(c, H, pts, r=4.4):
    for i, (x, y) in enumerate(pts):
        c.piece(E(x, y, r, r, 2), sh(H, 1.08) if i % 3 == 1 else H, 2, 1)


COURT = [(11, 27), (9, 19), (11, 12), (16, 6), (24, 3), (33, 4), (40, 8), (43, 14), (44, 20), (41, 19), (40, 15), (37, 17), (35, 12), (31, 16), (29, 12), (24, 17), (23, 13), (19, 18), (18, 16), (17, 23), (16, 20), (14, 30)]
NET = [(11, 27), (10, 16), (15, 8), (24, 4), (34, 5), (41, 10), (43, 18), (41, 19), (38, 13), (30, 11), (26, 14), (20, 15), (17, 17), (16, 24), (14, 29)]
CAP = [(11, 27), (10, 15), (16, 7), (27, 4), (37, 6), (43, 13), (43, 21), (40, 18), (36, 12), (28, 11), (20, 13), (17, 18), (15, 29)]
FRANGE = [(11, 29), (10, 14), (17, 6), (27, 4), (37, 6), (43, 14), (43, 20), (38, 18), (31, 19), (24, 18), (17, 19), (16, 33), (11, 35)]
DOS_LONG = [(12, 20), (42, 20), (44, 44), (46, 52), (40, 55), (33, 47), (22, 49), (15, 57), (8, 52), (11, 40)]
DOS_CARRE = [(10, 16), (44, 16), (46, 36), (41, 41), (33, 36), (20, 38), (11, 43), (8, 34)]


def front(c, H, forme, meches=()):
    c.piece(forme, H, 3, 2)
    lum_(c, H, meches)


def elast(c, x, y, col='#e0475a'):
    c.piece(E(x, y, 2.6, 2.6, 2), col, 1, 1)


def _court(c, H):
    front(c, H, COURT, [((16, 10), (22, 6)), ((25, 7), (33, 7)), ((13, 16), (16, 13)), ((35, 9), (39, 13))])


def _raie(c, H):
    front(c, H, NET, [((16, 11), (20, 7)), ((29, 7), (38, 10))])
    c.ligne((25, 5), (23, 13), sh(H, .55))


def _brosse(c, H):
    front(c, H, [(12, 24), (11, 16), (15, 10), (22, 6), (31, 6), (38, 8), (42, 13), (42, 18), (39, 14), (31, 11), (22, 11), (17, 15), (15, 20), (14, 26)])
    for y in range(7, 16, 2):
        for x in range(14, 41, 3):
            if c.get(x, y)[:3] == rgb(H):
                c.p(x, y, sh(H, 1.3))


def _chauve(c, H):
    for q in ((21, 10), (22, 10), (23, 10), (22, 9), (23, 9), (24, 9), (25, 9)):
        c.p(*q, sh(c.get(27, 16)[:3], 1.4))


def _couronne(c, H):
    for pts in ([(11, 18), (16, 15), (17, 20), (14, 22), (15, 30), (11, 31), (10, 24)], [(40, 16), (43, 18), (44, 27), (41, 27), (39, 20)]):
        c.piece(pts, H, 2, 1, trait=mix(H, OUT, .5))
    _chauve(c, H)


def _cote(c, H):
    front(c, H, [(11, 28), (9, 18), (12, 10), (19, 4), (29, 2), (38, 5), (43, 11), (45, 20), (42, 23), (40, 16), (30, 12), (20, 17), (17, 20), (15, 30)], [((15, 12), (24, 5)), ((28, 5), (39, 10)), ((22, 11), (31, 8))])


def _banane(c, H):
    front(c, H, [(11, 27), (10, 16), (15, 9), (22, 6), (25, 0), (33, -2), (42, 1), (46, 8), (43, 11), (44, 20), (41, 18), (38, 11), (28, 11), (20, 13), (17, 17), (16, 24), (14, 30)], [((27, 3), (37, 1)), ((29, 7), (40, 6)), ((15, 12), (20, 9))])


def _crete(c, H):
    c.piece([(13, 24), (13, 15), (18, 9), (22, 8), (20, 13), (17, 17), (16, 23)], mix(c.get(27, 30)[:3], H, .4), 0, 0, bord=False)
    front(c, H, [(20, 12), (18, 4), (23, 6), (25, -4), (29, 1), (34, -5), (35, 2), (42, 0), (40, 7), (44, 10), (36, 12), (28, 11)], [((25, 0), (27, 8)), ((34, -1), (33, 8))])


def _boucle(c, H):
    boucles(c, H, [(14, 26), (12, 19), (14, 12), (19, 7), (26, 5), (33, 6), (39, 10), (42, 16), (19, 13), (26, 11), (33, 11), (38, 15)])


def _afro_dos(c, H):
    boucles(c, H, [(10, 30), (7, 22), (8, 13), (13, 6), (20, 1), (28, -1), (36, 1), (43, 6), (47, 13), (48, 22), (45, 30), (14, 12), (22, 8), (32, 8), (40, 12)], 6.8)


def _afro(c, H):
    boucles(c, H, [(15, 22), (16, 15), (21, 11), (28, 9), (35, 11), (40, 15)], 4.6)


def _milong(c, H):
    front(c, H, CAP, [((16, 11), (24, 6)), ((31, 7), (39, 11))])
    c.piece([(11, 24), (16, 22), (17, 38), (13, 43), (10, 36)], H, 2, 1)


def _milong_dos(c, H):
    c.piece([(11, 18), (43, 18), (46, 41), (42, 45), (33, 39), (20, 41), (10, 48), (8, 34)], sh(H, .84), 4, 1)


def _long(c, H):
    front(c, H, [(11, 26), (11, 15), (17, 7), (27, 4), (37, 6), (42, 12), (44, 22), (41, 22), (39, 16), (33, 13), (31, 9), (28, 15), (22, 18), (17, 19), (16, 28), (15, 36), (12, 40)], [((17, 10), (25, 6)), ((31, 7), (39, 12)), ((13, 20), (13, 34))])


def _long_dos(c, H):
    c.piece(DOS_LONG, sh(H, .84), 4, 1)


def _ondule(c, H):
    _long(c, H)
    for y in (22, 28, 34):
        c.ligne((12, y), (15, y + 3), sh(H, .7))


def _ondule_dos(c, H):
    c.piece([(12, 18), (42, 18), (46, 28), (43, 34), (47, 42), (44, 48), (47, 55), (40, 57), (33, 49), (22, 51), (16, 59), (8, 54), (12, 47), (7, 40), (11, 33), (8, 26)], sh(H, .86), 4, 1)


def _longboucle(c, H):
    boucles(c, H, [(13, 18), (17, 10), (24, 6), (32, 6), (39, 10), (42, 17), (11, 26), (12, 34), (19, 13), (28, 11), (36, 13)])


def _longboucle_dos(c, H):
    boucles(c, sh(H, .84), [(10, 38), (14, 46), (9, 50), (43, 30), (45, 39), (42, 47), (38, 52), (18, 52), (24, 46), (33, 46), (44, 22)], 5.6)


def _carre(c, H):
    front(c, H, [(11, 34), (9, 20), (13, 10), (22, 4), (32, 4), (41, 9), (44, 18), (45, 30), (41, 33), (40, 17), (31, 11), (24, 15), (17, 18), (16, 32)], [((15, 12), (22, 7)), ((30, 7), (39, 12))])


def _carre_dos(c, H):
    c.piece(DOS_CARRE, sh(H, .84), 4, 1)


def _carrefrange(c, H):
    front(c, H, FRANGE, [((17, 10), (27, 7)), ((31, 8), (39, 12))])
    c.piece([(40, 17), (45, 19), (45, 34), (41, 35)], H, 2, 1)
    for x in (22, 29, 36):
        c.ligne((x, 13), (x - 1, 18), sh(H, .72))


def _frangelong(c, H):
    front(c, H, FRANGE, [((17, 10), (27, 7)), ((31, 8), (39, 12))])
    c.piece([(11, 24), (16, 24), (16, 40), (12, 43)], H, 2, 1)


def _queue(c, H):
    front(c, H, CAP, [((17, 11), (26, 7)), ((31, 7), (39, 11))])
    elast(c, 12, 15)


def _queue_dos(c, H):
    c.piece([(14, 12), (5, 15), (1, 28), (3, 42), (9, 50), (12, 40), (10, 29), (16, 20)], H, 3, 2)


def _haute(c, H):
    front(c, H, CAP, [((17, 11), (26, 7)), ((31, 7), (39, 11))])
    elast(c, 17, 6, '#4f9df0')


def _haute_dos(c, H):
    c.piece([(19, 8), (14, -4), (6, -6), (0, 4), (-2, 18), (2, 32), (6, 36), (6, 22), (9, 12), (15, 9)], H, 3, 2)


def _couettes(c, H):
    front(c, H, FRANGE[:-2] + [(16, 27), (11, 30)], [((17, 10), (27, 7))])
    elast(c, 11, 24)
    elast(c, 43, 23)


def _couettes_dos(c, H):
    c.piece([(12, 22), (3, 27), (0, 40), (4, 49), (8, 41), (7, 46), (13, 32)], H, 2, 2)
    c.piece([(42, 21), (50, 27), (53, 40), (49, 49), (46, 40), (46, 45), (41, 30)], sh(H, .9), 2, 2)


def tresse(c, H, x, y, dx, dy, n, noeud='#e0475a'):
    for i in range(n):
        c.piece(E(x + dx * i + (1 if i % 2 else -1) * .8, y + dy * i, 3.6, 3.3, 2), H if i % 2 else sh(H, 1.1), 2, 1)
    elast(c, x + dx * n, y + dy * n, noeud)
    c.piece(E(x + dx * n + dx, y + dy * n + 4, 2.4, 3, 2), H, 1, 1)


def _tresses(c, H):
    front(c, H, CAP, [((17, 11), (26, 7)), ((31, 7), (39, 11))])
    c.ligne((27, 5), (27, 11), sh(H, .55))


def _tresses_devant(c, H):
    tresse(c, H, 12, 30, .4, 4.6, 5)
    tresse(c, H, 41, 29, .3, 4.6, 5)


def _natte(c, H):
    front(c, H, NET, [((16, 11), (20, 7)), ((29, 7), (38, 10))])


def _natte_devant(c, H):
    tresse(c, H, 13, 29, 1.2, 4.6, 6, '#4f9df0')


def _chignon(c, H):
    front(c, H, CAP, [((16, 13), (25, 8)), ((33, 9), (40, 15))])


def _chignon_dos(c, H):
    c.piece(E(16, 7, 9, 8, 2), H, 3, 2)
    lum_(c, H, [((10, 5), (16, 2))])


def _chignonhaut(c, H):
    c.piece(E(26, -1, 9, 7.5, 2), H, 3, 2)
    lum_(c, H, [((20, -3), (26, -6))])
    front(c, H, CAP, [((17, 11), (26, 7))])
    c.ligne((21, 4), (32, 4), '#c9497a')


def _macarons(c, H):
    for x, y in ((14, 6), (39, 5)):
        c.piece(E(x, y, 7, 7, 2), H, 3, 2)
    front(c, H, FRANGE[:-2] + [(16, 27), (11, 30)], [((17, 10), (27, 7))])


def _emo(c, H):
    front(c, H, [(11, 30), (9, 16), (15, 7), (26, 3), (37, 5), (43, 12), (44, 26), (42, 31), (38, 26), (38, 20), (33, 23), (34, 18), (27, 24), (28, 19), (21, 23), (17, 19), (16, 32), (12, 37)], [((15, 11), (24, 6)), ((31, 7), (40, 13)), ((26, 12), (31, 16))])


def _dreads(c, H):
    for x0, y0, x1, y1 in ((14, 14, 10, 42), (17, 9, 13, 30), (22, 6, 19, 14), (27, 4, 26, 13), (33, 5, 34, 13), (38, 8, 42, 18), (41, 13, 45, 36), (12, 20, 14, 38)):
        c.piece(c.bande((x0, y0), (x1, y1), 2.8, 2.3), H, 2, 1)


def _dreads_dos(c, H):
    for x0, x1, y1 in ((14, 6, 46), (18, 13, 52), (38, 44, 50), (42, 49, 42), (30, 36, 48)):
        c.piece(c.bande((x0, 14), (x1, y1), 3, 2.4), sh(H, .82), 2, 1)


CHEVEUX = {
    'court': ('Court', _court, None, None), 'raie': ('Avec raie', _raie, None, None), 'brosse': ('En brosse', _brosse, None, None),
    'cote': ('Mèche sur le côté', _cote, None, None), 'banane': ('Banane', _banane, None, None), 'crete': ('Crête', _crete, None, None),
    'boucle': ('Bouclé', _boucle, None, None), 'afro': ('Afro', _afro, _afro_dos, None), 'emo': ('Grande mèche', _emo, None, None),
    'chauve': ('Chauve', _chauve, None, None), 'couronne': ('Dégarni', _couronne, None, None), 'dreads': ('Locks', _dreads, _dreads_dos, None),
    'carre': ('Carré', _carre, _carre_dos, None), 'carrefrange': ('Carré à frange', _carrefrange, _carre_dos, None), 'milong': ('Mi-long', _milong, _milong_dos, None),
    'long': ('Long lisse', _long, _long_dos, None), 'frangelong': ('Long à frange', _frangelong, _long_dos, None), 'ondule': ('Long ondulé', _ondule, _ondule_dos, None),
    'longboucle': ('Long bouclé', _longboucle, _longboucle_dos, None), 'queue': ('Queue de cheval', _queue, _queue_dos, None), 'haute': ('Queue haute', _haute, _haute_dos, None),
    'couettes': ('Couettes', _couettes, _couettes_dos, None), 'tresses': ('Deux tresses', _tresses, None, _tresses_devant), 'natte': ('Tresse de côté', _natte, None, _natte_devant),
    'chignon': ('Chignon', _chignon, _chignon_dos, None), 'chignonhaut': ('Chignon haut', _chignonhaut, None, None), 'macarons': ('Macarons', _macarons, None, None),
}


# ------------------------------------------------------------------ DESSINS ÉCRITS DANS ajouts.py
def teinte(v, C, P):
    if isinstance(v, str):
        return C if v == 'C' else P if v == 'P' else v
    k, f = v
    if k == 'C':
        return sh(C, f)
    if k == 'P':
        return sh(P, f)
    if k == 'CP':
        return mix(P, C, f)
    return mix(C, OUT, f)


def motif_nomme(nom, col):
    blanc = '#f4f1f8' if sum(rgb(col)) < 600 else sh(col, .62)  # sur un tissu clair, motif foncé
    if nom == 'rayuresv':
        return lambda x, y: blanc if x % 5 < 2 else None
    if nom == 'larges':
        return lambda x, y: blanc if y % 8 < 4 else None
    if nom == 'matelas':
        return lambda x, y: sh(col, .72) if y % 6 == 0 else sh(col, 1.2) if y % 6 == 1 else None
    if nom == 'pois':
        return lambda x, y: blanc if (x + (y // 6) * 3) % 6 < 2 and y % 6 < 2 else None
    if nom == 'galon':
        return lambda x, y: (blanc if x % 4 < 2 else '#f8c83a') if y in (55, 56) else None
    if nom == 'hawai':
        def f(x, y):
            gx, gy = (x + (y // 6) * 4) % 8, y % 6
            if (gx, gy) in ((2, 1), (1, 2), (3, 2), (2, 3)):
                return '#ffe27a'
            if (gx, gy) == (2, 2):
                return '#e0475a'
            if (gx, gy) in ((6, 4), (7, 5)):
                return '#3f9a4c'
        return f
    if nom == 'plaid':
        def f(x, y):
            a, b = x % 7, y % 7
            if a < 2 and b < 2:
                return sh(col, .6)
            if a < 2 or b < 2:
                return sh(col, .8)
            if a == 4 or b == 4:
                return '#f8e0a0'
        return f
    return None


def jouer(c, ops, C):
    for op in ops:
        if op[0] == 'P':
            forme, col, ombre, clair = op[1:5]
            opts = op[5] if len(op) > 5 else {}
            if isinstance(forme, dict):
                f = E(*forme['e']) if 'e' in forme else c.bande(*forme['s'])
            else:
                f = [tuple(q) for q in forme]
            couleur = teinte(col, C, c.peau)
            c.piece(f, couleur, ombre, clair, teinte(opts['t'], C, c.peau) if 't' in opts else None, opts.get('b', True))
        elif op[0] == 'L':
            c.ligne(tuple(op[1]), tuple(op[2]), teinte(op[3], C, c.peau))
        else:
            for x, y in op[1]:
                c.p(x, y, teinte(op[2], C, c.peau))


def _ajout(ops):
    return (lambda c, col: jouer(c, ops, col)) if ops else None


for k_, v_ in AJ['CHEVEUX'].items():
    CHEVEUX[k_] = (v_['n'], _ajout(v_['devant']), _ajout(v_['dos']), _ajout(v_['dessus']))


def femme_par_defaut(o):
    """un personnage enregistré sans « genre » : déduit de ce qu'il porte."""
    def f(cle, table, v):
        return v in AJ['GENRES']['f'].get(cle, []) or AJ[table].get(v, {}).get('g') == 'f'
    return f('haut', 'HAUTS', o['haut']) or f('bas', 'BAS', o['bas']) or f('cheveux', 'CHEVEUX', o['cheveux'])


# ------------------------------------------------------------------ VISAGE
def visage(c, o):
    P = o['peau']
    iris, pupille, cil = o['yeux'], '#1c1420', '#2a1a1e'
    H = o['ccol']
    sourcil = '#9a94a8' if sum(rgb(H)) > 600 else sh(H, .55)
    c.piece(E(14.5, 25.5, 3, 4.2), P, 1, 1, trait=mix(P, OUT, .42))
    for q in ((14, 24), (13, 25), (13, 26), (14, 27)):
        c.p(*q, sh(P, .72))
    r = o.get('regard', 'normal')
    femme = o['genre'] == 'f'

    def ouvert(x, lg, grand=False):
        y0 = 20 if grand else 21
        if femme:  # cils : au coin extérieur
            c.p(x - 2, y0 - 1, cil)
            c.p(x + lg, y0 - 1, cil)
        for i in range(lg + 1):
            c.p(x - 1 + i, y0, cil)
        for y in range(y0 + 1, 26 + (1 if grand else 0)):
            c.p(x, y, '#ffffff')
            c.p(x + 1, y, iris if y > y0 + 1 else pupille)
            c.p(x + 2, y, pupille)
        c.p(x + 1, y0 + 2, '#ffffff')
        c.p(x + 1, 25 + (1 if grand else 0), sh(iris, 1.35))

    def rieur(x, lg):
        for i, dy in zip(range(-1, lg), (1, 0, 0, 0, 1) if lg == 4 else (1, 0, 0, 1)):
            c.p(x + i, 23 + dy, cil)
            c.p(x + i, 22 + dy, cil) if 0 <= i < lg - 1 else None

    for x, lg in ((24, 4), (34, 3)):
        if r == 'normal':
            ouvert(x, lg)
        elif r == 'grand':
            ouvert(x, lg, True)
        elif r == 'rieur' or (r == 'clin' and x == 34):
            rieur(x, lg)
        elif r == 'clin':
            ouvert(x, lg)
        elif r == 'calme':
            for i in range(-1, lg):
                c.p(x + i, 22, cil)
                c.p(x + i, 23, cil)
            c.p(x + 1, 24, iris)
            c.p(x + 2, 24, pupille)
        elif r == 'coeur':
            for dx, dy in ((0, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (2, 1), (3, 1), (0, 2), (1, 2), (2, 2), (1, 3)):
                c.p(x + dx - (0 if lg == 4 else 1), 22 + dy, '#e0304e')
            c.p(x, 23, '#ff9db0')
        if femme and r in ('rieur', 'calme', 'clin'):
            c.p(x - 2, 21, cil)
        if not femme:
            for i in range(1, lg):
                c.p(x + i, 16 if r == 'grand' else 17, sourcil)
        for i in range(lg):
            c.p(x + i, 17 if r == 'grand' else 18, sourcil)
        c.p(x + lg, 18 if r == 'grand' else 19, sourcil)
    for q, col in (((32, 26), sh(P, .8)), ((33, 27), sh(P, .8)), ((32, 28), sh(P, .72)), ((31, 28), sh(P, .8))):
        c.p(*q, col)
    if femme:
        for x in (20, 21, 22, 36, 37):
            c.p(x, 28, mix(P, '#ef6a6a', .42))
            c.p(x, 29, mix(P, '#ef6a6a', .28))
    bouche = o.get('bouche', 'sourire')
    rouge = '#b0305a' if femme else '#7a2430'

    def lignes(rows, x0, y0):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                col = {'r': rouge, 'w': '#ffffff', 'l': '#e0606a', 's': mix(P, '#d8606a', .55), 'd': '#4a1018'}.get(ch)
                if col:
                    c.p(x0 + i, y0 + j, col)
    if bouche == 'sourire':
        lignes(['r.......r', '.rrrrrrr.', '..sssss..'], 26, 31)
    elif bouche == 'grand':
        lignes(['rrrrrrrrr', '.rwwwwwr.', '..rllr...', '...rr....'], 26, 30)
    elif bouche == 'surpris':
        lignes(['.rr.', 'rddr', 'rddr', '.rr.'], 29, 30)
    elif bouche == 'neutre':
        lignes(['rrrrrr', '.ssss.'], 27, 32)
    elif bouche == 'langue':
        lignes(['rrrrrrrrr', '.r.lll.r.', '...lll...', '....l....'], 26, 31)
    elif bouche == 'moue':
        lignes(['..rrrrr..', '.r.....r.'], 26, 31)
    elif bouche == 'crie':
        lignes(['.rrrrrr.', 'rwwwwwwr', 'rddddddr', '.rllllr.', '..rrrr..'], 27, 30)
    if femme and bouche in ('sourire', 'neutre', 'moue'):
        for x in range(28, 33):
            c.p(x, 33, '#e0607a')


def barbe(c, o):
    b, H = o.get('barbe'), o['ccol']
    if not b:
        return
    t = mix(H, OUT, .45)
    if b == 'courte':
        c.piece([(16, 29), (21, 31), (26, 30), (31, 31), (36, 30), (41, 27), (40, 35), (34, 40), (25, 40), (19, 36)], H, 2, 1, trait=t)
        for x in range(27, 35):
            c.p(x, 33, '#7a2430')
    if b == 'longue':
        c.piece([(15, 28), (21, 31), (26, 30), (31, 31), (36, 30), (42, 27), (40, 38), (36, 46), (31, 53), (27, 49), (21, 43), (17, 36)], H, 3, 2, trait=t)
        for x in range(27, 35):
            c.p(x, 33, '#7a2430')
        lum_(c, H, [((22, 37), (27, 45)), ((34, 37), (32, 46))])
    if b == 'bouc':
        c.piece([(26, 35), (30, 34), (35, 35), (33, 41), (30, 43), (27, 40)], H, 1, 1, trait=t)
    if b in ('moustache', 'courte', 'longue', 'bouc'):
        c.piece([(24, 30), (29, 29), (31, 30), (34, 29), (39, 30), (37, 33), (32, 32), (27, 33)] if b != 'bouc' else [(26, 29), (31, 30), (35, 29), (36, 31), (31, 32), (26, 31)], H, 2, 1, trait=t)


def lunettes(c, o):
    l = o.get('lunettes')
    if not l:
        return
    col = o.get('lcol', '#3a3f52')

    def cadre(x0, x1, y0, y1, rond=False, plein=None):
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                bx, by = x in (x0, x1), y in (y0, y1)
                coin = bx and by
                if rond and coin:
                    continue
                if (bx or by) or (rond and x in (x0 + 1, x1 - 1) and y in (y0 + 1, y1 - 1)):
                    c.p(x, y, col)
                elif plein:
                    c.p(x, y, plein)
    if l == 'rondes':
        cadre(22, 29, 20, 27, True)
        cadre(32, 38, 20, 27, True)
    elif l == 'carrees':
        cadre(21, 29, 20, 27)
        cadre(32, 39, 20, 27)
    elif l == 'soleil':
        cadre(21, 29, 21, 27, True, '#1d2233')
        cadre(32, 39, 21, 27, True, '#1d2233')
        for q in ((23, 23), (24, 22), (34, 23), (35, 22)):
            c.p(*q, '#8fb0d8')
    elif l == 'coeur':
        for x0 in (22, 32):
            rows = ['.##.##.', '#ooooo#' if False else '#--#--#', '#-----#', '.#---#.', '..#-#..', '...#...']
            for j, row in enumerate(rows):
                for i, ch in enumerate(row):
                    if ch == '#':
                        c.p(x0 + i, 20 + j, '#e0304e')
                    elif ch == '-' and j in (1, 2) and i in (1, 2):
                        c.p(x0 + i, 20 + j, '#ff9db0')
    for x in range(29 if l != 'rondes' else 30, 32):
        c.p(x, 22, col if l != 'coeur' else '#e0304e')
    for x in range(16, 21):
        c.p(x, 22, col if l != 'coeur' else '#e0304e')


# ------------------------------------------------------------------ CHAPEAUX
DOME = [(11, 17), (12, 11), (17, 6), (25, 3), (33, 4), (40, 7), (43, 12), (43, 17), (28, 15)]


def _casquette(c, K):
    c.piece(DOME, K, 4, 2)
    for a, b in (((27, 4), (22, 10)), ((22, 10), (21, 15)), ((28, 4), (35, 10)), ((35, 10), (36, 15))):
        c.ligne(a, b, sh(K, .66))
    c.piece(E(27, 3.5, 3, 1.8), sh(K, .8), 0, 0)
    c.piece([(11, 15), (30, 13), (43, 16), (43, 18), (28, 17), (12, 19)], sh(K, .78), 0, 0)
    c.piece([(29, 15), (42, 15), (52, 18), (53, 20), (49, 21), (38, 19), (29, 17)], sh(K, 1.08), 3, 1)


def _envers(c, K):
    c.piece([(12, 17), (2, 19), (1, 22), (8, 23), (16, 20)], sh(K, .9), 2, 1)
    c.piece(DOME, K, 4, 2)
    c.piece([(11, 15), (28, 13), (43, 15), (43, 18), (28, 16), (12, 19)], sh(K, .78), 0, 0)
    c.piece(E(31, 12, 5, 3), '#f4f1f8', 1, 0)
    c.ligne((28, 12), (34, 12), sh(K, .6))


def _bonnet(c, K, pompon=False):
    c.piece([(10, 19), (11, 9), (18, 2), (27, 0), (36, 2), (43, 9), (44, 19)], K, 4, 2)
    for x in range(15, 42, 4):
        c.ligne((x, 6), (x, 13), sh(K, .8))
    c.piece([(9, 14), (28, 12), (45, 14), (45, 21), (28, 19), (9, 21)], sh(K, 1.18), 3, 1)
    if pompon:
        c.piece(E(26, -2, 5.5, 5.5), '#f4f1f8', 2, 1)


def _pompon(c, K):
    _bonnet(c, K, True)


def _noel(c, K):
    c.piece([(11, 16), (14, 6), (24, 0), (35, 1), (43, 9), (44, 16)], '#d4343e', 4, 2)
    c.piece([(20, 2), (10, 0), (2, 8), (0, 20), (6, 18), (9, 10), (15, 8)], '#d4343e', 3, 2)
    c.piece(E(3, 21, 4.5, 4.5), '#f8f6fc', 2, 1)
    c.piece([(9, 13), (28, 11), (46, 14), (46, 20), (28, 18), (9, 20)], '#f8f6fc', 3, 1)


def _paille(c, K):
    c.piece(E(27, 15, 26, 6.5), '#e8c06a', 4, 2, motif=lambda x, y: '#d4a850' if (x + y * 2) % 5 == 0 else None)
    c.piece([(15, 14), (16, 5), (22, 1), (34, 1), (39, 5), (40, 14), (28, 17)], '#efcc7a', 4, 2)
    c.piece([(15, 10), (28, 12), (40, 10), (40, 14), (28, 17), (15, 14)], K, 2, 1)


def _hautforme(c, K):
    c.piece(E(27, 13, 21, 5), '#2c2a38', 3, 2)
    c.piece([(16, 13), (15, -9), (20, -11), (34, -11), (40, -9), (39, 13), (27, 15)], '#2c2a38', 5, 2)
    c.piece([(16, 6), (27, 8), (39, 6), (39, 11), (27, 14), (16, 11)], K, 2, 1)


def _couronne_h(c, K):
    c.piece([(14, 13), (13, -1), (19, 5), (22, -3), (27, 4), (32, -4), (35, 5), (42, -1), (41, 13), (28, 11)], '#f8c83a', 4, 2, trait=(130, 80, 20))
    for x, col in ((19, '#e0475a'), (27, '#4f9df0'), (35, '#4fbf6a')):
        c.piece(E(x, 9, 2, 2), col, 0, 1)


def _bandeau(c, K):
    c.piece([(11, 17), (20, 12), (32, 10), (43, 15), (43, 19), (32, 14), (20, 16), (12, 21)], K, 3, 1)


def _noeud(c, K):
    for pts in ([(20, 6), (10, -1), (8, 10), (18, 9)], [(22, 6), (32, -1), (34, 10), (24, 9)]):
        c.piece(pts, K, 3, 2)
    c.piece(E(21, 7, 3, 3), sh(K, 1.2), 1, 1)


def _beret(c, K):
    c.piece(E(24, 8, 19, 8, 2.2), K, 5, 2)
    c.piece([(23, 1), (22, -4), (25, -4), (26, 1)], K, 1, 1)


def _chat_o(c, K):
    for pts, inner in (([(13, 13), (11, -2), (24, 6)], [(15, 10), (14, 2), (20, 6)]), ([(31, 6), (43, -3), (42, 13)], [(34, 7), (40, 2), (40, 10)])):
        c.piece(pts, K, 2, 1)
        c.piece(inner, '#f2a0b0', 0, 0, bord=False)
    c.ligne((14, 12), (41, 11), sh(K, .7))


CHAPEAUX = {
    'casquette': ('Casquette', _casquette, '#b9a066'), 'envers': ('À l’envers', _envers, '#4f79c4'), 'bonnet': ('Bonnet', _bonnet, '#3f8f7a'),
    'pompon': ('Bonnet à pompon', _pompon, '#c4453f'), 'noel': ('Père Noël', _noel, '#d4343e'), 'paille': ('Chapeau de paille', _paille, '#c4453f'),
    'hautforme': ('Haut-de-forme', _hautforme, '#8c2f4f'), 'couronne': ('Couronne', _couronne_h, '#f8c83a'), 'bandeau': ('Bandeau', _bandeau, '#e0475a'),
    'noeud': ('Nœud', _noeud, '#e8547a'), 'beret': ('Béret', _beret, '#a8323e'), 'chat': ('Oreilles de chat', _chat_o, '#3a3444'),
}

# ------------------------------------------------------------------ HABITS
TORSE = [(22, 38), (34, 38), (40, 42), (38, 52), (37, 60), (19, 60), (18, 52), (16, 42)]
# épaules plus larges pour l'homme, taille marquée et hanches pour la femme
TORSES = {'h': [(21, 38), (35, 38), (41, 42), (38, 52), (37, 60), (19, 60), (18, 52), (15, 42)],
          'f': [(23, 38), (33, 38), (39, 42), (35, 51), (38, 60), (18, 60), (21, 51), (17, 42)]}

# nom, manches ('courtes' | 'longues' | 'sans'), motif
HAUTS = {
    'tshirt': ('T-shirt', 'courtes'), 'mariniere': ('Marinière', 'longues'), 'pull': ('Pull', 'longues'), 'roule': ('Col roulé', 'longues'),
    'noel': ('Pull de Noël', 'longues'), 'chemise': ('Chemise', 'longues'), 'carreaux': ('À carreaux', 'longues'), 'polo': ('Polo', 'courtes'),
    'capuche': ('Sweat à capuche', 'longues'), 'costume': ('Veste de costume', 'longues'), 'cuir': ('Blouson en cuir', 'longues'), 'gilet': ('Gilet', 'longues'),
    'maillot': ('Maillot de sport', 'courtes'), 'debardeur': ('Débardeur', 'sans'), 'salopette': ('Salopette', 'courtes'), 'jean': ('Veste en jean', 'longues'),
    'robe': ('Robe', 'courtes'), 'fleurs': ('Robe à fleurs', 'sans'), 'soiree': ('Robe de soirée', 'sans'), 'kimono': ('Kimono', 'longues'),
}


for k_, v_ in AJ['HAUTS'].items():
    HAUTS[k_] = (v_['n'], v_['manches'])


def motif_haut(k, col):
    blanc = '#f4f1f8'
    if k in AJ['HAUTS']:
        return motif_nomme(AJ['HAUTS'][k]['motif'], col)
    if k == 'mariniere':
        return lambda x, y: blanc if y % 5 < 2 else None
    if k == 'carreaux':
        return lambda x, y: sh(col, .66) if (x % 7 < 2 and y % 7 < 2) else sh(col, .82) if (x % 7 < 2 or y % 7 < 2) else sh(col, 1.3) if (x % 7 == 4 or y % 7 == 4) else None
    if k == 'noel':
        def f(x, y):
            if 45 <= y <= 54:
                if y in (45, 54):
                    return '#2f8a4c'
                if y in (46, 53):
                    return blanc if x % 2 else None
                return blanc if abs((x % 8) - 4) + abs(y - 50) < 3 else None
            return blanc if y > 56 and x % 3 == 0 else None
        return f
    if k == 'fleurs':
        def f(x, y):
            gx, gy = (x + (y // 7) * 3) % 7, y % 7
            if (gx, gy) in ((2, 1), (1, 2), (3, 2), (2, 3)):
                return blanc
            if (gx, gy) == (2, 2):
                return '#f8c83a'
        return f
    if k == 'kimono':
        return lambda x, y: '#f4d6de' if ((x // 4 + y // 4) % 3 == 0 and x % 4 in (1, 2) and y % 4 in (1, 2)) else None
    if k == 'soiree':
        return lambda x, y: sh(col, 1.55) if (x * 7 + y * 13) % 23 == 0 else None
    return None


def buste(c, o):
    k, col = o['haut'], o['col']
    P = o['peau']
    m = motif_haut(k, col)
    torse = TORSES[o['genre']]
    if k in AJ['HAUTS']:
        a = AJ['HAUTS'][k]
        c.piece(torse, teinte(a['base'], col, P), 4, 2, motif=m if a['base'] == 'C' else None)
        jouer(c, a['ops'], col)
        return
    base = col
    if k in ('costume', 'gilet'):
        base = '#f4f1f8'
    if k == 'salopette':
        base = '#f2bd47' if col != '#f2bd47' else '#e0475a'
    if k == 'debardeur':
        c.piece(torse, P, 4, 2)
        c.piece([(23, 38), (25, 38), (28, 45), (31, 45), (34, 39), (36, 40), (37, 60), (19, 60), (19, 40)], col, 4, 2)
        return
    if k in ('fleurs', 'soiree'):
        c.piece(torse, P, 4, 2)
        c.piece([(22, 39), (25, 39), (28, 43), (31, 43), (34, 39), (36, 40), (38, 52), (37, 60), (19, 60), (18, 50), (20, 41)], col, 4, 2, motif=m)
        c.piece([(19, 57), (37, 57), (37, 60), (19, 60)], sh(col, .7), 0, 0, bord=False)
        return
    c.piece(torse, base, 4, 2, motif=m if base == col else None)

    def col_rond(t=None):
        c.piece([(23, 37), (34, 37), (32, 40), (28, 41), (25, 40)], t or sh(col, .72), 0, 0)
        c.piece([(25, 37), (32, 37), (31, 39), (28, 40), (26, 39)], sh(P, .86), 0, 0, bord=False)

    def col_chemise(t):
        c.piece([(24, 36), (33, 36), (32, 40), (29, 43), (25, 40)], sh(P, .86), 0, 0, bord=False)
        c.piece([(22, 38), (25, 37), (29, 43), (24, 44)], t, 0, 0)
        c.piece([(33, 37), (36, 39), (33, 44), (29, 43)], t, 0, 0)

    def boutons(col_b, x=29, y0=45):
        for y in range(y0, 58, 4):
            c.p(x, y, col_b)
            c.p(x + 1, y, col_b)

    def bas_cote(t):
        for x in range(19, 38):
            c.p(x, 58, t)
            c.p(x, 59, t)
    if k == 'tshirt':
        col_rond()
        c.piece([(29, 44), (31, 48), (35, 48), (32, 51), (33, 55), (29, 53), (25, 55), (26, 51), (23, 48), (27, 48)], '#ffe27a' if col != '#f2bd47' else '#f4f1f8', 0, 0, bord=False)
    elif k in ('pull', 'mariniere', 'noel'):
        col_rond()
        bas_cote(sh(col, .7))
    elif k == 'roule':
        c.piece([(23, 34), (34, 34), (35, 41), (28, 43), (22, 40)], sh(col, 1.14), 2, 1)
        c.ligne((23, 37), (34, 37), sh(col, .7))
        bas_cote(sh(col, .7))
    elif k == 'chemise' or k == 'carreaux':
        col_chemise(sh(col, 1.3))
        for y in range(43, 58):
            c.p(30, y, sh(col, .66))
        boutons('#f4f1f8', 29, 46)
        for x in range(21, 27):
            c.p(x, 47, sh(col, .62))
    elif k == 'polo':
        col_chemise(sh(col, 1.35))
        boutons('#f4f1f8', 29, 45) if False else [c.p(29, y, '#f4f1f8') for y in (45, 48)]
        c.piece(E(22.5, 48, 2, 2), '#f4f1f8', 0, 0, bord=False)
    elif k == 'capuche':
        c.piece([(18, 37), (25, 34), (29, 43), (21, 44)], sh(col, .88), 1, 1)
        c.piece([(33, 34), (39, 39), (36, 44), (29, 43)], sh(col, .88), 1, 1)
        for x, y1 in ((26, 51), (32, 50)):
            c.ligne((x, 43), (x, y1), '#f4f1f8')
        c.piece([(22, 53), (35, 53), (37, 59), (20, 59)], sh(col, .9), 0, 1)
        bas_cote(sh(col, .7))
    elif k == 'costume':
        col_chemise('#ffffff')
        c.piece([(22, 38), (24, 38), (28, 52), (28, 60), (19, 60), (18, 52), (16, 42)], col, 2, 2)
        c.piece([(34, 38), (40, 42), (38, 52), (37, 60), (31, 60), (31, 52)], col, 3, 0)
        c.ligne((23, 39), (27, 50), sh(col, 1.45))
        c.ligne((35, 39), (31, 50), sh(col, 1.45))
        for y in (53, 57):
            c.p(29, y, '#f8c83a')
        c.p(21, 47, '#e0475a')
        c.p(22, 47, '#e0475a')
    elif k == 'gilet':
        col_chemise('#ffffff')
        c.piece([(21, 39), (24, 39), (29, 50), (34, 40), (37, 40), (37, 59), (29, 61), (19, 59), (18, 48)], col, 3, 2)
        boutons(sh(col, 1.6), 28, 51)
    elif k == 'cuir':
        col_rond('#f4f1f8')
        c.piece([(22, 37), (26, 40), (28, 47), (22, 44)], sh(col, 1.3), 0, 0)
        c.piece([(34, 37), (31, 40), (30, 47), (36, 43)], sh(col, 1.3), 0, 0)
        for y in range(46, 59):
            c.p(29, y, '#c8ccda')
        c.ligne((20, 51), (25, 54), '#c8ccda')
        for q in ((22, 43), (23, 43), (33, 52), (33, 53)):
            c.p(*q, sh(col, 1.9))
        bas_cote(sh(col, .7))
    elif k == 'jean':
        col_chemise(sh(col, 1.3))
        for y in range(43, 59):
            c.p(29, y, sh(col, .62))
        boutons('#e8a040', 30, 45)
        for x0 in (20, 32):
            c.ligne((x0, 47), (x0 + 6, 47), '#e8a040')
            c.ligne((x0, 52), (x0 + 6, 52), sh(col, .62))
    elif k == 'maillot':
        col_rond('#f4f1f8')
        for y, row in zip(range(45, 54), ('wwwww', '....w', '....w', '...w.', '...w.', '..w..', '..w..', '..w..', '..w..')):
            for i, ch in enumerate(row):
                if ch == 'w':
                    c.p(26 + i, y, '#ffffff')
                    c.p(27 + i, y, '#ffffff')
    elif k == 'salopette':
        col_rond(sh(base, .72))
        for x in (21, 34):
            c.piece([(x, 38), (x + 2, 38), (x + 3, 48), (x + 1, 48)], col, 0, 0)
        c.piece([(21, 47), (36, 47), (37, 60), (19, 60)], col, 3, 2)
        c.piece([(25, 50), (32, 50), (32, 55), (25, 55)], sh(col, .9), 0, 1)
        for x in (22, 34):
            c.p(x, 48, '#f8c83a')
            c.p(x + 1, 48, '#f8c83a')
    elif k == 'robe':
        col_rond(sh(col, 1.35))
        c.piece([(19, 55), (37, 55), (37, 58), (19, 58)], sh(col, 1.4), 0, 0)
    elif k == 'kimono':
        c.piece([(24, 36), (33, 36), (32, 40), (29, 45), (25, 40)], sh(P, .86), 0, 0, bord=False)
        c.ligne((23, 38), (32, 52), '#f4f1f8')
        c.ligne((24, 38), (33, 52), '#f4f1f8')
        c.ligne((35, 38), (29, 46), '#f4f1f8')
        c.piece([(18, 51), (38, 51), (37, 58), (19, 58)], '#f8c83a', 3, 1)


BAS = {
    'jean': 'Jean', 'pantalon': 'Pantalon', 'jogging': 'Jogging', 'large': 'Pantalon large', 'short': 'Short', 'cargo': 'Bermuda à poches',
    'jupe': 'Jupe', 'plissee': 'Jupe plissée', 'longue': 'Jupe longue', 'tutu': 'Tutu',
}
CHAUSSURES = {
    'baskets': 'Baskets', 'montantes': 'Baskets montantes', 'ville': 'Chaussures de ville', 'bottes': 'Bottes', 'pluie': 'Bottes de pluie',
    'sandales': 'Sandales', 'ballerines': 'Ballerines', 'pantoufles': 'Pantoufles lapin',
}
BAS.update({k_: v_['n'] for k_, v_ in AJ['BAS'].items()})
CHAUSSURES.update({k_: v_['n'] for k_, v_ in AJ['CHAUSSURES'].items()})
ROBES = {'robe': 'jupe', 'fleurs': 'jupe', 'soiree': 'longue', 'kimono': 'longue'}
ROBES.update({k_: v_['robe'] for k_, v_ in AJ['HAUTS'].items() if v_['robe']})
JUPES = ('jupe', 'plissee', 'longue', 'tutu', 'mini', 'droite', 'ecossaise')
COURTES = ('short', 'cargo', 'jupe', 'plissee', 'tutu', 'corsaire', 'bain', 'mini', 'droite', 'ecossaise')
PIEDS_NUS = ('sandales', 'ballerines', 'tongs', 'talons')  # sans chaussettes


def soulier(c, x, y, k, S, P):
    bord = sh(S, 1.5) if sum(rgb(S)) < 560 else '#b9b6c2'
    forme = [(x - 5, y - 5), (x + 3, y - 5), (x + 8, y - 2), (x + 9, y + 1), (x + 8, y + 2), (x - 5, y + 2)]
    if k == 'talons':
        c.piece([(x - 3, y - 6), (x + 2, y - 6), (x + 4, y - 2), (x - 3, y - 2)], P, 1, 0)
        c.piece([(x - 5, y - 4), (x - 1, y - 4), (x + 3, y - 2), (x + 9, y + 1), (x + 8, y + 2), (x + 2, y + 1), (x - 2, y - 1), (x - 5, y - 1)], S, 1, 1)
        c.piece([(x - 5, y - 1), (x - 2, y - 1), (x - 3, y + 3), (x - 5, y + 3)], sh(S, .8), 0, 0)
    elif k == 'mocassins':
        c.piece(forme, S, 2, 1)
        for i in range(-5, 9):
            c.p(x + i, y + 1, sh(S, .5))
        c.ligne((x + 1, y - 4), (x + 4, y - 1), sh(S, 1.6))
        c.p(x + 3, y - 2, '#f8c83a')
    elif k == 'tongs':
        c.piece(forme, P, 2, 1)
        for i in range(-5, 9):
            c.p(x + i, y + 1, sh(S, .8))
            c.p(x + i, y + 2, sh(S, .6))
        c.ligne((x + 4, y - 3), (x, y), S)
        c.ligne((x + 4, y - 3), (x + 7, y), S)
    elif k == 'sabots':
        c.piece(E(x + 2, y - 1, 8, 4.6, 2.6), S, 3, 2)
        for a, b in ((1, -4), (4, -3), (6, -2), (3, -1)):
            c.p(x + a, y + b, sh(S, .55))
        c.ligne((x - 4, y - 3), (x - 1, y), sh(S, 1.4))
    elif k == 'santiags':
        c.piece([(x - 5, y - 13), (x + 4, y - 11), (x + 4, y - 5), (x + 7, y - 3), (x + 11, y - 1), (x + 9, y + 2), (x - 5, y + 2)], S, 3, 1)
        c.ligne((x - 4, y - 12), (x + 3, y - 10), sh(S, 1.5))
        c.ligne((x - 4, y - 8), (x + 1, y - 6), '#e8bd6c')
        c.ligne((x + 1, y - 6), (x - 3, y - 4), '#e8bd6c')
        for i in range(-5, 10):
            c.p(x + i, y + 1, sh(S, .5))
    elif k == 'rollers':
        c.piece([(x - 5, y - 13), (x + 4, y - 13), (x + 4, y - 7), (x + 8, y - 5), (x + 9, y - 2), (x - 5, y - 2)], S, 3, 1)
        c.piece([(x - 5, y - 2), (x + 9, y - 2), (x + 9, y), (x - 5, y)], '#c8ccda', 0, 0)
        for dx in (-3, 2, 7):
            c.piece(E(x + dx, y + 2.2, 2.4, 2.4), '#2c2a38', 1, 1)
        for a, b in ((0, -11), (2, -10), (0, -8), (2, -7)):
            c.p(x + a, y + b, '#f6f4ee')
    elif k in ('baskets', 'montantes'):
        if k == 'montantes':
            c.piece([(x - 5, y - 10), (x + 4, y - 10), (x + 4, y - 4), (x - 5, y - 4)], S, 2, 1)
        c.piece(forme, S, 2, 1)
        for i in range(-5, 9):
            c.p(x + i, y + 1, bord)
        lac = '#f6f4ee' if sum(rgb(S)) < 560 else '#9a97a6'
        for q in ((x, y - 4), (x + 2, y - 3), (x + 1, y - 4), (x + 3, y - 3)) + (((x, y - 8), (x + 2, y - 7)) if k == 'montantes' else ()):
            c.p(*q, lac)
    elif k == 'ville':
        c.piece(forme, S, 2, 1)
        for i in range(-5, 9):
            c.p(x + i, y + 1, sh(S, .55))
        for q in ((x + 3, y - 3), (x + 4, y - 3), (x + 5, y - 2)):
            c.p(*q, sh(S, 1.9))
    elif k in ('bottes', 'pluie'):
        c.piece([(x - 5, y - 16), (x + 4, y - 16), (x + 4, y - 5), (x + 8, y - 3), (x + 9, y + 1), (x + 8, y + 2), (x - 5, y + 2)], S, 3, 1)
        c.piece([(x - 5, y - 16), (x + 4, y - 16), (x + 4, y - 13), (x - 5, y - 13)], sh(S, 1.3), 2, 0)
        for i in range(-5, 9):
            c.p(x + i, y + 1, sh(S, .5))
        if k == 'pluie':
            c.ligne((x - 2, y - 11), (x - 2, y - 4), sh(S, 1.6))
    elif k == 'sandales':
        c.piece(forme, P, 2, 1)
        for i in range(-5, 9):
            c.p(x + i, y + 1, sh(S, .6))
            c.p(x + i, y + 2, sh(S, .6))
        for q in range(-4, 2):
            c.p(x + q, y - 3, S)
        for q in range(3, 7):
            c.p(x + q, y - 1, S)
            c.p(x + q, y, S)
    elif k == 'ballerines':
        c.piece([(x - 5, y - 2), (x + 3, y - 2), (x + 8, y - 1), (x + 8, y + 2), (x - 5, y + 2)], S, 2, 1)
        c.p(x + 4, y - 1, '#ffffff')
        c.p(x + 5, y - 1, '#ffffff')
    elif k == 'pantoufles':
        c.piece(E(x + 2, y - 1, 8, 4.5, 2.3), S, 3, 2)
        for ex in (x + 2, x + 6):
            c.piece(E(ex, y - 7, 1.6, 3.6), S, 0, 1)
        c.p(x + 4, y - 2, '#3a2a30')
        c.p(x + 7, y - 2, '#3a2a30')
        c.p(x + 8, y, '#e86a7a')


def jambes(c, o, assis):
    k, B, P = o['bas'], o['bcol'], o['peau']
    S, sk = o['scol'], o['chauss']
    robe = o['haut'] in ROBES
    if robe:
        k, B = ROBES[o['haut']], o['col']
    courte = k in COURTES
    mv = motif_haut(o['haut'], o['col']) if o['haut'] in ('fleurs', 'kimono', 'soiree', 'pois') else None
    if k == 'ecossaise':
        mv = motif_nomme('plaid', B)
    chaussette = o.get('chaussettes', '#eeecf4')

    def cuisse_motif(x0, x1):
        if k in ('jean', 'troue'):
            return lambda x, y: sh(B, 1.1) if x == x0 else None
        return None
    if assis:
        for i, (hx, kx) in enumerate(((32, 45), (23, 36))):
            hy, ky = 63 + (i == 0) * -2, 71 + (i == 0) * -3
            larg = 1.6 if k == 'large' else -1.0 if k in ('slim', 'legging') else 0
            c.piece(c.bande((hx, hy), (kx, ky), 5 + larg * .5), P if courte else B, 2, 1)
            if k in ('short', 'cargo', 'corsaire', 'bain'):
                c.piece(c.bande((hx, hy), (kx - (3 if k == 'short' else 0), ky - (1.5 if k == 'short' else 0)), 5.4), B, 2, 1)
            bas_large = 6.6 if k == 'pattes' else 4.6 + larg
            c.piece(c.bande((kx, ky + 1), (kx, ky + 21), 4.4 if courte else 4.8 + larg * .5, 3.6 if courte else bas_large), P if courte else B, 2, 1)
            if k == 'corsaire':
                c.piece(c.bande((kx, ky + 1), (kx, ky + 11), 4.9, 4.4), B, 2, 1)
            if k == 'troue':
                for q in ((-2, 0), (-1, 0), (0, 0), (-1, 1), (0, 9), (1, 9)):
                    c.p(kx + q[0], ky + q[1], P)
            if k == 'pli':
                c.ligne((hx, hy - 2), (kx, ky - 2), sh(B, 1.35))
                c.ligne((kx + 1, ky), (kx + 1, ky + 20), sh(B, 1.35))
            if courte and sk not in PIEDS_NUS:
                c.piece(c.bande((kx, ky + 17), (kx, ky + 22), 3.8), chaussette, 2, 0)
            if k == 'jogging':
                c.ligne((hx - 1, hy - 1), (kx - 2, ky - 1), '#f4f1f8')
                c.ligne((kx - 2, ky), (kx - 2, ky + 20), '#f4f1f8')
            soulier(c, kx, ky + 26, sk, S, P)
    else:
        for x in (33, 22):
            if courte:
                c.piece(c.bande((x, 70), (x, 89), 4.6, 3.6), P, 2, 1)
                if sk not in PIEDS_NUS:
                    c.piece(c.bande((x, 83), (x, 89), 3.9), chaussette, 2, 0)
            if k in ('short', 'cargo', 'corsaire', 'bain'):
                bas_y = {'short': 76, 'cargo': 82, 'corsaire': 85, 'bain': 79}[k]
                c.piece([(x - 6, 62), (x + 6, 62), (x + 5.5, bas_y), (x - 5.5, bas_y)], B, 3, 1, motif=motif_nomme('hawai', B) if k == 'bain' else None)
                if k == 'cargo':
                    c.piece([(x - 6, 68), (x + 1, 68), (x + 1, 76), (x - 6, 76)], sh(B, 1.1), 1, 1)
                    c.ligne((x - 5, 70), (x, 70), sh(B, .6))
                elif k == 'corsaire':
                    c.ligne((x - 5, 82), (x + 4, 82), sh(B, .62))
                elif k == 'short':
                    for q in range(-4, 3):
                        c.p(x + q, 70, sh(B, .62))
            elif not courte:
                if k == 'large':
                    c.piece([(x - 5.5, 62), (x + 5.5, 62), (x + 8, 92), (x - 8, 92)], B, 4, 1)
                elif k == 'longue':
                    pass
                elif k in ('slim', 'legging'):
                    c.piece([(x - 5, 62), (x + 5, 62), (x + 3.4, 91), (x - 3.4, 91)], B, 3, 1)
                    if k == 'legging':
                        c.ligne((x - 2, 65), (x - 1, 88), sh(B, 1.3))
                elif k == 'pattes':
                    c.piece([(x - 5, 62), (x + 5, 62), (x + 4, 76), (x + 7.5, 92), (x - 7.5, 92), (x - 4, 76)], B, 4, 1)
                else:
                    g = .7 if o['genre'] == 'f' else 0
                    c.piece([(x - 5.5 + g, 62), (x + 5.5 - g, 62), (x + 4.5 - g, 91), (x - 4.5 + g, 91)], B, 3, 1, motif=cuisse_motif(x - 2, x + 2))
                if k == 'jogging':
                    c.ligne((x - 3, 63), (x - 2, 88), '#f4f1f8')
                    c.piece([(x - 5, 86), (x + 5, 86), (x + 4.5, 91), (x - 4.5, 91)], sh(B, .75), 1, 0)
                if k in ('jean', 'troue'):
                    c.ligne((x - 4, 89), (x + 4, 89), sh(B, 1.4))
                    c.ligne((x - 4, 64), (x, 67), sh(B, 1.4))
                if k == 'troue':
                    for q in ((-3, 76), (-2, 76), (-1, 76), (0, 76), (-2, 77), (-1, 77), (1, 70), (2, 70), (0, 83), (1, 83)):
                        c.p(x + q[0], q[1], P)
                if k == 'pli':
                    c.ligne((x, 64), (x, 89), sh(B, 1.35))
            soulier(c, x, 94, sk, S, P)
    # jupes et taille
    if k in JUPES:
        if assis and k == 'mini':
            c.piece([(17, 56), (37, 56), (42, 63), (41, 68), (35, 69), (29, 67), (17, 64)], B, 3, 2)
        elif assis:
            c.piece([(17, 56), (37, 56), (43, 65), (44, 72 if k != 'longue' else 78), (37, 74 if k != 'longue' else 82), (30, 70), (17, 66)], B, 3, 2, motif=mv)
            if k == 'longue':
                c.piece([(31, 70), (45, 68), (50, 90), (33, 93), (19, 88), (20, 66)], B, 4, 2, motif=mv)
        elif k == 'jupe':
            c.piece([(19, 58), (37, 58), (42, 77), (36, 79), (27, 80), (14, 77)], B, 4, 2, motif=mv)
        elif k == 'mini':
            c.piece([(19, 58), (37, 58), (40, 69), (33, 71), (24, 71), (16, 69)], B, 4, 2)
        elif k == 'droite':
            c.piece([(19, 58), (37, 58), (36, 81), (28, 82), (20, 81)], B, 4, 2)
            c.ligne((30, 72), (30, 81), sh(B, .6))
        elif k == 'ecossaise':
            c.piece([(19, 58), (37, 58), (43, 76), (38, 79), (34, 76), (30, 80), (26, 77), (22, 80), (18, 76), (13, 77)], B, 4, 2, motif=mv)
        elif k == 'plissee':
            c.piece([(19, 58), (37, 58), (43, 76), (38, 79), (34, 76), (30, 80), (26, 77), (22, 80), (18, 76), (13, 77)], B, 4, 2)
            for x, x2 in ((22, 18), (26, 24), (30, 30), (34, 37)):
                c.ligne((x, 61), (x2, 76), sh(B, .68))
                c.ligne((x + 1, 61), (x2 + 1, 75), sh(B, 1.2))
        elif k == 'longue':
            c.piece([(19, 58), (37, 58), (44, 89), (36, 92), (27, 93), (12, 89)], B, 5, 2, motif=mv)
            for x, x2 in ((24, 20), (32, 35)):
                c.ligne((x, 66), (x2, 89), sh(B, .72))
        else:
            for y0, a, col_t in ((66, 14, sh(B, .85)), (63, 15, B), (60, 13, sh(B, 1.2))):
                c.piece([(28 - 9, 58), (28 + 9, 58), (28 + a, y0 + 4), (28 + a - 4, y0 + 8), (28 + 4, y0 + 4), (28, y0 + 9), (28 - 5, y0 + 4), (28 - a + 3, y0 + 8), (28 - a, y0 + 4)], col_t, 2, 1)
        if not robe:
            c.piece([(19, 57), (37, 57), (37, 61), (19, 61)], sh(B, .8), 2, 0)
    elif not robe:
        c.piece([(18, 57), (38, 57), (39, 66), (30, 68), (27, 65), (24, 68), (17, 66)] if k != 'large' else [(18, 57), (38, 57), (40, 68), (30, 70), (27, 66), (24, 70), (16, 68)], B, 3, 1)
        if k in ('jean', 'pantalon', 'cargo', 'short', 'slim', 'pattes', 'troue', 'pli'):
            c.piece([(19, 57), (37, 57), (37, 60), (19, 60)], '#4a3424' if k not in ('jean', 'slim', 'troue') else sh(B, .72), 1, 0)
            for x in (28, 29, 30):
                c.p(x, 58, '#d8dbe6')
                c.p(x, 59, '#9aa0b4')
        if k == 'jogging':
            c.ligne((27, 59), (26, 64), '#f4f1f8')
            c.ligne((31, 59), (32, 63), '#f4f1f8')


# ------------------------------------------------------------------ ACCESSOIRES ET OBJETS
ACCESSOIRES = {'echarpe': 'Écharpe', 'cravate': 'Cravate', 'papillon': 'Nœud papillon', 'collier': 'Collier', 'casque': 'Casque audio', 'sac': 'Sac à dos', 'cape': 'Cape', 'ailes': 'Ailes'}
OBJETS = {'tasse': 'Tasse de chocolat', 'verre': 'Verre d’eau', 'livre': 'Livre', 'telephone': 'Téléphone', 'ballon': 'Ballon', 'bouquet': 'Bouquet', 'cadeau': 'Cadeau', 'sucette': 'Sucette', 'guitare': 'Guitare', 'portevoix': 'Porte-voix'}


ACCESSOIRES.update({k_: v_['n'] for k_, v_ in AJ['ACCESSOIRES'].items()})
OBJETS.update({k_: v_['n'] for k_, v_ in AJ['OBJETS'].items()})
PRISE = {k_: v_['prise'] for k_, v_ in AJ['OBJETS'].items()}


def parures(c, o):
    for a in o.get('acc', ()):
        if a in AJ['ACCESSOIRES']:
            jouer(c, AJ['ACCESSOIRES'][a]['ops'], '#f8c83a')


def acc_dos(c, o):
    a = o.get('acc', ())
    if 'cape' in a:
        c.piece([(17, 40), (39, 40), (49, 84), (40, 82), (34, 88), (25, 83), (15, 89), (6, 84)], o.get('acol', '#b8323e'), 5, 2)
    if 'ailes' in a:
        for s, x in ((-1, 16), (1, 40)):
            c.piece([(x, 44), (x + s * 14, 30), (x + s * 20, 34), (x + s * 18, 44), (x + s * 20, 48), (x + s * 15, 52), (x + s * 16, 57), (x + s * 9, 58), (x + s * 2, 53)], '#e8f4ff', 3, 2, trait=(96, 130, 180))
            c.ligne((x + s * 3, 46), (x + s * 14, 40), '#a9c8ec')
            c.ligne((x + s * 3, 50), (x + s * 13, 49), '#a9c8ec')
    if 'sac' in a:
        c.piece([(10, 42), (20, 40), (20, 64), (10, 62), (7, 54)], o.get('acol', '#3f8f6a'), 3, 2)
        c.piece([(8, 52), (14, 52), (14, 60), (9, 59)], sh(o.get('acol', '#3f8f6a'), .8), 1, 1)


def acc_devant(c, o):
    a = o.get('acc', ())
    if 'sac' in a:
        for x in (19, 34):
            c.piece([(x, 39), (x + 3, 39), (x + 4, 53), (x + 1, 53)], sh(o.get('acol', '#3f8f6a'), .9), 0, 1)
    if 'cape' in a:
        c.piece([(20, 37), (36, 37), (35, 40), (28, 42), (21, 40)], o.get('acol', '#b8323e'), 1, 1)
        c.piece(E(28, 41, 2.6, 2.6), '#f8c83a', 1, 1)
    if 'cravate' in a:
        c.piece([(28, 40), (31, 40), (31, 43), (28, 43)], '#c4344a', 0, 0)
        c.piece([(28, 43), (31, 43), (33, 54), (29, 58), (27, 54)], '#c4344a', 2, 1)
        for y in (46, 50):
            c.ligne((28, y + 2), (31, y), '#f4f1f8')
    if 'papillon' in a:
        for pts in ([(23, 38), (28, 41), (23, 45)], [(35, 38), (30, 41), (35, 45)]):
            c.piece(pts, '#c4344a', 1, 1)
        c.piece(E(29, 41.5, 2.2, 2.2), '#e0475a', 0, 0)
    if 'collier' in a:
        for i, (x, y) in enumerate(((23, 39), (24, 41), (25, 43), (27, 44), (29, 45), (31, 44), (33, 42), (34, 40))):
            c.p(x, y, '#f8c83a')
            c.p(x + 1, y, '#c8902a')
        c.piece(E(29.5, 47, 2.4, 2.4), '#4fd0e0', 0, 1)


def echarpe(c, o):
    if 'echarpe' not in o.get('acc', ()):
        return
    col = o.get('acol', '#c4453f')
    ray = lambda x, y: sh(col, 1.55) if (x + y) % 6 < 2 else None
    c.piece([(18, 37), (29, 40), (39, 36), (41, 42), (30, 46), (17, 43)], col, 3, 2, motif=ray)
    c.piece([(21, 44), (28, 45), (27, 60), (21, 59)], col, 3, 1, motif=ray)
    for x in (21, 23, 25, 27):
        c.p(x, 60, col)
        c.p(x, 61, col)


def casque(c, o):
    if 'casque' not in o.get('acc', ()):
        return
    c.ligne((14, 18), (19, 6), '#3a3f52')
    c.ligne((15, 18), (20, 6), '#3a3f52')
    c.ligne((19, 6), (30, 2), '#3a3f52')
    c.ligne((19, 5), (30, 1), '#3a3f52')
    c.ligne((30, 2), (40, 8), '#3a3f52')
    c.ligne((30, 1), (40, 7), '#3a3f52')
    c.piece(E(14, 25, 4.6, 7, 2.4), o.get('acol', '#e0475a'), 2, 1)
    c.piece(E(13.5, 25, 2, 3.6), '#3a3f52', 0, 0, bord=False)
    c.piece(E(41.5, 22, 2.2, 6, 2.4), o.get('acol', '#e0475a'), 1, 1)


def gant(c, x, y, P):
    c.piece(E(x + .5, y + 2.5, 3.4, 3.6, 2.2), P, 2, 1)


def bras(c, o, cote, assis):
    """cote -1 : bras de gauche à l'écran (devant) ; 1 : bras de droite."""
    P, col = o['peau'], o['col']
    manches = HAUTS[o['haut']][1]
    k = o['haut']
    # la femme a les épaules plus étroites, l'homme plus larges
    serre = (1.3 if o['genre'] == 'f' else -.7) * (1 if cote < 0 else -1)
    ep = (18 + serre, 43) if cote < 0 else (38 + serre, 43)
    if assis:
        coude, main = ((14, 55), (27, 61)) if cote < 0 else ((41, 53), (40, 61))
    else:
        coude, main = ((14 + serre, 55), (14 + serre, 66)) if cote < 0 else ((42 + serre, 55), (43 + serre, 66))
    obj = o.get('main')
    if cote < 0 and (obj in ('tasse', 'verre', 'livre', 'telephone', 'cadeau') or PRISE.get(obj) == 'poitrine'):
        coude, main = (12, 56), (21, 58)
    if cote < 0 and (obj in ('ballon', 'sucette', 'bouquet') or PRISE.get(obj) == 'haut'):
        coude, main = (9, 53), (9, 46)
    if obj == 'guitare':
        coude, main = ((13, 56), (22, 60)) if cote < 0 else ((45, 53), (38, 52))
    if cote > 0 and obj == 'portevoix':
        coude, main = (43, 53), (44, 40)
    if cote < 0 and o.get('salut'):
        coude, main = (8, 49), (6, 36)
    tissu = col
    if k in ('costume', 'gilet', 'jean', 'cuir'):
        tissu = col if k != 'gilet' else '#f4f1f8'
    if k == 'salopette':
        tissu = '#f2bd47' if col != '#f2bd47' else '#e0475a'
    if k in AJ['HAUTS'] and AJ['HAUTS'][k]['manche']:
        tissu = AJ['HAUTS'][k]['manche']
    m = motif_haut(k, col) if k in ('mariniere', 'carreaux', 'kimono', 'rayuresv', 'raye', 'rugby', 'doudoune', 'pyjama', 'pois', 'hawai') else None
    fin = .4 if o['genre'] == 'f' else 0  # bras un peu plus fins
    if manches == 'longues':
        c.piece(c.bande(coude, main, 3.6 - fin, (3.0 if k != 'kimono' else 5.4) - fin), tissu, 2, 1, motif=m)
        c.piece(c.bande(ep, coude, 4.6 - fin, 4.0 - fin), tissu, 2, 1, motif=m)
        c.piece(c.bande((main[0] + (coude[0] - main[0]) * .18, main[1] + (coude[1] - main[1]) * .18), (main[0] + (coude[0] - main[0]) * .28, main[1] + (coude[1] - main[1]) * .28), 3.6), '#f4f1f8' if k in ('costume', 'noel') else sh(tissu, .7), 0, 0, bord=False)
    else:
        c.piece(c.bande(coude, main, 3.6 - fin, 3.0 - fin), P, 2, 1)
        c.piece(c.bande(ep, coude, 4.4 - fin, 3.8 - fin), P if manches == 'sans' else tissu, 2, 1, motif=m if manches != 'sans' else None)
        if manches == 'courtes':
            c.piece(c.bande((coude[0], coude[1] - 2), coude, 4.1 - fin), sh(tissu, 1.22), 2, 0)
    gant(c, main[0], main[1], P)


def objet(c, o):
    k = o.get('main')
    P = o['peau']
    if not k:
        return
    if k in AJ['OBJETS']:
        jouer(c, AJ['OBJETS'][k]['ops'], o['col'])
    elif k == 'tasse':
        c.piece([(20, 54), (30, 54), (29, 65), (21, 65)], '#e0475a', 3, 1)
        c.piece(E(25, 54, 5, 2), '#6b3f22', 0, 0)
        c.ligne((30, 56), (33, 58), '#e0475a')
        c.ligne((33, 59), (30, 63), '#e0475a')
        for q in ((23, 50), (24, 48), (23, 46), (27, 49), (28, 47)):
            c.p(*q, '#ffffff')
        gant(c, 21, 59, P)
    elif k == 'verre':
        c.piece([(21, 53), (29, 53), (28, 65), (22, 65)], '#bfe8fb', 2, 1, trait=(50, 84, 120))
        c.piece([(22, 57), (28, 57), (27, 64), (23, 64)], '#5ab4ea', 0, 0, bord=False)
        c.p(23, 55, '#ffffff')
        c.p(23, 56, '#ffffff')
        gant(c, 21, 60, P)
    elif k == 'livre':
        c.piece([(18, 50), (33, 52), (33, 66), (18, 64)], '#3f66a8', 3, 2)
        c.piece([(31, 52), (33, 52), (33, 66), (31, 66)], '#f6ecd6', 0, 0)
        c.ligne((21, 55), (28, 56), '#f8c83a')
        c.ligne((21, 58), (26, 59), '#f8c83a')
        gant(c, 19, 60, P)
    elif k == 'telephone':
        c.piece([(20, 49), (28, 49), (28, 64), (20, 64)], '#2c2e3c', 2, 1)
        c.piece([(21, 51), (27, 51), (27, 61), (21, 61)], '#7fd0f0', 0, 1, bord=False)
        c.ligne((22, 54), (25, 54), '#ffffff')
        c.ligne((22, 57), (26, 57), '#ffffff')
        gant(c, 19, 59, P)
    elif k == 'cadeau':
        c.piece([(17, 52), (33, 52), (33, 67), (17, 67)], '#3f8f5c', 3, 1)
        c.piece([(23, 52), (27, 52), (27, 67), (23, 67)], '#f8c83a', 0, 0, bord=False)
        c.piece([(17, 57), (33, 57), (33, 60), (17, 60)], '#f8c83a', 0, 0, bord=False)
        for pts in ([(25, 52), (19, 46), (19, 52)], [(25, 52), (31, 46), (31, 52)]):
            c.piece(pts, '#f8c83a', 1, 1)
        gant(c, 19, 62, P)
    elif k == 'ballon':
        for a, b in (((9, 46), (4, 34)), ((4, 34), (6, 24)), ((6, 24), (1, 16))):
            c.ligne(a, b, '#d8d4e4')
        c.piece(E(1, 3, 11, 13.5), '#e8445a', 4, 3)
        c.piece([(-1, 16), (3, 16), (1, 19)], '#e8445a', 0, 0)
        c.piece(E(-3, -3, 2.4, 3.6), '#ffc0c8', 0, 0, bord=False)
    elif k == 'sucette':
        c.ligne((9, 46), (7, 30), '#f4f1f8')
        c.ligne((10, 46), (8, 30), '#f4f1f8')
        c.piece(E(6.5, 24, 8, 8), '#ff7ab0', 3, 2, motif=lambda x, y: '#ffffff' if int(np.hypot(x - 6, y - 24) * .9 + np.arctan2(y - 24, x - 6) * 1.6) % 3 == 0 else None)
    elif k == 'bouquet':
        c.piece([(3, 36), (16, 36), (10, 52), (8, 52)], '#e8c99a', 3, 1)
        for x, y, col in ((4, 32, '#e0475a'), (10, 27, '#f8c83a'), (16, 32, '#ff9ac0'), (9, 35, '#9b7fe0'), (3, 26, '#ff9ac0'), (15, 25, '#e0475a')):
            c.piece(E(x, y, 3.8, 3.8), col, 1, 1)
            c.p(int(x), int(y), '#fff2a8')
        for q in ((7, 39), (13, 39), (10, 38)):
            c.piece(E(q[0], q[1], 2.4, 2), '#3f9a4c', 0, 1)
        gant(c, 8, 45, P)
    elif k == 'guitare':
        c.piece(c.bande((30, 57), (50, 44), 2.2), '#7a4a28', 1, 1)
        c.piece([(47, 41), (54, 39), (55, 45), (50, 48)], '#7a4a28', 1, 1)
        c.piece(E(24, 61, 10, 10), '#e0983c', 3, 2)
        c.piece(E(32, 55.5, 7.5, 7.5), '#e0983c', 2, 2)
        c.piece(E(27, 59, 3.4, 3.4), '#5a3018', 0, 0)
        c.ligne((20, 64), (50, 44), '#f4f1f8')
        gant(c, 21, 58, P)
        gant(c, 39, 49, P)
    elif k == 'portevoix':
        c.piece([(35, 29), (40, 28), (42, 36), (36, 35)], '#5c7ab6', 2, 1)
        c.piece([(39, 28), (53, 20), (55, 24), (56, 42), (54, 45), (41, 36)], '#e4ebf7', 3, 2)
        c.piece(E(54.5, 32.5, 4.6, 13, 2.2), '#6f8fca', 3, 2)
        c.piece(E(55, 33, 2.4, 9, 2.2), '#33487c', 0, 0, bord=False)
        c.piece(E(54.5, 33, 1.6, 2.6), '#e4ebf7', 0, 0, bord=False)
        gant(c, 44, 37, P)


# ------------------------------------------------------------------ ASSEMBLAGE
PEAUX, CCOLS, YCOLS, TISSUS = AJ['PEAUX'], AJ['CCOLS'], AJ['YCOLS'], AJ['TISSUS']
REGARDS = {'normal': 'Normal', 'grand': 'Grands yeux', 'rieur': 'Rieur', 'clin': 'Clin d’œil', 'calme': 'Calme', 'coeur': 'Amoureux'}
BOUCHES = {'sourire': 'Sourire', 'grand': 'Grand sourire', 'crie': 'Qui chante', 'surpris': 'Surpris', 'langue': 'Langue tirée', 'neutre': 'Sérieux', 'moue': 'Boudeur'}
BARBES = {None: 'Rien', 'moustache': 'Moustache', 'bouc': 'Bouc', 'courte': 'Barbe courte', 'longue': 'Grande barbe'}
LUNETTES = {None: 'Sans', 'rondes': 'Rondes', 'carrees': 'Carrées', 'soleil': 'De soleil', 'coeur': 'En cœur'}

DEFAUT = dict(genre=None, peau='#f7c8a2', cheveux='court', ccol='#6b4226', yeux='#3f6fb4', regard='normal', bouche='sourire', barbe=None, lunettes=None, lcol='#3a3f52', chapeau=None, hcol=None,
              haut='tshirt', col='#4a96d8', bas='jean', bcol='#3a5590', chauss='baskets', scol='#e8e6e0', acc=(), main=None, salut=False)


def taille(c):
    """la silhouette femme : le buste (la taille vient de la forme du torse)."""
    for a, b in (((23, 47), (26, 49)), ((30, 49), (33, 47))):
        n = int(max(abs(b[0] - a[0]), abs(b[1] - a[1]))) or 1
        for i in range(n + 1):
            x, y = int(a[0] + (b[0] - a[0]) * i / n + .5), int(a[1] + (b[1] - a[1]) * i / n + .5)
            col = c.get(x, y)
            if col[3]:
                c.p(x, y, sh(col, .74))


for k_, v_ in AJ['CHAPEAUX'].items():
    CHAPEAUX[k_] = (v_['n'], _ajout(v_['ops']), v_['col'])


def avatar(spec, pose='debout', miroir=False):
    o = dict(DEFAUT, **spec)
    if o['genre'] not in ('h', 'f'):
        o['genre'] = 'f' if femme_par_defaut(o) else 'h'
    c = C()
    c.peau = o['peau']
    assis = pose == 'assis'
    nom, devant, dos, par_dessus = CHEVEUX[o['cheveux']]
    H = o['ccol']
    acc_dos(c, o)
    if dos:
        dos(c, H)
    porte = o.get('main') == 'portevoix'
    if not porte:
        bras(c, o, 1, assis)
    jambes(c, o, assis)
    buste(c, o)
    if o['genre'] == 'f':
        taille(c)
    acc_devant(c, o)
    c.piece(E(27, 23, 15, 17, 2.7), o['peau'], 3, 1, trait=mix(o['peau'], OUT, .78))
    visage(c, o)
    barbe(c, o)
    lunettes(c, o)
    devant(c, H)
    if o.get('chapeau'):
        _, f, defaut = CHAPEAUX[o['chapeau']]
        f(c, o.get('hcol') or defaut)
    casque(c, o)
    echarpe(c, o)
    parures(c, o)
    if par_dessus:
        par_dessus(c, H)
    bras(c, o, -1, assis)
    if porte:
        bras(c, o, 1, assis)
    objet(c, o)
    im = c.l.im
    if miroir:
        im = im.transpose(Image.FLIP_LEFT_RIGHT)
    base = HANCHE if assis else PIEDS
    return im, ((LW - base[0]) if miroir else base[0], base[1])


def hasard(seed):
    r = random.Random(seed)
    fille = r.random() < .5
    cheveux = r.choice(['long', 'ondule', 'queue', 'haute', 'couettes', 'tresses', 'natte', 'chignon', 'chignonhaut', 'macarons', 'carre', 'carrefrange', 'milong', 'longboucle', 'frangelong', 'afro'] if fille else ['court', 'raie', 'brosse', 'cote', 'banane', 'crete', 'boucle', 'emo', 'dreads', 'couronne', 'afro', 'chauve'])
    haut = r.choice(['tshirt', 'mariniere', 'pull', 'roule', 'noel', 'carreaux', 'capuche', 'jean', 'salopette', 'robe', 'fleurs', 'soiree', 'kimono', 'chemise', 'debardeur'] if fille else ['tshirt', 'pull', 'roule', 'noel', 'chemise', 'carreaux', 'polo', 'capuche', 'costume', 'cuir', 'gilet', 'maillot', 'salopette', 'jean', 'mariniere'])
    o = dict(genre='f' if fille else 'h', peau=r.choice(PEAUX), cheveux=cheveux, ccol=r.choice(CCOLS[:11] * 3 + CCOLS[11:])[1], yeux=r.choice(YCOLS), haut=haut, col=r.choice(TISSUS),
             bas=r.choice(['jupe', 'plissee', 'longue', 'jean', 'large', 'tutu', 'pantalon'] if fille else ['jean', 'pantalon', 'jogging', 'short', 'cargo', 'large']), bcol=r.choice(TISSUS),
             chauss=r.choice(list(CHAUSSURES)), scol=r.choice(TISSUS), regard=r.choice(['normal'] * 5 + list(REGARDS)), bouche=r.choice(['sourire'] * 5 + list(BOUCHES)))
    if r.random() < .25:
        o['lunettes'] = r.choice(['rondes', 'carrees', 'soleil'])
    if not fille and r.random() < .28:
        o['barbe'] = r.choice(['moustache', 'bouc', 'courte', 'longue'])
    if r.random() < .28:
        o['chapeau'] = r.choice(list(CHAPEAUX))
    if r.random() < .3:
        o['acc'] = (r.choice(list(ACCESSOIRES)),)
    if r.random() < .22:
        o['main'] = r.choice(list(OBJETS))
    return o


FAMILLE = {
    'Maxime': dict(genre='h', peau='#f7c8a2', cheveux='court', ccol='#6b4226', haut='pull', col='#3f66a8', bas='jean', bcol='#353f66'),
    'Julie': dict(genre='f', peau='#f7c8a2', cheveux='long', ccol='#e8b84e', yeux='#3f8f5c', haut='pull', col='#3fa894', bas='jupe', bcol='#7a55b0', chauss='ballerines', scol='#b0485a'),
    'Moumoune': dict(genre='f', peau='#eeb18a', cheveux='chignon', ccol='#eceaf2', yeux='#6a5a9a', lunettes='rondes', lcol='#8a5a34', haut='roule', col='#cc5f86', bas='longue', bcol='#5d4a82', chauss='ville', scol='#8a5068'),
    'Papy Jac': dict(genre='h', peau='#eeb18a', cheveux='couronne', ccol='#eceaf2', lunettes='carrees', barbe='moustache', haut='gilet', col='#4f9155', bas='pantalon', bcol='#8a6a44', chauss='ville', scol='#6a4228'),
    'Scout': dict(genre='h', peau='#dc9a70', cheveux='court', ccol='#5e3620', yeux='#3f86cc', bouche='crie', chapeau='casquette', hcol='#b9a066', haut='chemise', col='#b39a5e', bas='short', bcol='#64632f', chauss='baskets', scol='#6d7034', main='portevoix'),
}
