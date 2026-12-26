# Fabrique les deux salles du chalet pour l'application :
#   src/salon/accueil.png, plage.png        le décor de chaque salle, sans personne
#   src/salon/accueil-plans.png, ...        la profondeur de chaque pixel, pour passer derrière les meubles
#   src/salon/places.js                     les places, la porte, les activités annoncées
# Lancer : python3 build/salon/chalet/genere.py   (python3 avec numpy et Pillow)
import json
import os
import subprocess
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.normpath(os.path.join(ICI, '..', '..', '..', 'src', 'salon'))

salles = {}
for nom in ('accueil', 'plage'):
    subprocess.run([sys.executable, os.path.join(ICI, f'{nom}.py'), SORTIE], check=True)
    chemin = os.path.join(SORTIE, f'{nom}.json')
    with open(chemin, encoding='utf-8') as f:
        salles[nom] = json.load(f)
    os.remove(chemin)

with open(os.path.join(SORTIE, 'places.js'), 'w', encoding='utf-8') as f:
    f.write("'use strict';\n// Fabriqué par build/salon/chalet/genere.py.\nwindow.SALLES = "
            + json.dumps(salles, ensure_ascii=False, separators=(',', ':')) + ';\n')
print({nom: len(s['places']) for nom, s in salles.items()}, 'places')
