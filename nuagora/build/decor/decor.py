# Ce que les deux salles du chalet partagent : mobilier, sapins, neige, feu, guirlandes, le contrôle « aucun
# meuble dans un autre » et l'écriture des fichiers que l'application lit.
import json
import os
import random
from contextlib import contextmanager
from math import sqrt, sin, cos, pi

import numpy as np
from PIL import Image

from relief import Scene, W, H, D, ZH, UNI, CREPI, TUILE, PIERRE, PLANCHE, SABLE, EAU, FEUILLE, DALLE, RAYE, VERRE, PISCINE  # noqa: F401

BLANC, ROUGE, LAITON, BOIS = (250, 243, 228), (184, 52, 62), (226, 184, 92), (150, 98, 62)
NEIGE, BOIS_C, BOIS_M, BOIS_F = (240, 245, 255), (178, 120, 72), (146, 92, 56), (104, 64, 44)
SAPIN_V, OR_, ROUGE_V, VERT_V = (40, 100, 78), (240, 196, 90), (196, 48, 58), (52, 126, 84)
AMPOULES = ((255, 96, 90), (255, 208, 80), (110, 210, 255), (130, 230, 120))
BLANC_CHAUD = ((255, 214, 130), (255, 232, 170))


class Salle(Scene):
    """une salle : sa géométrie, et les meubles à contrôler."""

    def __init__(self, ox, oy):
        super().__init__(ox, oy)
        self.meubles = []

    # ------------------------------------------------------------ formes et mobilier
    def arrondi(self, u0, u1, v0, v1, r, z0, z1, col, **k):
        """bloc aux coins arrondis."""
        pts = []
        for cu, cv, a0 in ((u1 - r, v1 - r, 0), (u0 + r, v1 - r, pi / 2), (u0 + r, v0 + r, pi), (u1 - r, v0 + r, 3 * pi / 2)):
            pts += [(cu + r * cos(a0 + i * pi / 14), cv + r * sin(a0 + i * pi / 14)) for i in range(8)]
        self.poly(pts, z0, z1, col, **k)

    def secteur(self, cu, cv, r0, r1, a, b, z0, z1, col, **k):
        self.poly([(cu + r0 * cos(a), cv + r0 * sin(a)), (cu + r1 * cos(a), cv + r1 * sin(a)),
                   (cu + r1 * cos(b), cv + r1 * sin(b)), (cu + r0 * cos(b), cv + r0 * sin(b))], z0, z1, col, **k)

    def chaise(self, u, v, z, col, pied=(240, 236, 228), dos='u'):
        for du, dv in ((-8, -8), (8, -8), (-8, 8), (8, 8)):
            self.boite(u + du - 1.5, u + du + 1.5, v + dv - 1.5, v + dv + 1.5, z, z + 16, pied)
        self.boite(u - 10, u + 10, v - 10, v + 10, z + 16, z + 20, col)
        if dos == 'u':
            self.boite(u - 12, u - 9, v - 10, v + 10, z + 20, z + 46, col)
        else:
            self.boite(u - 10, u + 10, v - 12, v - 9, z + 20, z + 46, col)

    def tabouret(self, u, v, z, assise=ROUGE, pied=LAITON):
        self.tour(u, v, 9, 9, z, z + 3, (70, 50, 44), n=10)
        self.tour(u, v, 2.6, 2.6, z + 3, z + 25, pied, n=8)
        self.tour(u, v, 11, 11, z + 25, z + 31, assise, n=12)


# ---------------------------------------------------------------- sapins, guirlandes et feu
def sapin(s, u, v, z, h, r=None, neige=True):
    r = r or h * .26
    s.tour(u, v, 5, 4, z, z + h * .16, BOIS_F, n=8)
    for k in range(4):
        zk = z + h * .12 + k * h * .19
        rr = r * (1 - k * .19)
        s.tour(u, v, rr, rr * .3, zk, zk + h * .28, SAPIN_V, n=11, mat=FEUILLE)
        if neige:
            s.tour(u, v, rr * .66, rr * .34, zk + h * .16, zk + h * .26, NEIGE, n=11)
    s.tour(u, v, r * .2, .6, z + h * .96, z + h * 1.06, NEIGE if neige else SAPIN_V, n=8)


def sapin_noel(s, u, v, z, h):
    """le sapin décoré, avec ses boules et son étoile ; renvoie les lumières à allumer."""
    sapin(s, u, v, z, h, r=h * .3, neige=False)
    r = h * .3
    lumieres = []
    g = random.Random(int(u + v))
    for k in range(4):
        zk = z + h * .12 + k * h * .19
        rr = r * (1 - k * .19)
        for i in range(12 - k * 2):
            a = -pi / 4 + pi * (i + g.random() * .5) / (11 - k * 2) - pi / 8
            t = .08 + .3 * g.random()
            d = rr * (1 - .7 * t) + 1.5
            col = AMPOULES[(i + k) % 4]
            p = (u + d * cos(a), v + d * sin(a), zk + h * .28 * t)
            s.boule(p[0], p[1], p[2], 3.2, col, ombre=False)
            lumieres.append((p, col))
    s.boule(u, v, z + h * 1.1, 6, OR_, ombre=False)
    lumieres.append(((u, v, z + h * 1.1), OR_))
    return lumieres


def guirlande(s, a, b, fleche_=8, pas=17, couleurs=AMPOULES):
    """fil d'ampoules entre deux points (u, v, z) ; renvoie les lumières."""
    n = max(2, int(sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2) / pas))
    lumieres = []
    for i in range(n + 1):
        t = i / n
        p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - fleche_ * 4 * t * (1 - t))
        col = couleurs[i % len(couleurs)]
        s.boule(p[0], p[1], p[2], 2.8, col, ombre=False)
        lumieres.append((p, col))
    return lumieres


def feu(s, u, v, z, k=1.0):
    """des flammes pointues : grandes et rouges derrière, petites et claires devant."""
    for du, dv, h, r, col in ((-4, -8, 30, 7, (238, 92, 40)), (-8, 4, 24, 6.5, (238, 92, 40)), (1, -1, 40, 8, (250, 130, 40)),
                              (4, 8, 26, 6, (250, 130, 40)), (7, -6, 22, 5.5, (255, 180, 50)), (6, 3, 28, 6, (255, 200, 70)),
                              (10, 1, 15, 4, (255, 240, 160)), (9, 8, 12, 3.4, (255, 240, 160))):
        s.tour(u + du * k, v + dv * k, r * k, .3, z, z + h * k, col, n=7, ombre=False)


