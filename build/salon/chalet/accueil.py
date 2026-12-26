# L'accueil du chalet : au fond le bar, au milieu le salon rond autour du feu, à gauche la réception, en bas
# la porte de la plage, un escalier de chaque côté qui monte à la galerie des chambres.
import sys
from math import sqrt, sin, cos, pi, atan2
from random import Random

import numpy as np
from PIL import Image, ImageDraw

from decor import *  # noqa: F401,F403
from rendu import rendre, ciel_et_mer, ecume, panneau, flocons
import propositions  # la police en pixels de l'application (le chemin est ajouté par rendu)

# Le barman, qui reste derrière son comptoir : un décor, pas un membre de la famille.
BARMAN = dict(genre='h', peau='#c07f52', cheveux='raie', ccol='#2c2630', haut='gilet', col='#2c2630', bas='pantalon', bcol='#353f66', barbe='moustache')

s = Salle(960, 432)
LONG, HM = 610, 340
VERT_MUR, POUTRE, BOIS_CLAIR = (80, 158, 138), (138, 84, 50), (234, 190, 132)
PIERRE_C, CREME, NUIT, LAITON_ = (170, 156, 150), (240, 228, 206), (132, 202, 242), (232, 190, 90)
BOUTEILLES = ((200, 70, 70), (70, 150, 110), (226, 170, 60), (100, 130, 196), (170, 90, 160), (236, 232, 220))
M, PROF, BOUT = 176, 62, 392          # hauteur de l'étage, profondeur de la galerie, où arrivent les escaliers
FOND = -46                            # le mur de l'étage, en retrait
PX, PY, PR, PZ = 234, 234, 94, -30   # le salon rond, en contrebas


def B(cote, a0, a1, b0, b1, z0, z1, col, **k):
    """un bloc posé contre le mur de gauche ('g') ou son miroir contre le mur de droite ('d') :
    a = distance au mur, b = position le long du mur."""
    if cote == 'g':
        s.boite(a0, a1, b0, b1, z0, z1, col, **k)
    else:
        s.boite(b0, b1, a0, a1, z0, z1, col, **k)


def pt(cote, a, b):
    return (a, b) if cote == 'g' else (b, a)


FACE = {'g': 'u', 'd': 'v'}

# ---------------------------------------------------------------- le parquet et le salon rond
SOL = [(-58, -58), (610, -58), (610, 162), (162, 610), (-58, 610)]


def au_bord(a):
    """où le rayon parti du salon, à l'angle a, sort du sol."""
    du, dv = cos(a), sin(a)
    t = []
    for (au, av), (bu, bv) in zip(SOL, SOL[1:] + SOL[:1]):
        nu_, nv_ = bv - av, au - bu
        den = nu_ * du + nv_ * dv
        if den > 1e-9:
            t.append((nu_ * (au - PX) + nv_ * (av - PY)) / den)
    t = min(t)
    return PX + t * du, PY + t * dv


angles = sorted([2 * pi * i / 40 for i in range(40)] + [atan2(v - PY, u - PX) % (2 * pi) for u, v in SOL])
s.tour(PX, PY, PR + 4, PR + 4, PZ - 14, PZ, (168, 62, 70), n=40, ombre=False)
for a0, a1 in zip(angles, angles[1:] + [angles[0] + 2 * pi]):
    if a1 - a0 < 1e-4:
        continue
    s.poly([(PX + PR * cos(a0), PY + PR * sin(a0)), au_bord(a0), au_bord(a1), (PX + PR * cos(a1), PY + PR * sin(a1))],
           PZ - 14, 0, (206, 144, 88), mat=PLANCHE, ombre=False)
    s.secteur(PX, PY, PR, PR + 12, a0, a1, 0, 1.4, POUTRE, ombre=False)


def liste_bord(pts, z0, z1, e, col, mat=UNI):
    """une bordure posée le long des côtés de devant."""
    for (au, av), (bu, bv) in zip(pts, pts[1:]):
        du, dv = bu - au, bv - av
        lg = sqrt(du * du + dv * dv)
        ex, ey = dv / lg * e, -du / lg * e
        s.poly([(au, av), (bu, bv), (bu + ex, bv + ey), (au + ex, av + ey)], z0, z1, col, mat=mat, ombre=False)


DEVANT = [(610, -58), (610, 162), (162, 610), (-58, 610)]
liste_bord(DEVANT, -26, -8, 6, (208, 192, 166), PIERRE)
liste_bord(DEVANT, -8, .6, 8, (164, 104, 62))

# ---------------------------------------------------------------- les murs : pierre en bas, vert sapin en haut
s.boite(0, LONG, -12, 0, 0, M - 12, PIERRE_C, mat=PIERRE, ombre=False)
s.boite(-12, 0, 0, LONG, 0, M - 12, PIERRE_C, mat=PIERRE, ombre=False)
s.boite(FOND - 12, LONG, FOND - 12, FOND, M - 12, HM, VERT_MUR, mat=CREPI, ombre=False)
s.boite(FOND - 12, FOND, FOND, LONG, M - 12, HM, VERT_MUR, mat=CREPI, ombre=False)
for cote in ('g', 'd'):
    f = FACE[cote]
    s.plaque(f, FOND, FOND, LONG, M + 101, M + 112, 8, POUTRE, ombre=False)
    for b in (12, 108, 204, 348, 406, 596):
        s.plaque(f, FOND, b, b + 12, M, M + 101, 5, POUTRE, ombre=False)
s.boite(FOND - 12, 0, LONG, LONG + 10, -26, M - 12, PIERRE_C, mat=PIERRE)
s.boite(LONG, LONG + 10, FOND - 12, 0, -26, M - 12, PIERRE_C, mat=PIERRE)
s.boite(FOND - 12, FOND, LONG, LONG + 10, M - 12, HM, VERT_MUR, mat=CREPI)
s.boite(LONG, LONG + 10, FOND - 12, FOND, M - 12, HM, VERT_MUR, mat=CREPI)
for f_u in (True, False):
    def rive(a0, a1, b0, b1, z0, z1, col, **k):
        s.boite(a0, a1, b0, b1, z0, z1, col, **k) if f_u else s.boite(b0, b1, a0, a1, z0, z1, col, **k)
    rive(FOND - 22, FOND + 7, FOND - 22, LONG + 16, HM, HM + 9, (206, 92, 58), mat=TUILE, ombre=False)
    rive(FOND - 22, FOND + 3, FOND - 22, LONG + 16, HM + 9, HM + 19, NEIGE, ombre=False)
    g_ = Random(5 if f_u else 9)
    b = 10
    while b < LONG:
        lg = g_.randrange(10, 26)
        rive(FOND + 3, FOND + 8, b, b + lg, HM + 9 - g_.randrange(3, 9), HM + 14, NEIGE, ombre=False)
        b += lg + g_.randrange(14, 40)
s.boite(-2, 10, -2, 10, 0, M - 12, POUTRE)
s.boite(FOND - 2, FOND + 10, FOND - 2, FOND + 10, M, HM, POUTRE)


def fenetre_nuit(cote, b, z, lg, haut, aurore=False, c=None):
    """fenêtre cintrée sur la montagne, la nuit."""
    f, r = FACE[cote], lg / 2
    c = FOND if c is None else c
    s.cintre(f, c, b, z - 6, lg + 14, haut + 13, 3, POUTRE, ombre=False)
    s.cintre(f, c, b, z, lg, haut, 4.4, NUIT, ombre=False)
    for i, x in enumerate(range(int(-r), int(r), 3)):
        haut_max = haut - r + sqrt(max(0, r * r - x * x))
        mh = haut * .2 + max(0, 1 - abs(x + r * .25) / (r * .8)) * haut * .34
        s.plaque(f, c, b + x, b + x + 3, z, z + min(mh, haut_max), 5, (116, 150, 196), ombre=False)
        if mh > haut * .4:
            s.plaque(f, c, b + x, b + x + 3, z + haut * .4 - 3 * (i % 2), z + min(mh, haut_max), 5.4, NEIGE, ombre=False)
        s.plaque(f, c, b + x, b + x + 3, z, z + haut * .14 + 4 * sin(i / 2.6), 6, NEIGE, ombre=False)
        if aurore:
            za = z + haut * .72 + 3 * sin(x / 7)
            s.plaque(f, c, b + x, b + x + 3, za, min(z + haut_max, za + 7 + 5 * sin(x / 5)), 5.2, (255, 255, 255), ombre=False)
    for dx, hs in ((-r * .5, haut * .26), (r * .48, haut * .34)):
        for i in range(0, int(hs), 4):
            w = r * .22 * (1 - i / hs) + 1.5
            s.plaque(f, c, b + dx - w, b + dx + w, z + 8 + i, z + 12 + i, 6.6, (52, 128, 92), ombre=False)
    s.plaque(f, c, b - 2, b + 2, z, z + haut, 7.4, POUTRE, ombre=False)
    s.plaque(f, c, b - r, b + r, z + haut - r, z + haut - r + 4, 7.4, POUTRE, ombre=False)
    s.plaque(f, c, b - r - 10, b + r + 10, z - 11, z - 5, 11, (196, 140, 88), ombre=False)


# les grandes fenêtres au-dessus des escaliers
for cote in ('g', 'd'):
    fenetre_nuit(cote, 500, M + 8, 96, 146, aurore=True)

# ---------------------------------------------------------------- la galerie des chambres (l'étage)
for cote in ('g', 'd'):
    B(cote, FOND, PROF, FOND if cote == 'g' else PROF, BOUT, M - 12, M, POUTRE)
    B(cote, FOND, PROF, FOND if cote == 'g' else PROF, BOUT, M, M + 1, (196, 140, 92), mat=PLANCHE)
    # la coursive continue au-dessus de l'escalier, avec sa rambarde
    B(cote, FOND, 0, BOUT, LONG, M - 12, M, POUTRE)
    B(cote, FOND, 0, BOUT, LONG, M, M + 1, (196, 140, 92), mat=PLANCHE)
    for b in range(BOUT + 6, LONG - 6, 14):
        B(cote, -3, 1, b, b + 7, M + 1, M + 28, BOIS_C)
    B(cote, -4, 3, BOUT, LONG + 4, M + 27, M + 33, POUTRE)
    B(cote, -5, 4, BOUT - 3, BOUT + 5, M + 1, M + 36, POUTRE)
    B(cote, PROF - 2, PROF + 3, PROF, BOUT, M - 15, M + 1, (196, 140, 88))
    for b in (196, BOUT - 6):
        B(cote, PROF - 9, PROF + 3, b - 6, b + 6, 0, M - 14, BOIS_M)
        B(cote, PROF - 12, PROF + 6, b - 9, b + 9, 0, 8, POUTRE)
        B(cote, PROF - 12, PROF + 6, b - 9, b + 9, M - 22, M - 14, POUTRE)
    # la rambarde
    for i, b in enumerate(range(PROF + 4, BOUT - 2, 14)):
        B(cote, PROF - 3, PROF + 1, b, b + 7, M + 1, M + 28, BOIS_C)
    B(cote, PROF - 4, PROF + 3, PROF - 2, BOUT, M + 27, M + 33, POUTRE)
    for b in (PROF + 1, 196, BOUT - 4):
        B(cote, PROF - 5, PROF + 4, b - 4, b + 4, M + 1, M + 36, POUTRE)
        u_, v_ = pt(cote, PROF - .5, b)
        s.boule(u_, v_, M + 40, 4.6, LAITON_)

    # deux portes de chambre et une applique entre elles
    f = FACE[cote]
    for b, num in ((158, 1), (296, 2)):
        s.plaque(f, FOND, b - 30, b + 30, M, M + 98, 3, POUTRE, ombre=False)
        s.plaque(f, FOND, b - 23, b + 23, M, M + 92, 4.4, (150, 98, 62), ombre=False)
        for z0 in (M + 8, M + 52):
            s.plaque(f, FOND, b - 17, b + 17, z0, z0 + 32, 5.4, (172, 116, 74), ombre=False)
        s.plaque(f, FOND, b - 5, b + 5, M + 74, M + 84, 7, LAITON_, ombre=False)
        s.plaque(f, FOND, b + (13 if cote == 'd' else -18), b + (18 if cote == 'd' else -13), M + 42, M + 47, 7, LAITON_, ombre=False)
    for b in (228, 366) if cote == 'g' else (366,):
        u_, v_ = pt(cote, FOND + 8, b)
        s.boite(u_ - 4, u_ + 4, v_ - 4, v_ + 4, M + 58, M + 74, (255, 224, 140), ombre=False)
        s.boite(u_ - 6, u_ + 6, v_ - 6, v_ + 6, M + 74, M + 78, (70, 56, 66))
    fenetre_nuit(cote, 82, M + 26, 42, 70)

# ---------------------------------------------------------------- les deux escaliers
N = 14
for cote, nom in (('g', 'gauche'), ('d', 'droite')):
    with meuble(s, f'escalier de {nom}'):
        for i in range(N):
            b = BOUT + i * 13
            z = M * (N - i) / (N + 1)
            B(cote, 2, PROF - 6, b, b + 13, 0, z - 4, BOIS_M)
            B(cote, 2, PROF - 4, b, b + 13, z - 4, z, BOIS_CLAIR)
            B(cote, 14, PROF - 18, b, b + 13, z, z + .9, ROUGE, ombre=False)
            B(cote, PROF - 6, PROF + 2, b, b + 13, 0, z + 3, POUTRE)
            B(cote, PROF - 4, PROF, b + 3, b + 8, z + 3, z + 28, BOIS_C)
            B(cote, PROF - 6, PROF + 2, b, b + 13, z + 27, z + 33, POUTRE)
        b = BOUT + N * 13
        B(cote, PROF - 9, PROF + 5, b, b + 14, 0, 40, POUTRE)
        u_, v_ = pt(cote, PROF - 2, b + 7)
        s.boite(u_ - 5, u_ + 5, v_ - 5, v_ + 5, 40, 54, (255, 224, 140), ombre=False)
        s.boite(u_ - 7, u_ + 7, v_ - 7, v_ + 7, 54, 58, (70, 56, 66))

# ---------------------------------------------------------------- le bar, au fond, au centre


def quart(r0, r1, z0, z1, col, n=20, **k):
    for i in range(n):
        s.secteur(0, 0, r0, r1, i * pi / 2 / n, (i + 1) * pi / 2 / n, z0, z1, col, **k)


with meuble(s, 'étagères du bar'):
    for face in ('u', 'v'):
        s.plaque(face, 0, 8, 106, 34, 108, 3, POUTRE, ombre=False)
        s.plaque(face, 0, 12, 102, 38, 104, 4, (156, 196, 220), mat=VERRE, ombre=False)
        for k, z in enumerate((42, 74)):
            s.plaque(face, 0, 8, 106, z - 4, z, 13, BOIS_CLAIR, ombre=False)
            a, i = 18, k * 3 + (face == 'v')
            while a < 100:
                col = BOUTEILLES[i % len(BOUTEILLES)]
                h_ = 15 + (i * 7) % 7
                u, v = (8, a) if face == 'u' else (a, 8)
                s.tour(u, v, 4.2, 4.2, z, z + h_, col, n=8, ombre=False)
                s.tour(u, v, 1.6, 1.6, z + h_, z + h_ + 6, col, n=6, ombre=False)
                a, i = a + 12 + (i % 3) * 2, i + 1
with meuble(s, 'comptoir du bar'):
    quart(118, 144, 0, 40, BOIS_M)
    for i in range(1, 20):
        a = i * pi / 40
        s.secteur(0, 0, 143, 146.5, a - .009, a + .009, 6, 34, POUTRE, ombre=False)
    quart(144, 147, 7, 10, LAITON_, ombre=False)
    quart(110, 154, 40, 47, BOIS_CLAIR, mat=PLANCHE)
    quart(151, 155, 39, 43, (206, 118, 70), ombre=False)
    for da in (-.08, 0, .08):
        u, v = 130 * cos(.42 + da), 130 * sin(.42 + da)
        s.tour(u, v, 2.2, 2.2, 47, 62, LAITON_, n=8)
        s.boule(u, v, 65, 3.4, (60, 46, 58))
    for a, col in ((.12, ROUGE_V), (1.0, CREME), (1.21, VERT_V), (1.43, CREME)):
        s.tour(130 * cos(a), 130 * sin(a), 4.4, 4.4, 47, 56, col, n=10)
TABOURETS = [(170 * cos(a * pi / 180), 170 * sin(a * pi / 180)) for a in (22, 37, 53, 68)]
for i, (u, v) in enumerate(TABOURETS):
    with meuble(s, f'tabouret {i}'):
        s.tabouret(u, v, 0, assise=ROUGE_V, pied=BOIS_F)
for u, v in ((52, 108), (108, 52)):
    s.tour(u, v, 12, 4, 134, 148, (206, 118, 70), n=14, ombre=False)
    s.tour(u, v, .9, .9, 148, M - 12, (70, 56, 66), n=6, ombre=False)
    s.boule(u, v, 132, 4.4, (255, 232, 170), ombre=False)

# ---------------------------------------------------------------- la réception, à gauche
with meuble(s, 'casier à clés'):
    s.plaque('u', 0, 232, 316, 44, 108, 4, POUTRE, ombre=False)
    for i in range(5):
        for j in range(3):
            v, z = 236 + i * 16, 48 + j * 20
            s.plaque('u', 0, v, v + 12, z, z + 16, 5, (150, 98, 62), ombre=False)
            if (i + j) % 3:
                s.plaque('u', 0, v + 4, v + 8, z + 5, z + 12, 6.4, LAITON_, ombre=False)
with meuble(s, 'réception'):
    s.boite(86, 118, 236, 326, 0, 38, BOIS_M)
    for v in range(240, 324, 18):
        s.boite(118, 120, v, v + 4, 4, 34, POUTRE)
    s.boite(80, 124, 230, 332, 38, 44, BOIS_CLAIR, mat=PLANCHE)
    s.tour(102, 248, 5, 5, 44, 48, LAITON_, n=10)
    s.boule(102, 248, 51, 4.2, LAITON_)
    s.boite(92, 112, 272, 292, 44, 47, ROUGE_V)
    s.tour(100, 318, 2, 2, 44, 56, BOIS_F, n=6)
    s.tour(100, 318, 11, 5, 56, 68, (255, 222, 150), n=14)

# ---------------------------------------------------------------- à droite, la banquette sous la fenêtre
FE = 248
fenetre_nuit('d', FE, 30, 92, 64, c=0)
with meuble(s, 'banquette'):
    s.boite(FE - 56, FE + 56, 0, 28, 0, 14, BOIS_M)
    s.boite(FE - 54, FE + 54, 1, 27, 14, 19, (60, 120, 92))
    for u in (FE - 54, FE + 40):
        s.boite(u, u + 14, 2, 10, 19, 36, (186, 66, 72))

# ---------------------------------------------------------------- la sortie vers la plage : en bas au centre
TS = 712                      # u + v au seuil


def diag(t, q):
    """t = u + v (vers nous) ; q : de gauche à droite."""
    return (t + q) / 2, (t - q) / 2


def bande(t0, t1, q0, q1, z0, z1, col, **k):
    s.poly([diag(t0, q0), diag(t0, q1), diag(t1, q1), diag(t1, q0)], z0, z1, col, **k)


bande(TS + 2, TS + 46, -104, 104, -26, -9, (164, 104, 62), mat=PLANCHE)
bande(TS + 2, TS + 46, -104, 104, -9, -3, NEIGE, mat=SABLE, ombre=False)
for t_, q_ in ((732, -52), (746, -34), (734, 46), (748, 66)):
    bande(t_, t_ + 7, q_ - 4, q_ + 4, -3, -2.6, (190, 204, 234), ombre=False)    # des pas dans la neige
bande(TS + 10, 771, -94, 94, 0, 1.2, NEIGE, mat=SABLE, ombre=False)          # la neige devant la porte
bande(594, TS, -34, 34, 0, 1.4, ROUGE, ombre=False)                             # le tapis jusqu'au seuil
for q in (-29, 23):
    bande(594, TS, q, q + 6, 1.4, 1.8, LAITON, ombre=False)
with meuble(s, 'porte de sortie'):
    bande(TS - 2, TS + 8, -84, 84, 0, 4, POUTRE)                                # le seuil
    for q0, q1 in ((-178, -96), (96, 178)):
        bande(TS - 4, TS + 10, q0, q1, 0, 18, PIERRE_C, mat=PIERRE)             # le bas du mur de façade
        bande(TS - 6, TS + 12, q0, q1, 18, 23, BOIS_M)
    for q in (-89, 89):
        u, v = diag(TS + 3, q)
        s.boite(u - 7, u + 7, v - 7, v + 7, 0, 54, POUTRE)
        s.boite(u - 6, u + 6, v - 6, v + 6, 54, 68, (255, 224, 140), ombre=False)
        s.boite(u - 8, u + 8, v - 8, v + 8, 68, 73, NEIGE)

# le petit sapin, et des plantes au pied des escaliers
SU, SV = 256, 466
with meuble(s, 'petit sapin'):
    s.tour(SU, SV, 10, 14, 0, 19, (196, 110, 80), n=12)
    s.tour(SU, SV, 15, 15, 19, 22, (214, 130, 94), n=12)
    sapin(s, SU, SV, 17, 92, r=23, neige=False)
    for k, (a, z) in enumerate(((0.2, 38), (1.3, 44), (.8, 58), (.1, 70), (1.5, 68), (.9, 84))):
        r = 21 - (z - 33) * .28
        p = (SU + r * cos(a), SV + r * sin(a), z)
        s.boule(*p, 2.4, (255, 224, 140), ombre=False)


def plante(nom, u, v, k=1.0, graine=3):
    with meuble(s, nom):
        s.tour(u, v, 10 * k, 15 * k, 0, 26 * k, (196, 110, 80), n=12)
        s.tour(u, v, 16 * k, 16 * k, 26 * k, 29 * k, (214, 130, 94), n=12)
        s.buisson(u, v, 27 * k, 16 * k, graine=graine)
        s.buisson(u + 3, v + 2, 46 * k, 11 * k, graine=graine + 1)



# ---------------------------------------------------------------- le salon rond autour du feu
K = PR / 128
with meuble(s, 'salon rond'):
    for i in range(24):
        a0 = -pi + i * 2 * pi / 24
        a1 = a0 + 2 * pi / 24
        am = (a0 + a1) / 2
        if .38 < am < 1.2:          # l'entrée du salon, face à la sortie
            continue
        s.secteur(PX, PY, 92 * K, 126 * K, a0, a1, PZ, PZ + 17, (188, 52, 62) if (i // 2) % 2 else (210, 74, 76))
        s.secteur(PX, PY, 115 * K, 127 * K, a0, a1, PZ + 17, PZ + 38, (168, 44, 56) if (i // 2) % 2 else (188, 60, 68))
    for r0, haut in ((102, 10), (115, 20)):
        s.secteur(PX, PY, r0 * K, 128 * K, .4, 1.17, PZ, PZ + haut, BOIS_C)
    s.tour(PX, PY, 40 * K, 40 * K, PZ, PZ + 16, (158, 146, 150), n=20, mat=PIERRE)
    s.tour(PX, PY, 44 * K, 44 * K, PZ + 16, PZ + 21, (196, 184, 180), n=20)
    feu(s, PX, PY, PZ + 20, 1.05)


# ---------------------------------------------------------------- devant à gauche : la raclette
RU_, RV_ = 190, 516
s.tour(RU_, RV_, 50, 50, 0, 1.0, (60, 120, 190), n=26, ombre=False)
with meuble(s, 'table à raclette'):
    s.tour(RU_, RV_, 6, 6, 0, 4, BOIS_F, n=10)
    s.tour(RU_, RV_, 3, 3, 4, 26, BOIS_F, n=8)
    s.tour(RU_, RV_, 28, 28, 26, 31, BOIS_C, n=20)
    # la demi-meule, face coupée vers vous, et le fromage qui fond
    s.cintre('v', RV_ - 2, RU_ + 2, 31, 30, 17, 9, (214, 128, 52), ombre=False)
    s.cintre('v', RV_ - 2, RU_ + 2, 31, 25, 14, 10, (255, 212, 96), ombre=False)
    for du, dz in ((-6, 36), (3, 40), (7, 35)):
        s.boule(RU_ + 2 + du, RV_ + 8.6, dz, 1.6, (226, 164, 60), ombre=False)
    for k in range(5):
        s.boule(RU_ + 5 + k, RV_ + 10 + k * 1.6, 32.5, 3.4 - k * .4, (255, 206, 80), ombre=False)
    s.tour(RU_ - 14, RV_ - 10, 2, 2, 31, 58, (70, 62, 74), n=8)
    for k in range(9):
        s.boule(RU_ - 14 + k * 1.9, RV_ - 10 + k * 1.3, 58, 1.7, (70, 62, 74), ombre=False)
    s.boite(RU_ - 4, RU_ + 10, RV_ - 4, RV_ + 4, 55, 60, (196, 66, 52))
    for du, dv in ((-17, 8), (-13, 14), (16, -13), (10, -18)):
        s.tour(RU_ + du, RV_ + dv, 5.4, 5.4, 31, 33, CREME, n=12)
        s.boule(RU_ + du, RV_ + dv, 35.5, 3.2, (218, 178, 110), ombre=False)
s.chaise(RU_ - 46, RV_, 0, VERT_V, pied=BOIS_F, dos='u')
s.chaise(RU_, RV_ - 46, 0, VERT_V, pied=BOIS_F, dos='v')

# ---------------------------------------------------------------- devant à droite : le billard
BU0, BU1, BV0, BV1 = 476, 568, 136, 188
s.boite(BU0 - 14, BU1 + 8, BV0 - 14, BV1 + 8, 0, .9, (184, 62, 74), ombre=False)
with meuble(s, 'billard'):
    for u, v in ((BU0 + 7, BV0 + 7), (BU1 - 7, BV0 + 7), (BU0 + 7, BV1 - 7), (BU1 - 7, BV1 - 7)):
        s.boite(u - 4, u + 4, v - 4, v + 4, 0, 22, BOIS_F)
    s.boite(BU0, BU1, BV0, BV1, 20, 31, POUTRE)
    s.boite(BU0 + 5, BU1 - 5, BV0 + 5, BV1 - 5, 31, 32, (40, 146, 96), ombre=False)
    for du, dv, col in ((22, 18, ROUGE_V), (30, 25, OR_), (24, 34, (64, 110, 180)), (66, 34, CREME), (56, 14, (40, 36, 44))):
        s.boule(BU0 + du, BV0 + dv, 35, 3, col, ombre=False)

# ---------------------------------------------------------------- le jukebox
JU, JV = 80, 450
with meuble(s, 'jukebox'):
    s.boite(JU - 12, JU + 12, JV - 17, JV + 17, 0, 46, (170, 48, 66))
    s.cintre('u', JU + 12, JV, 22, 34, 46, 1.5, (240, 196, 90), ombre=False)
    s.cintre('u', JU + 12, JV, 26, 26, 38, 2.4, (120, 210, 240), ombre=False)
    s.cintre('u', JU + 12, JV, 30, 16, 28, 3.2, (255, 110, 150), ombre=False)
    s.plaque('u', JU + 12, JV - 11, JV + 11, 6, 19, 2.4, (60, 46, 58), ombre=False)
    for x in (-8, -2, 4):
        s.plaque('u', JU + 12, JV + x, JV + x + 4, 7, 17, 3.2, OR_, ombre=False)

# ---------------------------------------------------------------- à l'étage : la bibliothèque et la longue-vue
with meuble(s, 'bibliothèque'):
    for u in (200, 256):
        s.boite(u - 3, u + 3, FOND, FOND + 14, M + 1, M + 82, POUTRE)
    for k, z in enumerate((M + 2, M + 28, M + 54, M + 80)):
        s.boite(200, 256, FOND, FOND + 14, z, z + 4, POUTRE)
        u, i = 204, k * 5
        while u < 250 and k < 3:
            lg = 5 + (i * 3) % 4
            s.boite(u, u + lg, FOND + 3, FOND + 11, z + 4, z + 17 + (i * 5) % 7, BOUTEILLES[i % 6])
            u, i = u + lg + 1, i + 1
with meuble(s, 'longue-vue'):
    for du, dv in ((-10, -8), (12, -4), (-2, 11)):
        for k in range(14):
            t = k / 13
            s.boule(-10 + du * (1 - t), 372 + dv * (1 - t), M + 2 + 40 * t, 1.9, BOIS_F, ombre=False)
    for k in range(17):
        r = 4.6 + k * .2
        col = LAITON_ if k in (0, 7, 15, 16) else (58, 76, 132)
        s.boule(-24 + k * 2.4, 372 - k * .5, M + 40 + k * 1.5, r, col, ombre=False)

# ---------------------------------------------------------------- les fléchettes, sous la galerie de gauche
def rond(v, z, r, col, ep):
    x = -r
    while x < r:
        h = sqrt(max(0, r * r - (x + 1) ** 2))
        s.plaque('u', 0, v + x, v + x + 2, z - h, z + h, ep, col, ombre=False)
        x += 2


with meuble(s, 'fléchettes'):
    s.plaque('u', 0, 156, 204, 36, 88, 3, POUTRE, ombre=False)
    for r, col, ep in ((20, (58, 48, 58), 4), (17, CREME, 4.6), (13, ROUGE_V, 5.2), (9, CREME, 5.8), (6, VERT_V, 6.4), (2.6, ROUGE_V, 7)):
        rond(180, 62, r, col, ep)

# ---------------------------------------------------------------- le piano
PU0, PU1, PV0, PV1 = 430, 484, 68, 90
with meuble(s, 'piano'):
    s.boite(PU0, PU1, PV0, PV1, 0, 58, (62, 40, 40))
    s.boite(PU0 - 3, PU1 + 3, PV0 - 2, PV1 + 2, 58, 63, (92, 58, 50))
    s.boite(PU0 + 2, PU1 - 2, PV1, PV1 + 12, 25, 31, (92, 58, 50))
    s.boite(PU0 + 5, PU1 - 5, PV1 + 3, PV1 + 11, 31, 32.4, (245, 242, 235), ombre=False)
    for i in range(12):
        u = PU0 + 7 + i * 3.4
        if i % 7 not in (2, 6):
            s.boite(u + 2.6, u + 4.6, PV1 + 3, PV1 + 8, 32.4, 33.4, (40, 34, 42), ombre=False)
    for u in (PU0 + 2, PU1 - 6):
        s.boite(u, u + 4, PV1 + 8, PV1 + 12, 0, 25, (62, 40, 40))
    s.plaque('v', PV1, PU0 + 13, PU1 - 13, 38, 52, .8, CREME, ombre=False)
with meuble(s, 'tabouret du piano'):
    s.tabouret((PU0 + PU1) / 2, PV1 + 30, 0, assise=ROUGE_V, pied=BOIS_F)

# ---------------------------------------------------------------- les décorations en haut des murs
def cadre(f, b, z, paysage):
    s.plaque(f, FOND, b - 33, b + 33, z - 3, z + 47, 3, (232, 190, 90), ombre=False)
    s.plaque(f, FOND, b - 28, b + 28, z + 2, z + 42, 4, (150, 200, 232), ombre=False)
    if paysage == 'montagne':
        for x in range(-28, 28, 2):
            h = max(6, 30 - abs(x + 8) * 1.1, 24 - abs(x - 14) * 1.1)
            s.plaque(f, FOND, b + x, b + x + 2, z + 2, z + 2 + h, 5, (86, 104, 160), ombre=False)
            if h > 19:
                s.plaque(f, FOND, b + x, b + x + 2, z + 2 + 19, z + 2 + h, 5.6, NEIGE, ombre=False)
        s.plaque(f, FOND, b - 28, b + 28, z + 2, z + 9, 6, (62, 130, 96), ombre=False)
    else:
        s.plaque(f, FOND, b - 28, b + 28, z + 2, z + 18, 5, (50, 140, 200), ombre=False)
        s.plaque(f, FOND, b - 28, b + 28, z + 2, z + 9, 5.6, (240, 210, 150), ombre=False)
        x_ = -14 if f == 'v' else 14
        for dx in range(-6, 7, 2):
            h = sqrt(max(0, 36 - dx * dx))
            s.plaque(f, FOND, b + x_ + dx, b + x_ + dx + 2, z + 30 - h, z + 30 + h, 6, (255, 204, 80), ombre=False)


def skis_croises(f, b, z):
    for sens, col, ep in ((1, (206, 62, 68), 4.4), (-1, (70, 124, 206), 5.6)):
        for i in range(36):
            x = sens * (-26 + i * 1.45)
            s.plaque(f, FOND, b + x - 2.4, b + x + 2.4, z - 4 + i * 1.6, z - 4 + i * 1.6 + 5, ep, col, ombre=False)
        for k in range(5):
            x = sens * (-26 + 36 * 1.45 + k * .3)
            s.plaque(f, FOND, b + x - 2.4, b + x + 2.4, z + 53 + k * 2.4, z + 56 + k * 2.4, ep, CREME, ombre=False)


def bois_de_cerf(f, b, z):
    s.cintre(f, FOND, b, z - 6, 40, 46, 3, (150, 98, 62), ombre=False)
    s.plaque(f, FOND, b - 6, b + 6, z + 6, z + 26, 6, (168, 112, 70), ombre=False)
    s.plaque(f, FOND, b - 3.5, b + 3.5, z, z + 9, 7.5, (206, 160, 112), ombre=False)
    bois = (240, 224, 190)
    for sens in (-1, 1):
        points = []
        for a_, b_ in (((5, 24), (14, 33)), ((14, 33), (24, 40)), ((24, 40), (29, 54)),
                       ((14, 33), (12, 48)), ((24, 40), (35, 42))):
            for k in range(9):
                t = k / 8
                points.append((sens * (a_[0] + (b_[0] - a_[0]) * t), a_[1] + (b_[1] - a_[1]) * t))
        for x, dz in points:
            u_, v_ = (FOND + 8, b + x) if f == 'u' else (b + x, FOND + 8)
            s.boule(u_, v_, z + dz, 2.1, bois, ombre=False)


cadre('u', 176, M + 115, 'montagne')
cadre('v', 176, M + 115, 'plage')
skis_croises('u', 298, M + 96)
bois_de_cerf('v', 298, M + 106)


# ---------------------------------------------------------------- à l'étage : des fauteuils près des portes et des livres
def fauteuil(nom, cote, a, b, col):
    with meuble(s, nom):
        B(cote, a - 11, a + 13, b - 12, b + 12, M + 1, M + 16, col)
        B(cote, a - 17, a - 10, b - 12, b + 12, M + 1, M + 40, col)
        for x in (-17, 12):
            B(cote, a - 11, a + 13, b + x, b + x + 5, M + 1, M + 24, tuple(int(c * .82) for c in col))


def gueridon(nom, cote, a, b):
    u, v = pt(cote, a, b)
    with meuble(s, nom):
        s.tour(u, v, 7, 7, M + 1, M + 3, BOIS_F, n=10)
        s.tour(u, v, 2.4, 2.4, M + 3, M + 19, BOIS_F, n=8)
        s.tour(u, v, 11, 11, M + 19, M + 22, BOIS_C, n=14)
        s.tour(u - 3, v + 2, 3, 3, M + 22, M + 28, CREME, n=8)
        s.tour(u + 4, v - 2, 3, 3, M + 22, M + 28, ROUGE_V, n=8)


# à gauche entre les deux portes ; à droite de chaque côté de la bibliothèque, pour qu'on la voie
for cote, nom, col, (b1, a1), (b2, a2), (bg, ag) in (
        ('g', 'gauche', (60, 120, 92), (204, -18), (254, -18), (229, 8)),
        ('d', 'droite', (186, 66, 72), (188, -10), (296, -10), (242, 8))):
    B(cote, FOND + 16, 32, b1 - 16, b2 + 16, M + 1, M + 1.8, (60, 96, 150), ombre=False)
    fauteuil(f'fauteuil 1 {nom}', cote, a1, b1, col)
    fauteuil(f'fauteuil 2 {nom}', cote, a2, b2, col)
    gueridon(f'guéridon {nom}', cote, ag, bg)

# le coin du fond, au-dessus du bar
s.tour(0, 0, 36, 36, M + 1, M + 1.8, (130, 50, 62), n=24, ombre=False)
with meuble(s, 'table du coin'):
    s.tour(4, 4, 3, 3, M + 1, M + 19, BOIS_F, n=8)
    s.tour(4, 4, 13, 13, M + 19, M + 22, BOIS_C, n=16)
    s.tour(4, 4, 4, 4, M + 22, M + 29, LAITON_, n=10)
    s.boule(4, 4, M + 33, 5, (255, 222, 150), ombre=False)
fauteuil('fauteuil du coin, gauche', 'g', -26, 12, (112, 84, 150))
fauteuil('fauteuil du coin, droite', 'd', -26, 12, (112, 84, 150))

# ---------------------------------------------------------------- la flèche de sortie, couchée sur le tapis
def plat(pts, z0, z1, col):
    s.poly([diag(t, q) for t, q in pts], z0, z1, col)


plat(((612, -11), (650, -11), (650, 11), (612, 11)), 2, 4.5, (255, 202, 70))
plat(((648, -28), (690, 0), (648, 28)), 2, 4.5, (255, 202, 70))


# ---------------------------------------------------------------- les places
def assis_rond(nom, a, **k):
    return lieu(nom, PX + 103 * K * cos(a), PY + 103 * K * sin(a), PZ + 18, 'assis', **k)


PIANO_U = (PU0 + PU1) / 2
PLACES = [
    lieu('À la réception', 58, 280, avant=8, ombre=False),                  # la place du robot
    lieu('Au bar, à droite', *TABOURETS[0], 31, 'assis', miroir=True, avant=16),
    lieu('Au bar, au milieu à droite', *TABOURETS[1], 31, 'assis', avant=16),
    lieu('Au bar, au milieu à gauche', *TABOURETS[2], 31, 'assis', avant=16),
    lieu('Au bar, à gauche', *TABOURETS[3], 31, 'assis', avant=16),
    assis_rond('Salon rond, à gauche', 3.3),
    assis_rond('Salon rond, au fond', 4.15, miroir=True),
    assis_rond('Salon rond, au fond à droite', 5.0, miroir=True),
    assis_rond('Salon rond, à droite', 5.8, miroir=True),
    assis_rond('Salon rond, devant à gauche', 2.45),
    lieu('Banquette, à gauche', FE - 20, 18, 19, 'assis', avant=18),
    lieu('Banquette, à droite', FE + 24, 18, 19, 'assis', avant=18),
    lieu('Étage : fauteuil vert, près des chambres', -16, 204, M + 16, 'assis', miroir=True, avant=20),
    lieu('Étage : l’autre fauteuil vert', -16, 254, M + 16, 'assis', miroir=True, avant=20),
    lieu('Étage : fauteuil rouge, près des livres', 190, -8, M + 16, 'assis', avant=20),
    lieu('Étage : l’autre fauteuil rouge', 298, -8, M + 16, 'assis', avant=20),
    lieu('Étage : fauteuil violet, à gauche', -24, 12, M + 16, 'assis', miroir=True, avant=20),
    lieu('Étage : fauteuil violet, à droite', 12, -24, M + 16, 'assis', avant=20),
    lieu('Étage : près de la longue-vue', 30, 334, M + 1),
    lieu('Étage : au bout de la galerie', 368, 26, M + 1, miroir=True),
    lieu('Raclette, à gauche', RU_ - 46, RV_, 17, 'assis'),
    lieu('Raclette, au fond', RU_, RV_ - 46, 17, 'assis', miroir=True),
    lieu('Au billard, à gauche', 456, 164),
    lieu('Au billard, au fond', 540, 116, miroir=True),
    lieu('Au piano', PIANO_U, PV1 + 30, 31, 'assis', avant=16),
    lieu('Devant le jukebox', JU + 36, JV - 10),
    lieu('Devant la réception', 152, 300),
    lieu('Près du sapin', *diag(650, -122), miroir=True),
    lieu('Près de la sortie', *diag(640, 156)),
]
# Ceux qui n'ont pas choisi s'installent dans cet ordre : autour du feu et près de la porte d'abord.
ARRIVEE = [27, 28, 5, 6, 7, 8, 9, 1, 2, 3, 4, 10, 11, 20, 21, 22, 23, 25, 26, 24, 12, 13, 14, 15, 16, 17, 18, 19]

# ---------------------------------------------------------------- rendu
fond = ciel_et_mer()
ecume(fond, s, DEVANT, -26)
img = rendre(s, np.asarray(fond.convert('RGB')))
panneau(img, s, 'u', PROF + 4, 298, M - 25, 'RECEPTION', 2, accent=1)
x, y = s.P(PROF, PROF, M - 34)
for dx in (-34, 34):
    ImageDraw.Draw(img).line([(x + dx, y - 34), (x + dx, y - 12)], fill=(60, 40, 40), width=2)
t_ = propositions.texte('LE BAR')
pan = Image.new('RGBA', (t_.shape[1] * 3 + 18, t_.shape[0] * 3 + 14), (34, 22, 30, 255))
d_ = ImageDraw.Draw(pan)
d_.rectangle([1, 1, pan.width - 2, pan.height - 2], fill=(232, 190, 90))
d_.rectangle([3, 3, pan.width - 4, pan.height - 4], fill=(128, 80, 50))
for j, i in zip(*np.nonzero(t_)):
    d_.rectangle([9 + i * 3 + 1, 7 + j * 3 + 1, 9 + i * 3 + 3, 7 + j * 3 + 3], fill=(60, 36, 24))
    d_.rectangle([9 + i * 3, 7 + j * 3, 9 + i * 3 + 2, 7 + j * 3 + 2], fill=(255, 236, 180))
img.paste(pan, (int(x - pan.width / 2), int(y - pan.height / 2)), pan)
img = flocons(img, 7, 190)

BIENTOT = (('Chambres', (FOND + 6, 158, M + 90)), ('Bibliothèque', (228, FOND + 14, M + 98)), ('Longue-vue', (-10, 372, M + 74)),
           ('Raclette', (RU_ + 50, RV_ + 14, 0)), ('Billard', (552, 214, 0)), ('Jukebox', (JU, JV, 82)),
           ('Fléchettes', (30, 178, 41)), ('Piano', ((PU0 + PU1) / 2, PV0, 84)))
exporter(s, img, sys.argv[1], 'accueil',
         nom='Accueil', titre='L’accueil', aller='Aller à l’accueil', ou='à l’accueil', places=PLACES, arrivee=ARRIVEE,
         bientot=[{'nom': n, 'xy': point(s, *q)} for n, q in BIENTOT],
         # la porte : la flèche (zone à cliquer, ou où lâcher son personnage) et le nom de la salle visée
         porte={'vers': 'plage', 'nom': point(s, *diag(TS + 34, 0)), 'zone': [s.ox - 62, s.oy + 292, s.ox + 62, s.oy + 352]},
         figurants=[{'look': BARMAN, **lieu('barman', 72, 72, avant=6, ombre=False)}])
