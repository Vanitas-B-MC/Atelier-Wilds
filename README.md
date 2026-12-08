# Atelier de builds — Monster Hunter Wilds

Planificateur de builds pour **Monster Hunter Wilds**, en HTML/CSS/JS sans framework.
Les données (armes, armures, talents, joyaux, talismans) viennent de l'API publique [wilds.mhdb.io](https://docs.wilds.mhdb.io).

## Fonctionnalités

- **Build** : arme + 5 pièces d'armure + talisman, avec un joyau par emplacement
- **Talents** : total des niveaux (plafonnés au maximum), description de chaque niveau, bonus de set et de groupe
- **Défense** : défense de base/max et résistances élémentaires
- **Calculateur de dégâts** : attaque affichée, affinité, brut effectif (EFR), élément effectif, conditions à cocher (point faible, monstre enragé…)
- **Dégâts par attaque** : tableau de toutes les attaques du type d'arme (valeurs de mouvement de l'API), fioles pour l'arc, tableau des munitions (par tir et par chargeur) pour les fusarbalètes
- **Recherche auto** : on choisit les talents voulus, l'outil teste les combinaisons d'armures et place les joyaux lui-même
- **Mes builds** : sauvegarde dans le navigateur, partage par lien (`#b=...`) et import d'un code
- **Deux thèmes** : Wilds (sable/ocre) et néon cyberpunk, avec un bouton pour passer de l'un à l'autre
- Données en **français** si l'API les fournit, sinon bascule automatique en anglais

## Structure

```
index.html
css/style.css     thèmes et mise en page (responsive)
js/effects.js     effets offensifs des talents (valeurs modifiables)
js/data.js        chargement de l'API + cache local
js/calc.js        talents, défense, dégâts, encodage des builds
js/search.js      recherche automatique de builds
js/app.js         interface
```

## Lancer le projet

C'est un site statique : il suffit d'ouvrir `index.html`, ou de le publier avec **GitHub Pages**
(Settings → Pages → branche `main`, dossier `/root`).

## À savoir

- Les valeurs de talents dans `js/effects.js` sont **indicatives** : on les corrige directement dans ce fichier.
- Le calcul est une estimation : il ne prend pas en compte les buffs d'objets, la nourriture ni le plafond d'élément.
- La recherche garde les meilleures pièces par emplacement. Elle peut donc rater une combinaison très atypique.

Projet fan non officiel. Monster Hunter est une marque de Capcom.
