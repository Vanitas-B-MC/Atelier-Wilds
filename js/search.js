/*
 * Recherche automatique : trouve des combinaisons d'armures + joyaux
 * qui atteignent les talents demandés.
 */
window.MHP = window.MHP || {};
(function (M) {
  const KINDS = ['head', 'chest', 'arms', 'waist', 'legs'];
  const TOP_PER_PART = 9; // meilleures pièces gardées par emplacement
  const MAX_RESULTS = 30;

  function decoIndex(db, kind) {
    const m = new Map();
    for (const d of db.decos) {
      if (d.kind !== kind) continue;
      for (const s of d._sk) {
        if (!m.has(s.id)) m.set(s.id, []);
        m.get(s.id).push(d);
      }
    }
    return m;
  }

  /*
   * Remplit les emplacements avec des joyaux pour combler les manques.
   * need : Map(idTalent -> niveaux manquants) ; slots : [{size, key, i}]
   * Renvoie { placed, free } ou null si impossible.
   */
  function fill(need, slots, idx) {
    need = new Map([...need].filter(([, v]) => v > 0));
    const free = slots.slice().sort((a, b) => a.size - b.size);
    const placed = [];
    for (let guard = 0; guard < 60 && need.size; guard++) {
      const maxFree = free.length ? free[free.length - 1].size : 0;
      // On traite d'abord le talent dont le plus petit joyau est le plus gros
      let pick = null;
      let pickMin = -1;
      for (const id of need.keys()) {
        const list = idx.get(id);
        if (!list) return null;
        let mn = 99;
        for (const d of list) if (d.slot < mn) mn = d.slot;
        if (mn > maxFree) return null;
        if (mn > pickMin) { pickMin = mn; pick = id; }
      }
      let best = null;
      let bestScore = -Infinity;
      for (const d of idx.get(pick)) {
        if (d.slot > maxFree) continue;
        let gain = 0;
        for (const s of d._sk) {
          const n = need.get(s.id);
          if (n) gain += Math.min(n, s.level);
        }
        const sc = gain * 10 - d.slot;
        if (sc > bestScore) { bestScore = sc; best = d; }
      }
      if (!best) return null;
      const si = free.findIndex((f) => f.size >= best.slot);
      const slot = free.splice(si, 1)[0];
      placed.push({ key: slot.key, i: slot.i, id: best.id });
      for (const s of best._sk) {
        const n = need.get(s.id);
        if (!n) continue;
        if (n - s.level > 0) need.set(s.id, n - s.level);
        else need.delete(s.id);
      }
    }
    return need.size ? null : { placed, free };
  }
  M.fillDecos = fill;

  M.searchBuilds = async function (db, targets, o) {
    const tmap = new Map(targets.map((t) => [t.id, t.level]));
    const add = (m, sk) => { for (const s of sk) m.set(s.id, (m.get(s.id) || 0) + s.level); };

    const w = o.weapon ? db.weaponById.get(o.weapon) : null;
    const c = o.charm ? db.charmRankById.get(o.charm) : null;
    const base = new Map();
    if (w) add(base, w._sk);
    if (c) add(base, c._sk);
    const wslots = w ? w.slots.map((size, i) => ({ size, key: 'weapon', i })) : [];
    const armorIdx = decoIndex(db, 'armor');
    const weaponIdx = decoIndex(db, 'weapon');

    const targetBonus = new Set();
    for (const arr of db.bonusInfo.values()) for (const bn of arr) if (tmap.has(bn.skillId)) targetBonus.add(bn.key);

    const score = (a) => {
      let s = 0;
      for (const x of a._sk) { const t = tmap.get(x.id); if (t) s += Math.min(t, x.level) * 10; }
      for (const z of a.slots) s += z * 3;
      for (const bn of a._bonus) if (targetBonus.has(bn.key)) s += 15;
      return s;
    };

    const cands = KINDS.map((k) => {
      const list = db.armor
        .filter((a) => a.kind === k && (o.rank === 'all' || a.rank === o.rank))
        .map((a) => ({ a, s: score(a) }))
        .sort((x, y) => y.s - x.s || y.a.defense.max - x.a.defense.max);
      const top = list.slice(0, TOP_PER_PART).map((x) => x.a);
      const forSets = list.filter((x) => x.a._bonus.some((bn) => targetBonus.has(bn.key))).slice(0, 4).map((x) => x.a);
      return [...new Set([...top, ...forSets])];
    });
    if (cands.some((l) => !l.length)) return { results: [], tested: 0 };

    const total = cands.reduce((p, l) => p * l.length, 1);
    let results = [];
    let tested = 0;
    const pick = new Array(5);

    const evaluate = () => {
      const lv = new Map(base);
      const counts = new Map();
      const info = new Map();
      const aslots = [];
      let def = 0;
      for (let k = 0; k < 5; k++) {
        const a = pick[k];
        add(lv, a._sk);
        for (const bn of a._bonus) { counts.set(bn.key, (counts.get(bn.key) || 0) + 1); info.set(bn.key, bn); }
        a.slots.forEach((size, i) => aslots.push({ size, key: KINDS[k], i }));
        def += a.defense.max || 0;
      }
      for (const [key, n] of counts) {
        let best = 0;
        for (const r of info.get(key).ranks) if (n >= r.pieces && r.level > best) best = r.level;
        const id = info.get(key).skillId;
        if (best) lv.set(id, Math.max(lv.get(id) || 0, best));
      }
      const needA = new Map();
      const needW = new Map();
      for (const [id, t] of tmap) {
        const have = lv.get(id) || 0;
        if (have >= t) continue;
        const sk = db.skillById.get(id);
        const kind = sk ? sk.kind : 'armor';
        if (kind === 'set' || kind === 'group') return; // ne s'obtient pas avec des joyaux
        (kind === 'weapon' ? needW : needA).set(id, t - have);
      }
      const fa = fill(needA, aslots, armorIdx);
      if (!fa) return;
      const fw = needW.size ? fill(needW, wslots, weaponIdx) : { placed: [], free: wslots };
      if (!fw) return;
      results.push({
        armor: Object.fromEntries(KINDS.map((k, j) => [k, pick[j].id])),
        placed: [...fa.placed, ...fw.placed],
        freeSlots: fa.free.map((x) => x.size).sort((x, y) => y - x),
        freeSum: fa.free.reduce((s, x) => s + x.size, 0),
        def,
      });
      if (results.length > MAX_RESULTS * 6) {
        results.sort(cmp);
        results = results.slice(0, MAX_RESULTS);
      }
    };
    const cmp = (x, y) => y.freeSum - x.freeSum || y.def - x.def;

    async function rec(i) {
      if (i === 5) {
        evaluate();
        if (++tested % 5000 === 0) {
          o.onProgress && o.onProgress(tested, total);
          await new Promise((r) => setTimeout(r, 0));
        }
        return;
      }
      for (const a of cands[i]) { pick[i] = a; await rec(i + 1); }
    }
    await rec(0);
    results.sort(cmp);
    return { results: results.slice(0, MAX_RESULTS), tested };
  };

  // Transforme un résultat en build complet (en gardant arme/talisman)
  M.resultToBuild = function (db, res, current, keepWeapon) {
    const b = M.emptyBuild();
    b.weapon = current.weapon;
    b.charm = current.charm;
    b.armor = { ...res.armor };
    for (const k of KINDS) b.decos[k] = db.armorById.get(res.armor[k]).slots.map(() => null);
    const w = db.weaponById.get(b.weapon);
    b.decos.weapon = keepWeapon ? (w ? w.slots.map(() => null) : []) : (current.decos.weapon || []).slice();
    for (const p of res.placed) b.decos[p.key][p.i] = p.id;
    return b;
  };
})(window.MHP);
