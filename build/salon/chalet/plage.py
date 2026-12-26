# La plage en hiver : le chalet (pignon et long côté, rez-de-chaussée en pierre, étage de bois, balcons,
# grand toit sous la neige, escalier extérieur) et autour la forêt, la télécabine, le bain nordique, le feu,
# la patinoire, le vin chaud et le ponton.
import random
import sys
from math import sqrt, sin, cos, pi

import numpy as np
from PIL import ImageDraw

from decor import *  # noqa: F401,F403
from rendu import rendre, ciel_et_mer, ecume, panneau, fumee, flocons, VITRE

s = Salle(960, 436)
ROCHE, ROCHE_F = (142, 138, 166), (112, 108, 140)
PIERRE_S = (150, 142, 150)
R2 = sqrt(2)


def diag(p, q):
    """p : la profondeur vers nous ; q : de gauche à droite à l'écran."""
    return (p + q) / R2, (p - q) / R2


def bloc_d(p0, p1, q0, q1, z0, z1, col, **k):
    s.poly([diag(p0, q0), diag(p0, q1), diag(p1, q1), diag(p1, q0)], z0, z1, col, **k)


# ---------------------------------------------------------------- l'île enneigée
def enveloppe(pts):
    pts = sorted(pts)

    def demi(liste):
        h = []
        for q in liste:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (q[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (q[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(q)
        return h[:-1]
    return demi(pts) + demi(pts[::-1])


ECRAN = [(30, 640), (66, 548), (170, 428), (300, 322), (480, 278), (800, 258), (1080, 270), (1200, 340), (1290, 432),
         (1322, 520), (1308, 640), (1262, 736), (1176, 800), (1050, 828), (620, 828), (400, 806), (200, 768), (62, 704)]
ILE = [(y - 436 + (x - 768) / 2, y - 436 - (x - 768) / 2) for x, y in enveloppe(ECRAN)]
s.poly(ILE, -28, -7, (150, 146, 176), mat=PIERRE, ombre=False)
s.poly(ILE, -7, 0, NEIGE, mat=SABLE, ombre=False)
COTES = [(a, b) for a, b in zip(ILE, ILE[1:] + ILE[:1])
         if (a[0] - a[1] + b[0] - b[1]) / 2 is not None and s.P((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)[1] > 500]
for k, (u, v) in enumerate(ILE):
    if s.P(u, v)[1] > 470:
        s.roc(u, v, -28, 20 + k % 3 * 6, 20 + k % 3 * 5, 20 + k % 4 * 3, (160, 156, 186), 500 + k)
for u, v, r, g in ((430, -250, 22, 1), (520, -190, 13, 2), (610, -110, 18, 3), (380, -330, 16, 4), (700, -60, 24, 5), (690, 110, 14, 6)):
    s.roc(u, v, -16, r, r * .8, 9, (236, 246, 255), 200 + g)


# ---------------------------------------------------------------- les outils du chalet
def rondins(u0, u1, v0, v1, z0, z1):
    z, k = z0, 0
    while z < z1 - .1:
        z2 = min(z1, z + 10)
        s.boite(u0, u1, v0, v1, z, z2, BOIS_C if k % 2 else BOIS_M)
        if k % 2:
            s.boite(u1 - 9, u1 + 7, v1 - 4, v1 + 1, z, z2, (196, 140, 88))
            s.boite(u1 - 4, u1 + 1, v1 - 9, v1 + 7, z, z2, (196, 140, 88))
        z, k = z2, k + 1


def rondins_d(p0, p1, hw, z0, z1):
    z, k = z0, 0
    while z < z1 - .1:
        z2 = min(z1, z + 10)
        bloc_d(p0, p1, -hw, hw, z, z2, BOIS_C if k % 2 else BOIS_M)
        z, k = z2, k + 1


def fenetre(face, c, a, z, lg, haut, volets=True):
    s.plaque(face, c, a - lg / 2 - 4, a + lg / 2 + 4, z - 4, z + haut + 4, 2.4, BOIS_F)
    s.plaque(face, c, a - lg / 2, a + lg / 2, z, z + haut, 3.2, VITRE, ombre=False)
    s.plaque(face, c, a - 1.2, a + 1.2, z, z + haut, 4, BOIS_F, ombre=False)
    s.plaque(face, c, a - lg / 2, a + lg / 2, z + haut * .55, z + haut * .55 + 2.4, 4, BOIS_F, ombre=False)
    s.plaque(face, c, a - lg / 2 - 7, a + lg / 2 + 7, z - 7, z - 3, 8, NEIGE)
    if volets:
        for x in (a - lg / 2 - 14, a + lg / 2 + 4):
            s.plaque(face, c, x, x + 10, z - 2, z + haut + 2, 3.4, ROUGE_V)


def face_d(p, q0, q1, z0, z1, ep, col, **k):
    """un élément plaqué sur une façade vue de face."""
    bloc_d(p - 1, p + ep, q0, q1, z0, z1, col, **k)


def cintre_d(p, qc, z, lg, haut, ep, col, **k):
    """panneau cintré sur une façade vue de face (un pas en q vaut 1,41 à l'écran)."""
    r = lg / 2
    face_d(p, qc - r, qc + r, z, z + haut - r * R2, ep, col, **k)
    x = -r
    while x < r - .1:
        x2 = min(r, x + 1.5)
        m = (x + x2) / 2 * R2
        face_d(p, qc + x, qc + x2, z + haut - r * R2, z + haut - r * R2 + sqrt(max(0, (r * R2) ** 2 - m * m)), ep, col, **k)
        x = x2


def fenetre_d(p, qc, z, lg, haut, volets=True):
    face_d(p, qc - lg / 2 - 3, qc + lg / 2 + 3, z - 4, z + haut + 4, 2, BOIS_F)
    face_d(p, qc - lg / 2, qc + lg / 2, z, z + haut, 3, VITRE, ombre=False)
    face_d(p, qc - .9, qc + .9, z, z + haut, 4, BOIS_F, ombre=False)
    face_d(p, qc - lg / 2, qc + lg / 2, z + haut * .55, z + haut * .55 + 2.4, 4, BOIS_F, ombre=False)
    face_d(p, qc - lg / 2 - 4, qc + lg / 2 + 4, z - 7, z - 3, 6, NEIGE)
    if volets:
        for x in (qc - lg / 2 - 11, qc + lg / 2 + 3):
            face_d(p, x, x + 8, z - 2, z + haut + 2, 3, ROUGE_V)


def glacons(a, b, z, pas=24, graine=1):
    g = random.Random(graine)
    lg = sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)
    for i in range(int(lg // pas)):
        t = (i + .5) * pas / lg
        s.tour(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 2, .4, z - g.uniform(8, 15), z, (206, 234, 255), n=6, ombre=False)



# ================================================================= LE CHALET
U0, U1, V0, V1 = -60, 280, -80, 170
UM, G, F, PENTE = (U0 + U1) / 2, 128, 232, .62
RH = F + (U1 - U0) / 2 * PENTE
PIERRE_B, PIERRE_A = (172, 158, 148), (212, 200, 186)
MIEL, MIEL_F, SOMBRE, DENTELLE = (184, 118, 68), (150, 92, 54), (126, 76, 50), (236, 216, 180)
PA = UM                                   # la porte, au milieu du pignon

# -- le rez-de-chaussée en pierre
s.boite(U0 - 4, U1 + 4, V0 - 4, V1 + 4, 0, 12, (128, 118, 120), mat=PIERRE)
s.boite(U0, U1, V0, V1, 12, G - 8, PIERRE_B, mat=PIERRE)
for k, z in enumerate(range(12, G - 14, 13)):                      # les pierres d'angle
    lg = 20 if k % 2 else 12
    s.plaque('v', V1, U1 - lg, U1 + 1, z, z + 11, 1.6, PIERRE_A, ombre=False)
    s.plaque('u', U1, V1 - (32 - lg), V1 + 1, z, z + 11, 1.6, PIERRE_A, ombre=False)
    s.plaque('v', V1, U0 - 1, U0 + lg, z, z + 11, 1.6, PIERRE_A, ombre=False)
s.boite(U0 - 5, U1 + 5, V0 - 5, V1 + 5, G - 8, G, BOIS_F)

# -- l'étage de bois, à planches verticales
s.boite(U0, U1, V0, V1, G, F, MIEL)
for u in range(U0 + 12, U1 - 4, 14):
    s.plaque('v', V1, u, u + 1.8, G, F, .7, MIEL_F, ombre=False)
for v in range(V0 + 12, V1 - 4, 14):
    s.plaque('u', U1, v, v + 1.8, G, F, .7, MIEL_F, ombre=False)
for z in (F - 6,):
    s.boite(U0 - 3, U1 + 3, V0 - 3, V1 + 3, z, z + 6, BOIS_F)

# -- le pignon, plus sombre
s.pignon(U0, U1, V0, V1, F, RH - F, SOMBRE, axe='v', mat=UNI)
for u in range(U0 + 14, U1 - 6, 14):
    haut = F + ((U1 - U0) / 2 - abs(u + 1 - UM)) * PENTE
    s.plaque('v', V1, u, u + 1.8, F, haut - 3, .7, (100, 60, 42), ombre=False)

# -- le grand toit débordant, sous la neige
FAITE, DEMI = RH + 4, (U1 - U0) / 2 + 30
BAS = FAITE - PENTE * DEMI
CVT, LV = (V0 + V1) / 2, (V1 - V0) / 2 + 29
for sens in (-1, 1):
    s.feuillet(UM, CVT, sens, 0, 0, DEMI, LV, LV, FAITE, BAS, 10, (206, 92, 58))
    s.feuillet(UM, CVT, sens, 0, 0, DEMI - 7, LV - 8, LV - 8, FAITE + 10, BAS + 10 + PENTE * 7, 14, NEIGE)
s.boite(UM - 8, UM + 8, CVT - LV, CVT + LV - 3, FAITE + 12, FAITE + 26, NEIGE)
VF = V1 + 29                                                     # le bord avant du toit


def z_toit(u):
    return FAITE - PENTE * abs(u - UM)


u = UM - DEMI + 2
while u < UM + DEMI - 6:                                          # la dentelle de bois sous la rive
    z = min(z_toit(u), z_toit(u + 6))
    s.boite(u, u + 6, VF - 3, VF, z - 8, z + 1, DENTELLE, ombre=False)
    s.boite(u + 1.6, u + 4.4, VF - 3, VF, z - 12, z - 8, DENTELLE, ombre=False)
    u += 10
for u in (U0 + 2, U0 + 86, UM, U1 - 86, U1 - 2):                  # les poutres qui dépassent
    z = z_toit(u) - 2
    s.boite(u - 6, u + 6, V1, V1 + 25, z - 14, z - 3, (108, 64, 42))
    s.boite(u - 4, u + 4, V1 + 25, V1 + 26.5, z - 12, z - 5, DENTELLE, ombre=False)
for v in range(int(CVT - LV) + 10, int(CVT + LV) - 8, 21):        # les glaçons de la rive droite
    s.tour(UM + DEMI - 3, v, 2.2, .4, BAS - 13 - (v % 3) * 3, BAS + 1, (206, 234, 255), n=6, ombre=False)
CHEMINEES = [(196, -34)]
for cu, cv in CHEMINEES:
    s.boite(cu - 20, cu + 20, cv - 17, cv + 17, F + 20, F + 116, PIERRE_B, mat=PIERRE)
    s.boite(cu - 24, cu + 24, cv - 21, cv + 21, F + 116, F + 123, (110, 100, 108))
    s.boite(cu - 22, cu + 22, cv - 19, cv + 19, F + 123, F + 132, NEIGE)

# -- une lucarne éclairée sur le grand pan de droite
s.boite(206, 278, 34, 80, F + 4, F + 82, MIEL)
s.plaque('u', 278, 42, 72, F + 40, F + 74, 2, (244, 232, 208))
s.plaque('u', 278, 45, 69, F + 43, F + 71, 3, VITRE, ombre=False)
s.plaque('u', 278, 56, 58, F + 43, F + 71, 3.8, (244, 232, 208), ombre=False)
s.plaque('u', 278, 45, 69, F + 58, F + 60, 3.8, (244, 232, 208), ombre=False)
s.pignon(196, 290, 26, 88, F + 82, 20, BOIS_F, axe='u', mat=UNI)
s.pignon(194, 292, 24, 90, F + 87, 24, NEIGE, axe='u', mat=UNI)

# -- les fenêtres à volets découpés


def volet(face, c, a, z, h):
    s.plaque(face, c, a, a + 11, z - 2, z + h + 2, 3.6, ROUGE_V)
    for dz in (z + 4, z + h - 6):
        s.plaque(face, c, a + 1, a + 10, dz, dz + 2.4, 4.4, (140, 32, 44), ombre=False)
    zc = z + h * .56                                              # le coeur découpé
    for da, db, za, zb in ((2.6, 4.9, 2.2, 5.4), (6.1, 8.4, 2.2, 5.4), (2.6, 8.4, .2, 2.4), (4, 7, -2.2, .4)):
        s.plaque(face, c, a + da, a + db, zc + za, zc + zb, 4.8, (70, 24, 34), ombre=False)


def croisee(face, c, a, z, lg, h, volets=True, pot=False):
    s.plaque(face, c, a - lg / 2 - 4, a + lg / 2 + 4, z - 4, z + h + 4, 2.2, (244, 232, 208))
    s.plaque(face, c, a - lg / 2, a + lg / 2, z, z + h, 3, VITRE, ombre=False)
    s.plaque(face, c, a - 1.3, a + 1.3, z, z + h, 3.8, (244, 232, 208), ombre=False)
    s.plaque(face, c, a - lg / 2, a + lg / 2, z + h * .58, z + h * .58 + 2.6, 3.8, (244, 232, 208), ombre=False)
    s.plaque(face, c, a - lg / 2 - 7, a + lg / 2 + 7, z + h + 4, z + h + 8, 5, BOIS_F)
    s.plaque(face, c, a - lg / 2 - 6, a + lg / 2 + 6, z - 8, z - 4, 8, NEIGE)
    if volets:
        volet(face, c, a - lg / 2 - 16, z, h)
        volet(face, c, a + lg / 2 + 5, z, h)


# au rez-de-chaussée (sous le balcon) et à l'étage
for a in (U0 + 46, U1 - 46):
    croisee('v', V1, a, 30, 30, 46)
for a in (104, 24, -66):
    croisee('u', U1, a, 30, 28, 46)
for a in (U0 + 44, UM - 68, UM + 68, U1 - 44):
    croisee('v', V1, a, G + 20, 24, 44)
for a in (108, 30, -60):
    croisee('u', U1, a, G + 14, 26, 42)
# la porte vitrée du balcon
s.cintre('v', V1, UM, G, 46, 74, 2.4, (244, 232, 208), ombre=False)
s.cintre('v', V1, UM, G, 38, 68, 3.2, VITRE, ombre=False)
s.plaque('v', V1, UM - 1.3, UM + 1.3, G, G + 66, 4, (244, 232, 208), ombre=False)

# -- la porte de l'accueil : encadrement de pierre, lourde porte de bois
s.cintre('v', V1, PA, 0, 80, 92, 2.6, PIERRE_A)
s.cintre('v', V1, PA, 0, 62, 82, 3.6, (112, 60, 42), ombre=False)
for x in (-23, -12, 11, 22):
    s.plaque('v', V1, PA + x, PA + x + 1.6, 0, 60, 4.4, (88, 46, 34), ombre=False)
s.plaque('v', V1, PA - 1.2, PA + 1.2, 0, 80, 4.6, (70, 38, 30), ombre=False)
for x in (-20, 6):
    s.cintre('v', V1, PA + x + 7, 46, 15, 24, 5.2, VITRE, ombre=False)
for z in (14, 40):
    for x in (-31, 18):
        s.plaque('v', V1, PA + x, PA + x + 13, z, z + 3, 5.4, (60, 46, 58), ombre=False)
for x in (-7, 4):
    s.plaque('v', V1, PA + x, PA + x + 3, 30, 39, 6, OR_, ombre=False)
for x in (PA - 56, PA + 56):
    s.plaque('v', V1, x - 5, x + 5, 46, 62, 7, (255, 224, 140), ombre=False)
    s.plaque('v', V1, x - 7, x + 7, 62, 66, 9, (60, 46, 58))
    s.plaque('v', V1, x - 4, x + 4, 42, 46, 6, (60, 46, 58))

# -- les balcons : consoles, plancher, planches découpées
BD = 38


def balcon(face, a0, a1, c, z, prof=BD, coeur=True):
    def B(a, b, p0, p1, z0, z1, col, **k):
        if face == 'v':
            s.boite(a, b, c + p0, c + p1, z0, z1, col, **k)
        else:
            s.boite(c + p0, c + p1, a, b, z0, z1, col, **k)
    for a in range(int(a0) + 10, int(a1) - 8, 62):                # les consoles sculptées
        B(a, a + 8, 0, prof - 4, z - 12, z - 6, BOIS_F)
        B(a, a + 8, 0, prof * .55, z - 20, z - 12, BOIS_F)
        B(a, a + 8, 0, prof * .25, z - 28, z - 20, BOIS_F)
    B(a0, a1, 0, prof, z - 6, z, BOIS_F)
    B(a0, a1, 0, prof, z, z + .8, (182, 130, 84), mat=PLANCHE)
    a = a0 + 2
    while a < a1 - 9:
        B(a, a + 9, prof - 3.5, prof, z, z + 27, MIEL)
        B(a + 3, a + 6, prof, prof + .7, z + 8, z + 19, (84, 44, 30), ombre=False)
        if coeur:
            B(a + 1.6, a + 7.4, prof, prof + .7, z + 13, z + 17, (84, 44, 30), ombre=False)
        a += 13
    B(a0, a1, prof - 5, prof + 1.5, z + 27, z + 32, BOIS_F)
    B(a0, a1, prof - 5, prof + 1.5, z + 32, z + 34.5, NEIGE)


balcon('v', U0 - 6, U1 + BD, V1, G)
balcon('u', V0 + 24, V1 + 1, U1, G)
s.boite(U1 + BD - 5, U1 + BD + 1.5, V0 + 24, V0 + 29, G, G + 34, BOIS_F)
guirlande(s, (U0, V1 + BD + 3, G + 27), (UM, V1 + BD + 3, G + 27), 9, 19, BLANC_CHAUD)
guirlande(s, (UM, V1 + BD + 3, G + 27), (U1 + BD, V1 + BD + 3, G + 27), 9, 19, BLANC_CHAUD)
guirlande(s, (U1 + BD + 3, V1 + BD, G + 27), (U1 + BD + 3, V0 + 30, G + 27), 9, 21, BLANC_CHAUD)
# le petit balcon du pignon
for x in (-52, 52):
    croisee('v', V1, UM + x, F + 6, 18, 30, volets=False)
s.cintre('v', V1, UM, F, 38, 54, 2.4, (244, 232, 208), ombre=False)
s.cintre('v', V1, UM, F, 30, 48, 3.2, VITRE, ombre=False)
s.plaque('v', V1, UM - 1.2, UM + 1.2, F, F + 46, 4, (244, 232, 208), ombre=False)
balcon('v', UM - 78, UM + 78, V1, F - 1, prof=22, coeur=False)

# -- l'escalier extérieur, à gauche : il monte du jardin au balcon
N, PAS, BOUT = 12, 13, V1 + BD
with meuble(s, 'escalier'):
    for i in range(N):
        v = BOUT + i * PAS
        z = G * (N - i) / (N + 1) + 3
        s.boite(U0 - 6, U0 + 36, v, v + PAS, 0, z - 4, BOIS_M)
        s.boite(U0 - 6, U0 + 38, v, v + PAS, z - 4, z, (206, 160, 112))
        s.boite(U0 - 6, U0 + 38, v + 1, v + PAS - 1, z, z + 2.4, NEIGE, ombre=False) if i % 3 == 2 else None
        for a in (U0 - 6, U0 + 36):
            s.boite(a, a + 5, v + 4, v + 9, z, z + 24, BOIS_C)
            s.boite(a - 1, a + 6, v, v + PAS, z + 23, z + 28, BOIS_F)
    v = BOUT + N * PAS
    for a in (U0 - 8, U0 + 34):
        s.boite(a, a + 10, v, v + 10, 0, 36, BOIS_F)
        s.boite(a - 1, a + 11, v - 1, v + 11, 36, 40, NEIGE)
u_, v_ = U0 + 39, BOUT + N * PAS + 5
s.boite(u_ - 5, u_ + 5, v_ - 5, v_ + 5, 40, 53, (255, 224, 140), ombre=False)


# le bois pour l'hiver, rangé contre l'escalier
with meuble(s, 'tas de bois'):
    for k in range(4):
        for j in range(7 - k):
            v = V1 + 44 + j * 12 + k * 6
            s.boite(U0 + 40, U0 + 58, v, v + 11, k * 11, k * 11 + 10.4, (128, 84, 56))
            s.plaque('u', U0 + 58, v + 1.5, v + 9.5, k * 11 + 1.5, k * 11 + 9, .8, (214, 172, 122), ombre=False)
            s.plaque('u', U0 + 58, v + 4.5, v + 6.5, k * 11 + 4.2, k * 11 + 6.4, 1.4, (150, 104, 68), ombre=False)
    s.boite(U0 + 39, U0 + 60, V1 + 62, V1 + 122, 43, 47, NEIGE)

# ---------------------------------------------------------------- sur les balcons : une petite table et des chaises
def gueridon(u, v, z):
    s.tour(u, v, 2.2, 2.2, z, z + 17, BOIS_F, n=8)
    s.tour(u, v, 9, 9, z + 17, z + 20, BOIS_C, n=12)
    s.tour(u - 3, v + 2, 2.8, 2.8, z + 20, z + 26, (240, 228, 206), n=8)
    s.tour(u + 3, v - 2, 2.8, 2.8, z + 20, z + 26, ROUGE_V, n=8)


s.chaise(U1 + 20, 118, G, ROUGE_V, pied=BOIS_F, dos='u')
gueridon(U1 + 22, 84, G)
s.chaise(U1 + 20, 50, G, ROUGE_V, pied=BOIS_F, dos='u')

# ---------------------------------------------------------------- l'allée rouge jusqu'à la porte
s.boite(PA - 24, PA + 24, V1 + 3, V1 + 158, 0, 1.3, ROUGE, ombre=False)
for x in (PA - 19, PA + 15):
    s.boite(x, x + 4, V1 + 3, V1 + 158, 1.3, 1.7, LAITON, ombre=False)


def pt(X, D):
    """X : de gauche à droite à l'écran ; D : vers nous."""
    return D + X / 2, D - X / 2


# ---------------------------------------------------------------- le feu de camp et ses bancs
FU, FV = 318, 300
s.tour(FU, FV, 44, 44, 0, .8, (206, 214, 236), n=20, ombre=False)
with meuble(s, 'feu de camp'):
    s.tour(FU, FV, 27, 27, 0, 3, (130, 122, 132), n=16)
    for i in range(10):
        a = 2 * pi * i / 10
        s.roc(FU + 23 * cos(a), FV + 23 * sin(a), 0, 7, 7, 9, (146, 136, 146), 300 + i)
    feu(s, FU, FV, 6, 1.1)
X0, D0 = FU - FV, (FU + FV) / 2
for nom, dx in (('banc de gauche', -108), ('banc de droite', 108)):
    with meuble(s, nom):
        s.poly([pt(X0 + dx + a, D0 + b) for a, b in ((-9, -24), (9, -24), (9, 24), (-9, 24))], 0, 10, BOIS_F)
        s.poly([pt(X0 + dx + a, D0 + b) for a, b in ((-13, -28), (13, -28), (13, 28), (-13, 28))], 10, 18, BOIS_M, mat=PLANCHE)

# ---------------------------------------------------------------- le bain chaud
BU, BV = 92, 452
s.tour(BU, BV, 58, 58, 0, .8, (206, 214, 236), n=22, ombre=False)
with meuble(s, 'bain chaud'):
    s.tour(BU, BV, 42, 42, 0, 20, BOIS_M, n=18)
    for i in range(16):
        a = 2 * pi * i / 16
        s.tour(BU + 42 * cos(a), BV + 42 * sin(a), 2, 2, 0, 20, BOIS_F, n=6)
    s.tour(BU, BV, 46, 46, 20, 24, (188, 132, 84), n=20)
    s.tour(BU, BV, 38, 38, 24, 24.8, (96, 196, 216), n=20, mat=PISCINE)

# ---------------------------------------------------------------- la patinoire
KU0, KU1, KV0, KV1 = 436, 532, 106, 202
s.arrondi(KU0 - 9, KU1 + 9, KV0 - 9, KV1 + 9, 34, 0, 4, NEIGE)
with meuble(s, 'patinoire'):
    s.arrondi(KU0, KU1, KV0, KV1, 28, 4, 5, (176, 226, 246), mat=PISCINE, ombre=False)
    for i in range(24):
        a = 2 * pi * i / 24
        u = (KU0 + KU1) / 2 + 55 * max(-1, min(1, cos(a) * 1.3))
        v = (KV0 + KV1) / 2 + 55 * max(-1, min(1, sin(a) * 1.3))
        if u < KU1 - 4 or v < KV1 - 4:
            s.boite(u - 2.5, u + 2.5, v - 2.5, v + 2.5, 0, 15, BOIS_F)

# ---------------------------------------------------------------- la cabane à vin chaud
HU, HV = 372, -48
with meuble(s, 'vin chaud'):
    s.boite(HU - 22, HU + 22, HV - 28, HV + 28, 0, 30, BOIS_M, mat=PLANCHE)
    s.boite(HU - 25, HU + 26, HV - 31, HV + 31, 30, 35, BOIS_C)
    for u in (HU - 22, HU + 18):
        for v in (HV - 28, HV + 24):
            s.boite(u, u + 4, v, v + 4, 35, 80, BOIS_F)
    s.pignon(HU - 32, HU + 32, HV - 38, HV + 38, 80, 24, (168, 52, 58), axe='v', mat=UNI)
    s.pignon(HU - 28, HU + 28, HV - 36, HV + 36, 86, 22, NEIGE, axe='v', mat=UNI)
    for dv in (-16, -4, 14):
        s.tour(HU + 14, HV + dv, 3.4, 3.4, 35, 43, (232, 236, 244), n=8)
    s.tour(HU + 6, HV + 4, 7, 7, 35, 48, (70, 62, 74), n=12)

# ---------------------------------------------------------------- le sapin décoré et le bonhomme de neige
SU, SV = 208, 434
with meuble(s, 'sapin'):
    sapin_noel(s, SU, SV, 0, 88)
NU, NV = 62, 362
with meuble(s, 'bonhomme de neige'):
    for z, r in ((14, 17), (37, 12), (55, 9)):
        s.boule(NU, NV, z, r, NEIGE)
    s.tour(NU, NV, 10, 10, 45, 49, ROUGE_V, n=14)
    s.tour(NU, NV, 11, 11, 62, 65, (50, 44, 60), n=14)
    s.tour(NU, NV, 6.5, 6.5, 65, 76, (50, 44, 60), n=14)
    s.boule(NU + 9, NV + 9, 54, 2.6, (244, 140, 40), ombre=False)
# ---------------------------------------------------------------- la télécabine, sur sa butte à gauche
CU, CV = -138, 392
butte = [(-252, 330), (-92, 330), (-74, 352), (-74, 432), (-122, 466), (-252, 466)]
s.poly(butte, 0, 52, ROCHE, mat=PIERRE)
s.poly(butte, 52, 62, NEIGE)
for u, v, r, g in ((-70, 368, 15, 1), (-78, 424, 19, 2), (-112, 466, 17, 3), (-164, 470, 14, 4)):
    s.roc(u, v, 0, r, r, 30, ROCHE_F, 40 + g)
with meuble(s, 'télécabine'):
    s.boite(CU - 30, CU + 30, CV - 26, CV + 26, 62, 102, BOIS_M, mat=PLANCHE)
    s.plaque('u', CU + 30, CV - 16, CV + 16, 68, 94, 2, (60, 46, 58), ombre=False)
    s.pignon(CU - 38, CU + 38, CV - 34, CV + 34, 102, 24, NEIGE, axe='u', mat=UNI)
    s.boite(CU - 58, CU - 52, CV - 3, CV + 3, 62, 138, (90, 84, 104))
CABLE = [(CU - 55, CV, 138), (CU - 85, CV - 370, 338)]
(a_, b_, c_), (d_, e_, f_) = CABLE
t_ = .25
cu_, cv_, cz_ = a_ + (d_ - a_) * t_, b_ + (e_ - b_) * t_, c_ + (f_ - c_) * t_ - 46
s.boite(cu_ - 1, cu_ + 1, cv_ - 1, cv_ + 1, cz_ + 30, cz_ + 46, (70, 66, 86), ombre=False)
s.boite(cu_ - 13, cu_ + 13, cv_ - 12, cv_ + 12, cz_, cz_ + 30, ROUGE_V)
s.boite(cu_ - 14, cu_ + 14, cv_ - 13, cv_ + 13, cz_ + 30, cz_ + 34, NEIGE)
s.plaque('u', cu_ + 13, cv_ - 8, cv_ + 8, cz_ + 12, cz_ + 24, 1.4, (255, 226, 150), ombre=False)
s.plaque('v', cv_ + 12, cu_ - 9, cu_ + 9, cz_ + 12, cz_ + 24, 1.4, (255, 226, 150), ombre=False)

# la luge, au pied de la butte
LU, LV_ = -44, 500
with meuble(s, 'luge'):
    for dv in (-12, 8):
        s.boite(LU - 22, LU + 24, LV_ + dv, LV_ + dv + 4, 0, 4, ROUGE_V)
    s.boite(LU - 20, LU + 20, LV_ - 14, LV_ + 14, 8, 13, BOIS_C)

# ---------------------------------------------------------------- à droite : le ponton et la pêche
MU0, MU1, MV0, MV1 = 468, 596, -46, -18
with meuble(s, 'ponton'):
    for u in range(MU0 + 6, MU1, 30):
        for v in (MV0 + 2, MV1 - 2):
            s.tour(u, v, 3.4, 3.4, -20, 12, BOIS_F, n=8)
    s.boite(MU0, MU1, MV0, MV1, 6, 11, BOIS_M, mat=PLANCHE)
    s.tabouret(MU1 - 18, (MV0 + MV1) / 2, 11, assise=VERT_V, pied=BOIS_F)
s.boite(MU1 - 12, MU1 + 30, MV0 + 6, MV0 + 8, 44, 46, BOIS_F)
for k in range(14):
    s.boule(MU1 + 30, MV0 + 7 + k * .2, 44 - k * 3.4, .9, (70, 70, 90), ombre=False)
for u, v in ((MU0 + 4, MV1 - 2), (MU1 - 3, MV1 - 2)):
    s.tour(u, v, 2, 2, 11, 44, (70, 60, 80), n=8)
    s.boule(u, v, 48, 5, (255, 224, 140), ombre=False)

# ---------------------------------------------------------------- la forêt et les rochers
for u, v, h_ in ((-140, 540, 108), (-44, 566, 82), (-270, 270, 128), (-206, 168, 100), (-286, 110, 112), (-240, 40, 90),
                 (-196, -46, 104), (296, -160, 108), (200, -226, 96), (124, -236, 122), (26, -252, 90), (-86, -190, 112)):
    sapin(s, u, v, 0, h_)
for i, (u, v, r) in enumerate(((12, 560, 17), (38, 578, 10), (542, 34, 16), (560, 56, 9), (268, 496, 13), (470, 262, 12), (-110, 130, 16))):
    s.roc(u, v, -4, r, r, r * .8, (150, 144, 160), 90 + i)
    s.roc(u, v, -4 + r * .62, r * .72, r * .72, r * .36, NEIGE, 120 + i)

# ---------------------------------------------------------------- la flèche, couchée sur le tapis, monte vers la porte
s.boite(PA - 11, PA + 11, V1 + 92, V1 + 129, 1.8, 2.2, (92, 52, 30))
s.poly([(PA - 26, V1 + 99), (PA, V1 + 62), (PA + 26, V1 + 99)], 1.8, 2.2, (92, 52, 30))
s.boite(PA - 8, PA + 8, V1 + 94, V1 + 126, 2, 4.5, (246, 186, 46))
s.poly([(PA - 20, V1 + 96), (PA, V1 + 68), (PA + 20, V1 + 96)], 2, 4.5, (246, 186, 46))


# ---------------------------------------------------------------- les places
BANC = 19                                    # le dessus des bancs du feu
PLACES = [
    lieu('Balcon, à gauche', U0 + 12, V1 + 18, G + 1, avant=8, ombre=False),
    lieu('Balcon, devant la fenêtre', UM - 44, V1 + 18, G + 1, avant=8, ombre=False),
    lieu('Balcon, à droite', UM + 84, V1 + 18, G + 1, miroir=True, avant=8, ombre=False),
    lieu('Balcon de côté, à la table', U1 + 17, 118, G + 20, 'assis', avant=7),
    lieu('Balcon de côté, l’autre chaise', U1 + 17, 50, G + 20, 'assis', avant=7),
    lieu('Balcon de côté, au fond', U1 + 20, -20, G + 1, avant=8, ombre=False),
    lieu('Au feu, banc de gauche', *pt(X0 - 108, D0), BANC, 'assis', miroir=True, avant=18),
    lieu('Au feu, banc de droite', *pt(X0 + 108, D0), BANC, 'assis', avant=18),
    lieu('Près du feu', *pt(X0 + 176, D0 + 34), miroir=True),
    lieu('Bain nordique, à gauche', BU - 12, BV + 10, 6, avant=8, ombre=False),
    lieu('Bain nordique, à droite', BU + 14, BV - 12, 6, miroir=True, avant=8, ombre=False),
    lieu('Patinoire, à gauche', KU0 + 22, KV0 + 54, 5, miroir=True),
    lieu('Patinoire, à droite', KU0 + 70, KV0 + 28, 5),
    lieu('Au pied de l’escalier', U0 + 56, V1 + 216),
    lieu('Sur la luge', LU, LV_, 13, 'assis', avant=22),
    lieu('À la télécabine', CU + 58, CV + 22, 62),
    lieu('Au vin chaud', HU + 40, HV + 30, miroir=True),
    lieu('Au vin chaud, à côté', HU + 58, HV - 6, miroir=True),
    lieu('Au bout du ponton', MU1 - 18, (MV0 + MV1) / 2, 32, 'assis', miroir=True, avant=14),
    lieu('Sur le ponton', MU0 + 34, (MV0 + MV1) / 2, 11),
    lieu('Devant la porte', PA + 86, V1 + 22),
    lieu('Près du sapin', SU + 46, SV - 26),
    lieu('Près du bonhomme de neige', NU + 50, NV + 6),
    lieu('Sous les sapins', -60, 596),
]
# Ceux qui n'ont pas choisi s'installent dans cet ordre : devant la porte et autour du feu d'abord.
ARRIVEE = [20, 6, 7, 8, 21, 11, 12, 16, 22, 9, 10, 0, 2, 1, 3, 4, 13, 18, 14, 19, 17, 15, 5, 23]

# ---------------------------------------------------------------- rendu
fond = ciel_et_mer()
bord_devant = [q for q in ILE if s.P(*q)[1] > 500]
bord_devant.sort(key=lambda q: q[0] - q[1])
ecume(fond, s, bord_devant, -28)
img = rendre(s, np.asarray(fond.convert('RGB')))
d_ = ImageDraw.Draw(img)
(a, b, c), (e, f, g) = CABLE
for dz in (0, 7):
    d_.line([s.P(a, b, c - dz), s.P(e, f, g - dz)], fill=(44, 34, 56), width=2)
for u, v in CHEMINEES:
    x, y = s.P(u, v, F + 138)
    img = fumee(img, x, y, ((0, -5, 7), (7, -18, 9), (17, -30, 11), (31, -40, 13)))
x, y = s.P(BU, BV, 26)
img = fumee(img, x, y, ((-20, -30, 7), (-6, -46, 6), (14, -50, 8), (26, -30, 6)), 150).convert('RGB')
panneau(img, s, 'v', UM, V1 + 24, F + 13, 'CHALET COCOON', 2, fonds=(128, 80, 50))
img = flocons(img, 7, 210)

BIENTOT = (('Télécabine', (CU, CV, 150)), ('Luge', (LU, LV_, -12)), ('Patinoire', (KU1 - 6, KV1 + 16, -10)),
           ('Pêche', (MU1 - 8, MV0, 108)), ('Vin chaud', (HU, HV, 132)), ('Bain nordique', (BU + 40, BV + 40, -8)))
porte = [s.P(PA - 26, V1 + 99), s.P(PA, V1 + 62), s.P(PA + 26, V1 + 99), s.P(PA - 11, V1 + 129), s.P(PA + 11, V1 + 129),
         s.P(PA - 40, V1, 80), s.P(PA + 40, V1)]
exporter(s, img, sys.argv[1], 'plage',
         nom='La plage', titre='La plage', aller='Aller à la plage', ou='à la plage', places=PLACES, arrivee=ARRIVEE,
         bientot=[{'nom': n, 'xy': point(s, *q)} for n, q in BIENTOT],
         porte={'vers': 'accueil', 'nom': point(s, PA, V1 + BD, G + 14),
                'zone': [round(min(x for x, _ in porte)), round(min(y for _, y in porte)), round(max(x for x, _ in porte)), round(max(y for _, y in porte))]},
         figurants=[])
