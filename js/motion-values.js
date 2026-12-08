/*
 * Valeurs de mouvement de secours (l'API wilds.mhdb.io n'en fournit pas pour l'instant).
 *
 * ⚠ ESTIMATIONS : seules quelques valeurs sont vérifiées (Double tranchant = 18 au total,
 *   Tranchant chargé véritable à pleine puissance = 218). Les autres viennent des épisodes
 *   précédents et peuvent différer dans Wilds. Corrige-les ici dès que tu as mieux :
 *   le site utilise ce fichier tel quel.
 *
 * Format d'une attaque :
 *   name   : nom affiché
 *   damage : 'severing' (tranchant), 'blunt' (contondant) ou 'projectile'
 *   hits   : valeur de mouvement de chaque coup
 *   mode   : (lames doubles) 'normal', 'demon' ou 'arch'
 *   sure   : true si la valeur est vérifiée
 */
window.MHP = window.MHP || {};
(function (M) {
  const S = 'severing', B = 'blunt', P = 'projectile';
  const a = (name, damage, hits, extra) => ({ name, damage, hits, ...(extra || {}) });

  M.MOTION_FALLBACK = {
    'great-sword': [
      a('Coup dégainé', S, [48]),
      a('Tranchant vertical', S, [48]),
      a('Balayage', S, [36]),
      a('Tranchant chargé niv. 1', S, [65]),
      a('Tranchant chargé niv. 2', S, [90]),
      a('Tranchant chargé niv. 3', S, [110]),
      a('Tranchant chargé puissant niv. 3', S, [130]),
      a('Tranchant chargé véritable (pleine puissance)', S, [218], { sure: true }),
      a('Coup d’épaule', B, [26]),
      a('Tranchant montant', S, [52]),
    ],
    'long-sword': [
      a('Coup vertical', S, [26]),
      a('Estoc', S, [14]),
      a('Coup montant', S, [18]),
      a('Tranchant en retrait', S, [24]),
      a('Tranchant esprit I', S, [30]),
      a('Tranchant esprit II', S, [32]),
      a('Tranchant esprit III', S, [12, 14, 34]),
      a('Tranchant circulaire esprit', S, [30]),
      a('Tranchant Iai', S, [34]),
      a('Casse-heaume esprit', S, [100, 10, 10, 10, 10]),
    ],
    'sword-shield': [
      a('Coup dégainé', S, [18]),
      a('Tranchant', S, [14]),
      a('Revers', S, [13]),
      a('Tranchant rotatif', S, [24]),
      a('Coup de bouclier', B, [14]),
      a('Attaque bondissante', S, [20]),
      a('Coup plongeant', B, [20]),
      a('Combo parfait (finale)', S, [20, 25, 35]),
    ],
    'dual-blades': [
      a('Double tranchant', S, [9, 9], { mode: 'normal', sure: true }),
      a('Attaque bondissante', S, [3, 3, 5, 5], { mode: 'normal' }),
      a('Tourbillon gauche', S, [17, 7, 5], { mode: 'normal' }),
      a('Tourbillon droit', S, [15, 7, 5], { mode: 'normal' }),
      a('Double tourbillon droit', S, [19, 11, 7], { mode: 'normal' }),
      a('Coup montant', S, [8], { mode: 'normal' }),
      a('Coups du démon', S, [8, 8, 6, 6], { mode: 'demon' }),
      a('Danse des lames I', S, [6, 6, 6, 6, 6, 6], { mode: 'demon' }),
      a('Danse des lames II', S, [7, 7, 7, 7, 7, 7], { mode: 'demon' }),
      a('Danse des lames III', S, [8, 8, 8, 8, 8, 8, 8, 8, 24, 24], { mode: 'demon' }),
      a('Ruée démoniaque', S, [12, 10, 10, 10], { mode: 'demon' }),
      a('Ruée démoniaque (archidémon)', S, [10, 8, 8, 8], { mode: 'arch' }),
      a('Rafale démoniaque I', S, [5, 5, 5, 5, 5, 5], { mode: 'arch' }),
      a('Rafale démoniaque II', S, [6, 6, 6, 6, 6, 6, 6], { mode: 'arch' }),
    ],
    hammer: [
      a('Coup dégainé', B, [20]),
      a('Coup vertical', B, [20]),
      a('Écrasement I', B, [42]),
      a('Écrasement II', B, [20]),
      a('Coup montant', B, [90]),
      a('Coup chargé niv. 1', B, [15]),
      a('Coup chargé niv. 2', B, [25]),
      a('Coup chargé niv. 3', B, [15, 76]),
      a('Big Bang (finale)', B, [15, 76, 20, 20, 105]),
    ],
    'hunting-horn': [
      a('Coup gauche', B, [33]),
      a('Coup droit', B, [33]),
      a('Coup arrière', B, [45]),
      a('Double coup vertical', B, [31, 36]),
      a('Récital', B, [33, 22]),
      a('Récital puissant', B, [45, 30]),
    ],
    lance: [
      a('Estoc moyen I', S, [27]),
      a('Estoc moyen II', S, [27]),
      a('Estoc moyen III', S, [33]),
      a('Estoc haut', S, [26]),
      a('Charge (par coup)', S, [16]),
      a('Contre-estoc', S, [50]),
      a('Coup de bouclier', B, [20]),
    ],
    gunlance: [
      a('Estoc', S, [24]),
      a('Estoc montant', S, [28]),
      a('Tranchant vertical', S, [40]),
      a('Balayage', S, [30]),
    ],
    'switch-axe': [
      a('Hache : coup vertical', S, [41]),
      a('Hache : balayage', S, [24]),
      a('Hache : tranchant montant', S, [30]),
      a('Hache : tranchant fou (par coup)', S, [28]),
      a('Épée : coup vertical', S, [30]),
      a('Épée : double tranchant', S, [28, 36]),
      a('Épée : décharge élémentaire', S, [26, 10, 10, 10, 10, 80]),
    ],
    'charge-blade': [
      a('Épée : coup', S, [14]),
      a('Épée : coup montant', S, [16]),
      a('Épée : revers', S, [22]),
      a('Hache : coup montant', S, [42]),
      a('Hache : coup vertical', S, [40]),
      a('Décharge élémentaire (partie hache)', S, [17, 25]),
      a('Décharge amplifiée (partie hache)', S, [21, 30]),
    ],
    'insect-glaive': [
      a('Tranchant', S, [18]),
      a('Coup montant', S, [26]),
      a('Attaque plongeante', S, [24]),
      a('Combo renforcé', S, [16, 18, 20]),
      a('Attaque aérienne', S, [20]),
    ],
    bow: [
      a('Tir niv. 1', P, [5, 4, 4]),
      a('Tir niv. 2', P, [7, 6, 6]),
      a('Tir niv. 3', P, [9, 7, 7, 7]),
      a('Tir niv. 4', P, [10, 8, 8, 8]),
      a('Tir puissant', P, [10, 10, 10]),
      a('Coup d’arc', S, [24]),
    ],
    'light-bowgun': [
      a('Coup de crosse', B, [10]),
    ],
    'heavy-bowgun': [
      a('Coup de crosse', B, [22]),
    ],
  };
})(window.MHP);
