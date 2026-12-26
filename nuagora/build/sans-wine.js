// electron-builder sait extraire le désinstalleur Windows sans wine, mais ne l'active que sur Mac.
// Ce réglage active la même méthode sous Linux.
require('app-builder-lib/out/util/macosVersion').isMacOsCatalina = () => true;
