# Le dessin « pixel art » des salles : de gros pixels, des aplats à trois tons, un contour noir autour de chaque
# objet, des sols en carreaux, un ciel de jour et la mer. La géométrie est dans relief.py.
# L'image est dessinée directement à la taille finale de ses pixels (ce n'est pas une réduction) : un pixel
# dessiné couvre PAS unités de la scène.
import os
import random
import sys
from math import floor, sin

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
import maison  # noqa: E402
import mer  # noqa: E402
import propositions as p  # noqa: E402

from relief import W, H, D, ZH, bruit, CREPI, TUILE, PIERRE, PLANCHE, SABLE, EAU, FEUILLE, DALLE, RAYE, VERRE, PISCINE  # noqa: E402

# Les lettres de pixels de l'application, complétées pour les panneaux du chalet.
p.FONTE.update({
    'I': '01110 00100 00100 00100 00100 00100 01110', 'H': '10001 10001 10001 11111 10001 10001 10001',
    'T': '11111 00100 00100 00100 00100 00100 00100', 'P': '11110 10001 10001 11110 10000 10000 10000',
})

NEIGE = (240, 245, 255)
PAS = 1
GRAIN = round(2 / PAS)                    # les petits détails (trame du ciel, reflets, flocons, lettres), en pixels
PW, PH = int(W / PAS), int(H / PAS)             # la taille de l'image d'une salle
NOIR = np.array((22, 14, 20), np.float32)
SOLS = ((206, 144, 88), (196, 140, 92))    # les parquets de l'accueil, posés en carreaux
VITRE = (128, 198, 236)            # une vitre de jour, comme les fenêtres de la plage tropicale


def sh_v(c, f):
    """pix.sh, appliqué à toute l'image : ombres un peu violettes, lumières chaudes."""
    f = f[..., None]
    sombre = c * f * np.array((1, .97, 1.06), np.float32)
    k = np.clip(f - 1, 0, 1)
    clair = c + (255 - c) * k * np.array((1, 1, .8), np.float32)
    return np.clip(np.where(f < 1, sombre, clair), 0, 255)


def fl(a):
    return np.floor(a).astype(np.int64)


def motifs(mat, nu, nv, nz, u, v, z, vu, coul):
    """les motifs nets (planches, carreaux, pierres...) sous forme de facteurs de ton."""
    f = np.ones(mat.shape, np.float32)
    dessus = nz > .75
    t = PAS * 1.001                             # un joint = un pixel

    def ou(m_, plus=None):
        k = (mat == m_) & vu
        return np.nonzero(k if plus is None else k & plus)

    sol = np.zeros(mat.shape, bool)
    for c in SOLS:
        sol |= np.abs(coul - np.array(c, np.float32)).sum(-1) < 1
    # parquet en carreaux : une case sur deux tourne ses lames
    T = 48
    i = ou(PLANCHE, dessus & sol)
    a, b = fl(u[i] / T), fl(v[i] / T)
    pair = (a + b) % 2 == 0
    lame = np.where(pair, np.mod(u[i], T), np.mod(v[i], T))
    ton = np.where(pair, 1.05, .95) * np.array((1, .955, 1.03, .975), np.float32)[(fl(lame / 12) + a * 3 + b) % 4]
    ton = np.where(np.mod(lame, 12) < t, ton * .87, ton)
    f[i] = np.where((np.mod(u[i], T) < t) | (np.mod(v[i], T) < t), .66, ton)

    i = ou(PLANCHE, dessus & ~sol)
    r = fl(v[i] / 14)
    c = u[i] + (r * 23) % 62
    var = np.array((.95, 1.0, 1.06, .92), np.float32)[(bruit(r, fl(c / 62), r, 3) * 4).astype(np.int64) % 4]
    f[i] = np.where((np.mod(v[i], 14) < t) | (np.mod(c, 62) < t), .72, var)
    i = ou(PLANCHE, ~dessus)
    f[i] = np.where(np.mod(z[i], 10) < t, .76, 1.0)

    i = ou(CREPI)
    a = np.where(np.abs(nu[i]) > np.abs(nv[i]), v[i], u[i])
    q = np.mod(a, 24)                           # papier peint à rayures
    f[i] = np.where(q < 12, 1.0, .91) * np.where((q >= 5) & (q < 5 + 2 * t) & (np.mod(z[i], 24) < 2 * t), 1.16, 1.0)

    i = ou(TUILE)
    a = np.where(np.abs(nu[i]) > np.abs(nv[i]), v[i], u[i])
    q = np.mod(a, 14)
    f[i] = np.where(q < 3, 1.2, np.where(q > 11, .76, 1.0)) * np.where(np.mod(z[i], 9) < t, .76, 1.0)

    hp, lp = 15, 30
    i = ou(PIERRE, ~dessus)
    r = fl(z[i] / hp)
    a = np.where(np.abs(nu[i]) > .7, v[i], u[i]) + (r % 2) * lp / 2
    var = np.array((.93, 1.0, 1.06), np.float32)[(bruit(fl(a / lp), r, r, 5) * 3).astype(np.int64) % 3]
    m = np.mod(z[i], hp)
    f[i] = np.where((m < t) | (np.mod(a, lp) < t), .68, var * np.where(m >= hp - t, 1.16, 1.0))
    i = ou(PIERRE, dessus)
    f[i] = np.where((np.mod(u[i], 24) < t) | (np.mod(v[i], 24) < t), .82, 1.0)

    i = ou(SABLE)
    a, b = fl(u[i] / T), fl(v[i] / T)           # la neige aussi est en carreaux, très légers
    f[i] = np.where((np.mod(u[i], T) < t) | (np.mod(v[i], T) < t), .90, np.where((a + b) % 2 == 0, 1.03, .985))

    i = ou(DALLE)
    f[i] = np.where(((np.mod(u[i], 28) < t) | (np.mod(v[i], 28) < t)) & dessus[i], .8,
                    np.where((fl(u[i] / 28) + fl(v[i] / 28)) % 2 == 0, 1.0, .9))

    i = ou(FEUILLE)
    g = 2 * PAS + 1.5
    n = bruit(fl(u[i] / g), fl(v[i] / g), fl(z[i] / g), 8)
    f[i] = np.where(n > .72, 1.22, np.where(n < .24, .8, 1.0))

    i = np.nonzero(vu & ((mat == VERRE) | (np.abs(coul - np.array(VITRE, np.float32)).sum(-1) < 1)))
    a = np.mod(u[i] - v[i] + z[i], 36)
    f[i] = np.where(a < 7, 1.45, np.where((a > 11) & (a < 14.5), 1.25, 1.0))

    i = ou(PISCINE)
    onde = np.sin(u[i] / 8 + 2 * np.sin(v[i] / 14)) + np.sin(v[i] / 7 + 2 * np.sin(u[i] / 12))
    f[i] = np.where(onde > 1.1, 1.45, np.where(onde < -1.3, .86, 1.0))

    neige = vu & (np.abs(coul - np.array(NEIGE, np.float32)).sum(-1) < 1) & (nz > .2) & (nz < .93)
    i = np.nonzero(neige)
    a = np.where(np.abs(nu[i]) > np.abs(nv[i]), v[i], u[i])
    q = np.mod(z[i] + 5 * np.abs(np.sin(a / 11)), 20)
    f[i] = np.where(q < 1.7 * PAS, .88, np.where(q < 3.2 * PAS, 1.3, 1.0))
    return f


def rendre(s, fond):
    """fond : image (PH, PW, 3) montrée là où il n'y a aucun solide. Garde la profondeur dans s.prof."""
    yy, xx = (np.mgrid[0:PH, 0:PW].astype(np.float32) + .5) * PAS
    xx, yy = xx + .17, yy + .07                 # jamais pile sur une arête : sinon une colonne sur deux change de ton
    o = np.stack([yy - s.oy + ZH + (xx - s.ox) / 2, yy - s.oy + ZH - (xx - s.ox) / 2, np.full_like(xx, ZH)], -1)
    prof = np.full((PH, PW), 1e9, np.float32)
    nor = np.zeros((PH, PW, 3), np.float32)
    coul = np.zeros((PH, PW, 3), np.float32)
    mat = np.zeros((PH, PW), np.int8)
    ident = np.full((PH, PW), -1, np.int32)
    for idx, (plans, coins, col, m_, _, visible) in enumerate(s.solides):
        if not visible:
            continue
        sx = (s.ox + coins[:, 0] - coins[:, 1]) / PAS
        sy = (s.oy + (coins[:, 0] + coins[:, 1]) / 2 - coins[:, 2]) / PAS
        x0, x1 = max(0, int(sx.min()) - 1), min(PW, int(sx.max()) + 2)
        y0, y1 = max(0, int(sy.min()) - 1), min(PH, int(sy.max()) + 2)
        if x0 >= x1 or y0 >= y1:
            continue
        oo = o[y0:y1, x0:x1]
        entre = np.full(oo.shape[:2], -1e9, np.float32)
        sort = np.full(oo.shape[:2], 1e9, np.float32)
        qui = np.zeros(oo.shape[:2], np.int16)
        for i, pl in enumerate(plans):
            den = float(pl[:3] @ D)
            num = pl[3] - oo @ pl[:3]
            if abs(den) < 1e-6:
                sort[num < 0] = -1e9
            elif den < 0:
                t = num / den
                k = t > entre
                entre[k] = t[k]
                qui[k] = i
            else:
                sort = np.minimum(sort, num / den)
        k = (entre <= sort) & (entre < prof[y0:y1, x0:x1])
        if not k.any():
            continue
        prof[y0:y1, x0:x1][k] = entre[k]
        nor[y0:y1, x0:x1][k] = plans[qui[k], :3]
        coul[y0:y1, x0:x1][k] = col
        mat[y0:y1, x0:x1][k] = m_
        ident[y0:y1, x0:x1][k] = idx
    vu = prof < 1e8
    pos = o + D * np.where(vu, prof, 0)[..., None]
    u, v, z = pos[..., 0], pos[..., 1], pos[..., 2]
    nu, nv, nz = nor[..., 0], nor[..., 1], nor[..., 2]

    g = coul.mean(-1, keepdims=True)
    vives = np.clip(g + (coul - g) * 1.22, 0, 255)   # des couleurs franches
    a, b, c = np.clip(nu, 0, 1), np.clip(nv, 0, 1), np.clip(nz, 0, 1)
    d = np.clip(-nu, 0, 1) + np.clip(-nv, 0, 1)
    cote = (1.0 * b + .70 * a + .95 * d) / np.maximum(a + b + d, 1e-3)
    ton = cote * (1 - c) + 1.16 * c
    plat = np.isin(mat, (PLANCHE, SABLE, DALLE, EAU))
    # peu de tons : les rondeurs se lisent en facettes
    ton = np.where((nz > .9) & plat, 1.03, np.where(nz > .9, 1.16, np.round(ton / .1) * .1)).astype(np.float32)
    img = sh_v(vives, ton * motifs(mat, nu, nv, nz, u, v, z, vu, coul))
    raye = (mat == RAYE) & vu
    a_ = np.where(np.abs(nv) > np.abs(nu), u, v)
    img[raye & (np.mod(a_, 16) < 8)] = (250, 246, 236)

    # des ombres franches, posées seulement sur ce qui est à plat
    k = vu & (nz > .75) & (mat != EAU)
    ombre = np.zeros((PH, PW), bool)
    ombre[k] = s._ombre(pos[k] + nor[k] * .8)
    img[ombre] *= np.array((.84, .81, .90), np.float32)
    img[~vu] = fond[~vu]

    # arêtes : un trait clair sous le dessus, un trait sombre au pied de chaque face
    flanc = vu & (nz < .75)
    haut = flanc & (np.roll(ident, 1, 0) == ident) & (np.roll(nz, 1, 0) > .75)
    bas = flanc & (np.roll(ident, -1, 0) != ident) & ~haut
    img[haut] = sh_v(img, np.full((PH, PW), 1.4, np.float32))[haut]
    img[bas] *= .82

    # contours : autour de ce qui est devant, et entre deux pièces de couleurs différentes
    n = len(s.solides)
    base = np.array([q[2] for q in s.solides] + [(0, 0, 0)], np.float32)
    porte = np.array([q[4] for q in s.solides] + [False])
    aire = np.bincount(ident[vu], minlength=n + 1).astype(np.float32)
    aire[n] = 0
    idn = np.where(vu, ident, n)
    trait = np.zeros((PH, PW), bool)
    doux = np.zeros((PH, PW), bool)
    teinte = np.zeros((PH, PW, 3), np.float32)
    saut = 4.5 * PAS
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        p2 = np.roll(prof, (dy, dx), (0, 1))
        i2 = np.roll(idn, (dy, dx), (0, 1))
        v2 = np.roll(vu, (dy, dx), (0, 1))
        if dy:
            v2[0 if dy > 0 else -1, :] = False
        else:
            v2[:, 0 if dx > 0 else -1] = False
        q = v2 & (~vu | (prof - p2 > saut)) & (aire[i2] > 12 / PAS) & ~trait
        col = base[i2[q]]
        # noir franc autour des pièces ; un peu de leur couleur autour des toutes petites
        k_ = np.where(aire[i2[q]] > 26, .93, .74)[:, None]
        teinte[q] = col * (1 - k_) + NOIR * k_
        trait |= q
        doux |= (vu & v2 & (idn != i2) & (idn < i2) & (np.abs(prof - p2) <= saut) & (porte[idn] | porte[i2])
                 & (aire[idn] > 70 / PAS) & (aire[i2] > 70 / PAS) & (np.abs(base[idn] - base[i2]).sum(-1) > 40))
    img[doux & ~trait] *= .48
    img[trait] = teinte[trait]
    s.prof = prof
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


# ---------------------------------------------------------------- le ciel et la mer de la plage tropicale
def ile_neige(x, y):
    """la petite île du salon, en hiver : des rochers, de la neige, deux sapins."""
    maison.forme(('e', x, y, 42, 11, 2), '#8f8ca6', 3, 2)
    maison.forme(('e', x - 4, y - 6, 30, 10, 2), '#f2f7ff', 3, 2)
    for dx, h in ((-12, 34), (11, 24)):
        for k in range(3):
            base_, lg, haut = y - 6 - k * h * .24, 13 - k * 3, h * .46
            maison.forme([(x + dx - lg, base_), (x + dx, base_ - haut), (x + dx + lg, base_)], '#2f7a62', 3, 1)
        maison.forme([(x + dx - 4, y - 6 - h * .84), (x + dx, y - 6 - h * .96 - 4), (x + dx + 4, y - 6 - h * .84)], '#f2f7ff', 1, 1)


def bandes_au_pixel():
    """les dégradés de mer.bandes : trame et reflets à la taille du grain."""
    tab = np.zeros((PH, PW, 3), np.uint8)
    yy, xx = np.mgrid[0:PH, 0:PW]
    hz = round(mer.HZ / PAS)
    for cols, y0, y1 in ((mer.CIEL, 0, hz), (mer.MER, hz, PH)):
        pas = (y1 - y0) / len(cols)
        for i, c in enumerate(cols):
            a = y0 + i * pas
            tab[(yy >= a) & (yy < a + pas + 1)] = mer.rgb(c)
            if i + 1 < len(cols):
                tab[(yy >= a + pas - 4 * GRAIN) & (yy < a + pas + 1) & ((xx // GRAIN + yy // GRAIN) % 2 == 0)] = mer.rgb(cols[i + 1])
    for i in range(int(520 * PW / 960)):
        y = hz + 3 + int(mer.al(i, 2) ** 1.4 * (PH - hz - 6))
        x, lg = int(mer.al(i, 2, 3) * PW), int((4 + (y - hz) * PAS / 24 + mer.al(i, 2, 5) * 8) / PAS)
        tab[y:y + GRAIN, x:x + lg] = mer.rgb('#8fe4e8' if mer.al(i, 2, 7) > .25 else '#ffffff')
    return Image.fromarray(tab).convert('RGBA')


def ciel_et_mer():
    maison.ile = ile_neige
    mer.H = H
    mer.bandes = lambda largeur: Image.new('RGBA', (largeur, H), (0, 0, 0, 0))   # seulement les nuages, l'île, les bateaux
    fond = bandes_au_pixel()
    fond.alpha_composite(mer.ciel_et_mer(W, (W - 960) // 2).resize((PW, PH), Image.NEAREST))
    return fond


def sur_image(s, u, v, z=0):
    """un point de la scène, en pixels de l'image."""
    x, y = s.P(u, v, z)
    return x / PAS, y / PAS


def ecume(fond, s, pts, z):
    """des traits d'écume le long des bords de devant de l'île (pts : liste (u, v))."""
    d = ImageDraw.Draw(fond)
    for dec in (int(8 / PAS), int(19 / PAS)):
        for (au, av), (bu, bv) in zip(pts, pts[1:]):
            (ax, ay), (bx, by) = sur_image(s, au, av, z), sur_image(s, bu, bv, z)
            lg = max(1, int(((bx - ax) ** 2 + (by - ay) ** 2) ** .5))
            for i in range(lg):
                if (i + dec) % round(13 / PAS) < 8 / PAS:
                    t = i / lg
                    x, y = int(ax + (bx - ax) * t), int(ay + (by - ay) * t + dec + 2 / PAS * sin(i * PAS / 7 + dec))
                    d.rectangle([x, y, x + GRAIN - 1, y + GRAIN - 1], fill=(248, 253, 255, 255))


# ---------------------------------------------------------------- panneaux en lettres de pixels
def agrandir(t, k):
    return np.repeat(np.repeat(np.asarray(t), k, 0), k, 1)


def panneau(img, s, face, u, v, z, texte, accent=None):
    """panneau peint sur une face ('u' ou 'v'), penché comme elle, au pixel près."""
    t = agrandir(p.texte(texte), GRAIN)
    pw, ph = t.shape[1] + 14, t.shape[0] + 12
    pan = Image.new('RGBA', (pw, ph), (34, 22, 30, 255))
    d = ImageDraw.Draw(pan)
    d.rectangle([1, 1, pw - 2, ph - 2], fill=(232, 190, 90))
    d.rectangle([3, 3, pw - 4, ph - 4], fill=(128, 80, 50))
    for dec, col in ((1, (60, 36, 24)), (0, (255, 236, 180))):
        d.point([(7 + int(i) + dec, 6 + int(j) + dec) for j, i in zip(*np.nonzero(t))], fill=col)
    if accent is not None:                       # l'accent aigu du E de RÉCEPTION
        x = 7 + (3 + sum(len(p.FONTE[c].split()[0]) + 1 for c in texte[:accent])) * GRAIN
        for i in range(2):
            d.rectangle([x - i * GRAIN, 5 + (i - 2) * GRAIN if GRAIN == 1 else 2 + 2 * i, x - i * GRAIN + GRAIN - 1, 5 + (i - 1) * GRAIN - 1 if GRAIN == 1 else 3 + 2 * i], fill=(255, 236, 180))
    pente = .5 if face == 'v' else -.5
    x, y = sur_image(s, u, v, z)
    for col in range(pw):
        dy = int(floor((col + .5 - pw / 2) * pente + .5))
        bande = pan.crop((col, 0, col + 1, ph))
        img.paste(bande, (int(x - pw / 2) + col, int(y - ph / 2) + dy), bande)


def enseigne(img, s, u, v, z, texte):
    """une enseigne droite, pendue à deux chaînes, en grandes lettres."""
    k = round(3 / PAS)
    t = agrandir(p.texte(texte), k)
    pan = Image.new('RGBA', (t.shape[1] + 6 * k, t.shape[0] + 5 * k), (*NOIR.astype(int), 255))
    d = ImageDraw.Draw(pan)
    d.rectangle([1, 1, pan.width - 2, pan.height - 2], fill=(240, 194, 84))
    d.rectangle([3, 3, pan.width - 4, pan.height - 4], fill=(128, 76, 44))
    for dec, col in ((1, (60, 36, 24)), (0, (255, 236, 180))):
        d.point([(3 * k + int(i) + dec, int(2.5 * k) + int(j) + dec) for j, i in zip(*np.nonzero(t))], fill=col)
    x, y = sur_image(s, u, v, z)
    for dx in (-34 / PAS, 34 / PAS):
        ImageDraw.Draw(img).line([(x + dx, y - 34 / PAS), (x + dx, y - 12 / PAS)], fill=(40, 26, 26), width=GRAIN)
    img.paste(pan, (int(x - pan.width / 2), int(y - pan.height / 2)), pan)


# ---------------------------------------------------------------- fumée, vapeur, neige qui tombe
def fumee(im, s, u, v, z, bulles, alpha=235):
    """petits nuages en pixels (fumée, vapeur) ; bulles : (décalages, rayon) en unités de la scène."""
    x, y = sur_image(s, u, v, z)
    calque = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(calque)
    for k, bulle in enumerate(bulles):
        dx, dy, r = (c / PAS for c in bulle)
        a = max(60, alpha - k * 40)
        d.ellipse([x + dx - r, y + dy - r * .8, x + dx + r, y + dy + r * .8], fill=(214, 232, 246, a))
        d.ellipse([x + dx - r + 1, y + dy - r * .8, x + dx + r - 2, y + dy + r * .45], fill=(255, 255, 255, a))
    return Image.alpha_composite(im.convert('RGBA'), calque)


def flocons(im, graine, n):
    d = ImageDraw.Draw(im)
    g = random.Random(graine)
    for _ in range(n):
        x, y = g.randrange(im.width), g.randrange(im.height)
        d.rectangle([x, y, x + GRAIN - 1, y + GRAIN - 1], fill=(255, 255, 255))
    return im
