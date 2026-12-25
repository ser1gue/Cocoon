# Dessine avec le générateur d'origine (build/salon/avatar.py) les personnages demandés sur l'entrée standard.
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build', 'salon'))
import numpy as np  # noqa: E402
from avatar import avatar  # noqa: E402

for ligne in sys.stdin:
    d = json.loads(ligne)
    spec = {k: v for k, v in d['spec'].items() if v is not None}
    if d['salut']:
        spec['salut'] = True
    im, a = avatar(spec, d['pose'], d['miroir'])
    px = np.array(im)
    px[px[:, :, 3] == 0] = 0
    sys.stdout.write(json.dumps({'ax': a[0], 'ay': a[1], 'px': px.tobytes().hex()}) + '\n')
