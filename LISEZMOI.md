# Logiciel Familial
Application de bureau (Electron) + serveur Supabase.
- `src/` : l'application. `src/config.json` contient l'adresse du serveur et sa clé publique.
- `serveur/schema.sql` : base et règles d'accès. `serveur/functions/famille/` : inscription et administration.
- `build/release.sh` : fabrique les versions Windows et Mac dans `dist/`.
- `tests/server.test.js` : vérifie les droits. Uniquement sur un serveur de test vide (il crée des comptes).
Le premier compte inscrit devient l'administrateur.
