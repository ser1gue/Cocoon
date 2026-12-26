# L'ancien salon (la maison de plage tropicale), mis de côté : le logiciel montre maintenant le chalet
# (build/salon/chalet/genere.py). Les images vont dans build/salon/tropicale/.
#   salon.png      la maison vide, dessinée par maison.py
#   plans.png      pour chaque pixel, le nombre de places qui passent derrière ce qui est dessiné là
#   places.js      les places : position, posture, ordre de dessin
# Le logiciel pose un personnage à la place n seulement sur les pixels dont la valeur est <= n : les meubles
# dessinés après lui le cachent, comme dans le dessin d'origine.
import json
import os
import sys
from math import sqrt

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)

import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import maison  # noqa: E402
import grand as g  # noqa: E402
import propositions as p  # noqa: E402
from mer import ciel_et_mer  # noqa: E402

SORTIE = os.path.join(ICI, 'tropicale')
# La maison reste au milieu ; le ciel et la mer débordent de chaque côté pour remplir les grands écrans.
LARGE = 1840
MARGE = (LARGE - maison.W) // 2

# Les places, dans l'ordre du menu « Place » : nom, puis le point (u, v) où maison.py installe quelqu'un.
REPERES = [
    ('Canapé, gauche', 30, 140), ('Canapé, droite', 66, 140), ('Pouf orange', 124, 266), ('Pouf bleu', 68, 282),
    ('Dans la cuisine', 88, 60), ('À la borne d’arcade', 72, 340), ('Au billard', 132, 360),
    ('Plage : bar, à gauche', 216, 222), ('Plage : bar, à droite', 268, 224), ('Plage : derrière le bar', 250, 150),
    ('Plage : feu, à gauche', 222, 414), ('Plage : feu, à droite', 284, 374),
    ('Plage : transat du bar', 372, 220), ('Plage : transat', 338, 308),
    ('Plage : sur le sable', 362, 258), ('Plage : au bord de l’eau', 424, 310),
    ('Dans l’eau, bouée rouge', 434, 384), ('Dans l’eau, bouée verte', 390, 416),
    ('Terrasse : jacuzzi, gauche', 421, 98), ('Terrasse : jacuzzi, droite', 444, 79),
    ('Terrasse : transat du fond', 272, 30), ('Terrasse : transat', 258, 122),
    ('Terrasse : au milieu', 318, 112), ('Terrasse : à la petite table', 378, 128),
]

couches = []          # masques des calques posés sur la maison, dans l'ordre
places = []           # places relevées pendant le dessin
vrai_compose = Image.Image.alpha_composite


def compose(self, im, *a, **k):
    if self is g.fond:
        m = np.asarray(im)[:, :, 3] > 0
        assert m.shape == (maison.H, maison.W) and not a, 'calque posé hors de la grille'
        couches.append(m)
    return vrai_compose(self, im, *a, **k)


def releve(pose, u, v, z, miroir, ombre):
    places.append({'pose': pose, 'u': round(u, 2), 'v': round(v, 2), 'z': round(z + maison.NIVEAU, 2),
                   'miroir': bool(miroir), 'ombre': bool(ombre), 'rang': len(couches)})


def assis(spec, u, v, z, vers='u'):
    releve('assis', u, v, z, vers == 'v', False)


def debout(spec, u, v, z=0, miroir=False, ombre_=True):
    releve('debout', u, v, z, miroir, ombre_)


def baigneur(spec, u, v):
    """dans l'eau : la place est relevée, puis l'eau repasse devant tout ce qui est sous la surface."""
    x, y = maison.P(u, v, -4)
    releve('debout', u, v, -44, False, False)
    yy, xx = np.mgrid[0:maison.H, 0:maison.W]
    creux = 6 * np.sqrt(np.clip(1 - ((xx - x) / 24) ** 2, 0, None))
    sous = (np.abs(xx - x) <= 44) & (yy >= np.floor(y + creux)) & (yy < y + 70)
    eau = np.asarray(g.fond).copy()
    eau[~sous] = 0
    g.fond.alpha_composite(Image.fromarray(eau))


def principal():
    Image.Image.alpha_composite = compose
    p._assis, p._debout = assis, debout
    maison.baigneur = baigneur
    maison.PLEIN = True          # toutes les places doivent être relevées, même les sièges vides
    maison.Tropical.fond = lambda self: setattr(g, 'fond', Image.new('RGBA', (maison.W, maison.H), (0, 0, 0, 0)))
    maison_seule = maison.dessiner(maison.Tropical())
    Image.Image.alpha_composite = vrai_compose

    liste = []
    for nom, u, v in REPERES:
        q = min(places, key=lambda q: (q['u'] - u) ** 2 + (q['v'] - v) ** 2)
        ecart = sqrt((q['u'] - u) ** 2 + (q['v'] - v) ** 2)
        assert ecart < 12, (nom, q)
        places.remove(q)
        liste.append(dict(q, nom=nom))
    assert not places, ('places sans nom', places)
    ordre = sorted(range(len(liste)), key=lambda i: (liste[i]['rang'], i))
    seuils = [liste[i]['rang'] for i in ordre]          # nombre de calques posés avant chaque place
    for n, i in enumerate(ordre):
        liste[i]['ordre'] = n

    dernier = np.zeros((maison.H, maison.W), np.int32)
    for n, m in enumerate(couches, 1):
        dernier[m] = n
    plans = np.zeros((maison.H, maison.W), np.uint8)
    for s in seuils:
        plans += (dernier > s).astype(np.uint8)

    os.makedirs(SORTIE, exist_ok=True)
    fond = ciel_et_mer(LARGE, MARGE)
    fond.alpha_composite(maison_seule, (MARGE, 0))
    fond.convert('RGB').save(os.path.join(SORTIE, 'salon.png'))
    large = np.zeros((maison.H, LARGE), np.uint8)
    large[:, MARGE:MARGE + maison.W] = plans
    Image.fromarray(large, 'L').save(os.path.join(SORTIE, 'plans.png'))
    # « maison » : la largeur à garder toujours visible, au milieu de l'image.
    salon = {'largeur': LARGE, 'maison': maison.W, 'hauteur': maison.H, 'ox': maison.OX + MARGE, 'oy': maison.OY0, 'places': [
        {k: q[k] for k in ('nom', 'pose', 'u', 'v', 'z', 'miroir', 'ombre', 'ordre')} for q in liste]}
    with open(os.path.join(SORTIE, 'places.js'), 'w', encoding='utf-8') as f:
        f.write("'use strict';\n// Fabriqué par build/salon/genere.py.\nwindow.SALON = " + json.dumps(salon, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('places', len(liste), 'calques', len(couches))


principal()
