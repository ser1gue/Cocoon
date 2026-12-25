# Le ciel et la mer autour de la maison, à la largeur voulue, avec les décors de maison.py redistribués.
import numpy as np
from PIL import Image

import maison
import grand as g

W, H, HZ = maison.W, maison.H, maison.HZ
rgb, al = maison.rgb, maison.al
CIEL = ['#48a2e6', '#68b8ee', '#8ccff4', '#b4e2f8', '#dff3f6', '#fdeecb']
MER = ['#45c6d4', '#30accc', '#2494bc', '#1b7cab', '#166a9c']


def vide():
    return Image.new('RGBA', (W, H), (0, 0, 0, 0))


def sprite(dessin):
    """un décor dessiné seul, découpé, avec le point de son centre dans le dessin d'origine."""
    g.fond = vide()
    dessin()
    b = g.fond.getbbox()
    return g.fond.crop(b), (b[0] + b[2]) / 2, (b[1] + b[3]) / 2


def bandes(largeur):
    """les mêmes dégradés tramés et les mêmes reflets que maison.fond_de_base, sur toute la largeur."""
    tab = np.zeros((H, largeur, 3), np.uint8)
    yy, xx = np.mgrid[0:H, 0:largeur]
    for cols, y0, y1 in ((CIEL, 0, HZ), (MER, HZ, H)):
        n = len(cols)
        pas = (y1 - y0) / n
        for i, c in enumerate(cols):
            a = y0 + i * pas
            tab[(yy >= a) & (yy < a + pas + 1)] = rgb(c)
            if i + 1 < n:
                tab[(yy >= a + pas - 9) & (yy < a + pas + 1) & (((xx // 2 + yy // 2) % 2) == 0)] = rgb(cols[i + 1])
    for i in range(int(520 * largeur / W)):
        y = HZ + 4 + int(al(i, 2) ** 1.4 * (H - HZ - 8))
        x = int(al(i, 2, 3) * largeur)
        lg = 4 + int((y - HZ) / 24) + int(al(i, 2, 5) * 8)
        tab[y:y + 2, x:x + lg] = rgb('#8fe4e8' if al(i, 2, 7) > .25 else '#ffffff') if al(i, 2, 11) > .2 else rgb(MER[0])
    return Image.fromarray(tab).convert('RGBA')


def ciel_et_mer(largeur, marge):
    """marge : où commence la maison. Les x ci-dessous sont comptés depuis ce bord."""
    large = bandes(largeur)

    def poser(img, x, y):
        x = int(x + marge - img.width / 2)
        if -img.width < x < largeur:
            large.alpha_composite(img, (max(0, x), int(y - img.height / 2)), (max(0, -x), 0))

    for k, endroits in ((1.3, ((150, 92), (-186, 150), (-370, 74))), (.9, ((655, 46), (1074, 130))),
                        (.7, ((905, 178), (-66, 258), (1330, 70))), (.6, ((52, 214), (1169, 236), (-300, 244)))):
        img, _, cy = sprite(lambda: maison.nuage(480, 200, k))
        for x, y in endroits:
            poser(img, x, y + cy - 200)
    img, _, cy = sprite(lambda: maison.ile(480, 330))
    poser(img, -146, cy)
    img, _, cy = sprite(lambda: maison.voilier(480, 350))
    for x, y in ((1104, cy), (34, 402), (-360, 430)):
        poser(img, x, y)
    img, _, cy = sprite(lambda: maison.voilier(480, 612, '#fbf3e2', '#3f66a8'))
    for x, y in ((-160, cy), (1129, 650), (1340, 420)):
        poser(img, x, y)
    img, _, _ = sprite(lambda: maison.pastille(480, 74, 34, '#ffe36a', trait=(255, 204, 80), ombre_=0, clair=6))
    poser(img, 848, 74)

    def oiseau():
        maison.trait_((471, 96), (480, 100), '#3a4a6a', 2, False)
        maison.trait_((480, 100), (489, 96), '#3a4a6a', 2, False)
    img, _, _ = sprite(oiseau)
    for x, y in ((250, 70), (276, 58), (730, 96), (-96, 80), (1034, 215), (-260, 130)):
        poser(img, x, y)
    return large
