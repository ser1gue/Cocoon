'use strict';
/* Les fêtes du calendrier français. Une ligne par mois, un prénom par jour (plusieurs séparés par une virgule).
   « node build/fetes.js » recopie ce calendrier dans la migration du serveur, pour le robot. */
(() => {
  const CALENDRIER = [
    'Marie|Basile|Geneviève|Odilon|Édouard|Mélaine|Raymond|Lucien|Alix|Guillaume|Paulin|Tatiana|Yvette|Nina|Rémi|Marcel|Roseline|Prisca|Marius|Sébastien|Agnès|Vincent|Barnard|François de Sales|Paul (conversion)|Paule|Angèle|Thomas d’Aquin|Gildas|Martine|Marcelle',
    'Ella|Théophane|Blaise|Véronique|Agathe|Gaston|Eugénie|Jacqueline|Apolline|Arnaud|Notre-Dame de Lourdes|Félix|Béatrice|Valentin|Claude|Julienne|Alexis|Bernadette|Gabin|Aimée|Damien (Pierre)|Isabelle|Lazare|Modeste|Roméo|Nestor|Honorine|Romain|Auguste',
    'Aubin|Charles le Bon|Guénolé|Casimir|Olive|Colette|Félicité|Jean de Dieu|Françoise|Vivien|Rosine|Justine|Rodrigue|Mathilde|Louise|Bénédicte|Patrick|Cyrille|Joseph|Herbert|Clémence|Léa|Victorien|Catherine de Suède|Humbert|Larissa|Habib|Gontran|Gwladys|Amédée|Benjamin',
    'Hugues|Sandrine|Richard|Isidore|Irène|Marcellin|Jean-Baptiste de la Salle|Julie|Gautier|Fulbert|Stanislas|Jules|Ida|Maxime|Paterne|Benoît-Joseph|Étienne Harding|Parfait|Emma|Odette|Anselme|Alexandre|Georges|Fidèle|Marc|Alida|Zita|Valérie|Catherine de Sienne|Robert',
    'Joseph travailleur|Boris|Philippe,Jacques le Mineur|Sylvain|Judith|Prudence|Gisèle|Désiré|Pacôme|Solange|Estelle|Achille|Rolande|Matthias|Denise|Honoré|Pascal|Éric|Yves|Bernardin|Constantin|Émile|Didier|Donatien|Sophie|Bérenger|Augustin de Cantorbéry|Germain|Aymar|Ferdinand,Jeanne|Perrine',
    'Justin|Blandine|Kévin|Clotilde|Igor|Norbert|Gilbert|Médard|Diane|Landry|Barnabé|Guy|Antoine|Élisée|Germaine|Aurélien|Hervé|Léonce|Romuald|Silvère|Rodolphe|Alban|Audrey|Jean-Baptiste|Prosper|Anthelme|Fernand|Irénée|Pierre,Paul|Martial',
    'Thierry|Martinien|Thomas|Florent|Antoine-Marie|Mariette|Raoul|Thibault|Amandine|Ulrich|Benoît|Olivier|Henri,Joël|Camille|Donald|Elvire|Charlotte|Frédéric|Arsène|Marina|Victor|Marie-Madeleine|Brigitte|Christine|Jacques|Anne,Joachim|Nathalie|Samson|Marthe|Juliette|Ignace',
    'Alphonse|Julien|Lydie|Jean-Marie|Abel|Octavien|Gaétan|Dominique|Amour|Laurent|Claire|Clarisse|Hippolyte|Évrard|Marie|Armel|Hyacinthe|Hélène|Jean-Eudes|Bernard|Christophe|Fabrice|Rose|Barthélemy|Louis|Natacha|Monique|Augustin|Sabine|Fiacre|Aristide',
    'Gilles|Ingrid|Grégoire|Rosalie|Raïssa|Bertrand|Reine|Adrien|Alain|Inès|Adelphe|Apollinaire|Aimé|Materne|Roland|Édith|Renaud|Nadège|Émilie|Davy|Matthieu|Maurice|Constant|Thècle|Hermann|Côme,Damien|Vincent de Paul|Venceslas|Michel,Gabriel,Raphaël|Jérôme',
    'Thérèse|Léger|Gérard|François|Fleur|Bruno|Serge|Pélagie|Denis|Ghislain|Firmin|Wilfried|Géraud|Juste|Aurélie|Edwige|Baudouin|Luc|René|Adeline|Céline|Élodie|Jean de Capistran|Florentin|Enguerran|Dimitri|Émeline|Simon,Jude|Narcisse|Bienvenue|Quentin',
    'Toussaint|Défunts|Hubert|Charles|Sylvie|Bertille|Carine|Geoffroy|Théodore|Léon|Martin|Christian|Brice|Sidoine|Albert|Marguerite|Élisabeth|Aude|Tanguy|Edmond|Présentation de Marie|Cécile|Clément|Flora|Catherine|Delphine|Séverin|Jacques de la Marche|Saturnin|André',
    'Florence,Éloi|Viviane|Xavier|Barbara|Gérald|Nicolas|Ambroise|Elfie|Pierre Fourier|Romaric|Daniel|Chantal|Lucie|Odile|Ninon|Alice|Gaël|Gatien|Urbain|Théophile|Pierre Canisius|Françoise-Xavière|Armand|Adèle|Emmanuel|Étienne|Jean l’Évangéliste|Innocents|David|Roger|Sylvestre,Mélanie',
  ];
  // Les prénoms qui se fêtent le même jour qu'un autre : « prénom » : [mois, jour].
  const VARIANTES = {
    Jean: [6, 24], Yann: [6, 24], Yoann: [6, 24], Johan: [6, 24], Pierre: [6, 29], Manon: [8, 15], Marion: [8, 15], Maryse: [8, 15], Myriam: [8, 15],
    Clara: [8, 11], Laure: [8, 10], Laura: [8, 10], Laurence: [8, 10], Stéphane: [12, 26], Stéphanie: [12, 26], Mathieu: [9, 21], Mathéo: [9, 21], Matteo: [9, 21],
    Lucas: [10, 18], Hugo: [4, 1], Michèle: [9, 29], Michelle: [9, 29], Gabrielle: [9, 29], Caroline: [7, 17], Margaux: [11, 16], Margot: [11, 16], Nathan: [8, 24],
    Anaïs: [7, 26], Anna: [7, 26], Annie: [7, 26], Anthony: [6, 13], Théo: [12, 20], Tom: [7, 3], Alexandra: [4, 22], Pauline: [1, 26], Sandra: [4, 2], Josiane: [3, 19],
    Josette: [3, 19], Suzanne: [8, 11], Ginette: [1, 3], Paulette: [1, 26], Simone: [10, 28], Nicole: [3, 6], Danielle: [12, 11], Joëlle: [7, 13], Christelle: [7, 24],
    Christiane: [7, 24], Andrée: [11, 30], Renée: [10, 19], Yvonne: [5, 19], Pascale: [5, 17], Patricia: [3, 17], Raymonde: [1, 7], Enzo: [7, 13], Léo: [11, 10],
    Jérémy: [5, 1], Jérémie: [5, 1], Cédric: [1, 7], Virginie: [1, 7], Arthur: [11, 15], Florian: [5, 4], Valentine: [2, 14], Corinne: [5, 18], Séverine: [11, 27],
    Maximilien: [8, 14], Mélissa: [12, 31], Loïc: [8, 25], Gaëlle: [12, 17], Gwenaël: [11, 3], Erwan: [5, 19], Sébastienne: [1, 20], Fabien: [1, 20], Fabienne: [1, 20],
  };
  const sansAccent = (t) => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  // « prénom sans accent » → « mois-jour »
  const JOURS = new Map();
  CALENDRIER.forEach((mois, m) => mois.split('|').forEach((jour, j) => {
    for (const nom of jour.split(',')) if (!nom.includes(' ') && !JOURS.has(sansAccent(nom))) JOURS.set(sansAccent(nom), [m + 1, j + 1]);
  }));
  for (const [nom, jour] of Object.entries(VARIANTES)) JOURS.set(sansAccent(nom), jour);
  // Les petits noms de famille ne sont pas des prénoms : « Papy Jacques » fête la Saint-Jacques.
  const SURNOMS = new Set(['papy', 'papi', 'mamie', 'mamy', 'meme', 'pepe', 'tata', 'tonton', 'maman', 'papa', 'oncle', 'tante', 'papou', 'mamou', 'grand-mere', 'grand-pere']);
  // Le jour de fête d'une personne : on regarde son prénom (« Prénom et nom », sinon son pseudo). [mois, jour] ou null.
  function jourDeFete(nomComplet, pseudo) {
    for (const texte of [nomComplet, pseudo]) {
      const mot = sansAccent(texte || '').split(/\s+/).find((w) => w && !SURNOMS.has(w));
      if (!mot) continue;
      const jour = JOURS.get(mot) || JOURS.get(mot.split('-')[0]);
      if (jour) return jour;
    }
    return null;
  }
  const Fetes = { CALENDRIER, VARIANTES, JOURS, SURNOMS, sansAccent, jourDeFete };
  if (typeof module !== 'undefined') module.exports = Fetes;
  else window.Fetes = Fetes;
})();
