# Cocoon
Application de bureau (Electron) + serveur Supabase.
- `src/` : l'application. `src/config.json` contient l'adresse du serveur et sa clé publique (faite pour être distribuée).
- `serveur/schema.sql` puis `serveur/0*.sql` : base et règles d'accès. `serveur/functions/famille/` : inscription et administration.
- `build/release.sh` : fabrique les versions Windows et Mac dans `dist/`.
- `.github/workflows/version.yml` : une étiquette `vX.Y.Z` publie la version Windows. Les logiciels installés la prennent tout seuls.
  Le numéro de l'étiquette doit être celui de `package.json`. Le Mac se met à jour à la main.
- `tests/server.test.js` : vérifie les droits. Uniquement sur un serveur de test vide (il crée des comptes).
Le premier compte inscrit devient l'administrateur.
