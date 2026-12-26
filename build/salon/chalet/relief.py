# La géométrie du chalet : des solides convexes vus en isométrie (x = ox + u - v, y = oy + (u + v) / 2 - z).
# Le dessin (couleurs, motifs, contours, ombres) est dans rendu.py.
import random
from math import cos, sin, pi, sqrt

import numpy as np

W, H = 1920, 864     # l’image d’une salle, en pixels de l’application
D = np.array([-1, -1, -1], np.float32)
L = np.array([-.3, -.24, 1], np.float32)   # la lumière des ombres franches
L /= np.linalg.norm(L)
E1 = np.cross(L, (0, 0, 1)).astype(np.float32)
E1 /= np.linalg.norm(E1)
E2 = np.cross(L, E1).astype(np.float32)
ZH = 800.0

(UNI, CREPI, TUILE, PIERRE, PLANCHE, SABLE, EAU, FEUILLE, DALLE, RAYE, VERRE, PISCINE) = range(12)


def bruit(a, b, c, g=0):
    h = (a.astype(np.int64) * 374761393 + b.astype(np.int64) * 668265263 + c.astype(np.int64) * 1440662683 + g * 1274126177) & 0x7fffffff
    h = ((h ^ (h >> 13)) * 1103515245) & 0x7fffffff
    return ((h ^ (h >> 16)) & 0xffff) / 65535


class Scene:
    def __init__(self, ox, oy):
        self.ox, self.oy = ox, oy
        self.solides = []

    def P(self, u, v, z=0):
        return self.ox + u - v, self.oy + (u + v) / 2 - z

    def solide(self, plans, coins, col, mat=UNI, ombre=True, visible=True):
        self.solides.append((np.array(plans, np.float32), np.array(coins, np.float32), np.array(col, np.float32), mat, ombre, visible))

    # ------------------------------------------------------------ volumes
    def poly(self, pts, z0, z1, col, **k):
        cu, cv = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        plans = [(0, 0, 1, z1), (0, 0, -1, -z0)]
        for (a, b), (c, d) in zip(pts, pts[1:] + pts[:1]):
            nu, nv = d - b, a - c
            n = sqrt(nu * nu + nv * nv)
            nu, nv = nu / n, nv / n
            if nu * (a - cu) + nv * (b - cv) < 0:
                nu, nv = -nu, -nv
            plans.append((nu, nv, 0, nu * a + nv * b))
        self.solide(plans, [(u, v, z) for u, v in pts for z in (z0, z1)], col, **k)

    def boite(self, u0, u1, v0, v1, z0, z1, col, **k):
        self.poly([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], z0, z1, col, **k)

    def tour(self, cu, cv, r0, r1, z0, z1, col, n=16, **k):
        if z1 - z0 < .2:
            return
        plans = [(0, 0, 1, z1), (0, 0, -1, -z0)]
        pente = (r0 - r1) / (z1 - z0)
        norme = sqrt(1 + pente * pente)
        for i in range(n):
            a = 2 * pi * i / n + pi / n
            c, s = cos(a), sin(a)
            plans.append((c / norme, s / norme, pente / norme, (c * cu + s * cv + r0 + pente * z0) / norme))
        r = max(r0, r1) * 1.1
        self.solide(plans, [(cu + i * r, cv + j * r, z) for i in (-1, 1) for j in (-1, 1) for z in (z0, z1)], col, **k)

    def boule(self, cu, cv, z, r, col, **k):
        for a, b in [(-pi / 2 + i * pi / 6, -pi / 2 + (i + 1) * pi / 6) for i in range(6)]:
            self.tour(cu, cv, max(.4, r * cos(a)), max(.4, r * cos(b)), z + r * sin(a), z + r * sin(b), col, n=10, **k)

    def pignon(self, u0, u1, v0, v1, z0, h, col, axe='u', mat=TUILE):
        plans = [(0, 0, -1, -z0), (1, 0, 0, u1), (-1, 0, 0, -u0), (0, 1, 0, v1), (0, -1, 0, -v0)]
        k = 1 if axe == 'u' else 0
        a0, a1 = (v0, v1) if axe == 'u' else (u0, u1)
        m, demi = (a0 + a1) / 2, (a1 - a0) / 2
        for s in (-1, 1):
            vec = [0, 0, demi]
            vec[k] = s * h
            n = sqrt(h * h + demi * demi)
            plans.append((vec[0] / n, vec[1] / n, vec[2] / n, (s * h * m + demi * (z0 + h)) / n))
        self.solide(plans, [(u, v, z) for u in (u0, u1) for v in (v0, v1) for z in (z0, z0 + h)], col, mat=mat)

    def roc(self, cu, cv, z0, ru, rv, h, col, graine, mat=UNI, n=9):
        r = random.Random(graine)
        plans = [(0, 0, 1, z0 + h), (0, 0, -1, -z0)]
        for i in range(n):
            a = 2 * pi * (i + r.uniform(-.3, .3)) / n
            c, s = cos(a), sin(a)
            d = 1 / sqrt((c / ru) ** 2 + (s / rv) ** 2) * r.uniform(.85, 1.08)
            for pente, zz in ((r.uniform(.45, 1.1), z0 + h * .55), (-r.uniform(.2, .6), z0 + h * .3)):
                norme = sqrt(1 + pente * pente)
                plans.append((c / norme, s / norme, pente / norme, (c * cu + s * cv + d + pente * zz) / norme))
        self.solide(plans, [(cu + i * ru * 1.3, cv + j * rv * 1.3, z) for i in (-1, 1) for j in (-1, 1) for z in (z0, z0 + h)], col, mat=mat)

    # ------------------------------------------------------------ éléments d'architecture
    def plaque(self, face, c, a0, a1, z0, z1, ep, col, **k):
        """élément plaqué sur une façade : face 'v' (v = c, gauche à l'écran) ou 'u' (u = c, droite)."""
        if face == 'v':
            self.boite(a0, a1, c - 1, c + ep, z0, z1, col, **k)
        else:
            self.boite(c - 1, c + ep, a0, a1, z0, z1, col, **k)

    def cintre(self, face, c, a, z, lg, h, ep, col, **k):
        """panneau cintré (vitre, porte)."""
        r = lg / 2
        self.plaque(face, c, a - r, a + r, z, z + h - r, ep, col, **k)
        x = -r
        while x < r - .1:
            x2 = min(r, x + 2)
            m = (x + x2) / 2
            self.plaque(face, c, a + x, a + x2, z + h - r, z + h - r + sqrt(max(0, r * r - m * m)), ep, col, **k)
            x = x2

    # ------------------------------------------------------------ plaques inclinées (toits)
    def feuillet(self, cu, cv, du, dv, l0, l1, e0, e1, z0, z1, ep, col):
        """un tronçon de feuille : plaque inclinée de z0 à z1 le long de la direction (du, dv)."""
        pts = [(cu + du * l0 - dv * e0, cv + dv * l0 + du * e0), (cu + du * l1 - dv * e1, cv + dv * l1 + du * e1),
               (cu + du * l1 + dv * e1, cv + dv * l1 - du * e1), (cu + du * l0 + dv * e0, cv + dv * l0 - du * e0)]
        mu, mv = sum(p[0] for p in pts) / 4, sum(p[1] for p in pts) / 4
        pente = (z1 - z0) / (l1 - l0)
        n = sqrt(1 + pente * pente)
        haut = z0 - pente * (du * cu + dv * cv + l0)
        plans = [(-pente * du / n, -pente * dv / n, 1 / n, (haut + ep) / n), (pente * du / n, pente * dv / n, -1 / n, -haut / n)]
        for (a, b), (c, d) in zip(pts, pts[1:] + pts[:1]):
            nu, nv = d - b, a - c
            lg = sqrt(nu * nu + nv * nv)
            nu, nv = nu / lg, nv / lg
            if nu * (a - mu) + nv * (b - mv) < 0:
                nu, nv = -nu, -nv
            plans.append((nu, nv, 0, nu * a + nv * b))
        self.solide(plans, [(u, v, z) for u, v in pts for z in (min(z0, z1), max(z0, z1) + ep)], col)

    # ------------------------------------------------------------ rendu
    def _ombre(self, pts):
        a, b = pts @ E1, pts @ E2
        ombre = np.zeros(len(pts), bool)
        for plans, coins, _, _, porte, _ in self.solides:
            if not porte:
                continue
            ca, cb = coins @ E1, coins @ E2
            idx = np.nonzero((a >= ca.min()) & (a <= ca.max()) & (b >= cb.min()) & (b <= cb.max()) & ~ombre)[0]
            if not len(idx):
                continue
            q = pts[idx]
            entre = np.full(len(idx), 0.5, np.float32)
            sort = np.full(len(idx), 1e9, np.float32)
            for p in plans:
                den = float(p[:3] @ L)
                num = p[3] - q @ p[:3]
                if abs(den) < 1e-6:
                    sort[num < 0] = -1e9
                elif den < 0:
                    entre = np.maximum(entre, num / den)
                else:
                    sort = np.minimum(sort, num / den)
            ombre[idx[entre < sort]] = True
        return ombre
