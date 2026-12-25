# Fabrique les images du salon pour le logiciel : « python3 build/salon/genere.py ».
#   src/salon/salon.png      la pièce vide
#   src/salon/plans.png      pour chaque pixel, le nombre de places qui passent derrière ce qui est dessiné là
#   src/salon/places.js      les 23 places : position, posture, ordre de dessin
# Le logiciel pose un personnage à la place n seulement sur les pixels dont la valeur est <= n : les meubles
# dessinés après lui le cachent, comme dans le dessin d'origine.
import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)

import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402

import grand as g  # noqa: E402

SORTIE = os.path.join(ICI, '..', '..', 'src', 'salon')

couches = []          # masques des calques posés sur la pièce, dans l'ordre
places = []           # places relevées pendant le dessin

vrai_compose = Image.Image.alpha_composite


def compose(self, im, *a, **k):
    if self is g.fond:
        couches.append(np.asarray(im)[:, :, 3] > 0)
    return vrai_compose(self, im, *a, **k)


def releve(pose, u, v, z, miroir, ombre):
    places.append({'pose': pose, 'u': u, 'v': v, 'z': z, 'miroir': miroir, 'ombre': ombre, 'rang': len(couches)})


def assis(spec, u, v, z, vers='u'):
    releve('assis', u, v, z, vers == 'v', False)


def debout(spec, u, v, z=0, miroir=False, ombre_=True):
    releve('debout', u, v, z, miroir, ombre_)


# Dans l'ordre de grand.PLACES, où trouver chaque place parmi celles qui sont dessinées : (u, v)
REPERES = [
    (206, 180), (206, 222), (206, 264), (306, 146), (345, 146), (384, 146), (400, 238), (342, 78), (446, 104),
    (424, 302), (312, 338), (138, 356), (172, 356), (206, 356), (106, 178), (108, 274), (266, 90),
    (38, 111), (84, 210), (56, 264), (104, 120), (198, 68), (124, 88),
]


def principal():
    Image.Image.alpha_composite = compose
    g.assis, g.debout = assis, debout
    # Toutes les places doivent être relevées, même celles laissées vides dans la maquette.
    plein = dict(cheveux='court')
    for nom in ('canape_u', 'canape_v', 'chaise_u', 'chaise_v', 'pouf', 'tabouret'):
        vraie = getattr(g, nom)

        def remplie(*a, _vraie=vraie, _nom=nom, **k):
            a = list(a)
            if _nom.startswith('canape'):
                a[4 if _nom == 'canape_u' else 4] = [plein] * len(a[4])
            elif _nom.startswith('chaise'):
                a[2] = plein
            elif _nom == 'pouf':
                a[3] = plein
            else:
                a[2] = plein
            return _vraie(*a, **k)
        setattr(g, nom, remplie)
    fond = g.dessiner(True)
    Image.Image.alpha_composite = vrai_compose

    liste = []
    for (u, v), (nom, *_) in zip(REPERES, g.PLACES):
        proches = sorted(places, key=lambda p: (p['u'] - u) ** 2 + (p['v'] - v) ** 2)
        p = proches[0]
        assert (p['u'] - u) ** 2 + (p['v'] - v) ** 2 < 30 ** 2, (nom, p)
        places.remove(p)
        liste.append(dict(p, nom=nom))
    ordre = sorted(range(len(liste)), key=lambda i: (liste[i]['rang'], i))
    seuils = [liste[i]['rang'] for i in ordre]          # nombre de calques posés avant chaque place
    for n, i in enumerate(ordre):
        liste[i]['ordre'] = n

    dernier = np.zeros((g.H, g.W), np.int32)
    for n, m in enumerate(couches, 1):
        dernier[m] = n
    plans = np.zeros((g.H, g.W), np.uint8)
    for s in seuils:
        plans += (dernier > s).astype(np.uint8)

    os.makedirs(SORTIE, exist_ok=True)
    fond.convert('RGB').save(os.path.join(SORTIE, 'salon.png'))
    Image.fromarray(plans, 'L').save(os.path.join(SORTIE, 'plans.png'))
    salon = {'largeur': g.W, 'hauteur': g.H, 'ox': g.OX, 'oy': g.OY, 'places': [
        {k: p[k] for k in ('nom', 'pose', 'u', 'v', 'z', 'miroir', 'ombre', 'ordre')} for p in liste]}
    with open(os.path.join(SORTIE, 'places.js'), 'w', encoding='utf-8') as f:
        f.write("'use strict';\n// Fabriqué par build/salon/genere.py.\nwindow.SALON = " + json.dumps(salon, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('places', len(liste), 'calques', len(couches), 'restantes', [(p['u'], p['v']) for p in places])


principal()
