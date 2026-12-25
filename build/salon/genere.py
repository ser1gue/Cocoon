# Fabrique les images du salon pour le logiciel : « python3 build/salon/genere.py ».
#   src/salon/salon.png      la maison vide (plage tropicale, dessinée par maison.py)
#   src/salon/plans.png      pour chaque pixel, le nombre de places qui passent derrière ce qui est dessiné là
#   src/salon/places.js      les places : position, posture, ordre de dessin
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

SORTIE = os.path.join(ICI, '..', '..', 'src', 'salon')

# Les places, dans l'ordre du menu « Place » : nom, puis le point (u, v) où maison.py installe quelqu'un.
REPERES = [
    ('Canapé, gauche', 38, 142), ('Canapé, droite', 74, 142), ('Pouf orange', 124, 266), ('Pouf bleu', 68, 282),
    ('Dans la cuisine', 70, 60), ('À la borne d’arcade', 72, 336), ('Au billard', 140, 340),
    ('Plage : bar, à gauche', 218, 202), ('Plage : bar, à droite', 272, 204), ('Plage : derrière le bar', 250, 150),
    ('Plage : feu, à gauche', 214, 398), ('Plage : feu, à droite', 264, 362),
    ('Plage : transat du bar', 286, 248), ('Plage : transat', 286, 310),
    ('Plage : sur le sable', 372, 304), ('Plage : sous le palmier', 424, 272),
    ('Dans l’eau, bouée rouge', 434, 384), ('Dans l’eau, bouée verte', 390, 416),
    ('Terrasse : jacuzzi, gauche', 403, 66), ('Terrasse : jacuzzi, droite', 426, 47),
    ('Terrasse : transat du fond', 252, 42), ('Terrasse : transat', 238, 104),
    ('Terrasse : sous le parasol', 318, 112), ('Terrasse : à la petite table', 372, 118),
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
    fond = maison.dessiner(maison.Tropical())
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
    fond.convert('RGB').save(os.path.join(SORTIE, 'salon.png'))
    Image.fromarray(plans, 'L').save(os.path.join(SORTIE, 'plans.png'))
    salon = {'largeur': maison.W, 'hauteur': maison.H, 'ox': maison.OX, 'oy': maison.OY0, 'places': [
        {k: q[k] for k in ('nom', 'pose', 'u', 'v', 'z', 'miroir', 'ombre', 'ordre')} for q in liste]}
    with open(os.path.join(SORTIE, 'places.js'), 'w', encoding='utf-8') as f:
        f.write("'use strict';\n// Fabriqué par build/salon/genere.py.\nwindow.SALON = " + json.dumps(salon, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('places', len(liste), 'calques', len(couches))


principal()
