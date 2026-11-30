// 図鑑のテスト：登録（引き継ぎ・仲間・戦った敵）、一覧の並び替えと絞り込み、詳細
(async () => {
  try {
    // ---- 図鑑の導入前のセーブを引き継ぐ ----
    Save.reset();
    const d = Save.data;
    d.cleared = 6; Save.syncRecruits();
    d.inv.drill_horn = 1;
    d.roster[0].parts = ['armor_plate', null];
    delete d.dex;                                   // 図鑑が無い前のセーブ
    Save.write(); Save.load();
    const dx = Save.data.dex;
    ok(dx && dx.units && dx.items, '前のセーブに図鑑を足す');
    for (const u of Save.data.roster) ok(dx.units[u.cls] && dx.units[u.cls].ally, '持っている仲間を登録 ' + u.cls);
    ok(dx.items.drill_horn && dx.items.armor_plate && dx.items[CLASSES.kabuto.weapon], '持っている装備（倉庫・装備中・標準武器）を登録');
    for (let i = 0; i < 6; i++) for (const e of Save.stageEnemies(STAGES[i])) ok(dx.units[e.cls] && dx.units[e.cls].enemy, `クリアしたステージ${i + 1}の敵を登録 ${e.cls}`);
    ok(Save.data.money === 500 && Save.data.cleared === 6, '前のセーブの中身はそのまま');

    // ---- 仲間にした時点・戦った時点で登録 ----
    Save.reset();
    ok(!Save.dexHasUnit('hachi'), 'まだ会っていないユニットは未登録');
    Save.data.cleared = 2; const added = Save.syncRecruits();
    ok(added.some(u => u.cls === 'hachi') && Save.data.dex.units.hachi.ally, '仲間にした時点で登録');
    ok(!Save.dexHasUnit('sasori'), 'サソリ型はまだ未登録');
    // 出撃準備の画面で「出撃」を押すと、その戦闘の敵が登録される（main.js の startBattle）
    App.init();
    const press = act => document.getElementById('pageBody').listeners.click[0]({ target: { closest: () => ({ dataset: { act }, disabled: false }) }, stopPropagation() {} });
    App.prep({ stage: STAGES[11], enemies: STAGES[11].enemies, mode: 'story', index: 11, back: App.storyList });
    press('go');
    ok(STAGES[11].enemies.every(e => Save.dexHasUnit(e.cls) && Save.data.dex.units[e.cls].enemy), '出撃した時点で、その戦闘の敵を登録');
    ok(Save.dexHasUnit('sasori'), 'サソリ型を戦った時点で登録');
    // 増援の敵も（battle.js の spawnWaves のあと）
    const stW = STAGES.find(s => s.waves && s.waves.length);
    Save.dexEnemies(stW.waves[0].enemies);
    ok(stW.waves[0].enemies.every(e => Save.dexHasUnit(e.cls)), '増援の敵も登録');

    // ---- 一覧：並び替えと絞り込み ----
    const all = Dex.list('unit', 'no', 'all');
    ok(all.length === Object.keys(CLASSES).length && all.length === 20, 'ユニット図鑑は20種（味方16・敵専用4）');
    ok(all.map(e => e.id).join() === Object.keys(CLASSES).join(), '番号順はデータの順');
    const byKind = Dex.list('unit', 'kind', 'all').map(e => e.kind);
    const order = ['KOU', 'KIBA', 'HANE', 'enemy'];
    ok(byKind.every((k, i) => i === 0 || order.indexOf(byKind[i - 1]) <= order.indexOf(k)), '種類順（甲・牙・翅・敵専用）');
    const byRank = Dex.list('unit', 'rank', 'all').map(e => e.rank);
    ok(byRank.every((r, i) => i === 0 || byRank[i - 1] <= r), 'レア度順');
    ok(Dex.list('unit', 'no', 'enemy').every(e => CLASSES[e.id].enemyOnly) && Dex.list('unit', 'no', 'enemy').length === 4, '敵専用で絞り込み');
    ok(Dex.list('unit', 'no', 'HANE').every(e => CLASSES[e.id].type === 'HANE' && !CLASSES[e.id].enemyOnly), '翅タイプで絞り込み');
    for (const id in CLASSES) ok(UNIT_INFO[id] && UNIT_INFO[id].desc && UNIT_INFO[id].rank, '説明文とレア度がある ' + id);
    ok(Dex.list('card', 'kind', 'heal').every(e => CARDS[e.id].kind === 'heal'), 'カードも種類で絞り込める');

    // ---- 画面：未発見はシルエット、発見したものは詳細 ----
    Save.reset(); App.init();
    App.dexPage('unit');
    const html = document.getElementById('pageBody')._html;
    ok(html.includes('data-act="dtab" data-arg="card"') && html.includes('data-act="dtab" data-arg="unit"'), 'カード・ユニットのタブ');
    ok(['no', 'kind', 'rank'].every(k => html.includes(`data-act="dsort" data-arg="${k}"`)), '並び替え3種');
    ok(html.includes('data-act="dfilter" data-arg="enemy"'), '種類の絞り込み');
    ok(html.includes('data-arg="unit:kabuto"'), '仲間にしたユニットは開ける');
    ok(!html.includes('data-arg="unit:emperor"') && (html.match(/？？？/g) || []).length >= 10, '未発見は「？？？」で開けない');
    App.dexUnitInfo('kabuto');
    const m = document.getElementById('modalBox')._html;
    for (const w of ['カブト型', '基本の能力', 'HP', '攻撃', '防御', '移動', '射程', '相性', '得意', '苦手', '装備スロット', '仲間になる', '最初から仲間', 'ストーリーで出てくる', 'いまの', UNIT_INFO.kabuto.desc])
      ok(m.includes(w), 'ユニットの詳細に「' + w + '」');
    App.dexUnitInfo('emperor');
    const m2 = document.getElementById('modalBox')._html;
    ok(m2.includes('仲間にならない（敵専用）') && !m2.includes('いまの'), '敵専用は「仲間にならない」、いまの能力は出ない');
    const w = Dex.unitWhere('tonbo');
    ok(w.join.includes('ストーリー') && w.join.includes('7'), '仲間になる場所（トンボ型はストーリー7のあと）');
    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
