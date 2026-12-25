# Les choix d'avatar ajoutés à la A.0 : Homme / Femme, plus de coiffures, d'habits et de couleurs.
# Un seul endroit pour les deux dessins : avatar.py les lit ici, et « python3 build/salon/ajouts.py »
# les recopie dans src/avatar-ajouts.js pour le logiciel.
#
# Un dessin est une suite d'ordres, en coordonnées « corps » :
#   ['P', forme, couleur, ombre, clair, options]   une partie (polygone, {'e': ellipse} ou {'s': trait épais})
#   ['L', depart, arrivee, couleur]                un trait
#   ['Q', [points], couleur]                       des points
# Couleurs : '#rrvvbb', 'C' (la couleur choisie), 'P' (la peau), ['C', f] / ['P', f] (plus clair ou plus
# sombre), ['CP', t] (entre la peau et C), ['CO', t] (vers le contour).
import json
import os


def P(forme, col='C', ombre=3, clair=2, **o):
    return ['P', forme, col, ombre, clair] + ([o] if o else [])


def e(cx, cy, a, b=None, n=2):
    return {'e': [cx, cy, a, a if b is None else b, n]}


def s(a, b, r1, r2=None):
    return {'s': [a, b, r1, r1 if r2 is None else r2]}


def L(a, b, col):
    return ['L', a, b, col]


def Q(points, col):
    return ['Q', points, col]


def lum(*meches):
    out = []
    for a, b in meches:
        out += [L(a, b, ['C', 1.36]), L([a[0] + 1, a[1]], [b[0] + 1, b[1]], ['C', 1.16])]
    return out


def boucles(points, r=4.4, f=1.0):
    return [P(e(x, y, r), ['C', f * 1.08] if i % 3 == 1 else (['C', f] if f != 1 else 'C'), 2, 1) for i, (x, y) in enumerate(points)]


def elast(x, y, col='#e0475a'):
    return [P(e(x, y, 2.6), col, 1, 1)]


CAP = [[11, 27], [10, 15], [16, 7], [27, 4], [37, 6], [43, 13], [43, 21], [40, 18], [36, 12], [28, 11], [20, 13], [17, 18], [15, 29]]
FRANGE_COURTE = [[11, 29], [10, 14], [17, 6], [27, 4], [37, 6], [43, 14], [43, 20], [38, 18], [31, 19], [24, 18], [17, 19], [16, 27], [11, 30]]
DOS_LONG = [[12, 20], [42, 20], [44, 44], [46, 52], [40, 55], [33, 47], [22, 49], [15, 57], [8, 52], [11, 40]]

RASE = [[12, 24], [11, 16], [15, 10], [21, 7], [28, 6], [35, 7], [40, 10], [43, 16], [43, 21], [40, 16], [34, 13], [26, 13], [19, 15], [16, 19], [15, 27]]
COURT_RAS = [P(RASE, ['CP', .62], 2, 1), Q([[18, 10], [22, 9], [26, 8], [30, 9], [34, 10], [38, 12], [20, 12], [28, 11], [32, 12], [16, 13], [14, 17], [13, 21], [41, 16]], 'C')]
ARRIERE = [P([[11, 26], [10, 16], [15, 8], [23, 4], [32, 4], [40, 7], [44, 14], [43, 19], [40, 12], [32, 11], [24, 11], [18, 14], [15, 20], [14, 28]]),
           L([17, 12], [24, 5], ['C', 1.36]), L([23, 11], [31, 5], ['C', 1.36]), L([31, 11], [39, 8], ['C', 1.36]), L([20, 12], [27, 5], ['C', .7])]


def cheveux(nom, genre, devant, dos=None, dessus=None):
    return {'n': nom, 'g': genre, 'devant': devant, 'dos': dos, 'dessus': dessus}


CHEVEUX = {
    # ---- plutôt homme
    'rase': cheveux('Rasé', 'h', COURT_RAS),
    'degrade': cheveux('Dégradé', 'h', COURT_RAS + [P([[15, 14], [17, 6], [23, 2], [31, 1], [39, 4], [43, 10], [42, 15], [38, 11], [31, 10], [24, 11], [19, 15]])] + lum(([20, 7], [27, 4]), ([31, 4], [39, 7]))),
    'petard': cheveux('En pétard', 'h', [P([[11, 27], [8, 18], [12, 15], [9, 7], [17, 9], [18, 0], [25, 6], [31, -2], [33, 5], [42, 1], [40, 10], [47, 12], [42, 17], [44, 23], [40, 17], [35, 13], [31, 17], [28, 12], [23, 18], [20, 13], [17, 22], [14, 30]])] + lum(([19, 8], [23, 11]), ([30, 3], [31, 9]), ([39, 6], [36, 11]))),
    'rideaux': cheveux('Raie au milieu', 'h', [P([[11, 30], [9, 18], [13, 9], [20, 4], [28, 5], [36, 4], [42, 9], [45, 18], [44, 27], [41, 23], [39, 17], [33, 13], [29, 9], [25, 14], [19, 17], [16, 23], [15, 32]]), L([28, 6], [28, 10], ['C', .55])] + lum(([16, 14], [22, 8]), ([33, 7], [40, 13]))),
    'arriere': cheveux('En arrière', 'h', ARRIERE),
    'mulet': cheveux('Mulet', 'h', [P([[11, 27], [9, 18], [13, 10], [20, 5], [28, 3], [36, 5], [42, 10], [44, 20], [40, 16], [37, 18], [33, 13], [29, 18], [25, 13], [20, 18], [17, 16], [16, 22], [14, 30]])] + lum(([17, 9], [25, 6]), ([31, 7], [39, 11])),
                     dos=[P([[11, 18], [20, 16], [21, 46], [15, 52], [9, 46], [11, 38], [7, 32]], ['C', .85], 3, 1), P([[38, 20], [45, 30], [46, 44], [41, 50], [36, 44], [38, 36]], ['C', .85], 3, 1)]),
    'mancun': cheveux('Chignon homme', 'h', ARRIERE + [L([17, 9], [21, 6], '#3a2a30')], dos=[P(e(15, 8, 7, 6.5), 'C', 3, 2)]),
    'frise': cheveux('Frisé court', 'u', boucles([[14, 17], [16, 11], [22, 7], [29, 6], [35, 7], [40, 11], [42, 17], [20, 12], [27, 11], [34, 12], [13, 23]], 3.8)),
    # ---- plutôt femme
    'pixie': cheveux('Courte effilée', 'f', [P([[11, 32], [9, 18], [13, 9], [21, 3], [33, 3], [41, 8], [45, 17], [44, 29], [41, 25], [39, 17], [33, 18], [29, 13], [23, 18], [18, 19], [16, 28], [14, 36]]), L([22, 17], [30, 9], ['C', .7])] + lum(([15, 12], [23, 6]), ([31, 7], [40, 14]))),
    'carreondule': cheveux('Carré ondulé', 'f', [P([[11, 30], [10, 15], [17, 6], [27, 4], [37, 6], [44, 15], [44, 27], [41, 23], [37, 16], [27, 13], [21, 18], [17, 24], [15, 34], [11, 36]])] + lum(([17, 10], [26, 6]), ([31, 7], [40, 13])),
                           dos=[P([[10, 16], [44, 16], [48, 27], [44, 33], [47, 40], [41, 44], [36, 38], [20, 40], [14, 45], [8, 40], [11, 33], [7, 27]], ['C', .86], 4, 1)]),
    'demi': cheveux('Demi-attaché', 'f', [P(CAP)] + lum(([17, 11], [26, 7]), ([31, 7], [39, 11])) + elast(21, 8, '#e86a9a'), dos=[P(DOS_LONG, ['C', .84], 4, 1), P(e(19, 6, 7.5, 6), 'C', 3, 2)]),
    'couetteshautes': cheveux('Couettes hautes', 'f', [P(FRANGE_COURTE)] + lum(([17, 10], [27, 7])) + elast(13, 9, '#4f9df0') + elast(42, 8, '#4f9df0'),
                              dos=[P(s([13, 10], [2, 34], 5.4, 2.8), 'C', 2, 2), P(s([42, 9], [53, 33], 5.4, 2.8), ['C', .9], 2, 2)]),
    'tressecouronne': cheveux('Tresse en couronne', 'f', [P(CAP)] + [P(e(x, y, 3.6, 3.1), 'C' if i % 2 else ['C', 1.14], 2, 1) for i, (x, y) in enumerate([[13, 18], [15, 13], [19, 9], [24, 7], [29, 6], [34, 7], [38, 10], [41, 14], [43, 19]])]),
    'frisee': cheveux('Longs frisés', 'f', boucles([[14, 13], [20, 8], [28, 6], [36, 8], [41, 14], [12, 21], [43, 22]], 5.0),
                      dos=boucles([[9, 16], [6, 24], [8, 32], [6, 40], [10, 46], [16, 49], [45, 17], [48, 25], [46, 33], [49, 41], [44, 47], [37, 49], [13, 10]], 5.6, .86)),
    'queuecote': cheveux('Queue sur le côté', 'f', [P(FRANGE_COURTE)] + lum(([17, 10], [27, 7]), ([31, 8], [39, 12])),
                         dessus=[P(s([13, 28], [10, 44], 4.2, 5.0), 'C', 2, 2), P(s([10, 44], [13, 57], 5.0, 2.2), 'C', 2, 2)] + elast(13, 30, '#f8c83a')),
    'puffs': cheveux('Deux pompons', 'f', [P(CAP)] + elast(17, 9, '#f8c83a') + elast(38, 9, '#f8c83a'),
                     dos=[P(e(13, 5, 9, 8.6), 'C', 3, 2), P(e(42, 4, 9, 8.6), ['C', .92], 3, 2)] + boucles([[9, 1], [15, -1], [39, -2], [46, 2]], 3.4)),
}


def haut(nom, genre, manches, ops=(), base='C', motif=None, manche=None, robe=None):
    return {'n': nom, 'g': genre, 'manches': manches, 'base': base, 'motif': motif, 'manche': manche, 'robe': robe, 'ops': list(ops)}


COL_ROND = [P([[23, 37], [34, 37], [32, 40], [28, 41], [25, 40]], ['C', .72], 0, 0), P([[25, 37], [32, 37], [31, 39], [28, 40], [26, 39]], ['P', .86], 0, 0, b=False)]
V_PEAU = P([[24, 36], [33, 36], [32, 40], [29, 43], [25, 40]], ['P', .86], 0, 0, b=False)


def col_(t):
    return [V_PEAU, P([[22, 38], [25, 37], [29, 43], [24, 44]], t, 0, 0), P([[33, 37], [36, 39], [33, 44], [29, 43]], t, 0, 0)]


def boutons(col, x=29, ys=(46, 50, 54)):
    return [Q([[x, y] for y in ys] + [[x + 1, y] for y in ys], col)]


def bas_cote(col=['C', .7]):
    return [L([19, 58], [37, 58], col), L([19, 59], [37, 59], col)]


HAUTS = {
    'sweat': haut('Sweat', 'u', 'longues', COL_ROND + bas_cote() + [L([22, 52], [34, 52], ['C', .7]), L([22, 52], [20, 57], ['C', .7]), L([34, 52], [36, 57], ['C', .7])]),
    'cardigan': haut('Gilet en laine', 'u', 'longues', [V_PEAU, P([[25, 39], [32, 39], [30, 59], [27, 59]], '#f4f1f8', 0, 0), L([24, 39], [27, 58], ['C', 1.4]), L([33, 39], [30, 58], ['C', 1.4])] + boutons(['C', 1.7], 32, (48, 52, 56)) + bas_cote()),
    'raye': haut('T-shirt rayé', 'u', 'courtes', COL_ROND, motif='rayuresv'),
    'etoile': haut('T-shirt étoile', 'u', 'courtes', COL_ROND + [P([[28, 43], [30, 47], [35, 47], [31, 50], [33, 55], [28, 52], [24, 55], [25, 50], [21, 47], [26, 47]], '#ffe27a', 0, 0, b=False)]),
    'coeurhaut': haut('T-shirt cœur', 'f', 'courtes', COL_ROND + [P([[28, 56], [22, 49], [22, 45], [25, 43], [28, 46], [31, 43], [34, 45], [34, 49]], '#e0475a', 2, 1)]),
    'hawai': haut('Chemise à fleurs', 'h', 'courtes', col_(['C', 1.35]) + boutons('#f4f1f8'), motif='hawai'),
    'doudoune': haut('Doudoune', 'u', 'longues', [P([[22, 35], [34, 35], [36, 41], [28, 43], [21, 41]], ['C', 1.1], 2, 1), L([29, 42], [29, 59], '#c8ccda')] + bas_cote(), motif='matelas'),
    'smoking': haut('Smoking', 'h', 'longues', col_('#ffffff') + [P([[22, 38], [24, 38], [28, 52], [28, 60], [19, 60], [18, 52], [16, 42]], 'C', 2, 2), P([[34, 38], [40, 42], [38, 52], [37, 60], [31, 60], [31, 52]], 'C', 3, 0),
                    L([23, 39], [27, 50], '#2e2c38'), L([24, 39], [28, 50], '#2e2c38'), L([35, 39], [31, 50], '#2e2c38'), L([34, 39], [30, 50], '#2e2c38'),
                    P([[24, 39], [28, 42], [24, 45]], '#2e2c38', 1, 1), P([[35, 39], [31, 42], [35, 45]], '#2e2c38', 1, 1), P(e(29.5, 42, 2), '#44475c', 0, 0)], base='#f4f1f8'),
    'rugby': haut('Polo rayé', 'h', 'longues', col_('#f4f1f8') + boutons('#f4f1f8', 29, (45, 48)) + bas_cote(), motif='larges'),
    'bretelles': haut('Chemise à bretelles', 'h', 'longues', col_('#d8d4e4') + boutons('#8a8a98', 29, (46, 50, 54)) + [P([[21, 39], [24, 38], [25, 59], [22, 59]], 'C', 0, 1), P([[33, 38], [36, 39], [35, 59], [32, 59]], 'C', 0, 1), Q([[23, 57], [33, 57]], '#f8c83a')], base='#f4f1f8', manche='#f4f1f8'),
    'basket': haut('Maillot de basket', 'u', 'sans', [P([[21, 38], [24, 38], [26, 43], [31, 43], [33, 38], [36, 39], [35, 46], [38, 52], [37, 60], [19, 60], [18, 52], [22, 46]], 'C', 4, 2),
                   L([24, 39], [26, 43], '#f4f1f8'), L([26, 44], [31, 44], '#f4f1f8'), L([33, 39], [31, 43], '#f4f1f8'), P([[24, 48], [33, 48], [33, 51], [30, 57], [27, 57], [30, 51], [24, 51]], '#f4f1f8', 0, 0, b=False)], base='P'),
    'pyjama': haut('Pyjama', 'u', 'longues', col_(['C', 1.4]) + boutons('#f4f1f8', 29, (46, 51, 56)) + [L([28, 43], [28, 59], ['C', 1.4])], motif='pois'),
    'chemisier': haut('Chemisier', 'f', 'longues', [V_PEAU, P([[21, 38], [27, 38], [29, 41], [27, 45], [22, 43]], '#f4f1f8', 1, 0), P([[30, 41], [32, 38], [37, 40], [35, 44], [31, 45]], '#f4f1f8', 1, 0)] + boutons('#f4f1f8', 29, (47, 51, 55))),
    'crop': haut('Haut court', 'f', 'courtes', [P([[22, 38], [34, 38], [40, 42], [37, 51], [19, 51], [16, 42]], 'C', 3, 2), P([[23, 37], [34, 37], [32, 40], [28, 41], [25, 40]], ['P', .86], 0, 0, b=False), L([20, 50], [36, 50], ['C', .7]), Q([[28, 55], [28, 56]], ['P', .7])], base='P'),
    'tunique': haut('Tunique', 'f', 'longues', COL_ROND + [P([[20, 50], [36, 50], [36, 53], [20, 53]], '#8a5a3c', 1, 0), Q([[28, 51], [29, 51], [28, 52], [29, 52]], '#f8c83a'), L([28, 41], [28, 48], ['C', .66])], motif='galon'),
    'tailleur': haut('Veste tailleur', 'f', 'longues', [V_PEAU, P([[22, 38], [24, 38], [29, 52], [27, 60], [19, 60], [20, 50], [16, 42]], 'C', 2, 2), P([[34, 38], [40, 42], [36, 50], [37, 60], [30, 60], [29, 52]], 'C', 3, 0), L([23, 39], [28, 50], ['C', 1.45]), L([35, 39], [30, 50], ['C', 1.45]), Q([[29, 53], [30, 53]], '#f8c83a')], base='#f4f1f8'),
    'pois': haut('Robe à pois', 'f', 'courtes', [P([[23, 37], [34, 37], [32, 40], [28, 41], [25, 40]], '#f4f1f8', 0, 0), P([[25, 37], [32, 37], [31, 39], [28, 40], [26, 39]], ['P', .86], 0, 0, b=False), P([[19, 54], [37, 54], [37, 57], [19, 57]], '#f4f1f8', 0, 0)], motif='pois', robe='jupe'),
    'marine': haut('Robe marine', 'f', 'courtes', [P([[19, 37], [25, 37], [29, 45], [23, 46]], '#f4f1f8', 0, 0), P([[34, 37], [39, 40], [35, 46], [29, 45]], '#f4f1f8', 0, 0), P([[26, 44], [32, 44], [29, 50]], '#e0475a', 1, 1), L([20, 56], [36, 56], '#f4f1f8')], robe='jupe'),
    'robelongue': haut('Robe longue', 'f', 'sans', [P([[22, 39], [25, 39], [28, 43], [31, 43], [34, 39], [36, 40], [38, 52], [37, 60], [19, 60], [18, 50], [20, 41]], 'C', 4, 2), P([[19, 52], [37, 52], [37, 55], [19, 55]], ['C', 1.35], 1, 0)], base='P', robe='longue'),
}

BAS = {
    'slim': {'n': 'Jean slim', 'g': 'u'}, 'legging': {'n': 'Legging', 'g': 'f'}, 'pattes': {'n': 'Pattes d’éléphant', 'g': 'u'},
    'troue': {'n': 'Jean troué', 'g': 'u'}, 'pli': {'n': 'Pantalon à pli', 'g': 'h'}, 'corsaire': {'n': 'Pantacourt', 'g': 'u'},
    'bain': {'n': 'Short de bain', 'g': 'h'}, 'mini': {'n': 'Mini-jupe', 'g': 'f'}, 'droite': {'n': 'Jupe droite', 'g': 'f'},
    'ecossaise': {'n': 'Jupe écossaise', 'g': 'f'},
}

CHAUSSURES = {
    'talons': {'n': 'Talons', 'g': 'f'}, 'mocassins': {'n': 'Mocassins', 'g': 'u'}, 'tongs': {'n': 'Tongs', 'g': 'u'},
    'sabots': {'n': 'Sabots', 'g': 'u'}, 'santiags': {'n': 'Santiags', 'g': 'u'}, 'rollers': {'n': 'Rollers', 'g': 'u'},
}


def chapeau(nom, genre, col, ops):
    return {'n': nom, 'g': genre, 'col': col, 'ops': ops}


CHAPEAUX = {
    'foulard': chapeau('Foulard', 'f', '#d4434e', [P([[10, 22], [11, 11], [18, 5], [28, 2], [38, 5], [44, 12], [44, 20], [36, 12], [27, 11], [18, 13]], 'C', 3, 2), P([[10, 20], [3, 24], [2, 31], [8, 28], [6, 36], [13, 26]], ['C', .86], 2, 1), Q([[20, 7], [27, 5], [34, 7], [16, 11], [39, 10]], '#f4f1f8')]),
    'fleurs': chapeau('Couronne de fleurs', 'f', '#f08ab0', [L([12, 16], [20, 10], '#3f9a4c'), L([20, 10], [34, 9], '#3f9a4c'), L([34, 9], [43, 15], '#3f9a4c')]
                      + [P(e(x, y, 3.6), c, 1, 1) for x, y, c in ((13, 15, 'C'), (18, 11, '#f4f1f8'), (24, 8, 'C'), (31, 8, '#f8c83a'), (37, 10, 'C'), (42, 14, '#f4f1f8'))]
                      + [Q([[13, 15], [18, 11], [24, 8], [31, 8], [37, 10], [42, 14]], '#fff2a8')]),
    'bob': chapeau('Bob', 'u', '#b39a5e', [P([[14, 13], [17, 4], [27, 1], [37, 4], [41, 13], [27, 15]], 'C', 4, 2), P([[6, 19], [14, 11], [27, 14], [41, 11], [49, 17], [44, 20], [27, 18], [11, 21]], ['C', .84], 2, 1), L([15, 10], [40, 10], ['C', .66])]),
    'lapin': chapeau('Oreilles de lapin', 'u', '#f4f1f8', [P(e(17, -2, 4.6, 12), 'C', 2, 1), P(e(17, -2, 2, 8), '#f2a0b0', 0, 0, b=False), P(e(37, -3, 4.6, 12), 'C', 2, 1), P(e(37, -3, 2, 8), '#f2a0b0', 0, 0, b=False), L([14, 11], [41, 10], ['C', .7])]),
    'diademe': chapeau('Diadème', 'f', '#f8c83a', [P([[17, 11], [20, 6], [23, 9], [27, 3], [31, 8], [35, 5], [38, 10], [27, 8]], 'C', 1, 1, t='#8a5a14'), Q([[27, 6], [28, 6], [27, 7], [28, 7]], '#4fd0e0'), Q([[21, 8], [35, 8]], '#e0475a')]),
    'cowboy': chapeau('Cow-boy', 'u', '#8a5a3c', [P([[2, 13], [10, 11], [27, 17], [44, 11], [53, 13], [47, 19], [27, 21], [9, 19]], 'C', 3, 2), P([[16, 14], [15, 2], [21, -3], [27, 1], [33, -3], [39, 2], [39, 14], [27, 17]], 'C', 4, 2), P([[16, 10], [27, 13], [39, 10], [39, 13], [27, 16], [16, 13]], '#2e2c38', 1, 0)]),
    'marin': chapeau('Casquette de marin', 'u', '#353f66', [P([[13, 11], [12, 2], [27, -3], [43, 1], [42, 11], [27, 9]], '#f4f1f8', 4, 2), P([[13, 9], [27, 8], [42, 9], [42, 15], [27, 14], [13, 15]], 'C', 2, 1), P([[29, 14], [42, 13], [50, 17], [47, 19], [31, 17]], '#2e2c38', 1, 1), Q([[26, 11], [27, 11], [26, 12], [27, 12]], '#f8c83a')]),
    'toque': chapeau('Toque de cuisinier', 'u', '#f4f1f8', [P(e(18, -1, 9, 8), 'C', 2, 1), P(e(36, -1, 9, 8), 'C', 3, 1), P(e(27, -4, 10, 9), 'C', 3, 2), P([[15, 4], [39, 4], [40, 15], [27, 13], [14, 15]], 'C', 4, 1), L([21, 6], [21, 12], ['C', .84]), L([27, 6], [27, 11], ['C', .84]), L([33, 6], [33, 12], ['C', .84])]),
}

ACCESSOIRES = {
    'boucles': {'n': 'Boucles d’oreilles', 'g': 'f', 'ops': [P(e(14, 32, 2.4, 3), '#f8c83a', 1, 1, t='#8a5a14'), Q([[14, 29]], '#f8c83a')]},
    'fleur': {'n': 'Fleur dans les cheveux', 'g': 'f', 'ops': [P(e(x, y, 2.8), '#ff7ab0', 1, 1) for x, y in ((39, 8), (44, 11), (42, 16), (36, 15), (35, 10))] + [P(e(40, 12, 2.4), '#f8c83a', 1, 0), P([[44, 17], [50, 17], [46, 21]], '#3f9a4c', 0, 1)]},
    'badge': {'n': 'Badge', 'g': 'u', 'ops': [P(e(23, 47, 3.4), '#f8c83a', 1, 1, t='#8a5a14'), Q([[22, 47], [23, 46], [23, 47], [24, 47], [23, 48]], '#e0475a')]},
}


def gant(x, y):
    return P(e(x + .5, y + 2.5, 3.4, 3.6, 2.2), 'P', 2, 1)


OBJETS = {
    'glace': {'n': 'Glace', 'g': 'u', 'prise': 'haut', 'ops': [P([[5, 36], [14, 36], [10, 48]], '#e8bd6c', 2, 1), L([7, 38], [11, 43], '#b9893c'), L([12, 38], [9, 43], '#b9893c'), P(e(9.5, 33, 5.4, 4.6), '#f08ab0', 2, 2), P(e(9.5, 27, 4.4), '#f4ead4', 2, 1), P(e(9.5, 22.5, 1.8), '#e0475a', 0, 1), gant(8, 43)]},
    'manette': {'n': 'Manette de jeu', 'g': 'u', 'prise': 'poitrine', 'ops': [P([[18, 54], [34, 54], [37, 62], [33, 63], [30, 60], [22, 60], [19, 63], [15, 62]], '#3a3f52', 2, 1), Q([[21, 57], [22, 56], [22, 57], [22, 58], [23, 57]], '#f4f1f8'), Q([[30, 56], [31, 56]], '#e0475a'), Q([[32, 58], [33, 58]], '#5ad8ff'), gant(17, 58), gant(33, 58)]},
    'photo': {'n': 'Appareil photo', 'g': 'u', 'prise': 'poitrine', 'ops': [P([[17, 53], [33, 53], [33, 64], [17, 64]], '#2c2e3c', 3, 1), P([[20, 50], [25, 50], [26, 53], [19, 53]], '#44475c', 0, 1), P(e(26, 58.5, 4.2), '#c8ccda', 1, 1), P(e(26, 58.5, 2.4), '#27407a', 0, 1, b=False), Q([[31, 55], [30, 55]], '#ffe27a'), gant(17, 59)]},
    'doudou': {'n': 'Nounours', 'g': 'u', 'prise': 'poitrine', 'ops': [P(e(26, 60, 6, 6), '#c08a54', 3, 1), P(e(21.5, 46.5, 2.4), '#c08a54', 0, 1), P(e(30.5, 46.5, 2.4), '#c08a54', 0, 1), P(e(26, 51, 5.6, 5), '#c08a54', 2, 1), P(e(26, 53, 2.8, 2.2), '#f2d9a4', 0, 0, b=False), Q([[23, 49], [28, 49], [26, 52], [27, 52]], '#2a1a1e'), P(e(20, 58, 2.6, 3), '#c08a54', 0, 1), P(e(32, 58, 2.6, 3), '#c08a54', 1, 1), gant(19, 61)]},
}

# Les choix d'avant : qui les voit. Ce qui n'est pas écrit ici est proposé aux deux.
GENRES = {
    'f': {'cheveux': ['carre', 'carrefrange', 'frangelong', 'ondule', 'haute', 'couettes', 'tresses', 'natte', 'chignon', 'chignonhaut', 'macarons'], 'haut': ['robe', 'fleurs', 'soiree'], 'bas': ['jupe', 'plissee', 'longue', 'tutu'], 'chauss': ['ballerines'], 'chapeau': ['noeud'], 'acc': ['collier']},
    'h': {'cheveux': ['raie', 'brosse', 'banane', 'chauve', 'couronne'], 'haut': ['costume', 'gilet'], 'acc': ['cravate']},
}

PEAUX = ['#ffeee0', '#ffe0c6', '#fbd3b0', '#f7c8a2', '#eeb18a', '#e5a67a', '#dc9a70', '#c07f52', '#a06238', '#7c4a2c', '#57321f', '#3f2316']
CCOLS = [['Noir', '#2c2630'], ['Brun foncé', '#4a2c20'], ['Brun', '#6b4226'], ['Châtain', '#94603a'], ['Roux', '#c85a2c'], ['Auburn', '#8c3428'], ['Blond foncé', '#c4903c'], ['Blond', '#e8b84e'], ['Platine', '#f4e2a4'], ['Gris', '#a8a4b4'], ['Blanc', '#eceaf2'],
         ['Chocolat', '#35201a'], ['Acajou', '#6e2a22'], ['Cuivré', '#b8481e'], ['Caramel', '#b06a30'], ['Miel', '#d89a48'], ['Blond cendré', '#cbb88a'], ['Gris foncé', '#6c6878'], ['Argenté', '#cfcbd8'],
         ['Bleu', '#3f7fd0'], ['Bleu nuit', '#2a3a78'], ['Bleu ciel', '#70c4f0'], ['Turquoise', '#30b8b0'], ['Vert', '#3fa878'], ['Vert pomme', '#8cc838'], ['Violet', '#8a5cc8'], ['Lavande', '#b49ae8'], ['Mauve', '#a86aa0'], ['Rose', '#e86aa8'], ['Rose pâle', '#f4a8c8'], ['Fuchsia', '#d83a90'], ['Rouge', '#d0303c'], ['Bordeaux', '#7a1f3a'], ['Orange', '#f08028']]
# les onze premières sont les couleurs naturelles
YCOLS = ['#3a2418', '#7a4a20', '#3f8f5c', '#3f6fb4', '#6a5a9a', '#808a98', '#c48a20', '#2c2630', '#9a6a2a', '#2f7f6a', '#4fa8e0', '#8cae4a', '#b04a8a']
TISSUS = ['#d4434e', '#e8703c', '#f2bd47', '#8cbf45', '#3f9a62', '#3fa894', '#4a96d8', '#3f66a8', '#353f66', '#7a55b0', '#cc5f86', '#f08ab0', '#8a5a3c', '#b39a5e', '#e8e4ee', '#8a8a98', '#2e2c38',
          '#a8222e', '#f26a5a', '#f29a2e', '#ffd34a', '#ffee9a', '#c8e070', '#5fbf5a', '#1f6a48', '#64632f', '#8ae0c0', '#2f7f8c', '#5ad8ff', '#9ac8f4', '#2a52c4', '#1f2448', '#4a2a7a', '#a878e0', '#d0b0f4',
          '#d83a90', '#ff9ac0', '#f8c8d8', '#7a1f3a', '#5a3820', '#c98a4f', '#e9dfc4', '#ffffff', '#c8ccda', '#5c5a6c', '#44475c', '#16141c']


def tout():
    return {'CHEVEUX': CHEVEUX, 'HAUTS': HAUTS, 'BAS': BAS, 'CHAUSSURES': CHAUSSURES, 'CHAPEAUX': CHAPEAUX, 'ACCESSOIRES': ACCESSOIRES, 'OBJETS': OBJETS,
            'GENRES': GENRES, 'PEAUX': PEAUX, 'CCOLS': CCOLS, 'YCOLS': YCOLS, 'TISSUS': TISSUS}


if __name__ == '__main__':
    sortie = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'avatar-ajouts.js')
    with open(sortie, 'w', encoding='utf-8') as f:
        f.write("'use strict';\n// Fabriqué par « python3 build/salon/ajouts.py » : ne pas modifier à la main.\n(() => {\n  const AJOUTS = "
                + json.dumps(tout(), ensure_ascii=False, separators=(',', ':'))
                + ";\n  if (typeof module !== 'undefined') module.exports = AJOUTS;\n  else window.AVATAR_AJOUTS = AJOUTS;\n})();\n")
    print(os.path.normpath(sortie), os.path.getsize(sortie), 'octets')
