# Nuagora, premier essai
Une île dans les nuages où l'on marche, s'assoit et se parle en bulles. Application de bureau (Electron).

- `npm install`, puis `npm start` pour jouer, `npm test`, `npm run win` pour le fichier Windows (`dist/Nuagora-Windows.exe`).
- `npm run decor` refait l'île (Python, numpy, Pillow) : image, profondeur et sol où l'on marche, dans `src/ile/`.
- Les joueurs se retrouvent par un mot de passe commun. Ils passent par les canaux en direct du serveur Supabase de Cocoon :
  rien n'est écrit dans sa base. Il n'y a ni compte ni modération : à réserver aux proches.
- `src/avatar.js` et `src/perso.js` viennent de Cocoon, avec la marche en plus.
