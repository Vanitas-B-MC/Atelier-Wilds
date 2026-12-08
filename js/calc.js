/*
 * Calculs : talents cumulés, défense, dégâts, encodage des builds.
 */
window.MHP = window.MHP || {};
(function (M) {
  M.ARMOR_KINDS = ['head', 'chest', 'arms', 'waist', 'legs'];

  M.emptyBuild = () => ({
    weapon: null,
    armor: { head: null, chest: null, arms: null, waist: null, legs: null },
    charm: null,
    decos: { weapon: [], head: [], chest: [], arms: [], waist: [], legs: [] },
  });

  M.computeSkills = function (db, b) {
    const lv = new Map();
    const add = (sk) => { for (const s of sk) lv.set(s.id, (lv.get(s.id) || 0) + s.level); };

    const w = db.weaponById.get(b.weapon);
    if (w) add(w._sk);

    const counts = new Map();
    const info = new Map();
    for (const k of M.ARMOR_KINDS) {
      const a = db.armorById.get(b.armor[k]);
      if (!a) continue;
      add(a._sk);
      for (const bn of a._bonus) {
        counts.set(bn.key, (counts.get(bn.key) || 0) + 1);
        info.set(bn.key, bn);
      }
    }
    const c = db.charmRankById.get(b.charm);
    if (c) add(c._sk);
    for (const key of Object.keys(b.decos || {})) {
      for (const id of b.decos[key] || []) {
        const d = db.decoById.get(id);
        if (d) add(d._sk);
      }
    }

    const bonuses = [];
    for (const [key, count] of counts) {
      const bn = info.get(key);
      let best = null;
      for (const r of bn.ranks) if (count >= r.pieces && (!best || r.level > best.level)) best = r;
      const nextRank = bn.ranks.filter((r) => r.pieces > count).sort((x, y) => x.pieces - y.pieces)[0];
      const skillId = best ? best.skillId : bn.skillId;
      if (best) lv.set(skillId, Math.max(lv.get(skillId) || 0, best.level));
      bonuses.push({ key, count, skillId, level: best ? best.level : 0, next: nextRank ? nextRank.pieces : null, group: key[0] === 'g' });
    }

    const levels = new Map();
    for (const [id, raw] of lv) {
      const s = db.skillById.get(id);
      levels.set(id, { raw, level: s && s.max ? Math.min(raw, s.max) : raw });
    }
    return { levels, bonuses };
  };

  M.computeDefense = function (db, b) {
    const res = { base: 0, max: 0, fire: 0, water: 0, ice: 0, thunder: 0, dragon: 0 };
    for (const k of M.ARMOR_KINDS) {
      const a = db.armorById.get(b.armor[k]);
      if (!a) continue;
      res.base += a.defense.base || 0;
      res.max += a.defense.max || 0;
      for (const e of ['fire', 'water', 'ice', 'thunder', 'dragon']) res[e] += (a.resistances && a.resistances[e]) || 0;
    }
    const w = db.weaponById.get(b.weapon);
    if (w && w.defenseBonus) { res.base += w.defenseBonus; res.max += w.defenseBonus; }
    return res;
  };

  // Couleurs de tranchant disponibles sur l'arme (null pour arcs et fusarbalètes)
  M.sharpColors = function (w) {
    if (!w || !w.sharpness) return null;
    return M.SHARP_ORDER.filter((c) => (w.sharpness[c] || 0) > 0);
  };

  M.computeDamage = function (db, b, skills, opts) {
    const w = db.weaponById.get(b.weapon);
    if (!w || !w.damage || !w.damage.raw) return null;

    const level = (name) => {
      const id = db.idByEn.get(name);
      const e = id != null ? skills.levels.get(id) : null;
      return e ? e.level : 0;
    };
    const el = (w.specials || []).find((s) => s.kind === 'element' && !s.hidden);

    let flat = 0, pct = 0, aff = w.affinity || 0, critMult = 1.25;
    let elemFlat = 0, elemPct = 0, critElem = 1;
    const applied = [];
    const usedConds = new Set();

    for (const [name, list] of Object.entries(M.EFFECTS)) {
      const lvl = level(name);
      if (!lvl) continue;
      for (const e of list) {
        if (e.elem && (!el || el.element !== e.elem)) continue;
        if (e.critElem && !el) continue; // sans élément, le talent ne change rien
        if (e.cond) usedConds.add(e.cond);
        if (e.cond && !opts.conds.has(e.cond)) continue;
        const at = (arr) => (arr ? arr[Math.min(lvl - 1, arr.length - 1)] : 0);
        flat += at(e.flat) || 0;
        pct += at(e.pct) || 0;
        aff += at(e.aff) || 0;
        if (e.critMult) critMult = at(e.critMult);
        elemFlat += at(e.elemFlat) || 0;
        elemPct += at(e.elemPct) || 0;
        if (e.critElem) critElem = at(e.critElem);
        const sid = db.idByEn.get(name);
        const label = `${(db.skillById.get(sid) || { name }).name} ${lvl}`;
        if (!applied.includes(label)) applied.push(label);
      }
    }

    const bloat = w.damage.display / w.damage.raw || 1;
    const trueAtk = w.damage.raw * (1 + pct) + flat;
    const a = Math.max(-100, Math.min(100, aff)) / 100;
    const critExp = a >= 0 ? 1 + a * (critMult - 1) : 1 + a * 0.25; // critique négatif = x0,75
    const colors = M.sharpColors(w);
    const sharp = colors ? (opts.sharp && colors.includes(opts.sharp) ? opts.sharp : colors[colors.length - 1]) : null;
    const sr = sharp ? M.SHARP_RAW[sharp] : 1;
    const se = sharp ? M.SHARP_ELEM[sharp] : 1;
    const efr = trueAtk * critExp * sr;

    let element = null;
    let efe = 0;
    if (el && el.damage && el.damage.raw) {
      const eb = el.damage.display / el.damage.raw || 10;
      const eTrue = el.damage.raw * (1 + elemPct) + elemFlat / eb;
      const critE = a > 0 ? 1 + a * (critElem - 1) : 1;
      efe = eTrue * critE * se;
      element = { type: el.element, display: eTrue * eb, efe };
    }
    const hit = (efr * opts.mv) / 100 * (opts.hz / 100) + efe * (opts.ehz / 100);
    return { display: trueAtk * bloat, trueAtk, affinity: aff, critMult, sharp, efr, element, hit, applied, usedConds };
  };

  /*
   * Dégâts d'une attaque = somme de ses coups.
   * Chaque coup : brut effectif × valeur de mouvement × zone brute (× fiole) + élément effectif × zone élémentaire.
   */
  M.attackDamage = function (dmg, hits, opts, rawMult = 1, withElement = true) {
    let total = 0;
    for (const mv of hits) {
      total += dmg.efr * (mv / 100) * (opts.hz / 100) * rawMult;
      if (withElement && dmg.element) total += dmg.element.efe * (opts.ehz / 100);
    }
    return total;
  };

  // Valeurs de mouvement d'une munition : d'abord l'API, sinon l'estimation de effects.js
  M.ammoHits = function (db, w, ammo) {
    const word = M.AMMO_EN[ammo.kind];
    const list = db.motion.get(M.kindKey(w.kind)) || [];
    if (word) {
      const re = new RegExp(`${word}.*?(lv\\.?\\s*|level\\s*|\\b)${ammo.level}\\b`);
      const m = list.find((x) => x.en.includes(word) && re.test(x.en));
      if (m) return { hits: m.hits, source: 'api', name: m.name };
    }
    const est = M.AMMO[ammo.kind];
    const hits = est && est.hits.length ? est.hits[Math.min(ammo.level, est.hits.length) - 1] : null;
    return { hits: hits || [], source: hits ? 'estim' : null };
  };

  // --- Encodage du build pour le partage (#b=...) ---
  const SLOT_KEYS = ['weapon', 'head', 'chest', 'arms', 'waist', 'legs'];

  M.encodeBuild = function (b) {
    const arr = [b.weapon || 0, ...M.ARMOR_KINDS.map((k) => b.armor[k] || 0), b.charm || 0, SLOT_KEYS.map((k) => (b.decos[k] || []).map((x) => x || 0))];
    const bin = unescape(encodeURIComponent(JSON.stringify(arr)));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };

  M.decodeBuild = function (code) {
    try {
      const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
      const arr = JSON.parse(decodeURIComponent(escape(atob(b64))));
      const b = M.emptyBuild();
      b.weapon = arr[0] || null;
      M.ARMOR_KINDS.forEach((k, i) => { b.armor[k] = arr[1 + i] || null; });
      b.charm = arr[6] || null;
      SLOT_KEYS.forEach((k, i) => { b.decos[k] = ((arr[7] || [])[i] || []).map((x) => x || null); });
      return b;
    } catch (e) {
      return null;
    }
  };
})(window.MHP);
