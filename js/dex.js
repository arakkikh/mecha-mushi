'use strict';
// ===== 図鑑の計算（一覧・並び替え・絞り込み・達成率・出てくる場所・入手方法） =====
// 画面は js/main.js の dexPage。データ（説明文・レア度・入手メモ）は js/data.js の UNIT_INFO / itemRank / ITEM_NOTES。
// 出てくる場所・入手方法はステージ・荒野・ショップのデータから自動で調べる（新しいステージを足しても直さなくてよい）。
const Dex = (() => {
  // ---------- 一覧（番号順＝データに書いた順） ----------
  const LIST = {
    card: () => Object.keys(CARDS),
    unit: () => Object.keys(CLASSES),
    weapon: () => Object.keys(WEAPONS).filter(k => !WEAPONS[k].enemyOnly),
    part: () => Object.keys(PARTS),
  };
  const D = () => Save.data;
  const known = {
    card: id => !!D().seen[id],
    unit: id => Save.dexHasUnit(id),
    weapon: id => Save.dexHasItem(id),
    part: id => Save.dexHasItem(id),
  };
  // 達成率 { got, total }
  function rate(kind) {
    const ids = LIST[kind]();
    return { got: ids.filter(known[kind]).length, total: ids.length };
  }

  // 全体の発見率（カード・ユニット・武器・パーツの合計）
  function totalRate() {
    let got = 0, total = 0;
    for (const k of ['card', 'unit', 'weapon', 'part']) { const r = rate(k); got += r.got; total += r.total; }
    return Math.floor(got / total * 100);
  }

  // ---------- 種類・レア度 ----------
  // パーツの種類：mod の中身から決める（上にあるものほど優先）
  const PART_KINDS = [
    ['atk', '攻撃', m => m.atk > 0 || m.cardPow],
    ['def', '防御', m => m.def > 0],
    ['hp', 'HP・回復', m => m.maxhp > 0 || m.regen > 0 || m.heal > 0 || m.endure],
    ['move', '移動', m => m.mov > 0 || m.move],
    ['aim', '命中・回避', m => m.hit > 0 || m.avo > 0 || m.antiair],
    ['etc', 'そのほか', () => true],
  ];
  const partKind = id => PART_KINDS.find(k => k[2](PARTS[id].mod || {}))[0];
  const KIND = {
    card: { of: id => CARDS[id].kind, opts: Object.keys(CARD_KINDS).map(k => [k, CARD_KINDS[k].name]) },
    unit: {
      of: id => (CLASSES[id].enemyOnly ? 'enemy' : CLASSES[id].type),
      opts: Object.keys(TYPES).map(k => [k, TYPES[k].name + 'タイプ']).concat([['enemy', '敵専用']]),
    },
    weapon: { of: id => WEAPONS[id].cat, opts: Object.keys(CAT_NAMES).map(k => [k, CAT_NAMES[k]]) },
    part: { of: partKind, opts: PART_KINDS.map(k => [k[0], k[1]]) },
  };
  const RANK = {
    card: id => CARDS[id].rank,
    unit: id => (UNIT_INFO[id] && UNIT_INFO[id].rank) || 1,
    weapon: id => itemRank(WEAPONS[id]),
    part: id => itemRank(PARTS[id]),
  };
  const SORTS = [['no', '番号順'], ['kind', '種類順'], ['rank', 'レア度順']];
  // 並び替えと絞り込みをした一覧（番号は元の順番の1から）
  function list(kind, sort, filter) {
    const ids = LIST[kind]();
    const no = id => ids.indexOf(id);
    const kOrder = KIND[kind].opts.map(o => o[0]);
    let out = ids.filter(id => !filter || filter === 'all' || KIND[kind].of(id) === filter);
    if (sort === 'kind') out.sort((a, b) => kOrder.indexOf(KIND[kind].of(a)) - kOrder.indexOf(KIND[kind].of(b)) || no(a) - no(b));
    else if (sort === 'rank') out.sort((a, b) => RANK[kind](a) - RANK[kind](b) || no(a) - no(b));
    return out.map(id => ({ id, no: no(id) + 1, known: known[kind](id), rank: RANK[kind](id), kind: KIND[kind].of(id) }));
  }

  // ---------- ステージの名前（まだ遊べないストーリーは名前を伏せる） ----------
  const storyOpen = i => i <= (D().cleared || 0);
  const storyName = i => (storyOpen(i) ? `${i + 1}「${STAGES[i].name}」` : `${i + 1}（未開放）`);
  const wildName = i => `${i + 1}「${WILDS[i].name}」`;
  const uniq = a => [...new Set(a)];

  // ---------- ユニット：仲間になる・出てくる場所 ----------
  function unitWhere(cls) {
    const r = RECRUITS.find(x => x.cls === cls);
    const join = !r ? null : r.join === 0 ? '最初から仲間' : `ストーリー ${storyName(r.join - 1)} をクリアすると仲間になる`;
    // 出てくるステージ：遊べるものは名前、まだ遊べないストーリーは数だけ（ネタばれ防止）
    const story = [], wild = [];
    let locked = 0;
    STAGES.forEach((st, i) => { if (Save.stageEnemies(st).some(e => e.cls === cls)) { if (storyOpen(i)) story.push(`${i + 1} ${st.name}`); else locked++; } });
    WILDS.forEach((w, i) => { if (Save.stageEnemies(w).some(e => e.cls === cls)) wild.push(`${i + 1} ${w.name}`); });
    return { join, name: r ? r.name : null, story, locked, wild };
  }

  // ---------- 装備：入手方法 ----------
  function itemWhere(id) {
    const it = WEAPONS[id] || PARTS[id];
    const out = [];
    const def = Object.keys(CLASSES).filter(k => !CLASSES[k].enemyOnly && CLASSES[k].weapon === id);
    if (def.length) out.push(['標準装備', def.map(k => CLASSES[k].name).join('・') + 'がはじめから持っている']);
    if (it.price > 0 && it.shop !== false) out.push(['ショップ', (it.unlock ? `ストーリーを${it.unlock}ステージクリアすると並ぶ` : 'はじめから並んでいる') + `（${it.price}G）`]);
    const reward = [], chest = [], drop = [];
    STAGES.forEach((st, i) => {
      if ((st.reward && st.reward.items || []).includes(id)) reward.push(storyName(i));
      if ((st.chests || []).some(c => c.get && c.get.item === id)) chest.push('ストーリー' + storyName(i));
    });
    WILDS.forEach((w, i) => {
      if ((w.chests || []).some(c => c.get && c.get.item === id)) chest.push('荒野' + wildName(i));
      for (const d of (w.reward && w.reward.drops) || []) if (d.item === id) drop.push(`${wildName(i)}（${Math.round(d.rate * 100)}%）`);
    });
    // 場所が並ぶものは配列で返す（画面で1つずつ札にする）
    if (reward.length) out.push(['初クリアの報酬', uniq(reward).map(n => 'ストーリー' + n)]);
    if (chest.length) out.push(['宝箱', uniq(chest)]);
    if (drop.length) out.push(['荒野のドロップ', drop.map(n => '荒野' + n)]);
    if (it.price > 0 && it.shop !== false) out.push(['フリーバトル', 'ときどき戦利品で出る']);
    if (ITEM_NOTES[id]) out.push(['そのほか', ITEM_NOTES[id]]);
    if (!out.length) out.push(['入手方法', 'まだ見つかっていない']);
    return out;
  }
  // 持っている数（倉庫＋装備中）
  function owned(id) {
    let n = Save.count(id);
    for (const u of D().roster) { if (u.weapon === id && !Save.isDefaultWeapon(id)) n++; for (const p of u.parts || []) if (p === id) n++; }
    return n;
  }
  // 装備できるユニット（味方の兵種）
  const equippers = id => Object.keys(CLASSES).filter(k => !CLASSES[k].enemyOnly && (PARTS[id] || CLASSES[k].cats.includes(WEAPONS[id].cat)));

  return { LIST, known, rate, totalRate, list, KIND, SORTS, RANK, partKind, PART_KINDS, unitWhere, itemWhere, owned, equippers };
})();
