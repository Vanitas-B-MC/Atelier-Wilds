/*
 * Interface : onglets, équipement, talents, dégâts, recherche, builds sauvegardés.
 */
(function (M) {
  'use strict';
  const $ = (s) => document.querySelector(s);

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = !!v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return el;
  }

  const WEAPON_KINDS = {
    'great-sword': 'Grande épée', 'long-sword': 'Épée longue', 'sword-shield': 'Épée et bouclier', 'dual-blades': 'Lames doubles',
    hammer: 'Marteau', 'hunting-horn': 'Corne de chasse', lance: 'Lance', gunlance: 'Lancecanon', 'switch-axe': 'Morpho-hache',
    'charge-blade': 'Volto-hache', 'insect-glaive': 'Insectoglaive', bow: 'Arc', 'light-bowgun': 'Fusarbalète léger', 'heavy-bowgun': 'Fusarbalète lourd',
  };
  const ARMOR_LABELS = { head: 'Tête', chest: 'Torse', arms: 'Bras', waist: 'Taille', legs: 'Jambes' };
  const RANK_LABELS = { low: 'Rang bas', high: 'Rang supérieur', master: 'Rang maître' };
  const ELEM_LABELS = { fire: 'Feu', water: 'Eau', ice: 'Glace', thunder: 'Foudre', dragon: 'Dragon', poison: 'Poison', poisonblight: 'Poison', paralysis: 'Paralysie', paralyze: 'Paralysie', sleep: 'Sommeil', blast: 'Explosion', blastblight: 'Explosion', exhaust: 'Épuisement' };
  const SHARP_LABELS = { red: 'Rouge', orange: 'Orange', yellow: 'Jaune', green: 'Vert', blue: 'Bleu', white: 'Blanc', purple: 'Violet' };
  const KIND_BADGE = { weapon: 'Arme', armor: 'Armure', set: 'Set', group: 'Groupe' };
  const SLOT_GLYPH = ['◇', '①', '②', '③', '④'];

  let db = null;
  let build = M.emptyBuild();
  const opts = { sharp: null, conds: new Set(), mv: 30, hz: 45, ehz: 20, coating: '', atkSort: false, atkId: null, demon: 'normal' };
  const searchCfg = { rank: 'all', keep: true };
  let targets = [];

  // ---------- utilitaires ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } },
  };
  let toastTimer = null;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }
  const skillName = (id) => { const s = db.skillById.get(id); return s ? s.name : `#${id}`; };
  const skLine = (sk) => sk.map((s) => `${skillName(s.id)} ${s.level}`).join(' · ');
  const glyph = (n) => SLOT_GLYPH[n] || n;
  const fmt = (n) => (Math.round(n * 10) / 10).toLocaleString('fr-FR');
  const elemText = (w) => (w.specials || []).map((s) => ` · ${ELEM_LABELS[s.element || s.status] || s.element || s.status} ${s.damage ? s.damage.display : ''}${s.hidden ? ' (caché)' : ''}`).join('');
  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); } catch (e) { prompt('Copie ce texte :', text); }
  }
  const shareUrl = () => `${location.origin}${location.pathname}#b=${M.encodeBuild(build)}`;

  // ---------- thème ----------
  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    $('#themeBtn').textContent = t === 'neon' ? 'Thème Wilds' : 'Thème néon';
    store.set('mhp-theme', t);
  }

  // ---------- onglets ----------
  function showTab(name) {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.tab').forEach((s) => s.classList.toggle('active', s.id === `tab-${name}`));
    if (name === 'saved') renderSaved();
  }

  // ---------- équipement ----------
  function decoSlots(key, sizes, kind) {
    if (!sizes || !sizes.length) return h('div', { class: 'slots empty' }, 'Aucun emplacement');
    if (!build.decos[key] || build.decos[key].length !== sizes.length) build.decos[key] = sizes.map((_, i) => (build.decos[key] || [])[i] || null);
    return h('div', { class: 'slots' }, sizes.map((size, i) =>
      h('select', {
        class: 'deco',
        title: `Emplacement ${size}`,
        onchange: (e) => { build.decos[key][i] = e.target.value ? +e.target.value : null; update(); },
      },
      h('option', { value: '' }, `${glyph(size)} vide`),
      db.decos.filter((d) => d.kind === kind && d.slot <= size).map((d) =>
        h('option', { value: d.id, selected: build.decos[key][i] === d.id }, `${glyph(d.slot)} ${d.name} — ${skLine(d._sk)}`)))
    ));
  }

  function cardShell(label, item, onPick, onClear, cls) {
    return h('div', { class: `card ${cls || ''}` },
      h('div', { class: 'card-head' },
        h('span', { class: 'slot-label' }, label),
        h('div', { class: 'card-btns' },
          h('button', { class: 'btn small', onclick: onPick }, item ? 'Changer' : 'Choisir'),
          item && h('button', { class: 'btn small ghost', title: 'Retirer', onclick: onClear }, '✕'))));
  }

  function weaponCard() {
    const w = db.weaponById.get(build.weapon);
    const card = cardShell('Arme', w, () => openPicker('weapon'), () => { build.weapon = null; build.decos.weapon = []; full(); }, 'weapon');
    if (!w) return card.appendChild(h('div', { class: 'card-empty' }, 'Aucune arme')), card;
    card.append(
      h('div', { class: 'item-name' }, w.name),
      h('div', { class: 'meta' }, `${WEAPON_KINDS[w.kind] || w.kind} · Rareté ${w.rarity} · Attaque ${w.damage.display} · Affinité ${w.affinity} %${elemText(w)}`),
      w._sk.length ? h('div', { class: 'sk' }, skLine(w._sk)) : '',
      decoSlots('weapon', w.slots, 'weapon'));
    return card;
  }

  function armorCard(kind) {
    const a = db.armorById.get(build.armor[kind]);
    const card = cardShell(ARMOR_LABELS[kind], a, () => openPicker('armor', kind), () => { build.armor[kind] = null; build.decos[kind] = []; full(); });
    if (!a) return card.appendChild(h('div', { class: 'card-empty' }, 'Vide')), card;
    card.append(
      h('div', { class: 'item-name' }, a.name),
      h('div', { class: 'meta' }, `${RANK_LABELS[a.rank] || a.rank} · Rareté ${a.rarity} · Défense ${a.defense.base} → ${a.defense.max}`),
      a._sk.length ? h('div', { class: 'sk' }, skLine(a._sk)) : '',
      decoSlots(kind, a.slots, 'armor'));
    return card;
  }

  function charmCard() {
    const c = db.charmRankById.get(build.charm);
    const card = cardShell('Talisman', c, () => openPicker('charm'), () => { build.charm = null; full(); });
    if (!c) return card.appendChild(h('div', { class: 'card-empty' }, 'Aucun talisman')), card;
    card.append(h('div', { class: 'item-name' }, c.name), h('div', { class: 'sk' }, skLine(c._sk)));
    return card;
  }

  function renderEquip() {
    const root = $('#equip');
    root.innerHTML = '';
    root.append(weaponCard(), ...M.ARMOR_KINDS.map(armorCard), charmCard());
  }

  // ---------- fenêtre de choix ----------
  let picker = {};
  function rankSelect(value, onChange) {
    return h('select', { onchange: (e) => onChange(e.target.value) },
      h('option', { value: '' }, 'Tous les rangs'),
      db.ranks.map((r) => h('option', { value: r, selected: value === r }, RANK_LABELS[r] || r)));
  }
  function openPicker(type, kind) {
    const cw = db.weaponById.get(build.weapon);
    picker = { type, kind, q: '', wkind: type === 'weapon' && cw ? cw.kind : '', rank: '' };
    $('#modalTitle').textContent = type === 'weapon' ? 'Choisir une arme' : type === 'charm' ? 'Choisir un talisman' : `Choisir : ${ARMOR_LABELS[kind]}`;
    const f = $('#modalFilters');
    f.innerHTML = '';
    f.append(h('input', { id: 'pickQ', type: 'search', placeholder: 'Nom ou talent…', oninput: (e) => { picker.q = e.target.value; renderPickerList(); } }));
    if (type === 'weapon') {
      f.append(h('select', { onchange: (e) => { picker.wkind = e.target.value; renderPickerList(); } },
        h('option', { value: '' }, 'Tous les types'),
        Object.entries(WEAPON_KINDS).map(([k, l]) => h('option', { value: k, selected: picker.wkind === k }, l))));
    }
    if (type === 'armor') f.append(rankSelect('', (v) => { picker.rank = v; renderPickerList(); }));
    renderPickerList();
    $('#modal').classList.remove('hidden');
    setTimeout(() => $('#pickQ').focus(), 0);
  }
  function closeModal() { $('#modal').classList.add('hidden'); }
  function matches(item, q) {
    if (!q) return true;
    q = q.toLowerCase();
    return item.name.toLowerCase().includes(q) || item._sk.some((s) => skillName(s.id).toLowerCase().includes(q));
  }
  function renderPickerList() {
    const list = $('#modalList');
    list.innerHTML = '';
    let items;
    if (picker.type === 'weapon') items = db.weapons.filter((w) => !picker.wkind || w.kind === picker.wkind);
    else if (picker.type === 'armor') items = db.armor.filter((a) => a.kind === picker.kind && (!picker.rank || a.rank === picker.rank));
    else items = db.charmRanks;
    items = items.filter((i) => matches(i, picker.q));
    const shown = items.slice(0, 250);
    shown.forEach((it) => list.append(pickRow(it)));
    if (items.length > shown.length) list.append(h('div', { class: 'more' }, `${items.length - shown.length} résultats de plus : affine la recherche.`));
    if (!items.length) list.append(h('div', { class: 'more' }, 'Aucun résultat.'));
  }
  function pickRow(it) {
    let meta;
    if (picker.type === 'weapon') meta = `${WEAPON_KINDS[it.kind] || it.kind} · R${it.rarity} · Atq ${it.damage.display} · Aff ${it.affinity} %${elemText(it)}`;
    else if (picker.type === 'armor') meta = `${RANK_LABELS[it.rank] || it.rank} · R${it.rarity} · Déf ${it.defense.base} → ${it.defense.max}${it.armorSet ? ' · ' + it.armorSet.name : ''}`;
    else meta = `Niveau ${it.level} · R${it.rarity}`;
    const slots = (it.slots || []).map(glyph).join(' ');
    return h('button', { class: 'pick-row', onclick: () => choose(it) },
      h('div', { class: 'pick-name' }, it.name, slots && h('span', { class: 'pick-slots' }, slots)),
      h('div', { class: 'pick-meta' }, meta),
      it._sk.length ? h('div', { class: 'pick-sk' }, skLine(it._sk)) : null);
  }
  function choose(it) {
    if (picker.type === 'weapon') { build.weapon = it.id; build.decos.weapon = it.slots.map(() => null); opts.sharp = null; }
    else if (picker.type === 'armor') { build.armor[picker.kind] = it.id; build.decos[picker.kind] = it.slots.map(() => null); }
    else build.charm = it.id;
    closeModal();
    full();
  }

  // ---------- panneaux de droite ----------
  function renderSkills(res) {
    const p = $('#skills');
    p.innerHTML = '';
    p.append(h('h3', null, 'Talents'));
    const entries = [...res.levels.entries()].filter(([, v]) => v.raw > 0)
      .sort((a, b) => b[1].level - a[1].level || skillName(a[0]).localeCompare(skillName(b[0])));
    if (!entries.length) p.append(h('p', { class: 'muted' }, 'Équipe des pièces pour voir tes talents.'));
    for (const [id, v] of entries) {
      const s = db.skillById.get(id);
      const max = (s && s.max) || v.level;
      const rank = s && (s.ranks || []).find((r) => r.level === v.level);
      p.append(h('details', { class: 'skill-row' },
        h('summary', null,
          h('span', { class: 'sname' }, s ? s.name : `#${id}`),
          s && h('span', { class: `badge ${s.kind}` }, KIND_BADGE[s.kind] || s.kind),
          h('span', { class: 'pips' }, Array.from({ length: max }, (_, i) => h('i', { class: i < v.level ? 'on' : '' }))),
          h('span', { class: 'slv' }, `${v.level}/${max}`),
          v.raw > max ? h('span', { class: 'over' }, `+${v.raw - max} perdu`) : null),
        h('p', { class: 'sdesc' }, (rank && rank.description) || (s && s.description) || 'Pas de description.')));
    }
    if (res.bonuses.length) {
      p.append(h('h4', null, 'Bonus de set et de groupe'));
      for (const b of res.bonuses) {
        const txt = `${b.group ? 'Groupe' : 'Set'} · ${skillName(b.skillId)} : ${b.count} pièce(s)` +
          (b.level ? ` → niveau ${b.level}` : '') + (b.next ? ` (palier suivant à ${b.next})` : '');
        p.append(h('div', { class: `bonus ${b.level ? 'on' : 'off'}` }, txt));
      }
    }
  }

  function renderStats() {
    const d = M.computeDefense(db, build);
    $('#stats').innerHTML = '';
    $('#stats').append(
      h('h3', null, 'Défense'),
      h('div', { class: 'statline big' }, h('span', null, 'Défense'), h('b', null, `${d.base} → ${d.max}`)),
      h('div', { class: 'res-grid' }, ['fire', 'water', 'thunder', 'ice', 'dragon'].map((e) =>
        h('div', { class: `res ${e}` }, h('span', null, ELEM_LABELS[e]), h('b', { class: d[e] < 0 ? 'neg' : '' }, d[e] > 0 ? `+${d[e]}` : d[e])))));
  }

  // ---------- calculateur de dégâts ----------
  const DMG_KIND = { severing: 'Tranchant', blunt: 'Contondant', projectile: 'Projectile' };
  const PHIAL_LABELS = { power: 'Puissance', element: 'Élément', dragon: 'Dragon', exhaust: 'Épuisement', paralyze: 'Paralysie', poison: 'Poison', impact: 'Impact' };
  const SHELL_LABELS = { normal: 'Normal', wide: 'Large', long: 'Long' };
  let cur = { w: null, dmg: null };

  const coatingList = (w) => (w.coatings || []).map((c) => (typeof c === 'string' ? c : c && (c.kind || c.coating))).filter(Boolean);
  const coatMult = (w, mv) => (w.kind === 'bow' && opts.coating && (!mv || mv.damage === 'projectile') ? (M.COATINGS[opts.coating] || { raw: 1 }).raw : 1);
  const kindOf = (x) => (typeof x === 'string' ? x : x && x.kind);

  function zoneInput(label, key, hint) {
    return h('label', { class: 'num' }, h('span', null, label),
      h('input', { type: 'number', min: 0, max: 300, value: opts[key], title: hint, oninput: (e) => { opts[key] = +e.target.value || 0; refreshTables(); } }));
  }

  function weaponExtra(w) {
    const parts = [];
    if (w.phial) parts.push(`Fiole : ${PHIAL_LABELS[kindOf(w.phial)] || kindOf(w.phial)}${w.phial.damage ? ' ' + (w.phial.damage.display || w.phial.damage.raw || '') : ''}`);
    if (w.shell) parts.push(`Obus : ${SHELL_LABELS[kindOf(w.shell)] || kindOf(w.shell)}${w.shellLevel ? ' niv. ' + w.shellLevel : ''}`);
    if (w.kinsectLevel) parts.push(`Kinsecte niv. ${w.kinsectLevel}`);
    if (w.specialAmmo) parts.push(`Munition spéciale : ${kindOf(w.specialAmmo)}`);
    return parts.length ? h('p', { class: 'muted small' }, parts.join(' · ')) : null;
  }

  function renderDamage(res) {
    const p = $('#damage');
    p.innerHTML = '';
    p.append(h('h3', null, 'Calculateur de dégâts'));
    const w = db.weaponById.get(build.weapon);
    cur = { w, dmg: null };
    if (!w) { p.append(h('p', { class: 'muted' }, 'Choisis une arme pour calculer les dégâts.')); return; }
    const dmg = M.computeDamage(db, build, res, opts);
    if (!dmg) { p.append(h('p', { class: 'muted' }, 'Pas de données de dégâts pour cette arme.')); return; }
    cur.dmg = dmg;

    const colors = M.sharpColors(w);
    const controls = h('div', { class: 'row wrap' });
    if (colors && colors.length) {
      controls.append(h('label', { class: 'row' }, h('span', null, 'Tranchant'),
        h('select', { onchange: (e) => { opts.sharp = e.target.value; renderDamage(M.computeSkills(db, build)); } },
          colors.map((c) => h('option', { value: c, selected: c === dmg.sharp }, SHARP_LABELS[c])))));
    }
    if (w.kind === 'bow') {
      const coats = coatingList(w);
      if (!coats.includes(opts.coating)) opts.coating = '';
      controls.append(h('label', { class: 'row' }, h('span', null, 'Fiole'),
        h('select', { onchange: (e) => { opts.coating = e.target.value; refreshTables(); } },
          h('option', { value: '' }, 'Sans fiole'),
          coats.map((c) => h('option', { value: c, selected: opts.coating === c }, (M.COATINGS[c] || { label: c }).label)))));
    }
    if (controls.childNodes.length) p.append(controls);
    if (dmg.usedConds.size) {
      p.append(h('div', { class: 'conds' }, [...dmg.usedConds].map((c) =>
        h('label', { class: 'chk' },
          h('input', { type: 'checkbox', checked: opts.conds.has(c), onchange: (e) => { e.target.checked ? opts.conds.add(c) : opts.conds.delete(c); update(); } }),
          M.CONDITIONS[c] || c))));
    }

    p.append(h('div', { class: 'dmg-grid' },
      h('div', null, h('span', null, 'Attaque affichée'), h('b', null, fmt(dmg.display))),
      h('div', null, h('span', null, 'Affinité'), h('b', { class: dmg.affinity < 0 ? 'neg' : '' }, `${fmt(dmg.affinity)} %`)),
      h('div', null, h('span', null, 'Multiplicateur critique'), h('b', null, `×${dmg.critMult}`)),
      h('div', { class: 'hl', title: 'Attaque réelle (sans le multiplicateur d’affichage de l’arme), affinité et tranchant compris' }, h('span', null, 'Brut effectif (EFR)'), h('b', null, fmt(dmg.efr))),
      dmg.element && h('div', null, h('span', null, `Élément (${ELEM_LABELS[dmg.element.type] || dmg.element.type})`), h('b', null, fmt(dmg.element.display))),
      dmg.element && h('div', { class: 'hl' }, h('span', null, 'Élément effectif'), h('b', null, fmt(dmg.element.efe)))));
    p.append(weaponExtra(w) || '');
    if (dmg.applied.length) p.append(h('p', { class: 'muted small' }, `Talents pris en compte : ${dmg.applied.join(', ')}`));

    p.append(h('div', { class: 'hit-inputs two' },
      zoneInput('Zone brute du monstre', 'hz', 'Résistance du monstre au brut (45 = zone moyenne, 60+ = point faible)'),
      zoneInput('Zone élémentaire', 'ehz', 'Résistance du monstre à l’élément')));

    if ((w.kind === 'light-bowgun' || w.kind === 'heavy-bowgun') && (w.ammo || []).length) {
      p.append(h('h4', null, 'Munitions'), h('div', { id: 'ammoTable' }));
    }
    p.append(h('h4', null, 'Attaques'));
    if (w.kind === 'dual-blades') {
      const modes = [['normal', 'Sans mode démon'], ['demon', 'Mode démon'], ['all', 'Toutes']];
      p.append(h('div', { class: 'seg' }, modes.map(([v, l]) =>
        h('button', { class: opts.demon === v ? 'active' : '', onclick: () => { opts.demon = v; renderDamage(M.computeSkills(db, build)); } }, l))));
    }
    p.append(
      h('div', { id: 'atkPick' }),
      h('details', { class: 'all-atk' },
        h('summary', null, 'Voir toutes les attaques'),
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: opts.atkSort, onchange: (e) => { opts.atkSort = e.target.checked; renderAttackTable(); } }), 'Trier par dégâts'),
        h('div', { id: 'atkTable', class: 'table-wrap' })),
      h('div', { class: 'custom-mv' },
        h('label', { class: 'num' }, h('span', null, 'Valeur de mouvement libre'),
          h('input', { type: 'number', min: 0, max: 500, value: opts.mv, oninput: (e) => { opts.mv = +e.target.value || 0; renderCustom(); } })),
        h('div', { id: 'customOut', class: 'statline big' })));
    refreshTables();
  }

  function refreshTables() { renderAmmoTable(); renderAttackPick(); renderAttackTable(); renderCustom(); }

  // Mode démon (lames doubles) : reconnu au nom de l'attaque
  const demonCat = (m) => {
    if (m.mode) return m.mode;
    const t = `${m.en} ${m.name.toLowerCase()}`;
    if (/arch-?d[ée]mon|archid[ée]mon/.test(t)) return 'arch';
    return /d[ée]mon/.test(t) ? 'demon' : 'normal';
  };
  const DEMON_GROUPS = { normal: 'Mode normal', demon: 'Mode démon', arch: 'Mode archidémon' };

  // Attaques de l'arme, filtrées selon le mode démon pour les lames doubles
  function attackList(w) {
    const all = db.motion.get(w.kind) || [];
    if (w.kind !== 'dual-blades' || opts.demon === 'all') return { list: all, note: null };
    if (!all.some((m) => demonCat(m) !== 'normal')) return { list: all, note: 'L’API ne distingue pas les attaques du mode démon : toutes les attaques sont affichées.' };
    const list = all.filter((m) => (demonCat(m) === 'normal') === (opts.demon === 'normal'));
    return { list, note: null };
  }
  const atkTotal = (m) => M.attackDamage(cur.dmg, m.hits, opts, coatMult(cur.w, m));

  function renderAttackPick() {
    const box = document.getElementById('atkPick');
    if (!box || !cur.dmg) return;
    box.innerHTML = '';
    const { list, note } = attackList(cur.w);
    if (!list.length) {
      box.append(h('p', { class: 'muted small' }, 'Valeurs de mouvement indisponibles pour cette arme : utilise la valeur libre ci-dessous.'));
      return;
    }
    if (note) box.append(h('p', { class: 'muted small' }, note));
    if (list.some((m) => m.estim)) box.append(h('p', { class: 'muted small' }, '* Valeurs estimées (l’API n’en fournit pas) : à corriger dans js/motion-values.js.'));
    if (!list.some((m) => m.id === opts.atkId)) opts.atkId = list[0].id;
    const groups = new Map();
    for (const m of list) {
      const g = cur.w.kind === 'dual-blades' ? DEMON_GROUPS[demonCat(m)] : (DMG_KIND[m.damage] || 'Attaques');
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(m);
    }
    const sel = h('select', { class: 'atk-select', onchange: (e) => { opts.atkId = +e.target.value; renderAttackPick(); } },
      [...groups].map(([g, ms]) => h('optgroup', { label: g }, ms.map((m) =>
        h('option', { value: m.id, selected: m.id === opts.atkId }, `${m.name}${m.estim ? '*' : ''} — ${fmt(atkTotal(m))}`)))));
    const m = list.find((x) => x.id === opts.atkId);
    const per = m.hits.map((mv) => M.attackDamage(cur.dmg, [mv], opts, coatMult(cur.w, m)));
    box.append(sel, h('div', { class: 'atk-detail' },
      h('div', { class: 'statline big' }, h('span', null, m.name), h('b', null, fmt(atkTotal(m)))),
      h('div', { class: 'muted small' }, `${DMG_KIND[m.damage] || m.damage || ''} · ${m.hits.length} coup${m.hits.length > 1 ? 's' : ''} · valeur totale ${m.hits.reduce((a, b) => a + b, 0)}`,
        m.estim ? h('span', { class: 'badge estim' }, 'Estimation') : null),
      h('div', { class: 'hits' }, m.hits.map((mv, i) => h('span', { class: 'hitchip', title: `Valeur de mouvement ${mv}` }, `${mv} → ${fmt(per[i])}`)))));
  }

  function renderCustom() {
    const out = document.getElementById('customOut');
    if (!out || !cur.dmg) return;
    out.innerHTML = '';
    out.append(h('span', null, 'Dégâts par coup'), h('b', null, fmt(M.attackDamage(cur.dmg, [opts.mv], opts, coatMult(cur.w)))));
  }

  const mvText = (hits) => (hits.length <= 4 ? hits.join(' + ') : `${hits.length} × ~${Math.round(hits.reduce((a, b) => a + b, 0) / hits.length)}`);

  function renderAttackTable() {
    const box = document.getElementById('atkTable');
    if (!box || !cur.dmg) return;
    box.innerHTML = '';
    const { list } = attackList(cur.w);
    if (!list.length) return;
    const rows = list.map((m) => ({ m, total: atkTotal(m) }));
    if (opts.atkSort) rows.sort((a, b) => b.total - a.total);
    box.append(h('table', { class: 'atk' },
      h('thead', null, h('tr', null, h('th', null, 'Attaque'), h('th', null, 'Type'), h('th', { class: 'r' }, 'Valeur'), h('th', { class: 'r' }, 'Dégâts'))),
      h('tbody', null, rows.map(({ m, total }) => h('tr', null,
        h('td', null, m.name + (m.estim ? '*' : '')),
        h('td', { class: 'muted' }, DMG_KIND[m.damage] || m.damage || ''),
        h('td', { class: 'r muted', title: m.hits.join(' + ') }, mvText(m.hits)),
        h('td', { class: 'r' }, h('b', null, fmt(total))))))));
  }

  function renderAmmoTable() {
    const box = document.getElementById('ammoTable');
    if (!box || !cur.dmg) return;
    box.innerHTML = '';
    let estim = false;
    const rows = cur.w.ammo.map((a) => {
      const info = M.ammoHits(db, cur.w, a);
      const shot = info.hits.length ? M.attackDamage(cur.dmg, info.hits, opts, 1, false) : null;
      if (info.source === 'estim') estim = true;
      const elem = (M.AMMO[a.kind] || {}).elem;
      return h('tr', null,
        h('td', null, `${(M.AMMO[a.kind] || { label: a.kind }).label} Niv. ${a.level}`, a.rapid ? h('span', { class: 'badge' }, 'Rapide') : null),
        h('td', { class: 'r' }, a.capacity),
        h('td', { class: 'r muted', title: info.name || '' }, info.hits.length ? mvText(info.hits) + (info.source === 'estim' ? '*' : '') : '—'),
        h('td', { class: 'r' }, shot != null ? h('b', null, fmt(shot)) : h('span', { class: 'muted' }, 'soutien')),
        h('td', { class: 'r' }, shot != null ? fmt(shot * (a.capacity || 1)) : '—'),
        elem ? h('td', { class: 'muted small' }, '+ élément') : h('td'));
    });
    box.append(h('div', { class: 'table-wrap' }, h('table', { class: 'atk' },
      h('thead', null, h('tr', null, h('th', null, 'Munition'), h('th', { class: 'r' }, 'Chargeur'), h('th', { class: 'r' }, 'Valeur'), h('th', { class: 'r' }, 'Par tir'), h('th', { class: 'r' }, 'Par chargeur'), h('th'))),
      h('tbody', null, rows))));
    if (estim) box.append(h('p', { class: 'muted small' }, '* Valeur estimée (absente de l’API) : modifiable dans js/effects.js. Les dégâts élémentaires des munitions ne sont pas estimés.'));
  }

  function update() {
    const res = M.computeSkills(db, build);
    renderSkills(res);
    renderStats();
    renderDamage(res);
    store.set('mhp-current', M.encodeBuild(build));
  }
  function full() { renderEquip(); update(); }

  // ---------- recherche auto ----------
  function renderSearch() {
    const p = $('#searchPanel');
    p.innerHTML = '';
    const searchable = db.skills.filter((s) => s.max > 0);
    const groups = { armor: 'Talents d’armure', weapon: 'Talents d’arme', set: 'Bonus de set', group: 'Bonus de groupe' };
    const skillSel = h('select', { id: 'tSkill' }, Object.entries(groups).map(([k, label]) =>
      h('optgroup', { label }, searchable.filter((s) => s.kind === k).map((s) => h('option', { value: s.id }, s.name)))));
    const lvlSel = h('select', { id: 'tLvl' });
    const fillLvls = () => {
      const s = db.skillById.get(+skillSel.value);
      lvlSel.innerHTML = '';
      for (let i = 1; i <= (s ? s.max : 1); i++) lvlSel.append(h('option', { value: i, selected: s && i === s.max }, `Niv. ${i}`));
    };
    skillSel.addEventListener('change', fillLvls);
    fillLvls();

    p.append(
      h('h3', null, 'Recherche automatique'),
      h('p', { class: 'muted' }, 'Choisis les talents voulus : l’outil cherche des combinaisons d’armures et place les joyaux tout seul.'),
      h('div', { class: 'row wrap' }, skillSel, lvlSel, h('button', {
        class: 'btn', onclick: () => {
          const id = +skillSel.value;
          const lv = +lvlSel.value;
          targets = targets.filter((t) => t.id !== id).concat({ id, level: lv });
          store.set('mhp-targets', targets);
          renderSearch();
        },
      }, 'Ajouter')),
      h('div', { class: 'targets' }, targets.length ? targets.map((t) =>
        h('span', { class: 'chip' }, `${skillName(t.id)} ${t.level}`, h('button', { title: 'Retirer', onclick: () => { targets = targets.filter((x) => x.id !== t.id); store.set('mhp-targets', targets); renderSearch(); } }, '✕')))
        : h('span', { class: 'muted' }, 'Aucun talent choisi.')),
      h('div', { class: 'row wrap' },
        h('label', { class: 'row' }, h('span', null, 'Rang'), rankSelect(searchCfg.rank === 'all' ? '' : searchCfg.rank, (v) => { searchCfg.rank = v || 'all'; })),
        h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: searchCfg.keep, onchange: (e) => { searchCfg.keep = e.target.checked; } }), 'Compter l’arme et le talisman actuels (et remplir les emplacements d’arme)')),
      h('div', { class: 'row' }, h('button', { id: 'runSearch', class: 'btn primary', onclick: runSearch }, 'Lancer la recherche'), h('span', { id: 'searchProg', class: 'muted' })));
  }

  async function runSearch() {
    if (!targets.length) return toast('Ajoute au moins un talent.');
    const btn = $('#runSearch');
    btn.disabled = true;
    $('#results').innerHTML = '';
    const prog = $('#searchProg');
    prog.textContent = 'Analyse…';
    const t0 = performance.now();
    const { results, tested } = await M.searchBuilds(db, targets, {
      rank: searchCfg.rank,
      weapon: searchCfg.keep ? build.weapon : null,
      charm: searchCfg.keep ? build.charm : null,
      onProgress: (d, t) => { prog.textContent = `Analyse… ${Math.round((d / t) * 100)} %`; },
    });
    btn.disabled = false;
    prog.textContent = `${tested.toLocaleString('fr-FR')} combinaisons testées en ${((performance.now() - t0) / 1000).toFixed(1)} s`;
    renderResults(results);
  }

  function renderResults(results) {
    const root = $('#results');
    root.innerHTML = '';
    if (!results.length) {
      root.append(h('div', { class: 'panel' }, h('p', null, 'Aucun build trouvé. Essaie de baisser un niveau, d’enlever un talent, ou de changer de rang ou de talisman.')));
      return;
    }
    results.forEach((r, n) => {
      const b = M.resultToBuild(db, r, build, searchCfg.keep);
      const res = M.computeSkills(db, b);
      const tIds = new Set(targets.map((t) => t.id));
      const extra = [...res.levels.entries()].filter(([id, v]) => !tIds.has(id) && v.level > 0).sort((a, b) => b[1].level - a[1].level);
      const decoCount = new Map();
      r.placed.forEach((p) => decoCount.set(p.id, (decoCount.get(p.id) || 0) + 1));
      root.append(h('div', { class: 'panel result' },
        h('div', { class: 'result-head' },
          h('h4', null, `Build n°${n + 1}`),
          h('span', { class: 'muted' }, `Défense max ${r.def} · Emplacements libres : ${r.freeSlots.length ? r.freeSlots.map(glyph).join(' ') : 'aucun'}`),
          h('button', { class: 'btn primary small', onclick: () => { build = b; full(); showTab('build'); toast('Build équipé !'); } }, 'Équiper')),
        h('ul', { class: 'result-parts' }, M.ARMOR_KINDS.map((k) => h('li', null, h('span', null, ARMOR_LABELS[k]), db.armorById.get(r.armor[k]).name))),
        decoCount.size ? h('p', { class: 'small' }, 'Joyaux : ', [...decoCount].map(([id, c]) => `${db.decoById.get(id).name}${c > 1 ? ' ×' + c : ''}`).join(', ')) : null,
        extra.length ? h('p', { class: 'small muted' }, 'Talents en plus : ', extra.map(([id, v]) => `${skillName(id)} ${v.level}`).join(', ')) : null));
    });
  }

  // ---------- builds sauvegardés ----------
  function renderSaved() {
    const p = $('#savedPanel');
    p.innerHTML = '';
    const saved = store.get('mhp-builds', []);
    const nameIn = h('input', { type: 'text', placeholder: 'Nom du build (ex. Épée longue critique)', maxlength: 60 });
    const codeIn = h('input', { type: 'text', placeholder: 'Colle un lien ou un code de build' });
    p.append(
      h('h3', null, 'Mes builds'),
      h('div', { class: 'row wrap' }, nameIn, h('button', {
        class: 'btn primary', onclick: () => {
          const name = nameIn.value.trim() || `Build du ${new Date().toLocaleDateString('fr-FR')}`;
          saved.unshift({ name, code: M.encodeBuild(build), date: Date.now() });
          store.set('mhp-builds', saved);
          renderSaved();
          toast('Build sauvegardé.');
        },
      }, 'Sauvegarder le build actuel')),
      h('div', { class: 'row wrap' }, codeIn, h('button', {
        class: 'btn', onclick: () => {
          const raw = codeIn.value.trim();
          const code = raw.includes('#b=') ? raw.split('#b=')[1] : raw;
          const b = M.decodeBuild(code);
          if (!b) return toast('Code invalide.');
          build = b; full(); showTab('build'); toast('Build importé.');
        },
      }, 'Importer')));
    if (!saved.length) p.append(h('p', { class: 'muted' }, 'Aucun build sauvegardé pour l’instant.'));
    saved.forEach((s, i) => {
      const b = M.decodeBuild(s.code);
      const w = b && db.weaponById.get(b.weapon);
      p.append(h('div', { class: 'saved-row' },
        h('div', null, h('b', null, s.name), h('div', { class: 'muted small' }, `${w ? w.name : 'Sans arme'} · ${new Date(s.date).toLocaleDateString('fr-FR')}`)),
        h('div', { class: 'card-btns' },
          h('button', { class: 'btn small', onclick: () => { build = b; full(); showTab('build'); } }, 'Charger'),
          h('button', { class: 'btn small ghost', onclick: () => copy(`${location.origin}${location.pathname}#b=${s.code}`, 'Lien copié !') }, 'Lien'),
          h('button', { class: 'btn small ghost', onclick: () => { if (!confirm(`Supprimer « ${s.name} » ?`)) return; saved.splice(i, 1); store.set('mhp-builds', saved); renderSaved(); } }, 'Supprimer'))));
    });
  }

  // ---------- démarrage ----------
  async function load(locale) {
    const st = $('#status');
    st.className = 'status';
    st.textContent = 'Chargement des données…';
    try {
      db = await M.loadData(locale, (d, t) => { st.textContent = `Chargement des données… ${d}/${t}`; });
    } catch (e) {
      st.className = 'status error';
      st.textContent = `Impossible de charger les données (${e.message}). Vérifie ta connexion puis recharge la page.`;
      return;
    }
    st.textContent = db.locale !== locale ? 'Données chargées (pas encore traduites dans cette langue : affichage en anglais).' : `Données chargées : ${db.weapons.length} armes, ${db.armor.length} pièces d’armure, ${db.skills.length} talents.`;
    setTimeout(() => st.classList.add('fade'), 3000);

    const fromHash = location.hash.startsWith('#b=') ? M.decodeBuild(location.hash.slice(3)) : null;
    const fromStore = store.get('mhp-current', null);
    build = fromHash || (fromStore && M.decodeBuild(fromStore)) || M.emptyBuild();
    targets = store.get('mhp-targets', []).filter((t) => db.skillById.has(t.id));
    full();
    renderSearch();
  }

  document.addEventListener('DOMContentLoaded', () => {
    applyTheme(store.get('mhp-theme', 'wilds'));
    $('#themeBtn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'neon' ? 'wilds' : 'neon'));
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
    $('#modalClose').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
    $('#shareBtn').addEventListener('click', () => { history.replaceState(null, '', `#b=${M.encodeBuild(build)}`); copy(shareUrl(), 'Lien du build copié !'); });
    $('#resetBtn').addEventListener('click', () => { if (confirm('Vider le build actuel ?')) { build = M.emptyBuild(); full(); } });
    const loc = $('#locale');
    loc.value = store.get('mhp-locale', 'fr');
    loc.addEventListener('change', () => { store.set('mhp-locale', loc.value); load(loc.value); });
    load(loc.value);
  });
})(window.MHP);
