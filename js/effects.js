/*
 * Effets offensifs des talents utilisés par le calculateur de dégâts.
 * Clé = nom ANGLAIS du talent (l'API est toujours interrogée en anglais pour faire le lien).
 * Chaque tableau donne la valeur par niveau (index 0 = niveau 1).
 *
 * ⚠ Valeurs indicatives : vérifie-les et corrige-les ici si besoin, tout le calcul se met à jour.
 *   flat     : attaque brute ajoutée (valeur "vraie", avant multiplicateur d'arme)
 *   pct      : bonus d'attaque en pourcentage (0.04 = +4 %)
 *   aff      : affinité ajoutée (en %)
 *   critMult : multiplicateur des coups critiques (remplace 1.25)
 *   elem     : ne s'applique qu'à cet élément
 *   elemFlat : élément ajouté (valeur affichée en jeu)
 *   elemPct  : bonus d'élément en pourcentage
 *   critElem : multiplicateur de l'élément sur coup critique
 *   cond     : condition à cocher dans le calculateur
 */
window.MHP = window.MHP || {};
(function (M) {
  const elemSkill = (elem) => [{ elem, elemFlat: [40, 50, 60], elemPct: [0, 0.1, 0.2] }];

  M.EFFECTS = {
    'Attack Boost': [{ flat: [3, 5, 7, 8, 9], pct: [0, 0, 0, 0.02, 0.04] }],
    'Critical Eye': [{ aff: [4, 8, 12, 16, 20] }],
    'Critical Boost': [{ critMult: [1.28, 1.31, 1.34, 1.37, 1.4] }],
    'Weakness Exploit': [
      { cond: 'weak', aff: [5, 10, 15] },
      { cond: 'wound', aff: [3, 5, 10] },
    ],
    'Agitator': [{ cond: 'enraged', flat: [4, 8, 12, 16, 20], aff: [3, 5, 7, 10, 15] }],
    'Maximum Might': [{ cond: 'stamina', aff: [10, 20, 30] }],
    'Latent Power': [{ cond: 'latent', aff: [10, 20, 30, 40, 50] }],
    'Peak Performance': [{ cond: 'fullhp', flat: [3, 6, 10, 15, 20] }],
    'Resentment': [{ cond: 'redhp', flat: [5, 10, 15, 20, 25] }],
    'Counterstrike': [{ cond: 'counter', flat: [10, 15, 25] }],
    'Critical Element': [{ critElem: [1.05, 1.1, 1.15] }],
    'Fire Attack': elemSkill('fire'),
    'Water Attack': elemSkill('water'),
    'Ice Attack': elemSkill('ice'),
    'Thunder Attack': elemSkill('thunder'),
    'Dragon Attack': elemSkill('dragon'),
  };

  M.CONDITIONS = {
    weak: 'Coup sur point faible',
    wound: 'Coup sur une blessure',
    enraged: 'Monstre enragé',
    stamina: 'Endurance pleine',
    latent: 'Latent Power déclenché',
    fullhp: 'PV au maximum',
    redhp: 'PV dans le rouge',
    counter: 'Contre-attaque déclenchée',
  };

  /*
   * Fioles d'arc : multiplicateur sur le brut des flèches (projectiles).
   * ⚠ Valeurs indicatives, à vérifier.
   */
  M.COATINGS = {
    'close-range': { label: 'Fiole courte portée', raw: 1.2 },
    power: { label: 'Fiole de puissance', raw: 1.15 },
    pierce: { label: 'Fiole de perforation', raw: 1.0 },
    paralysis: { label: 'Fiole de paralysie', raw: 1.0 },
    poison: { label: 'Fiole de poison', raw: 1.0 },
    sleep: { label: 'Fiole de sommeil', raw: 1.0 },
    blast: { label: 'Fiole explosive', raw: 1.0 },
    exhaust: { label: 'Fiole d’épuisement', raw: 1.0 },
  };

  /*
   * Munitions de fusarbalète : valeur de mouvement par impact, par niveau (index 0 = Niv. 1).
   * Utilisées seulement si l'API ne fournit pas la valeur de la munition.
   * ⚠ Estimations à vérifier : corrige-les ici.
   */
  M.AMMO = {
    normal: { label: 'Normale', hits: [[10], [18], [25]] },
    pierce: { label: 'Perforante', hits: [[7, 7, 7], [7, 7, 7, 7], [7, 7, 7, 7, 7]] },
    spread: { label: 'Dispersion', hits: [[6, 6, 6, 6, 6], [7, 7, 7, 7, 7], [8, 8, 8, 8, 8]] },
    slicing: { label: 'Tranchante', hits: [[10, 5, 5, 5], [10, 5, 5, 5, 5, 5]] },
    sticky: { label: 'Collante', hits: [[12], [16], [20]] },
    cluster: { label: 'Bombe à fragmentation', hits: [[8], [8], [8]] },
    wyvern: { label: 'Wyverne', hits: [] },
    flaming: { label: 'Incendiaire', hits: [[5], [5], [5]], elem: 'fire' },
    water: { label: 'Aquatique', hits: [[5], [5], [5]], elem: 'water' },
    freeze: { label: 'Gel', hits: [[5], [5], [5]], elem: 'ice' },
    thunder: { label: 'Foudre', hits: [[5], [5], [5]], elem: 'thunder' },
    dragon: { label: 'Dragon', hits: [[5], [5], [5]], elem: 'dragon' },
    poison: { label: 'Poison', hits: [[10], [10], [10]] },
    paralysis: { label: 'Paralysie', hits: [[10], [10], [10]] },
    sleep: { label: 'Sommeil', hits: [[1], [1], [1]] },
    exhaust: { label: 'Épuisement', hits: [[10], [10], [10]] },
    recover: { label: 'Soin', hits: [] },
    demon: { label: 'Démon', hits: [] },
    armor: { label: 'Armure', hits: [] },
    tranq: { label: 'Tranquillisante', hits: [] },
  };
  // Mot anglais utilisé pour retrouver la munition dans les noms d'attaques de l'API
  M.AMMO_EN = { normal: 'normal', pierce: 'pierce', spread: 'spread', slicing: 'slicing', sticky: 'sticky', cluster: 'cluster', flaming: 'flaming', water: 'water', freeze: 'freeze', thunder: 'thunder', dragon: 'dragon', poison: 'poison', paralysis: 'paralysis', sleep: 'sleep', exhaust: 'exhaust' };

  // Multiplicateurs de tranchant (brut / élément)
  M.SHARP_RAW = { red: 0.5, orange: 0.75, yellow: 1.0, green: 1.05, blue: 1.2, white: 1.32, purple: 1.39 };
  M.SHARP_ELEM = { red: 0.25, orange: 0.5, yellow: 0.75, green: 1.0, blue: 1.0625, white: 1.15, purple: 1.25 };
  M.SHARP_ORDER = ['red', 'orange', 'yellow', 'green', 'blue', 'white', 'purple'];
})(window.MHP);
