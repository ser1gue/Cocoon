# Où l'on peut marcher : la hauteur du sol sur une grille, d'après les solides de la scène.
import base64
import json
import os
from collections import deque

import numpy as np
from PIL import Image

from relief import W, H, ZH

CASE = 6        # côté d'une case, en unités de la scène
MARCHE = 13     # la plus haute marche que l'on monte
CORPS = 7       # demi-largeur d'un personnage
TAILLE = 62     # sa hauteur, pour passer sous les toits


def _colonnes(plans, u, v, marge=0.):
    """pour chaque point du sol : de quelle hauteur à quelle hauteur le solide occupe la verticale."""
    bas, haut = np.full(u.shape, -1e9), np.full(u.shape, 1e9)
    for a, b, c, d in plans:
        reste = d + marge * np.hypot(a, b) - a * u - b * v
        if abs(c) < 1e-6:
            haut[reste < 0] = -1e9
        elif c > 0:
            haut = np.minimum(haut, reste / c)
        else:
            bas = np.maximum(bas, reste / c)
    return bas, haut


def sol(s, depart, ignorer=()):
    coins = np.concatenate([c for _, c, *_ in s.solides])
    u0, v0 = np.floor(coins.min(0)[:2])
    nu, nv = (np.ceil((coins.max(0)[:2] - (u0, v0)) / CASE)).astype(int)
    v, u = np.mgrid[0:nv, 0:nu] * CASE + CASE / 2.
    u, v = u + u0, v + v0

    def zone(c, m=0):
        a, b = c.min(0)[:2] - m, c.max(0)[:2] + m
        i0, j0 = np.maximum(0, ((a - (u0, v0)) / CASE).astype(int))
        i1, j1 = ((b - (u0, v0)) / CASE).astype(int) + 1
        return slice(j0, j1), slice(i0, i1)

    solides = [q for i, q in enumerate(s.solides) if i not in ignorer]
    h = np.full(u.shape, -1.)
    trouve = np.zeros(u.shape, bool)
    for _ in range(5):                                  # on monte marche après marche
        plus = h.copy()
        for plans, c, *_ in solides:
            if c[:, 2].max() < -.5 or c[:, 2].min() > 60:
                continue
            z = zone(c)
            bas, haut = _colonnes(plans, u[z], v[z], 1.5)         # la marge comble les fentes entre les planches
            k = (haut > bas) & (haut >= h[z]) & (haut <= h[z] + np.where(trouve[z], MARCHE, 22)) & (haut > plus[z])
            plus[z] = np.where(k, haut, plus[z])
        neuf = plus > h
        h = plus
        trouve |= neuf
        if not neuf.any():
            break
    libre = trouve.copy()
    for plans, c, *_ in solides:
        if c[:, 2].max() < 8:
            continue
        z = zone(c, CORPS)
        bas, haut = _colonnes(plans, u[z], v[z], CORPS)
        libre[z] &= ~((haut > bas) & (haut > h[z] + MARCHE) & (bas < h[z] + TAILLE))
    # pas trop près du vide, ni hors de l'écran
    bord = trouve.copy()
    for dj, di in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        bord &= np.roll(trouve, (dj, di), (0, 1))
    x, y = s.P(u, v, h)
    libre &= bord & (x > 30) & (x < W - 30) & (y > 110) & (y < H - 20)
    # seulement ce que l'on atteint à pied depuis l'arrivée
    d = int((depart[1] - v0) / CASE), int((depart[0] - u0) / CASE)
    assert libre[d], 'le point de départ est bouché'
    vus = np.zeros(u.shape, bool)
    vus[d] = True
    file = deque([d])
    while file:
        j, i = file.popleft()
        for a, b in ((j + 1, i), (j - 1, i), (j, i + 1), (j, i - 1)):
            if 0 <= a < nv and 0 <= b < nu and libre[a, b] and not vus[a, b] and abs(h[a, b] - h[j, i]) <= MARCHE:
                vus[a, b] = True
                file.append((a, b))
    return float(u0), float(v0), int(nu), int(nv), np.where(vus, np.clip(np.round(h), 0, 254), 255).astype(np.uint8)


def exporter(s, img, dossier, depart, sieges, ignorer=()):
    os.makedirs(dossier, exist_ok=True)
    Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(os.path.join(dossier, 'ile.png'))
    # Profondeur sur 16 bits : rouge = poids fort, vert = poids faible. Le ciel : tout au fond.
    prof = np.where(s.prof < 1e8, np.clip(np.round(s.prof), 0, 65534), 65535).astype(np.uint16)
    plans = np.zeros(prof.shape + (3,), np.uint8)
    plans[..., 0], plans[..., 1] = prof >> 8, prof & 255
    Image.fromarray(plans).save(os.path.join(dossier, 'ile-plans.png'))
    u0, v0, nu, nv, h = sol(s, depart, ignorer)
    print('cases où marcher :', int((h < 255).sum()))
    donnees = {'largeur': W, 'hauteur': H, 'ox': s.ox, 'oy': s.oy, 'zh': ZH, 'depart': [round(c, 1) for c in depart],
               'sieges': [{'u': round(u, 1), 'v': round(v, 1), 'z': 18, 'axe': a} for u, v, a in sieges],
               'sol': {'u0': u0, 'v0': v0, 'nu': nu, 'nv': nv, 'case': CASE, 'marche': MARCHE, 'h': base64.b64encode(h.tobytes()).decode()}}
    with open(os.path.join(dossier, 'ile.js'), 'w', encoding='utf-8') as f:
        f.write("'use strict';\n// Fabriqué par build/decor/ile.py : ne pas modifier à la main.\n(typeof window === 'undefined' ? globalThis : window).ILE = " + json.dumps(donnees, separators=(',', ':')) + ';\n')
    return h, u0, v0
