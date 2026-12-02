// 戦闘の途中セーブ・「戦闘の続きから」・ターン終了の確認のテスト
(async () => {
  try {
    const KEY = 'mecha-mushi-battle';
    const rec = () => JSON.parse(localStorage.getItem(KEY) || 'null');
    const titleHtml = () => document.getElementById('titleMenu')._html;
    const modalHtml = () => document.getElementById('modalBox')._html;
    const pressTitle = act => document.getElementById('titleMenu').onclick({ target: { closest: () => ({ dataset: { act } }) } });
    const pressGo = () => document.getElementById('pageBody').listeners.click[0]({ target: { closest: () => ({ dataset: { act: 'go' }, disabled: false }) }, stopPropagation() {} });
    const idle = async () => { for (let k = 0; k < 5000 && (BattleUI.mode === 'busy' || BattleUI.state.phase !== 'player'); k++) await sleep(); };
    // アプリを開き直す（ページの再読み込みのかわり）
    const reopen = () => { App.init(); pressTitle('start'); };
    const story = i => ({ stage: STAGES[i], enemies: STAGES[i].enemies, mode: 'story', index: i, back: App.storyList });
    // 味方1体をその場で待機させる
    async function waitOne() {
      const u = Engine.alive(BattleUI.state, 'player').find(p => !p.acted);
      BattleUI.tapCell(u.x, u.y); BattleUI.tapCell(u.x, u.y);
      pressSheet('wait');
      await idle();
      return u;
    }

    Save.reset(); localStorage.removeItem(KEY); reopen();
    ok(!titleHtml().includes('戦闘の続きから'), '途中の戦闘がないときは「続きから」を出さない');

    // ---- ストーリー：出撃した時点で保存 ----
    App.prep(story(0)); pressGo();
    let r = rec();
    ok(r && r.v === 1 && r.cfg.mode === 'story' && r.cfg.index === 0 && r.b.turn === 1 && r.b.phase === 'player' && !r.enemyNext, '出撃すると途中セーブができる');
    ok(Save.battleLoad() !== null, '途中セーブが読める');

    // ---- 1体が行動を終えるたびに保存 ----
    const u1 = await waitOne();
    r = rec();
    ok(r.b.units.find(u => u.uid === u1.uid).acted, '行動を終えたユニットが保存される');

    // ---- 開き直すとタイトルに「戦闘の続きから」 ----
    reopen();
    ok(titleHtml().includes('戦闘の続きから') && titleHtml().includes('STAGE 1') && titleHtml().includes('ターン 1'), 'タイトルに「戦闘の続きから」（ステージとターン）');
    pressTitle('resume');
    await idle();
    let b = BattleUI.state;
    ok(b.turn === 1 && b.phase === 'player' && BattleUI.mode === 'idle', '続きから：自軍フェイズで再開');
    ok(b.units.find(u => u.uid === u1.uid).acted, '続きから：行動済みのユニットはそのまま');
    ok(b.units.filter(u => u.side === 'player' && !u.acted).length === 2, '続きから：まだのユニットは動ける');
    ok(b.deck.length === Save.data.deck.length, '続きから：デッキもそのまま');

    // ---- ターン終了の確認 ----
    BattleUI.askEndTurn();
    ok(modalHtml().includes('まだ行動していない仲間が2体います') && modalHtml().includes('ターンを終了しますか'), '行動していない仲間がいると確認する');
    pressModal('no');
    ok(BattleUI.state.phase === 'player' && BattleUI.mode === 'idle', '「やめる」ならターンは続く');
    BattleUI.askEndTurn();
    pressModal('end');
    r = rec();
    ok(r.enemyNext === true && r.b.phase === 'player' && r.b.turn === 1, 'ターン終了の直前に保存（敵フェイズは最初からやり直す）');
    await idle();
    r = rec();
    ok(BattleUI.state.turn === 2 && r.b.turn === 2 && !r.enemyNext, '自軍フェイズに戻ると保存');

    // ---- 全員行動済みなら確認しない ----
    for (const u of Engine.alive(BattleUI.state, 'player')) u.acted = true;
    document.getElementById('modalBox')._html = '';
    BattleUI.askEndTurn();
    ok(!modalHtml().includes('ターンを終了しますか'), '全員行動済みなら確認なしで終了');
    await idle();
    ok(BattleUI.state.turn === 3, '全員行動済みならすぐ敵フェイズへ');

    // ---- 敵フェイズの途中で閉じた → 敵フェイズの最初から ----
    r = rec();
    r.enemyNext = true;
    for (const u of r.b.units) if (u.side === 'player') u.acted = true;
    localStorage.setItem(KEY, JSON.stringify(r));
    reopen();
    pressTitle('resume');
    ok(BattleUI.mode === 'busy', '敵フェイズから再開するときは盤面にさわれない');
    await idle();
    ok(BattleUI.state.turn === r.b.turn + 1 && rec().b.turn === r.b.turn + 1, '敵フェイズをやり直して次の自軍フェイズへ');

    // ---- 勝ったら途中セーブを消す ----
    for (const u of BattleUI.state.units) if (u.side === 'enemy') u.hp = 0;
    await BattleUI.endPlayerPhase();
    for (let k = 0; k < 3000 && BattleUI.mode !== 'over'; k++) await sleep();
    for (let k = 0; k < 200; k++) await sleep();
    ok(modalHtml().includes('勝利'), '続きから遊んで勝てる');
    ok(localStorage.getItem(KEY) === null, '勝ったら途中セーブを消す');
    ok(Save.data.cleared === 1, '続きから勝ってもクリアになる');

    // ---- 負けても消す ----
    App.prep(story(1)); pressGo();
    for (const u of BattleUI.state.units) if (u.side === 'player') u.hp = 0;
    await BattleUI.endPlayerPhase();
    for (let k = 0; k < 3000 && BattleUI.mode !== 'over'; k++) await sleep();
    for (let k = 0; k < 200; k++) await sleep();
    ok(modalHtml().includes('敗北') && localStorage.getItem(KEY) === null, '負けたら途中セーブを消す');

    // ---- あきらめたら消す ----
    App.prep(story(1)); pressGo();
    ok(rec() !== null, 'あきらめる前は保存されている');
    document.getElementById('btnMenu').onclick();
    pressModal('quit');
    ok(localStorage.getItem(KEY) === null && BattleUI.mode === 'over', 'あきらめたら途中セーブを消す');
    ok(!titleHtml().includes('戦闘の続きから'), 'あきらめたあとは「続きから」を出さない');

    // ---- 途中の戦闘があるのに新しく出撃 → 確かめる ----
    App.prep(story(1)); pressGo();
    const keep = localStorage.getItem(KEY);
    reopen();
    App.prep(story(0)); pressGo();
    ok(modalHtml().includes('途中の戦闘があります'), '途中の戦闘があると、新しく出撃する前に確かめる');
    pressModal('no');
    ok(localStorage.getItem(KEY) === keep, '「やめる」なら途中の戦闘は残る');
    pressGo(); pressModal('go');
    ok(rec().cfg.index === 0, '「出撃する」なら新しい戦闘に');
    document.getElementById('btnMenu').onclick(); pressModal('quit');

    // ---- 荒野とフリーバトル ----
    App.prep({ stage: WILDS[0], enemies: WILDS[0].enemies, mode: 'wild', index: 0, back: App.wildList }); pressGo();
    r = rec();
    ok(r && r.cfg.mode === 'wild' && r.cfg.key === WILDS[0].key, '荒野も保存する');
    reopen();
    ok(titleHtml().includes('荒野1'), 'タイトルに荒野の続き');
    pressTitle('resume'); await idle();
    ok(BattleUI.state.w === WILDS[0].rows[0].length && BattleUI.mode === 'idle', '荒野の続きから');
    document.getElementById('btnMenu').onclick(); pressModal('quit');

    const fc = App.makeFreeCfg();
    App.prep(fc); pressGo();
    r = rec();
    ok(r && r.cfg.mode === 'free' && r.cfg.enemies.length === fc.enemies.length && r.cfg.reward.money === fc.reward.money, 'フリーバトルは敵と報酬ごと保存する');
    reopen();
    pressTitle('resume'); await idle();
    ok(BattleUI.state.units.filter(u => u.side === 'enemy').length === fc.enemies.length && BattleUI.mode === 'idle', 'フリーバトルの続きから');
    for (const u of BattleUI.state.units) if (u.side === 'enemy') u.hp = 0;
    const m0 = Save.data.money;
    await BattleUI.endPlayerPhase();
    for (let k = 0; k < 3000 && BattleUI.mode !== 'over'; k++) await sleep();
    for (let k = 0; k < 200; k++) await sleep();
    ok(Save.data.money > m0 && localStorage.getItem(KEY) === null, 'フリーバトルも続きから勝つと報酬が入る');

    // ---- 宝箱を開けた直後に閉じられても、同じ宝箱をもう一度は取れない ----
    App.prep(story(0)); pressGo();
    r = rec();
    const ch = r.b.chests.find(c => c.state === 'closed');
    Save.takeChest(STAGES[0], ch.i, ch.get);   // セーブには入ったが、途中セーブはまだ前のまま
    reopen(); pressTitle('resume'); await idle();
    ok(BattleUI.state.chests.find(c => c.i === ch.i).state === 'done', 'セーブで取得済みの宝箱は、続きからでは開けられない');
    document.getElementById('btnMenu').onclick(); pressModal('quit');

    // ---- 読めない途中データは捨てる ----
    localStorage.setItem(KEY, '{broken');
    ok(Save.battleLoad() === null && localStorage.getItem(KEY) === null, '壊れた途中データは捨てる');
    App.prep(story(0)); pressGo();
    r = rec(); document.getElementById('btnMenu').onclick(); pressModal('quit');
    const bad = (f, msg) => { const x = JSON.parse(JSON.stringify(r)); f(x); localStorage.setItem(KEY, JSON.stringify(x)); ok(Save.battleLoad() === null && localStorage.getItem(KEY) === null, msg); };
    bad(x => { x.v = 99; }, '形の版がちがう途中データは捨てる');
    bad(x => { x.cfg.name = 'ちがう名前'; }, 'ステージが合わない途中データは捨てる');
    bad(x => { x.cfg.mode = 'nazo'; }, '知らないモードは捨てる');
    bad(x => { x.b.units = []; }, 'ユニットのない途中データは捨てる');
    bad(x => { x.b.units[0].cls = 'nazo'; }, '知らない兵種は捨てる');
    bad(x => { x.b.tiles = null; }, '地形のない途中データは捨てる');
    reopen();
    ok(!titleHtml().includes('戦闘の続きから'), '捨てたあとは「続きから」を出さない');

    // ---- データを消すと途中セーブも消える ----
    App.prep(story(0)); pressGo();
    Save.reset();
    ok(localStorage.getItem(KEY) === null, 'データを消すと途中セーブも消える');

    // ---- ボタンの大きさ ----
    const css = read('css/style.css');
    ok(/\.topbar #btnEnd, \.topbar #btnMenu \{ min-height: 44px; \}/.test(css), 'ターン終了・メニューは高さ44px以上');
    ok(/\.topbar #btnEnd \{[^}]*margin-right: 4px/.test(css) && /\.topbar \{[^}]*gap: 8px/.test(css), '2つのボタンの間は12px（gap 8px + 4px）');

    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
