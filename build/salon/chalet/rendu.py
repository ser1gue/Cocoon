# Le dessin « pixel art » des salles, comme l'ancien salon : aplats à trois tons, arêtes claires, contour
# sombre autour de chaque objet, ciel de jour et mer. La géométrie est dans relief.py.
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
OUT = np.array((34, 22, 30), np.float32)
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
    """les motifs nets (planches, tuiles, pierres...) sous forme de facteurs de ton."""
    f = np.ones(mat.shape, np.float32)
    dessus = nz > .75

    def ou(m_, plus=None):
        k = (mat == m_) & vu
        return np.nonzero(k if plus is None else k & plus)

    i = ou(PLANCHE, dessus)
    r = fl(v[i] / 14)
    c = u[i] + (r * 23) % 62
    var = np.array((.95, 1.0, 1.06, .92), np.float32)[(bruit(r, fl(c / 62), r, 3) * 4).astype(np.int64) % 4]
    joint = (np.mod(v[i], 14) < 1.2) | (np.mod(c, 62) < 1.2)
    f[i] = np.where(joint, .72, var * np.where(np.mod(v[i], 14) < 2.4, 1.14, 1.0))
    i = ou(PLANCHE, ~dessus)
    f[i] = np.where(np.mod(z[i], 9) < 1.2, .76, 1.0)

    i = ou(CREPI)
    f[i] = np.where(bruit(fl(u[i] / 5), fl(v[i] / 5), fl(z[i] / 4)) > .9, .95, 1.0)

    i = ou(TUILE)
    a = np.where(np.abs(nu[i]) > np.abs(nv[i]), v[i], u[i])
    q = np.mod(a, 14)
    f[i] = np.where(q < 3, 1.2, np.where(q > 11, .76, 1.0)) * np.where(np.mod(z[i], 8) < 1.4, .76, 1.0)

    i = ou(PIERRE, ~dessus)
    r = fl(z[i] / 11)
    a = np.where(np.abs(nu[i]) > .7, v[i], u[i]) + (r % 2) * 12
    var = np.array((.94, 1.0, 1.05), np.float32)[(bruit(fl(a / 24), r, r, 5) * 3).astype(np.int64) % 3]
    joint = (np.mod(z[i], 11) < 1.2) | (np.mod(a, 24) < 1.2)
    f[i] = np.where(joint, .74, var * np.where(np.mod(z[i], 11) >= 9.8, 1.14, 1.0))
    i = ou(PIERRE, dessus)
    f[i] = np.where((np.mod(u[i], 22) < 1.1) | (np.mod(v[i], 22) < 1.1), .82, 1.0)

    i = ou(SABLE)
    n = bruit(fl(u[i] / 3), fl(v[i] / 3), fl(v[i] / 3), 1)
    f[i] = np.where(n > .935, .955, np.where(n < .045, 1.45, 1.0))

    i = ou(DALLE)
    joint = (np.mod(u[i], 28) < 1.2) | (np.mod(v[i], 28) < 1.2)
    f[i] = np.where(joint & dessus[i], .8, np.where((fl(u[i] / 28) + fl(v[i] / 28)) % 2 == 0, 1.0, .9))

    i = ou(FEUILLE)
    n = bruit(fl(u[i] / 4), fl(v[i] / 4), fl(z[i] / 4), 8)
    f[i] = np.where(n > .72, 1.18, np.where(n < .24, .82, 1.0))

    vitre = vu & ((mat == VERRE) | (np.abs(coul - np.array(VITRE, np.float32)).sum(-1) < 1))
    i = np.nonzero(vitre)
    a = np.mod(u[i] - v[i] + z[i], 34)
    f[i] = np.where(a < 6, 1.45, np.where((a > 9) & (a < 11.5), 1.25, 1.0))

    i = ou(PISCINE)
    onde = np.sin(u[i] / 6 + 2 * np.sin(v[i] / 11)) + np.sin(v[i] / 5 + 2 * np.sin(u[i] / 9))
    f[i] = np.where(onde > 1.1, 1.45, np.where(onde < -1.3, .86, 1.0))

    # la neige des toits : des rangées arrondies, comme de petites tuiles sous la neige
    neige = vu & (np.abs(coul - np.array(NEIGE, np.float32)).sum(-1) < 1) & (nz > .2) & (nz < .93)
    i = np.nonzero(neige)
    a = np.where(np.abs(nu[i]) > np.abs(nv[i]), v[i], u[i])
    q = np.mod(z[i] + 5 * np.abs(np.sin(a / 11)), 20)
    f[i] = np.where(q < 2, .9, np.where(q < 4, 1.3, 1.0))
    return f


def rendre(self, fond):
    """fond : image (H, W, 3) montrée là où il n'y a aucun solide. Garde la profondeur dans self.prof."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) + .5
    o = np.stack([yy - self.oy + ZH + (xx - self.ox) / 2, yy - self.oy + ZH - (xx - self.ox) / 2, np.full_like(xx, ZH)], -1)
    prof = np.full((H, W), 1e9, np.float32)
    nor = np.zeros((H, W, 3), np.float32)
    coul = np.zeros((H, W, 3), np.float32)
    mat = np.zeros((H, W), np.int8)
    ident = np.full((H, W), -1, np.int32)
    for idx, (plans, coins, col, m_, _, visible) in enumerate(self.solides):
        if not visible:
            continue
        sx = self.ox + coins[:, 0] - coins[:, 1]
        sy = self.oy + (coins[:, 0] + coins[:, 1]) / 2 - coins[:, 2]
        x0, x1 = max(0, int(sx.min()) - 1), min(W, int(sx.max()) + 2)
        y0, y1 = max(0, int(sy.min()) - 1), min(H, int(sy.max()) + 2)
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

    # le ton de chaque face : dessus clair, face gauche franche, face droite sombre
    a, b, c = np.clip(nu, 0, 1), np.clip(nv, 0, 1), np.clip(nz, 0, 1)
    d = np.clip(-nu, 0, 1) + np.clip(-nv, 0, 1)
    cote = (1.0 * b + .74 * a + .95 * d) / np.maximum(a + b + d, 1e-3)
    ton = cote * (1 - c) + 1.13 * c
    plat = np.isin(mat, (PLANCHE, SABLE, DALLE, EAU))
    ton = np.where((nz > .9) & plat, 1.03, np.where(nz > .9, 1.13, np.round(ton / .065) * .065))
    ton = ton.astype(np.float32) * motifs(mat, nu, nv, nz, u, v, z, vu, coul)
    img = sh_v(coul, ton)
    raye = (mat == RAYE) & vu
    a_ = np.where(np.abs(nv) > np.abs(nu), u, v)
    img[raye & (np.mod(a_, 16) < 8)] = (250, 246, 236)

    # des ombres franches, posées seulement sur ce qui est à plat
    k = vu & (nz > .75) & (mat != EAU)
    ombre = np.zeros((H, W), bool)
    ombre[k] = self._ombre(pos[k] + nor[k] * .8)
    img[ombre] *= np.array((.84, .81, .90), np.float32)

    img[~vu] = fond[~vu]

    # arêtes : un trait clair sous le dessus, un trait sombre au pied de chaque face
    flanc = vu & (nz < .75)
    haut = flanc & (np.roll(ident, 1, 0) == ident) & (np.roll(nz, 1, 0) > .75)
    bas = flanc & (np.roll(ident, -1, 0) != ident) & ~haut
    img[haut] = sh_v(img, np.full((H, W), 1.3, np.float32))[haut]
    img[bas] *= .82

    # contours, comme pix.contour : autour de ce qui est devant, et entre deux pièces de couleurs différentes
    n = len(self.solides)
    base = np.array([s[2] for s in self.solides] + [(0, 0, 0)], np.float32)
    porte = np.array([s[4] for s in self.solides] + [False])
    aire = np.bincount(ident[vu], minlength=n + 1)
    aire[n] = 0
    idn = np.where(vu, ident, n)
    trait = np.zeros((H, W), bool)
    doux = np.zeros((H, W), bool)
    teinte = np.zeros((H, W, 3), np.float32)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        p2 = np.roll(prof, (dy, dx), (0, 1))
        i2 = np.roll(idn, (dy, dx), (0, 1))
        v2 = np.roll(vu, (dy, dx), (0, 1))
        if dy:                                  # np.roll recolle le bord opposé : on l'ignore
            v2[0 if dy > 0 else -1, :] = False
        else:
            v2[:, 0 if dx > 0 else -1] = False
        s = v2 & (~vu | (prof - p2 > 4.5)) & (aire[i2] > 12) & ~trait
        col = base[i2[s]]
        k_ = np.where(col.mean(-1) > 215, .5, .74)[:, None]
        teinte[s] = col * (1 - k_) + OUT * k_
        trait |= s
        doux |= (vu & v2 & (idn != i2) & (idn < i2) & (np.abs(prof - p2) <= 4.5) & (porte[idn] | porte[i2])
                 & (aire[idn] > 70) & (aire[i2] > 70) & (np.abs(base[idn] - base[i2]).sum(-1) > 40))
    img[doux & ~trait] *= .58
    img[trait] = teinte[trait]

    self.prof = prof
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


def ciel_et_mer():
    maison.ile = ile_neige
    mer.H = H
    return mer.ciel_et_mer(W, (W - 960) // 2).convert('RGBA')


def ecume(fond, s, pts, z):
    """des traits d'écume le long des bords de devant de l'île (pts : liste (u, v))."""
    d = ImageDraw.Draw(fond)
    for dec in (8, 19):
        for (au, av), (bu, bv) in zip(pts, pts[1:]):
            ax, ay = s.P(au, av, z)
            bx, by = s.P(bu, bv, z)
            lg = max(1, int(((bx - ax) ** 2 + (by - ay) ** 2) ** .5))
            for i in range(lg):
                if (i + dec) % 13 < 8:
                    t = i / lg
                    x = int(ax + (bx - ax) * t)
                    y = int(ay + (by - ay) * t + dec + 2 * sin(i / 7 + dec))
                    d.rectangle([x, y, x + 1, y + 1], fill=(248, 253, 255, 255))


# ---------------------------------------------------------------- panneaux en lettres de pixels
def panneau(img, s, face, u, v, z, texte, ech=2, accent=None, fonds=(128, 80, 50), bord=(232, 190, 90)):
    """panneau peint sur une face ('u' ou 'v'), penché comme elle, au pixel près."""
    t = p.texte(texte)
    h_, w_ = t.shape
    pw, ph = w_ * ech + 14, h_ * ech + 12
    pan = Image.new('RGBA', (pw, ph), (34, 22, 30, 255))
    d = ImageDraw.Draw(pan)
    d.rectangle([1, 1, pw - 2, ph - 2], fill=bord)
    d.rectangle([3, 3, pw - 4, ph - 4], fill=fonds)

    def lettres(dx, dy, col):
        for j, i in zip(*np.nonzero(t)):
            d.rectangle([7 + i * ech + dx, 6 + j * ech + dy, 7 + i * ech + ech - 1 + dx, 6 + j * ech + ech - 1 + dy], fill=col)
    lettres(1, 1, (60, 36, 24))
    lettres(0, 0, (255, 236, 180))
    if accent is not None:                       # l'accent aigu du E de RÉCEPTION
        x = 7 + sum(len(p.FONTE[c].split()[0]) + 1 for c in texte[:accent]) * ech + 2 * ech
        d.rectangle([x, 2, x + ech, 3], fill=(255, 236, 180))
        d.rectangle([x - ech, 4, x, 5], fill=(255, 236, 180))
    pente = .5 if face == 'v' else -.5
    x, y = s.P(u, v, z)
    for col in range(pw):
        dy = int(floor((col + .5 - pw / 2) * pente + .5))
        bande = pan.crop((col, 0, col + 1, ph))
        img.paste(bande, (int(x - pw / 2) + col, int(y - ph / 2) + dy), bande)


# ---------------------------------------------------------------- fumée, vapeur, neige qui tombe
def fumee(im, x, y, bulles, alpha=235):
    """petits nuages en pixels (fumée, vapeur)."""
    calque = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(calque)
    for k, (dx, dy, r) in enumerate(bulles):
        a = max(60, alpha - k * 40)
        d.ellipse([x + dx - r, y + dy - r * .8, x + dx + r, y + dy + r * .8], fill=(214, 232, 246, a))
        d.ellipse([x + dx - r + 1, y + dy - r * .8, x + dx + r - 2, y + dy + r * .45], fill=(255, 255, 255, a))
    return Image.alpha_composite(im.convert('RGBA'), calque)


def flocons(im, graine, n):
    d = ImageDraw.Draw(im)
    g = random.Random(graine)
    for _ in range(n):
        x, y = g.randrange(im.width), g.randrange(im.height)
        r = g.choice((0, 0, 1))
        d.rectangle([x, y, x + 1 + r, y + 1 + r], fill=(255, 255, 255))
    return im
