/*
 * Chargement des données depuis l'API https://wilds.mhdb.io
 * puis préparation (index par id, talents normalisés, bonus de set/groupe).
 */
window.MHP = window.MHP || {};
(function (M) {
  const BASE = 'https://wilds.mhdb.io';
  const CACHE_KEY = 'mhp-cache-v2';

  // Projections : on ne récupère que les champs utiles (plus léger)
  const PROJ = {
    weapons: { id: true, name: true, kind: true, rarity: true, damage: true, specials: true, sharpness: true, handicraft: true, skills: true, affinity: true, slots: true, defenseBonus: true, elderseal: true, ammo: true, specialAmmo: true, coatings: true, phial: true, shell: true, shellLevel: true, kinsectLevel: true },
    armor: { id: true, name: true, kind: true, rank: true, rarity: true, defense: true, resistances: true, slots: true, skills: true, armorSet: true },
    'armor/sets': { id: true, name: true, bonus: true, groupBonus: true },
    skills: { id: true, name: true, kind: true, description: true, ranks: true },
    decorations: { id: true, name: true, slot: true, rarity: true, kind: true, skills: true },
    charms: { id: true, ranks: true },
    'motion-values': { id: true, name: true, weapon: true, damage: true, hits: true, stun: true, exhaust: true },
  };

  // Un SkillRank contient un "skill" qui est soit un objet {id,...}, soit directement un id
  const rankSkillId = (r) => (r && r.skill && typeof r.skill === 'object' ? r.skill.id : r ? r.skill : null);
  const norm = (ranks) => (ranks || []).map((r) => ({ id: rankSkillId(r), level: r.level || 0 })).filter((x) => x.id != null);
  M.rankSkillId = rankSkillId;

  // Normalise un type ("DualBlades", "dual_blades", {kind:"dual-blades"}…) en "dual-blades"
  M.kindKey = (k) => {
    if (k && typeof k === 'object') k = k.kind || k.id || k.name;
    if (k == null) return '';
    return String(k).replace(/([a-z])([A-Z])/g, '$1-$2').replace(/[\s_&]+/g, '-').replace(/-+/g, '-').toLowerCase();
  };
  M.normRanks = norm;

  const url = (locale, path, p) => `${BASE}/${locale}/${path}` + (p ? `?p=${encodeURIComponent(JSON.stringify(p))}` : '');

  async function getJSON(u) {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`HTTP ${r.status} sur ${u}`);
    return r.json();
  }

  async function fetchAll(locale, progress) {
    const keys = Object.keys(PROJ);
    const total = keys.length + 1;
    let done = 0;
    const out = {};
    await Promise.all(
      keys.map(async (k) => {
        try {
          out[k] = await getJSON(url(locale, k, PROJ[k]));
        } catch (e) {
          if (k !== 'motion-values') throw e;
          out[k] = []; // les valeurs de mouvement sont un bonus : le reste marche sans
        }
        progress && progress(++done, total);
      })
    );
    out.enSkills = locale === 'en' ? out.skills.map((s) => ({ id: s.id, name: s.name })) : await getJSON(url('en', 'skills', { id: true, name: true }));
    // Noms anglais des attaques, pour reconnaître les munitions de fusarbalète
    try {
      out.enMotion = locale === 'en' ? out['motion-values'].map((m) => ({ id: m.id, name: m.name })) : await getJSON(url('en', 'motion-values', { id: true, name: true }));
    } catch (e) { out.enMotion = []; }
    progress && progress(total, total);
    return out;
  }

  // Si plus de la moitié des noms sont vides, la langue n'est pas traduite
  const looksUntranslated = (raw) => {
    const s = raw.skills || [];
    return !s.length || s.filter((x) => !x.name).length > s.length / 2;
  };

  function prepare(raw, locale) {
    const nm = (o) => o.name || `#${o.id}`;
    const db = { locale };
    const byId = (arr) => new Map(arr.map((x) => [x.id, x]));

    db.skills = (raw.skills || [])
      .map((s) => ({ ...s, name: nm(s), max: Math.max(0, ...(s.ranks || []).map((r) => r.level || 0)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    db.skillById = byId(db.skills);
    db.idByEn = new Map((raw.enSkills || []).filter((s) => s.name).map((s) => [s.name, s.id]));

    // Bonus de set et de groupe : regroupés par talent (les sets α/β partagent le même bonus)
    db.sets = raw['armor/sets'] || [];
    db.bonusInfo = new Map();
    for (const set of db.sets) {
      const arr = [];
      for (const [b, prefix] of [[set.bonus, 's'], [set.groupBonus, 'g']]) {
        if (!b || !b.ranks || !b.ranks.length) continue;
        const ranks = b.ranks.map((r) => ({ pieces: r.pieces, level: (r.skill && r.skill.level) || 0, skillId: rankSkillId(r.skill) }));
        const skillId = (b.skill && typeof b.skill === 'object' ? b.skill.id : b.skill) ?? ranks[0].skillId;
        ranks.forEach((r) => { if (r.skillId == null) r.skillId = skillId; });
        arr.push({ key: prefix + skillId, skillId, ranks });
      }
      db.bonusInfo.set(set.id, arr);
    }

    db.armor = (raw.armor || [])
      .map((a) => ({
        ...a,
        name: nm(a),
        slots: a.slots || [],
        defense: a.defense || { base: 0, max: 0 },
        _sk: norm(a.skills),
        _bonus: a.armorSet ? db.bonusInfo.get(a.armorSet.id) || [] : [],
      }))
      .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
    db.armorById = byId(db.armor);

    db.weapons = (raw.weapons || [])
      .map((w) => ({ ...w, kind: M.kindKey(w.kind), name: nm(w), slots: w.slots || [], affinity: w.affinity || 0, damage: w.damage || { raw: 0, display: 0 }, _sk: norm(w.skills) }))
      .sort((a, b) => a.kind.localeCompare(b.kind) || b.rarity - a.rarity || a.name.localeCompare(b.name));
    db.weaponById = byId(db.weapons);

    db.decos = (raw.decorations || []).map((d) => ({ ...d, name: nm(d), _sk: norm(d.skills) })).sort((a, b) => a.name.localeCompare(b.name));
    db.decoById = byId(db.decos);

    db.charmRanks = (raw.charms || [])
      .flatMap((c) => (c.ranks || []).map((r) => ({ ...r, charmId: c.id, name: nm(r), _sk: norm(r.skills) })))
      .sort((a, b) => a.name.localeCompare(b.name) || a.level - b.level);
    db.charmRankById = byId(db.charmRanks);

    db.ranks = [...new Set(db.armor.map((a) => a.rank))];

    // Valeurs de mouvement, regroupées par type d'arme
    const enMv = new Map((raw.enMotion || []).map((m) => [m.id, m.name || '']));
    db.motion = new Map();
    for (const m of raw['motion-values'] || []) {
      const hits = (m.hits || []).map(Number).filter((x) => x > 0);
      const kind = M.kindKey(m.weapon);
      if (!hits.length || !kind) continue;
      const en = (enMv.get(m.id) || m.name || '').toLowerCase();
      const name = m.name || enMv.get(m.id) || `Attaque #${m.id}`;
      if (!db.motion.has(kind)) db.motion.set(kind, []);
      db.motion.get(kind).push({ id: m.id, name, en, damage: M.kindKey(m.damage), hits, stun: m.stun, exhaust: m.exhaust });
    }
    // Types d'arme sans données dans l'API : on utilise la table estimée (js/motion-values.js)
    let fid = 900000;
    for (const [kind, list] of Object.entries(M.MOTION_FALLBACK || {})) {
      if (db.motion.has(kind)) continue;
      db.motion.set(kind, list.map((x) => ({ ...x, id: fid++, en: x.name.toLowerCase(), estim: !x.sure })));
    }
    return db;
  }
  M.prepareData = prepare;

  M.loadData = async function (locale, progress) {
    let version = null;
    try { version = JSON.stringify(await getJSON(`${BASE}/version`)); } catch (e) { /* pas grave */ }

    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (c && c.requested === locale && version && c.version === version) {
        const db = prepare(c.raw, c.used);
        db.fromCache = true;
        return db;
      }
    } catch (e) { /* cache illisible */ }

    let raw;
    let used = locale;
    try {
      raw = await fetchAll(locale, progress);
      if (looksUntranslated(raw)) throw new Error('langue non traduite');
    } catch (e) {
      if (locale === 'en') throw e;
      used = 'en';
      raw = await fetchAll('en', progress);
    }
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ requested: locale, used, version, raw }));
    } catch (e) { /* quota dépassé : on recharge à chaque visite */ }
    return prepare(raw, used);
  };
})(window.MHP);
