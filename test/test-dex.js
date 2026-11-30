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
    ok(['iron_horn', 'scissor_arm', 'rinpun_shot'].every(id => Save.dexHasItem(id)), '新しく始めたセーブでも、最初の仲間の標準の武器は登録済み');
    Save.data.cleared = 7; Save.syncRecruits();
    ok(Save.dexHasItem(CLASSES.tonbo.weapon), 'あとから仲間になったユニットの標準の武器も登録');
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
    // ---- ② 装備図鑑 ----
    ok(Dex.list('weapon', 'no', 'all').length === 42 && Dex.list('part', 'no', 'all').length === 35, '武器42種（敵専用はのぞく）・パーツ35種');
    ok(Dex.list('weapon', 'no', 'all').every(e => !WEAPONS[e.id].enemyOnly), '敵専用の武器は載せない');
    ok(Dex.list('weapon', 'no', 'ranged').every(e => WEAPONS[e.id].cat === 'ranged'), '武器を種類（遠距離）で絞り込み');
    const wk = Dex.list('weapon', 'kind', 'all').map(e => ['melee', 'ranged', 'support'].indexOf(WEAPONS[e.id].cat));
    ok(wk.every((k, i) => i === 0 || wk[i - 1] <= k), '武器の種類順');
    const wr = Dex.list('weapon', 'rank', 'all').map(e => e.rank);
    ok(wr.every((r, i) => i === 0 || wr[i - 1] <= r), '武器のレア度順');
    for (const id of Dex.LIST.part()) ok(Dex.PART_KINDS.some(k => k[0] === Dex.partKind(id)), 'パーツの種類がある ' + id);
    ok(Dex.list('part', 'no', 'def').every(e => (PARTS[e.id].mod.def || 0) > 0), 'パーツを種類（防御）で絞り込み');
    ok(itemRank(WEAPONS.king_scissor) === 4 && itemRank(WEAPONS.iron_horn) === 1, 'レア度：宝箱だけの武器は4、標準武器は1');
    // 入手方法
    const shopW = Dex.itemWhere('drill_horn').map(r => r[0]);
    ok(shopW.includes('ショップ') && shopW.includes('フリーバトル'), '入手方法：ショップの武器');
    ok(Dex.itemWhere('iron_horn').some(r => r[0] === '標準装備' && r[1].includes('カブト型')), '入手方法：標準装備');
    ok(Dex.itemWhere('armor_plate').some(r => r[0] === '宝箱' && r[1].some(n => n.includes('1「はじまりの草原」'))), '入手方法：宝箱の出るステージ');
    ok(Dex.itemWhere('king_scissor').every(r => r[0] !== 'ショップ'), '宝箱だけの武器はショップに出ない');
    for (const id of Dex.LIST.weapon().concat(Dex.LIST.part())) ok(Dex.itemWhere(id).length > 0, '入手方法がある ' + id);
    // 画面
    Save.reset(); App.init();
    Save.addItem('drill_horn', 2); Save.data.roster[0].parts = ['armor_plate', null]; Save.addItem('armor_plate'); Save.removeItem('armor_plate');
    ok(Dex.owned('drill_horn') === 2 && Dex.owned('armor_plate') === 1, '所持数（倉庫＋装備中）');
    App.dexPage('item');
    let h = document.getElementById('pageBody')._html;
    ok(h.includes('data-act="dtab" data-arg="item"') && h.includes('data-act="deq" data-arg="weapon"') && h.includes('data-act="deq" data-arg="part"'), '装備タブと、武器・パーツの切りかえ');
    ok(h.includes('data-arg="weapon:drill_horn"') && !h.includes('data-arg="weapon:king_scissor"'), '手に入れた武器は開ける、未発見は開けない');
    App.dexItemInfo('drill_horn');
    const mi = document.getElementById('modalBox')._html;
    for (const w of ['ドリルホーン', '近接の武器', '性能', '威力', '命中', '射程', '持っている数', '2個', '装備できるユニット', 'カブト型', '入手方法', 'ショップ', 'くらべる', 'class="me"'])
      ok(mi.includes(w), '武器の詳細に「' + w + '」');
    ok(!mi.includes('リンプンショット'), '比較は同じ種類（近接）の武器だけ');
    ok(!mi.includes('キングシザー') && mi.includes('未発見の近接の武器が'), '比較は見つけた武器だけ（ほかは数）');
    App.dexItemInfo('armor_plate');
    const mp = document.getElementById('modalBox')._html;
    ok(mp.includes('防御のパーツ') && mp.includes('防御+2') && mp.includes('1個') && !mp.includes('くらべる'), 'パーツの詳細（比較は武器だけ）');
    // ---- ③ 達成率と「図鑑に登録！」 ----
    Save.reset(); App.init();
    const r0 = Dex.rate('unit');
    ok(r0.total === 20 && r0.got === 3, '達成率：ユニット 3/20（最初の仲間）');
    ok(Dex.rate('weapon').total === 42 && Dex.rate('part').total === 35 && Dex.rate('card').total === Object.keys(CARDS).length, '達成率の分母');
    App.dexPage('unit');
    ok(document.getElementById('pageBody')._html.includes('<span>発見</span><b>3</b><span>/20</span>'), '図鑑のページに「発見 3/20」');
    App.dexPage('item');
    ok(document.getElementById('pageBody')._html.includes(`<b>${Dex.rate('weapon').got}</b><span>/42</span>`), '装備タブは武器の達成率');
    App.title(); document.getElementById('titleMenu').onclick({ target: { closest: () => ({ dataset: { act: 'start' } }) } });
    ok(document.getElementById('titleMenu')._html.includes(`発見 ${Dex.totalRate()}%`), 'タイトルの図鑑に全体の発見率');

    // 実際に出撃して勝つ → 戦闘後の画面に「図鑑に登録！」
    const pressGo = () => document.getElementById('pageBody').listeners.click[0]({ target: { closest: () => ({ dataset: { act: 'go' }, disabled: false }) }, stopPropagation() {} });
    async function fightAndWin(i) {
      App.prep({ stage: STAGES[i], enemies: STAGES[i].enemies, mode: 'story', index: i, back: App.storyList });
      pressGo();
      for (const u of BattleUI.state.units) if (u.side === 'enemy') u.hp = 0;
      await BattleUI.endPlayerPhase();
      for (let k = 0; k < 3000 && BattleUI.mode !== 'over'; k++) await sleep();
      for (let k = 0; k < 200; k++) await sleep();
      return document.getElementById('modalBox')._html;
    }
    const newEnemies = [...new Set(STAGES[0].enemies.map(e => e.cls))].filter(c => !Save.dexHasUnit(c));
    const res1 = await fightAndWin(0);
    ok(res1.includes('勝利'), '戦闘に勝つと結果の画面');
    ok(res1.includes('図鑑に登録！'), '新しく登録されたものがあると「図鑑に登録！」');
    for (const c of newEnemies) ok(res1.includes(CLASSES[c].name), '戦った敵の名前を知らせる ' + c);
    for (const id of STAGES[0].reward.items || []) ok(res1.includes(WEAPONS[id] ? WEAPONS[id].name : PARTS[id].name), '初クリアで手に入れた装備も知らせる ' + id);
    ok(Dex.rate('unit').got > 3, '達成率が増える');
    const res2 = await fightAndWin(0);
    ok(res2.includes('勝利') && !res2.includes('図鑑に登録！'), 'もう登録済みなら知らせない');
    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
