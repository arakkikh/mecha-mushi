'use strict';
// ===== 画面遷移・メニュー・ショップ・編成 =====
const App = (() => {
  const $ = id => document.getElementById(id);
  const D = () => Save.data;
  const rangeText = s => (s.rmin === s.rmax ? String(s.rmin) : `${s.rmin}-${s.rmax}`);
  const typeBadge = cls => { const t = TYPES[CLASSES[cls].type]; return `<span class="tybadge" style="background:${t.color}">${t.name}</span>`; };
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];

  let pageBack = null, pageHandler = null;
  let sortie = null;   // 出撃メンバー（ロスターIDの配列）
  let freeSel = { map: 0, diff: 1 };

  function show(id) {
    for (const s of document.querySelectorAll('.screen')) s.classList.remove('active');
    $(id).classList.add('active');
    // 新しい版が出ていたら、戦闘以外の画面に移ったときに切りかえる（js/update.js）
    if (typeof Updater !== 'undefined') Updater.onScreen(id);
  }

  function modal(html, onAct) {
    const m = $('modal');
    $('modalBox').innerHTML = html;
    m.classList.remove('hidden');
    $('modalBox').onclick = e => {
      const btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn || btn.disabled) return;
      m.classList.add('hidden');
      if (onAct) onAct(btn.dataset.act, btn.dataset.arg);
    };
  }

  function toast(text, ms) {
    const el = $('toast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(toast.t);
    toast.t = setTimeout(() => el.classList.remove('show'), ms || 1500);
  }

  // keep=true ならスクロール位置を保つ（同じ画面の更新用）
  function page(title, html, onBack, handler, keep) {
    show('scr-page');
    const top = $('pageBody').scrollTop;
    $('pageTitle').textContent = title;
    $('pageBody').innerHTML = html;
    $('pageBody').scrollTop = keep ? top : 0;
    $('pageMoney').textContent = `💰${D().money}`;
    pageBack = onBack; pageHandler = handler;
    // 拠点の曲（荒野モードの画面だけ荒野の曲）
    Music.play(pageMusic);
    pageMusic = 'base';
  }
  let pageMusic = 'base';   // 次に開くページの曲（荒野の画面は 'wild'）

  // ---------- タイトル ----------
  let started = false;   // 「タップしてスタート」を押したか（起動ごと）
  function title() {
    show('scr-title');
    Music.play('title');
    const d = D();
    // ドット絵のロゴと風景（作れないときは今までの文字と絵）
    const wide = Math.min(window.innerWidth || 390, 440);
    const logo = Art.logo(Math.min(wide - 70, 280));
    if (logo) $('titleLogo').innerHTML = `<div class="logo-sub">昆虫ロボ シミュレーションRPG</div><div class="logo-px">${logo}</div>`;
    const scene = Art.titleScene(d.roster.map(u => u.cls), wide - 24);
    $('titleArt').innerHTML = scene || d.roster.slice(0, 5).map(u => Art.icon(u.cls, 'player')).join('');
    const ic = (k, alt) => (Pixel.has('ui.' + k) ? Pixel.img('ui.' + k) : alt);
    const cleared = Math.min(d.cleared, STAGES.length);
    const tile = (act, k, alt, name, sub) =>
      `<button class="tbtn" data-act="${act}"><span class="ticon">${ic(k, alt)}</span><span class="tl"><b>${name}</b><small>${sub}</small></span></button>`;
    const saved = Save.battleLoad();
    const cont = saved ? `<button class="tbtn main resume" data-act="resume"><span class="ticon">${ic('free', '⚔️')}</span>
        <span class="tl"><b>戦闘の続きから</b><small>${savedBattleLabel(saved)}</small></span><span class="tgo">▶</span></button>` : '';
    $('titleMenu').innerHTML = `${cont}
      <button class="tbtn main" data-act="story"><span class="ticon">${ic('story', '📖')}</span>
        <span class="tl"><b>ストーリー</b><small>${CHAPTERS.length}章${STAGES.length}ステージ　クリア ${cleared}/${STAGES.length}</small>
        <span class="tbar"><i style="width:${Math.round(cleared / STAGES.length * 100)}%"></i></span></span><span class="tgo">▶</span></button>
      <div class="tgrid">
        ${tile('wild', 'wild', '🏜', '荒野モード', `${WILDS.filter(w => d.wild[w.key]).length}/${WILDS.length} 制覇`)}
        ${tile('free', 'free', '⚔️', 'フリーバトル', '腕だめし')}
        ${tile('units', 'units', '🔧', 'ユニット・装備', `仲間 ${d.roster.length}体`)}
        ${tile('cards', 'cards', '', 'カード', `デッキ ${d.deck.length}/${DECK_SIZE}`)}
        ${tile('shop', 'shop', '🛒', 'ショップ', `<span class="coin">${ic('coin', '💰')}</span>${d.money}`)}
        ${tile('dex', 'scroll', '📜', '図鑑', `発見 ${Dex.totalRate()}%`)}
        ${tile('settings', 'settings', '⚙️', '設定', '音量・ミニゲーム').replace('class="tbtn"', 'class="tbtn wide"')}
      </div>
      <div class="tlinks"><button data-act="help">あそびかた</button><span>｜</span><button data-act="reset">データを消す</button></div>`;
    // 起動して最初の1回は「タップしてスタート」。iOS はこのタップの中でないと音を出せないので、ここで音を有効にする
    if (!started) {
      $('titleMenu').innerHTML = `<button class="tbtn main start" data-act="start"><span class="tl"><b>タップしてスタート</b><small>音が出ます（鳴らないときはマナーモードを確認）</small></span><span class="tgo">▶</span></button>`;
    }
    $('titleMenu').onclick = e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const a = btn.dataset.act;
      if (a === 'start') { started = true; Sound.unlock(); Sound.sfx('tap'); Music.resumeWanted(); title(); }
      else if (a === 'resume') resumeBattle();
      else if (a === 'story') storyList();
      else if (a === 'free') freeBattle();
      else if (a === 'wild') wildList();
      else if (a === 'units') unitsPage();
      else if (a === 'cards') cardsPage('deck');
      else if (a === 'settings') settings(title);
      else if (a === 'dex') dexPage(null, title);
      else if (a === 'shop') shop('weapon');
      else if (a === 'help') help();
      else if (a === 'reset') {
        modal(`<h3>データを消す</h3><p>ストーリーの進行・ユニット・お金がすべて最初に戻ります。本当に消しますか？</p>
          <div class="btnrow"><button class="btn red" data-act="yes">消す</button><button class="btn gray" data-act="no">やめる</button></div>`,
        act => { if (act === 'yes') { Save.reset(); sortie = null; title(); toast('データを消しました'); } });
      }
    };
  }

  function help() {
    modal(`<h3>あそびかた</h3><div class="help">
      <p>① 味方ユニットをタップ → <b class="c-blue">青いマス</b>が移動できる範囲、<b class="c-red">赤いマス</b>が攻撃が届く範囲。</p>
      <p>② 青いマスをタップして移動 → 「攻撃」「回復」「待機」を選ぶ。もう一度自分をタップするとその場で行動。</p>
      <p>③ 攻撃する前に「与ダメージ・命中率・反撃」の予測が出ます。</p>
      <p>④ 全員が行動するか「ターン終了」で敵のターン。敵を全滅させれば勝ち！</p>
      <p><b>相性</b>：牙 ▶ 甲 ▶ 翅 ▶ 牙（有利だとダメージ1.3倍・命中+15）</p>
      <p><b>地形</b>：森＝回避+20、岩場＝防御+3、水＝飛行ユニットのみ通れる。飛行ユニットは地形の効果を受けません。</p>
      <p>敵をタップすると、その敵が動ける範囲（オレンジ）を確認できます。</p>
      <p><b>カード</b>：行動メニューの「${Art.cardMark()}カード」で、デッキ（20枚）のカードを1枚使えます（使うとそのユニットは行動終了）。各カードは1戦に1回だけ。戦闘が終わると全部戻ります。攻撃カードは必ず命中・反撃なし。輪が重なった瞬間にタップするミニゲームで威力が0.6〜1.5倍に変わります（設定でオフにすると常に1.0倍）。</p>
      <p><b>勝利条件</b>：敵全滅・ボス撃破・🚩拠点到達・Nターン防衛（🏠に敵が入ると負け）。画面上の🎯に表示されます。大きいマップは指でスクロール、2本指のピンチや＋－ボタンで拡大縮小。</p>
      <p><b>荒野モード</b>：ストーリーとは別の寄り道マップ40個。いつでも何度でも挑戦でき、勝つたびにお金とカードのドロップ（✨荒野でしか出ないレアカードも）。後半はストーリーより強い敵が出ます。</p>
      <p><b>宝箱</b>：🎁のマスで行動を終えると開きます。中身はお金・武器・パーツなど。<b>敵が先に止まると取られてしまう</b>ので急ごう！ 取った宝箱は記録され、ステージ選択に「宝箱 2/3」のように表示されます。</p>
      </div><div class="btnrow"><button class="btn" data-act="ok">OK</button></div>`);
  }

  // ---------- ストーリー ----------
  function storyList() {
    const d = D();
    const chapterOf = i => CHAPTERS.findIndex(c => i + 1 <= c.to);
    const html = STAGES.map((st, i) => {
      const ch = chapterOf(i);
      const head = (i === 0 || chapterOf(i - 1) !== ch) && CHAPTERS[ch]
        ? `<div class="chapter ${i > d.cleared ? 'locked' : ''}"><b>${CHAPTERS[ch].name}</b><small>${i > d.cleared ? '？？？' : CHAPTERS[ch].desc}</small></div>` : '';
      const locked = i > d.cleared;
      const cleared = i < d.cleared;
      const lv = Math.max(...st.enemies.map(e => e.lv));
      const cc = Save.chestCount(st);
      return head + `<button class="stage ${locked ? 'locked' : ''} ${cleared ? 'cleared' : ''}" data-act="stage" data-arg="${i}" ${locked ? 'disabled' : ''}>
        <div class="stage-no">${locked ? '🔒' : cleared ? '★' : 'NEW'}<br><small>STAGE ${i + 1}</small></div>
        <div class="grow"><div class="stage-name">${locked ? '？？？' : st.name}</div>
        <div class="muted">${locked ? '前のステージをクリアすると解放' : `🎯${Engine.goalText(st.goal || { type: 'rout' }, true)} / 敵${st.enemies.length + (st.waves || []).reduce((a, w) => a + w.enemies.length, 0)}体 / 最大Lv${lv}`}</div>
        ${!locked && cc.total ? `<div class="chestinfo ${cc.got === cc.total ? 'done' : ''}">🎁 宝箱 ${cc.got}/${cc.total}${cc.got === cc.total ? ' コンプリート！' : ''}</div>` : ''}</div>
        ${locked ? '' : miniMap(st)}
      </button>`;
    }).join('');
    page('ストーリー', html + (d.cleared >= STAGES.length ? '<div class="card center">🏆 全ステージクリア！おめでとう！<br><span class="muted">フリーバトルでさらに鍛えよう</span></div>' : ''), title, (a, arg) => {
      if (a === 'stage') stageIntro(Number(arg));
    });
  }

  function enemyIcons(list) {
    return `<div class="foes">${list.map(e => `<div class="foe ${e.boss ? 'boss' : ''}">${Art.icon(e.cls, 'enemy')}<small>Lv${e.lv}</small></div>`).join('')}</div>`;
  }

  function stageIntro(i) {
    const st = STAGES[i];
    const first = i >= D().cleared;
    const items = first ? (st.reward.items || []).map(id => Art.item(id, true) + Save.item(id).name).concat((st.reward.cards || []).map(id => Art.card(id, true) + CARDS[id].name)).join('・') : '';
    const g = st.goal || { type: 'rout' };
    const waveN = (st.waves || []).reduce((a, w) => a + w.enemies.length, 0);
    modal(`<h3>STAGE ${i + 1}<br>${st.name}</h3>
      <div class="story">${st.story.replace(/\n/g, '<br>')}</div>
      <div class="goalbox">🎯 勝利条件：<b>${Engine.goalText(g)}</b><br><small>出撃 ${st.start.length}体 / マップ ${st.rows[0].length}×${st.rows.length}${waveN ? ` / 増援 ${waveN}体` : ''}</small></div>
      <div class="muted">敵の編成</div>${enemyIcons(st.enemies)}
      ${chestLine(st)}
      <div class="reward"><span>報酬</span><b>💰${first ? st.reward.money : Math.floor(st.reward.money / 2)}${items ? ' ＋ ' + items : ''}</b></div>
      <div class="btnrow"><button class="btn" data-act="go">出撃準備へ</button><button class="btn gray" data-act="no">やめる</button></div>`,
    act => {
      if (act !== 'go') return;
      prep({ stage: st, enemies: st.enemies, mode: 'story', index: i, back: storyList });
    });
  }

  function chestLine(st) {
    const cc = Save.chestCount(st);
    if (!cc.total) return '';
    return `<div class="reward"><span>宝箱</span><b class="chestinfo ${cc.got === cc.total ? 'done' : ''}">🎁 ${cc.got}/${cc.total}${cc.got === cc.total ? ' 全部取った！' : ''}</b></div>`;
  }

  // ---------- 出撃準備 ----------
  function prep(cfg) {
    const d = D();
    const slots = cfg.stage.start.length;
    if (!sortie) sortie = d.roster.slice(0, slots).map(u => u.id);
    sortie = sortie.filter(id => d.roster.some(u => u.id === id)).slice(0, slots);
    if (!sortie.length) sortie = d.roster.slice(0, slots).map(u => u.id);
    const html = `<div class="muted center">出撃するユニットをタップで選択（最大${slots}体）</div>` +
      d.roster.map(u => {
        const on = sortie.includes(u.id);
        return `<div class="ucard selectable ${on ? 'on' : ''}" data-act="toggle" data-arg="${u.id}">
          <div class="check">${on ? '✔' : ''}</div>${unitInner(u)}
          <button class="btn small gray" data-act="equip" data-arg="${u.id}">装備</button></div>`;
      }).join('') +
      `<div class="muted">敵の編成</div>${enemyIcons(cfg.enemies)}
      <button class="slot" data-act="deck"><span class="slot-k">デッキ</span><span class="grow"><b>${Art.cardMark()}${d.deck.length}/${DECK_SIZE}枚</b>${d.deck.length < DECK_SIZE ? ' <small class="down">（まだ入れられます）</small>' : ''}<br><small>${deckSummary()}</small></span><span class="chev">›</span></button>
      <button class="btn red big" data-act="go" ${sortie.length ? '' : 'disabled'}>⚔️ 出撃！（${sortie.length}体）</button>`;
    if (cfg.mode === 'wild') pageMusic = 'wild';   // 荒野の出撃準備は荒野の曲のまま
    page('出撃準備', html, cfg.back, (a, arg) => {
      const id = Number(arg);
      if (a === 'equip') { unitDetail(d.roster.find(u => u.id === id), () => prep(cfg)); return; }
      if (a === 'toggle') {
        if (sortie.includes(id)) sortie = sortie.filter(x => x !== id);
        else if (sortie.length < slots) sortie.push(id);
        else toast(`出撃できるのは${slots}体までです`);
        prep(cfg);
      }
      if (a === 'deck') cardsPage('deck', () => prep(cfg));
      if (a === 'go') {
        // 途中の戦闘が残っていたら、新しく始めると消えることを確かめる
        if (Save.battleLoad()) {
          modal(`<h3>途中の戦闘があります</h3><p class="center">新しく出撃すると、途中の戦闘は消えます。<br>出撃しますか？</p>
            <div class="btnrow"><button class="btn red" data-act="go">出撃する</button><button class="btn gray" data-act="no">やめる</button></div>`,
          act => { if (act === 'go') startBattle(cfg); });
        } else startBattle(cfg);
      }
    });
  }
  function deckSummary() {
    const n = {};
    for (const id of D().deck) n[CARDS[id].kind] = (n[CARDS[id].kind] || 0) + 1;
    return Object.keys(CARD_KINDS).filter(k => n[k]).map(k => `${Art.kind(k)}${CARD_KINDS[k].name}${n[k]}`).join(' ') || 'カードが入っていません';
  }

  // ---------- 戦闘 ----------
  // 戦闘の曲を選ぶための章（0〜5）。ストーリーとフリーバトルはマップの章、荒野は番号を6段階に分ける
  function chapterOf(cfg) {
    if (cfg.mode === 'wild') return Math.min(5, Math.floor((cfg.index || 0) / Math.ceil(WILDS.length / 6)));
    const i = STAGES.indexOf(cfg.stage) >= 0 ? STAGES.indexOf(cfg.stage) : STAGES.findIndex(s => s.name === (cfg.stage && cfg.stage.name));
    const ch = CHAPTERS.findIndex(c => i < c.to);
    return Math.max(0, Math.min(5, ch < 0 ? CHAPTERS.length - 1 : ch));
  }

  function startBattle(cfg) {
    const d = D();
    const party = sortie.map(id => d.roster.find(u => u.id === id)).filter(Boolean);
    const before = new Map(party.map(u => [u.id, u.lv]));
    show('scr-battle');
    const got = [];
    const extra = battleExtra(cfg, got);
    extra.chestsTaken = cfg.mode === 'story' || cfg.mode === 'wild' ? Save.chestsTaken(cfg.stage) : undefined;
    extra.deck = D().deck.slice();
    extra.minigame = D().settings.minigame;
    extra.chapter = chapterOf(cfg);
    const dexSnap = Save.dexSnapshot();             // 戦闘後に「図鑑に登録！」を知らせるため、登録前の状態を写す
    Save.dexEnemies(cfg.enemies); Save.write();   // 戦った敵を図鑑に
    extra.onSave = battleSaver(cfg, sortie.slice(), before, got, dexSnap, extra);
    BattleUI.start(cfg.stage, party, cfg.enemies, (r, b) => onBattleEnd(cfg, r, b, before, got, dexSnap), extra);
  }

  // 宝箱（ストーリー・荒野だけ）
  function battleExtra(cfg, got) {
    return cfg.mode === 'story' || cfg.mode === 'wild' ? {
      onChest: ev => { Save.takeChest(cfg.stage, ev.idx, ev.get); got.push(ev.get); },
    } : { noChests: true };
  }

  // ---------- 戦闘の途中セーブ（js/save.js の battleSave） ----------
  // 戦闘の区切りごとに、続きを始めるのに必要なものをまとめて保存する
  function battleSaver(cfg, party, before, got, dexSnap, extra) {
    const c = { mode: cfg.mode, index: cfg.index, name: cfg.stage.name, key: cfg.stage.key };
    if (cfg.mode === 'free') Object.assign(c, { stage: cfg.stage, enemies: cfg.enemies, reward: cfg.reward });
    return data => Save.battleSave({
      v: 1, at: Date.now(), cfg: c, party, before: [...before], got, dexSnap,
      minigame: extra.minigame, chapter: extra.chapter, b: data.b, enemyNext: data.enemyNext,
    });
  }

  // 保存した戦闘のステージ情報（cfg）を作り直す。作れなければ null
  function cfgFromSaved(c) {
    if (c.mode === 'story' && STAGES[c.index]) return { stage: STAGES[c.index], enemies: STAGES[c.index].enemies, mode: 'story', index: c.index, back: storyList };
    if (c.mode === 'wild' && WILDS[c.index]) return { stage: WILDS[c.index], enemies: WILDS[c.index].enemies, mode: 'wild', index: c.index, back: wildList };
    if (c.mode === 'free') return { stage: c.stage, enemies: c.enemies, mode: 'free', reward: c.reward, back: freeBattle };
    return null;
  }

  // 「戦闘の続きから」
  function resumeBattle() {
    const rec = Save.battleLoad();
    const cfg = rec && cfgFromSaved(rec.cfg);
    if (!cfg) { Save.battleClear(); toast('続きのデータが読めませんでした'); title(); return; }
    const d = D();
    sortie = rec.party.filter(id => d.roster.some(u => u.id === id));
    const before = new Map(rec.before);
    const got = rec.got || [];
    // 宝箱を開けた直後（次の保存の前）に閉じられた場合：セーブでは取得済みなので、もう開けられないようにする
    if (cfg.mode !== 'free') {
      const taken = Save.chestsTaken(cfg.stage);
      for (const c of rec.b.chests) if (c.state === 'closed' && taken.includes(c.i)) c.state = 'done';
    }
    const extra = battleExtra(cfg, got);
    extra.deck = rec.b.deck.map(c => c.id);
    extra.minigame = rec.minigame;
    extra.chapter = rec.chapter;
    extra.onSave = battleSaver(cfg, rec.party, before, got, rec.dexSnap, extra);
    show('scr-battle');
    BattleUI.resume({ b: rec.b, enemyNext: rec.enemyNext }, cfg.stage, (r, b) => onBattleEnd(cfg, r, b, before, got, rec.dexSnap), extra);
  }

  // 途中の戦闘の説明（タイトルのボタン用）
  function savedBattleLabel(rec) {
    const c = rec.cfg;
    const where = c.mode === 'story' ? `STAGE ${c.index + 1} ${c.name}` : c.mode === 'wild' ? `荒野${c.index + 1} ${c.name}` : `フリーバトル ${c.name}`;
    return `${where}　ターン ${rec.b.turn}`;
  }

  function onBattleEnd(cfg, r, b, before, got, dexSnap) {
    const d = D();
    Save.applyBattle(b); // 経験値は負けても残る
    const lines = [];
    // 宝箱の中身は勝ち負けに関係なく持ち帰れる
    for (const g of got || []) lines.push(`<div class="reward"><span>🎁 宝箱</span><b>${Art.getHtml(g)}</b></div>`);
    const stolen = b.chests.filter(c => c.state === 'stolen').length;
    if (stolen) lines.push(`<div class="reward"><span>宝箱</span><b class="down">敵に${stolen}個取られた…</b></div>`);
    let recruits = [];
    if (r === 'win') {
      let money = 0, items = [], cards = [];
      if (cfg.mode === 'story') {
        const first = cfg.index >= d.cleared;
        money = first ? cfg.stage.reward.money : Math.floor(cfg.stage.reward.money / 2);
        if (first) {
          items = (cfg.stage.reward.items || []).slice();
          cards = (cfg.stage.reward.cards || []).slice();
          d.cleared = cfg.index + 1;
          recruits = Save.syncRecruits();
        }
      } else if (cfg.mode === 'wild') {
        const k = cfg.stage.key;
        const first = !d.wild[k];
        d.wild[k] = (d.wild[k] || 0) + 1;
        money = cfg.stage.reward.money * (first ? 2 : 1);
        if (first) lines.push('<div class="reward new"><span>はじめてクリア</span><b>お金2倍！</b></div>');
        for (const dr of cfg.stage.reward.drops || []) {
          if (Math.random() >= dr.rate) continue;
          if (dr.card) { cards.push(dr.card); if (CARDS[dr.card].only === 'wild') lines.push(`<div class="reward new"><span>✨ レアドロップ！</span><b>${CARDS[dr.card].name}</b></div>`); }
          if (dr.item) items.push(dr.item);
        }
      } else {
        money = cfg.reward.money;
        items = cfg.reward.items;
        cards = cfg.reward.cards || [];
        d.freeWins = (d.freeWins || 0) + 1;
      }
      // ラッキーコイン：出撃中のユニットの装備ぶんお金が増える
      const gold = b.units.filter(u => u.side === 'player').reduce((a, u) => a + (u.gold || 0), 0);
      if (gold) money = Math.round(money * (1 + gold / 100));
      d.money += money;
      for (const id of items) Save.addItem(id);
      lines.push(`<div class="reward"><span>お金</span><b>💰 +${money}</b></div>`);
      for (const id of items) lines.push(`<div class="reward"><span>入手</span><b>${Art.item(id) || '🎁'} ${Save.item(id).name}</b></div>`);
      for (const id of cards) { Save.addCard(id); lines.push(`<div class="reward"><span>カード</span><b>${Art.getHtml({ card: id })}</b></div>`); }
    }
    for (const u of d.roster) {
      if (before.has(u.id) && u.lv > before.get(u.id)) {
        lines.push(`<div class="reward"><span>${u.name}</span><b>⬆ Lv${before.get(u.id)} → Lv${u.lv}</b></div>`);
      }
    }
    for (const u of recruits) {
      lines.push(`<div class="reward new"><span>新しい仲間！</span><b>${Art.icon(u.cls, 'player')} ${u.name}（${CLASSES[u.cls].name}）</b></div>`);
    }
    if (dexSnap) { const n = dexNotice(Save.dexNew(dexSnap)); if (n) lines.push(n); }
    Save.write();
    Save.battleClear();   // 結果を保存したので、途中セーブはもういらない
    const win = r === 'win';
    const hasNext = cfg.mode === 'story' && win && cfg.index + 1 < STAGES.length;
    modal(`<h3 class="${win ? 'result-win' : 'result-lose'}">${win ? '🏆 勝利！' : '💥 敗北…'}</h3>
      ${win ? '' : '<p class="center muted">経験値は持ち帰りました。装備を見直して再挑戦しよう！</p>'}
      ${lines.join('')}
      ${cfg.mode === 'story' && win && cfg.index + 1 === STAGES.length ? '<p class="center">ガラクタ大王をたおし、天空要塞はくずれ落ちた。<br>ガラクタ軍団はいなくなり、虫たちの国に平和が戻った。<br><b>— ストーリークリア！ —</b><br><small class="muted">荒野モードでさらに強い敵が待っている…</small></p>' : ''}
      ${cfg.mode === 'story' && win && cfg.index + 1 < STAGES.length && CHAPTERS.some(c => c.to === cfg.index + 1) ? `<p class="center c-gold"><b>${CHAPTERS.find(c => c.to === cfg.index + 1).name} クリア！</b></p>` : ''}
      <div class="btnrow">
        ${hasNext ? '<button class="btn" data-act="next">次のステージへ</button>' : ''}
        ${cfg.mode === 'wild' && win && cfg.index + 1 < WILDS.length ? '<button class="btn" data-act="wnext">次のマップへ</button>' : ''}
        <button class="btn ${hasNext ? 'gray' : ''}" data-act="retry">${win ? 'もう一度' : '再挑戦'}</button>
        <button class="btn gray" data-act="menu">${cfg.mode === 'story' ? 'ステージ選択' : cfg.mode === 'wild' ? '荒野マップ' : 'フリーバトル'}</button>
      </div>`,
    act => {
      if (act === 'next') stageIntro(cfg.index + 1);
      else if (act === 'wnext') wildIntro(cfg.index + 1);
      else if (act === 'retry') prep(cfg.mode === 'free' ? makeFreeCfg() : cfg);
      else cfg.mode === 'story' ? storyList() : cfg.mode === 'wild' ? wildList() : freeBattle();
    });
  }

  // ---------- 荒野モード ----------
  const AREA_NAMES = ['草原エリア', '砂漠エリア', '湿地エリア', '工場エリア', '天空エリア'];
  function wildList() {
    const d = D();
    const myLv = avgLv();
    const html = `<div class="card muted">ストーリーとは別の、寄り道用のマップです。いつでも何度でも挑戦でき、経験値・お金・カード稼ぎに使えます。
      後半のマップはストーリーより強い敵が出ます。<br>あなたの平均Lv <b>${myLv}</b></div>` +
      WILDS.map((w, i) => {
        const head = i % 8 === 0 ? `<div class="chapter"><b>${AREA_NAMES[i / 8] || 'エリア'}</b><small>推奨Lv ${w.lv}〜${WILDS[Math.min(WILDS.length - 1, i + 7)].lv}</small></div>` : '';
        const n = d.wild[w.key] || 0;
        const cc = Save.chestCount(w);
        const rare = (w.reward.drops || []).some(dr => dr.card && CARDS[dr.card].only === 'wild');
        const hard = w.lv > myLv + 4;
        return head + `<button class="stage ${n ? 'cleared' : ''}" data-act="wmap" data-arg="${i}">
          <div class="stage-no">${n ? '★' : '　'}<br><small>荒野${i + 1}</small></div>
          <div class="grow"><div class="stage-name">${w.name}</div>
          <div class="muted">推奨Lv<b class="${hard ? 'down' : ''}">${w.lv}</b> / 🎯${Engine.goalText(w.goal || { type: 'rout' }, true)} / 敵${w.enemies.length}体${n ? ` / ${n}回クリア` : ''}</div>
          <div class="chestinfo ${cc.got === cc.total ? 'done' : ''}">🎁 宝箱 ${cc.got}/${cc.total}${rare ? ' <span class="rare">✨レアカードあり</span>' : ''}</div></div>
          ${miniMap(w)}</button>`;
      }).join('');
    pageMusic = 'wild';
    page('荒野モード', html, title, (a, arg) => { if (a === 'wmap') wildIntro(Number(arg)); }, true);
  }
  function wildIntro(i) {
    const w = WILDS[i];
    const d = D();
    const drops = (w.reward.drops || []).map(dr => dr.card ? `${d.seen[dr.card] || CARDS[dr.card].only !== 'wild' ? Art.card(dr.card, true) + CARDS[dr.card].name : Art.cardMark() + '？？？'} <small>${Math.round(dr.rate * 100)}%</small>` : '').join('<br>');
    modal(`<h3>荒野${i + 1}<br>${w.name}</h3>
      <div class="goalbox">🎯 勝利条件：<b>${Engine.goalText(w.goal || { type: 'rout' })}</b><br><small>推奨Lv ${w.lv} / 出撃 ${w.start.length}体 / マップ ${w.rows[0].length}×${w.rows.length}</small></div>
      <div class="muted">敵の編成</div>${enemyIcons(w.enemies)}
      ${chestLine(w)}
      <div class="reward"><span>お金</span><b>💰${w.reward.money}${d.wild[w.key] ? '' : '（初回は2倍）'}</b></div>
      <div class="reward"><span>ドロップ</span><b class="right">${drops}</b></div>
      <div class="btnrow"><button class="btn" data-act="go">出撃準備へ</button><button class="btn gray" data-act="no">やめる</button></div>`,
    act => { if (act === 'go') prep({ stage: w, enemies: w.enemies, mode: 'wild', index: i, back: wildList }); });
  }

  // ---------- フリーバトル ----------
  const DIFFS = [
    { name: 'やさしい', dl: -2, n: 3, mult: 0.6, drop: 0.3 },
    { name: 'ふつう', dl: 0, n: 4, mult: 1, drop: 0.5 },
    { name: 'むずかしい', dl: 2, n: 5, mult: 1.5, drop: 0.7 },
    { name: 'おに', dl: 4, n: 6, mult: 2.2, drop: 0.9 },
  ];

  function avgLv() {
    const r = D().roster;
    return Math.max(1, Math.round(r.reduce((s, u) => s + u.lv, 0) / r.length));
  }

  // 敵の編成をランダムに作る
  function genEnemies(stage, diff) {
    const df = DIFFS[diff];
    const base = avgLv() + df.dl;
    // これまでに出会った敵の種類から選ぶ
    const met = new Set(['ari', 'ga', 'kabuto', 'kuwagata', 'chou', 'hachi', 'tentou']);
    for (const st of STAGES.slice(0, Math.max(1, D().cleared))) for (const e of st.enemies) met.add(e.cls);
    met.delete('emperor');
    const pool = ['ari'].concat([...met]);
    const spots = [];
    for (let y = 0; y < 3; y++) for (let x = 0; x < stage.rows[0].length; x++) spots.push([x, y]);
    const list = [];
    for (let i = 0; i < df.n && spots.length; i++) {
      let cls = pick(pool);
      if (i === 0 && diff >= 2) cls = 'kamakiri';
      const ok = spots.filter(([x, y]) => TERRAIN[stage.rows[y][x]].cost[CLASSES[cls].move] < 99);
      if (!ok.length) continue;
      const [x, y] = pick(ok);
      spots.splice(spots.findIndex(s => s[0] === x && s[1] === y), 1);
      const lv = Math.max(1, Math.min(Engine.MAX_LV, base + Math.floor(Math.random() * 3) - 1 + (cls === 'kamakiri' ? 1 : 0)));
      list.push({ cls, lv, x, y, boss: cls === 'kamakiri', ai: Math.random() < 0.25 ? 'hold' : 'aggressive' });
    }
    return list;
  }

  function makeFreeCfg() {
    // フリーバトルは常に「敵全滅」（増援・宝箱なし）
    const stage = Object.assign({}, STAGES[freeSel.map], { goal: undefined, waves: undefined, chests: [] });
    const df = DIFFS[freeSel.diff];
    const enemies = genEnemies(stage, freeSel.diff);
    const lvSum = enemies.reduce((s, e) => s + e.lv, 0);
    const money = Math.round((60 + lvSum * 25) * df.mult / 10) * 10;
    const shopItems = Object.keys(WEAPONS).filter(id => inShop(WEAPONS[id])).concat(Object.keys(PARTS).filter(id => inShop(PARTS[id])));
    const items = Math.random() < df.drop ? [pick(shopItems)] : [];
    const pool = Object.keys(CARDS).filter(id => !CARDS[id].only && CARDS[id].rank <= Math.min(3, 1 + Math.floor(freeSel.diff / 1.5)));
    const cards = Math.random() < df.drop ? [pick(pool)] : [];
    return { stage, enemies, mode: 'free', reward: { money, items, cards }, back: freeBattle };
  }

  function freeBattle() {
    const open = Math.min(STAGES.length, Math.max(1, D().cleared));
    if (freeSel.map >= open) freeSel.map = 0;
    const maps = STAGES.slice(0, open).map((st, i) => `<button class="mapcard ${freeSel.map === i ? 'on' : ''}" data-act="map" data-arg="${i}">
      ${miniMap(st)}<div class="mapname">${st.name}</div></button>`).join('');
    const diffs = DIFFS.map((df, i) => `<button class="btn small ${freeSel.diff === i ? '' : 'gray'}" data-act="diff" data-arg="${i}">${df.name}</button>`).join('');
    page('フリーバトル', `
      <div class="card"><h3>敵の強さ</h3><div class="btnrow">${diffs}</div>
      <div class="muted" style="margin-top:6px">味方の平均Lv${avgLv()} → 敵 Lv${Math.max(1, avgLv() + DIFFS[freeSel.diff].dl)}前後・${DIFFS[freeSel.diff].n}体（敵の顔ぶれは毎回ランダム）</div></div>
      <div class="card"><h3>マップ</h3><div class="mapgrid">${maps}</div></div>
      <button class="btn red big" data-act="go">出撃準備へ</button>`, title, (a, arg) => {
      if (a === 'map') { freeSel.map = Number(arg); freeBattle(); }
      if (a === 'diff') { freeSel.diff = Number(arg); freeBattle(); }
      if (a === 'go') prep(makeFreeCfg());
    });
  }

  function miniMap(st) {
    const cells = st.rows.join('').split('').map(c => `<i class="t-${c}"></i>`).join('');
    return `<div class="mini" style="--c:${st.rows[0].length}">${cells}</div>`;
  }

  // ---------- ユニット・装備 ----------
  function unitInner(u) {
    const s = Engine.calcStats(u);
    return `<div class="uicon">${Art.icon(u.cls, 'player')}</div>
      <div class="grow"><div class="uname">${u.name} <small>${CLASSES[u.cls].name} Lv${u.lv}</small> ${typeBadge(u.cls)}</div>
      <div class="ustats">HP${s.maxhp} 攻${s.atk} 防${s.def} 移${s.mov} 射${rangeText(s)}${s.heal ? ' 回' + s.heal : ''}</div>
      <div class="expbar"><i style="width:${u.lv >= Engine.MAX_LV ? 100 : u.exp}%"></i></div></div>`;
  }

  function unitsPage() {
    const html = D().roster.map(u => `<div class="ucard" data-act="unit" data-arg="${u.id}">${unitInner(u)}<span class="chev">›</span></div>`).join('') +
      `<div class="card muted">相性：<b style="color:#e05050">牙</b> ▶ <b style="color:#e0a030">甲</b> ▶ <b style="color:#40b0e0">翅</b> ▶ <b style="color:#e05050">牙</b>　（有利だとダメージ1.3倍・命中+15）</div>`;
    page('ユニット・装備', html, title, (a, arg) => {
      if (a === 'unit') unitDetail(D().roster.find(u => u.id === Number(arg)), unitsPage);
    });
  }

  function weaponLine(w) {
    return `${CAT_NAMES[w.cat]} 威力${w.pow} 命中${w.hit} 射程${w.rmin === w.rmax ? w.rmin : w.rmin + '-' + w.rmax}${w.heal ? ' 回復' + w.heal : ''}${w.fx ? ` <span class="fxbadge">${FX_NAMES[w.fx]}</span>` : ''}${w.cleanse ? ' <span class="fxbadge">状態回復</span>' : ''}`;
  }
  // 店に並んでいるか
  const inShop = it => it.price > 0 && it.shop !== false && !it.enemyOnly && (!it.unlock || D().cleared >= it.unlock);

  function unitDetail(u, back) {
    const c = CLASSES[u.cls];
    const s = Engine.calcStats(u);
    const w = WEAPONS[u.weapon];
    const stat = (n, v) => `<div class="st"><span>${n}</span><b>${v}</b></div>`;
    const html = `
      <div class="card row"><div class="bigicon">${Art.icon(u.cls, 'player')}</div>
        <div class="grow"><div class="uname big">${u.name}</div>
        <div>${c.name} ${typeBadge(u.cls)} <span class="muted">${c.role}・${MOVE_NAMES[s.move]}</span></div>
        <div>Lv${u.lv} <span class="muted">EXP ${u.exp}/100</span></div>
        <div class="expbar"><i style="width:${u.lv >= Engine.MAX_LV ? 100 : u.exp}%"></i></div></div></div>
      <div class="card stats">${stat('HP', s.maxhp)}${stat('攻撃', s.atk)}${stat('防御', s.def)}${stat('移動', s.mov)}${stat('射程', rangeText(s))}${stat('命中', s.hit)}${stat('回避', s.avo)}${s.heal ? stat('回復', s.heal) : ''}${s.regen ? stat('自動回復', s.regen) : ''}</div>
      <div class="card"><h3>装備</h3>
        <button class="slot" data-act="slot" data-arg="w"><span class="slot-k">武器</span>${Art.item(u.weapon)}<span class="grow"><b>${w.name}</b><br><small>${weaponLine(w)}</small></span><span class="chev">›</span></button>
        ${[0, 1].map(i => {
          const p = u.parts[i] ? PARTS[u.parts[i]] : null;
          return `<button class="slot" data-act="slot" data-arg="${i}"><span class="slot-k">パーツ${i + 1}</span>${p ? Art.item(u.parts[i]) : ''}<span class="grow">${p ? `<b>${p.name}</b><br><small>${p.desc}</small>` : '<span class="muted">（空き）</span>'}</span><span class="chev">›</span></button>`;
        }).join('')}
      </div>`;
    page(u.name, html, back, (a, arg) => {
      if (a !== 'slot') return;
      if (arg === 'w') chooseWeapon(u, () => unitDetail(u, back));
      else choosePart(u, Number(arg), () => unitDetail(u, back));
    });
  }

  // 装備変更後の能力値の差分を文字で
  function diffText(u, change) {
    const a = Engine.calcStats(u);
    const b = Engine.calcStats(Object.assign({}, u, change));
    const out = [];
    const names = { maxhp: 'HP', atk: '攻', def: '防', mov: '移', hit: '命中', avo: '回避', heal: '回復', regen: '自動回復', expRate: '経験値%', gold: 'お金%', cardPow: 'カード威力%' };
    for (const k in names) {
      const dv = (b[k] || 0) - (a[k] || 0);
      if (dv) out.push(`<span class="${dv > 0 ? 'up' : 'down'}">${names[k]}${dv > 0 ? '+' : ''}${dv}</span>`);
    }
    if (a.rmin !== b.rmin || a.rmax !== b.rmax) out.push(`<span class="up">射程${rangeText(b)}</span>`);
    if (a.move !== b.move) out.push(`<span class="up">移動タイプ:${MOVE_NAMES[b.move]}</span>`);
    if (a.fx !== b.fx && b.fx) out.push(`<span class="up">${FX_NAMES[b.fx]}</span>`);
    for (const [k, n] of [['nopoison', '毒無効'], ['nopara', 'マヒ無効'], ['endure', 'ふんばり'], ['antiair', '対空']]) if (!a[k] && b[k]) out.push(`<span class="up">${n}</span>`);
    return out.join(' ') || '<span class="muted">変化なし</span>';
  }

  function chooseWeapon(u, done) {
    const c = CLASSES[u.cls];
    const ids = Object.keys(WEAPONS).filter(id => Save.canEquip(u, id) && (Save.isDefaultWeapon(id) || Save.count(id) > 0 || id === u.weapon));
    const rows = ids.map(id => {
      const w = WEAPONS[id];
      const cur = id === u.weapon;
      return `<button class="opt ${cur ? 'cur' : ''}" data-act="pick" data-arg="${id}" ${cur ? 'disabled' : ''}>
        <div>${Art.item(id)}<b>${w.name}</b> ${cur ? '<small>（装備中）</small>' : Save.isDefaultWeapon(id) ? '<small>（標準）</small>' : `<small>×${Save.count(id)}</small>`}</div>
        <div class="muted">${weaponLine(w)}</div><div class="diff">${cur ? '' : diffText(u, { weapon: id })}</div></button>`;
    }).join('');
    modal(`<h3>武器を選ぶ</h3><div class="muted center">${c.name}は「${c.cats.map(k => CAT_NAMES[k]).join('・')}」武器を装備できます</div>
      <div class="opts">${rows}</div><div class="muted center">ショップで新しい武器が買えます</div>
      <div class="btnrow"><button class="btn gray" data-act="close">閉じる</button></div>`,
    (act, id) => { if (act === 'pick') { Save.equipWeapon(u, id); } done(); });
  }

  function choosePart(u, slot, done) {
    const cur = u.parts[slot];
    const ids = Object.keys(PARTS).filter(id => Save.count(id) > 0);
    const rows = ids.map(id => {
      const p = PARTS[id];
      const ch = { parts: u.parts.map((x, i) => (i === slot ? id : x)) };
      return `<button class="opt" data-act="pick" data-arg="${id}"><div>${Art.item(id)}<b>${p.name}</b> <small>×${Save.count(id)}</small></div>
        <div class="muted">${p.desc}</div><div class="diff">${diffText(u, ch)}</div></button>`;
    }).join('');
    modal(`<h3>パーツ${slot + 1}を選ぶ</h3>
      <div class="opts">${cur ? `<button class="opt" data-act="remove"><b>外す</b>（${PARTS[cur].name}）</button>` : ''}${rows || '<div class="muted center">持っているパーツがありません。<br>ショップで買うか、バトルで手に入れよう。</div>'}</div>
      <div class="btnrow"><button class="btn gray" data-act="close">閉じる</button></div>`,
    (act, id) => {
      if (act === 'pick') Save.equipPart(u, slot, id);
      else if (act === 'remove') Save.equipPart(u, slot, null);
      done();
    });
  }

  // ---------- カード（デッキ編集・図鑑） ----------
  let cardFilter = 'all';
  let cardsBack = null;
  function cardFace(id, known) {
    const c = CARDS[id];
    // 一覧用の目安：--pb＝絵の下の透明な行数、--nf＝名前が1行に収まる文字の大きさ
    const nf = n => `--nf:${Math.min(12, Math.floor(940 / n.length) / 10)}px`;
    if (!known) return `<div class="cface unknown" style="--pb:${Pixel.padBottom('card.' + id)};${nf('？？？')}"><div class="cf-kind ghost">？</div><div class="cf-icon">${Pixel.has('card.' + id) ? Pixel.img('card.' + id, 'cimg', 'shadow') : '？'}</div><div class="cf-name">？？？</div><div class="stars">${'★'.repeat(c.rank)}</div></div>`;
    return `<div class="cface k-${c.kind}" data-act="cinfo" data-arg="${id}" style="--pb:${Pixel.padBottom('card.' + id)};${nf(c.name)}"><div class="cf-kind">${CARD_KINDS[c.kind].name}</div><div class="cf-icon">${Art.card(id)}</div>
      <div class="cf-name">${c.name}</div><div class="stars">${'★'.repeat(c.rank)}</div></div>`;
  }
  function cardSpecText(c) {
    const r = c.self ? '自分中心' : c.range >= 99 ? '射程∞' : '射程' + c.range;
    return [CARD_KINDS[c.kind].name, r, c.area ? '範囲' + c.area : '', c.pow ? '威力' + c.pow : '', c.heal ? '回復' + (c.heal >= 999 ? '全' : c.heal) : ''].filter(Boolean).join('・');
  }
  function cardInfo(id) {
    const c = CARDS[id];
    modal(`<div class="cgrid one">${cardFace(id, true)}</div><h3>${c.name}</h3>
      <div class="center">${cardSpecText(c)}</div><p class="center">${c.desc}</p>
      <div class="center muted">所持 ${Save.cardCount(id)}枚 / デッキに${Save.inDeck(id)}枚${c.only === 'synth' ? '<br>※合成でしか作れない' : c.only === 'wild' ? '<br>※荒野の宝箱でしか見つからない' : ''}</div>
      <div class="btnrow"><button class="btn" data-act="ok">閉じる</button></div>`);
  }
  function cardTabs(tab) {
    return `<div class="tabs">${[['deck', 'デッキ編集'], ['synth', '合成'], ['book', '図鑑']].map(([k, n]) => `<button class="tab ${tab === k ? 'on' : ''}" data-act="ctab" data-arg="${k}">${n}</button>`).join('')}</div>`;
  }
  function cardsPage(tab, back, keep) {
    if (back) cardsBack = back;
    if (!back && !keep) cardsBack = title;
    const d = D();
    let html = cardTabs(tab);
    if (tab === 'deck') {
      const kinds = [['all', 'すべて']].concat(Object.keys(CARD_KINDS).map(k => [k, Art.kind(k) + CARD_KINDS[k].name]));
      const ids = Object.keys(d.cards).filter(id => cardFilter === 'all' || CARDS[id].kind === cardFilter)
        .sort((a, b) => Object.keys(CARD_KINDS).indexOf(CARDS[a].kind) - Object.keys(CARD_KINDS).indexOf(CARDS[b].kind) || CARDS[a].rank - CARDS[b].rank);
      html += `<div class="deckbar"><div class="deckcount ${d.deck.length === DECK_SIZE ? 'full' : ''}">デッキ <b>${d.deck.length}</b>/${DECK_SIZE}</div>
        <button class="btn small" data-act="auto">おまかせ</button><button class="btn small gray" data-act="clear">全部外す</button></div>
        <div class="muted small center">${deckSummary()}</div>
        <div class="chips">${kinds.map(([k, n]) => `<button class="chip ${cardFilter === k ? 'on' : ''}" data-act="filter" data-arg="${k}">${n}</button>`).join('')}</div>` +
        ids.map(id => {
          const c = CARDS[id], n = Save.inDeck(id), lim = Save.deckLimit(id);
          return `<div class="crow k-${c.kind} ${n ? 'in' : ''}"><span class="bc-icon" data-act="cinfo" data-arg="${id}">${Art.card(id)}</span>
            <span class="grow" data-act="cinfo" data-arg="${id}"><b>${c.name}</b> <small class="stars">${'★'.repeat(c.rank)}</small><br><small>${cardSpecText(c)}</small><br><small class="muted">${c.desc}</small></span>
            <span class="stepper"><button data-act="minus" data-arg="${id}" ${n ? '' : 'disabled'}>−</button><b>${n}</b><small>/${lim}</small>
            <button data-act="plus" data-arg="${id}" ${n < lim && d.deck.length < DECK_SIZE ? '' : 'disabled'}>＋</button></span></div>`;
        }).join('') + `<div class="muted center small">同じカードは${DECK_MAX_SAME}枚まで（持っている枚数まで）入れられます</div>`;
    } else if (tab === 'synth') {
      html += synthHtml();
    } else {
      const all = Object.keys(CARDS);
      const seen = all.filter(id => d.seen[id]).length;
      html += `<div class="card center">見つけたカード <b>${seen}</b> / ${all.length}</div>
        <div class="cgrid book">${all.map(id => cardFace(id, d.seen[id])).join('')}</div>`;
    }
    page('カード', html, cardsBack, (a, arg) => {
      if (a === 'ctab' && arg === 'book') dexPage('card', () => cardsPage('deck', null, true));
      else if (a === 'ctab') cardsPage(arg, null, true);
      else if (a === 'filter') { cardFilter = arg; cardsPage('deck', null, true); }
      else if (a === 'plus') { Save.deckAdd(arg); cardsPage('deck', null, true); }
      else if (a === 'minus') { Save.deckRemove(arg); cardsPage('deck', null, true); }
      else if (a === 'auto') { Save.autoDeck(); toast('おまかせでデッキを組みました'); cardsPage('deck', null, true); }
      else if (a === 'clear') { Save.deckClear(); cardsPage('deck', null, true); }
      else if (a === 'cinfo') cardInfo(arg);
      else if (a === 'potadd') { if (pot.length < SYNTH_SLOTS && potLeft(arg) > 0) pot.push(arg); cardsPage('synth', null, true); }
      else if (a === 'potdel') { pot.splice(Number(arg), 1); cardsPage('synth', null, true); }
      else if (a === 'potclear') { pot = []; cardsPage('synth', null, true); }
      else if (a === 'potfill') { pot = Save.recipeList(arg); cardsPage('synth', null, true); }
      else if (a === 'synth') doSynth();
    }, keep);
  }


  // ---------- 図鑑（カード・ユニット・装備） ----------
  // 一覧の計算は js/dex.js、データは js/data.js（UNIT_INFO・itemRank・ITEM_NOTES）
  let dexTab = 'unit', dexEq = 'weapon', dexBack = null;
  const dexSort = {}, dexFilter = {};
  const DEX_TABS = [['card', 'カード'], ['unit', 'ユニット'], ['item', '装備']];
  const stars = n => '★'.repeat(n);
  const nameFont = n => `--nf:${Math.min(12, Math.floor(940 / n.length) / 10)}px`;
  // 一覧のタイル（未発見はドット絵のシルエットと「？？？」）
  const DEX_FACE = {
    unit: id => ({ key: `unit.${id}.${CLASSES[id].enemyOnly ? 'enemy' : 'player'}`, band: CLASSES[id].enemyOnly ? '#8a1e2c' : TYPES[CLASSES[id].type].color, label: CLASSES[id].enemyOnly ? '敵専用' : TYPES[CLASSES[id].type].name + 'タイプ', name: CLASSES[id].name }),
    weapon: id => ({ key: 'item.' + id, band: CAT_COLOR[WEAPONS[id].cat], label: CAT_NAMES[WEAPONS[id].cat], name: WEAPONS[id].name }),
    part: id => { const k = Dex.partKind(id); return { key: 'item.' + id, band: PART_COLOR[k], label: Dex.PART_KINDS.find(x => x[0] === k)[1], name: PARTS[id].name }; },
  };
  function dexFace(kind, e) {
    if (kind === 'card') return cardFace(e.id, e.known);
    const f = DEX_FACE[kind](e.id);
    const pb = Pixel.padBottom(f.key);
    if (!e.known) return `<div class="cface unknown" style="--pb:${pb};${nameFont('？？？')}"><div class="cf-kind ghost">？</div><div class="cf-icon">${Pixel.img(f.key, 'cimg', 'shadow')}</div><div class="cf-name">？？？</div><div class="stars">${stars(e.rank)}</div></div>`;
    return `<div class="cface" data-act="dinfo" data-arg="${kind}:${e.id}" style="--kc:${f.band};--pb:${pb};${nameFont(f.name)}"><div class="cf-kind">${f.label}</div><div class="cf-icon">${Pixel.img(f.key, 'cimg')}</div>
      <div class="cf-name">${f.name}</div><div class="stars">${stars(e.rank)}</div></div>`;
  }
  function dexPage(tab, back, keep) {
    if (tab) dexTab = tab;
    if (back) dexBack = back;
    else if (!keep) dexBack = title;
    const kind = dexTab === 'item' ? dexEq : dexTab;
    const sort = dexSort[kind] || 'no', filter = dexFilter[kind] || 'all';
    const chip = (act, k, n, on) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-arg="${k}">${n}</button>`;
    const html = `<div class="tabs">${DEX_TABS.map(([k, n]) => `<button class="tab ${dexTab === k ? 'on' : ''}" data-act="dtab" data-arg="${k}">${n}</button>`).join('')}</div>
      ${dexTab === 'item' ? `<div class="tabs sub">${[['weapon', '武器'], ['part', 'パーツ']].map(([k, n]) => `<button class="tab ${dexEq === k ? 'on' : ''}" data-act="deq" data-arg="${k}">${n}</button>`).join('')}</div>` : ''}
      ${dexRate(kind)}
      <div class="dexctl"><span class="dexlbl">並び</span><div class="chips">${Dex.SORTS.map(([k, n]) => chip('dsort', k, n, sort === k)).join('')}</div></div>
      <div class="dexctl"><span class="dexlbl">種類</span><div class="chips">${chip('dfilter', 'all', 'すべて', filter === 'all')}${Dex.KIND[kind].opts.map(([k, n]) => chip('dfilter', k, n, filter === k)).join('')}</div></div>
      <div class="cgrid book">${Dex.list(kind, sort, filter).map(e => dexFace(kind, e)).join('')}</div>`;
    page('図鑑', html, dexBack, (a, arg) => {
      if (a === 'dtab') dexPage(arg, null, true);
      else if (a === 'deq') { dexEq = arg; dexPage('item', null, true); }
      else if (a === 'dsort') { dexSort[kind] = arg; dexPage(null, null, true); }
      else if (a === 'dfilter') { dexFilter[kind] = arg; dexPage(null, null, true); }
      else if (a === 'cinfo') cardInfo(arg);
      else if (a === 'dinfo') { const [k, id] = arg.split(':'); if (k === 'unit') dexUnitInfo(id); else if (DEX_INFO[k]) DEX_INFO[k](id); }
    }, keep);
  }
  const DEX_INFO = {};
  // 達成率「発見 23/42」とバー
  function dexRate(kind) {
    const r = Dex.rate(kind), pct = Math.floor(r.got / r.total * 100);
    return `<div class="dexrate"><span>発見</span><b>${r.got}</b><span>/${r.total}</span><span class="tbar"><i style="width:${pct}%"></i></span><small>${pct}%</small></div>`;
  }
  // 戦闘後の「図鑑に登録！」：新しく登録されたものを、多いときは数をまとめて短く
  function dexNotice(nw) {
    const parts = [
      ...nw.units.map(k => `${Art.icon(k, CLASSES[k].enemyOnly ? 'enemy' : 'player')}${CLASSES[k].name}`),
      ...nw.items.map(id => `${Art.item(id, true)}${Save.item(id).name}`),
      ...nw.cards.map(id => `${Art.card(id, true)}${CARDS[id].name}`),
    ];
    if (!parts.length) return '';
    const show = parts.slice(0, 4).map(p => `<span class="dexnew">${p}</span>`).join('');
    return `<div class="reward new dexnote"><span>図鑑に登録！</span><b>${show}${parts.length > 4 ? `<span class="dexnew more">ほか${parts.length - 4}件</span>` : ''}</b></div>`;
  }
  // 装備の詳細（武器・パーツ）
  const CAT_COLOR = { melee: '#e05050', ranged: '#40b0e0', support: '#3ccf6e' };
  const PART_COLOR = { atk: '#e05050', def: '#e0a030', hp: '#3ccf6e', move: '#40b0e0', aim: '#8a6cff', etc: '#7d8aa3' };
  function dexItemInfo(id) {
    const isW = !!WEAPONS[id], it = WEAPONS[id] || PARTS[id];
    const kindName = isW ? CAT_NAMES[it.cat] + 'の武器' : Dex.PART_KINDS.find(k => k[0] === Dex.partKind(id))[1] + 'のパーツ';
    const st = (n, v) => `<div class="st"><span>${n}</span><b>${v}</b></div>`;
    const range = w => (w.rmin === w.rmax ? w.rmin : w.rmin + '-' + w.rmax);
    const perf = isW
      ? `<div class="stats">${st('威力', it.pow)}${st('命中', it.hit)}${st('射程', range(it))}${it.heal ? st('回復', it.heal) : ''}</div>
         <div>${it.fx ? `<span class="fxbadge">${FX_NAMES[it.fx]}</span> ` : ''}${it.cleanse ? '<span class="fxbadge">状態回復</span> ' : ''}${!it.fx && !it.cleanse ? '<span class="muted">特別な効果なし</span>' : ''}</div>`
      : `<div><b>${it.desc}</b></div>`;
    const who = Dex.equippers(id).map(k => Save.dexHasUnit(k)
      ? `<span class="tag">${Art.icon(k, 'player')}${CLASSES[k].name}</span>`
      : '<span class="tag lock">？？？</span>').join('');
    const where = Dex.itemWhere(id).map(([k, v]) => `<div class="dexrow"><b>${k}</b>${Array.isArray(v) ? `<div class="dexwhere">${v.map(n => `<span class="tag">${n}</span>`).join('')}</div>` : `<span>${v}</span>`}</div>`).join('');
    // 同じ種類の武器との比較（見つけたものだけ・威力の高い順）
    let cmp = '';
    if (isW) {
      const same = Dex.LIST.weapon().filter(k => WEAPONS[k].cat === it.cat);
      const found = same.filter(k => Save.dexHasItem(k) || k === id).sort((a, b) => WEAPONS[b].pow - WEAPONS[a].pow);
      const rows = found.map(k => { const w = WEAPONS[k]; return `<tr class="${k === id ? 'me' : ''}"><td class="nm">${Art.item(k, true)}${w.name}</td><td>${w.pow}</td><td>${w.hit}</td><td>${range(w)}</td><td>${w.fx ? FX_NAMES[w.fx] : w.heal ? '回復' + w.heal : ''}</td></tr>`; }).join('');
      const rest = same.length - found.length;
      cmp = `<div class="dexsec"><h4>${CAT_NAMES[it.cat]}の武器とくらべる</h4>
        <div class="cmpwrap"><table class="cmp"><tr><th>名前</th><th>威力</th><th>命中</th><th>射程</th><th>効果</th></tr>${rows}</table></div>
        ${rest ? `<div class="muted small">ほかに未発見の${CAT_NAMES[it.cat]}の武器が${rest}種</div>` : ''}</div>`;
    }
    modal(`<div class="dexhead"><div class="bigicon">${Pixel.img('item.' + id, 'cimg')}</div>
        <div class="grow"><div class="uname big">${it.name}</div><div class="muted">${kindName}</div><div class="stars">${stars(itemRank(it))}</div></div></div>
      ${isW ? `<p class="dexdesc">${it.desc || ''}</p>` : ''}
      <div class="dexsec"><h4>性能</h4>${perf}</div>
      <div class="dexsec"><h4>持っている数</h4><div>${Dex.owned(id)}個<span class="muted small">（装備中もふくむ${isW && Save.isDefaultWeapon(id) ? '・標準の武器は何本でも使える' : ''}）</span></div></div>
      <div class="dexsec"><h4>装備できるユニット</h4><div class="dexwhere">${who}</div></div>
      <div class="dexsec"><h4>入手方法</h4>${where}</div>
      ${cmp}
      <div class="btnrow"><button class="btn" data-act="ok">閉じる</button></div>`);
  }
  DEX_INFO.weapon = dexItemInfo;
  DEX_INFO.part = dexItemInfo;


  // ユニットの詳細
  function dexUnitInfo(id) {
    const c = CLASSES[id], info = UNIT_INFO[id] || {}, ty = TYPES[c.type];
    const s = Engine.calcStats({ cls: id, lv: 1, exp: 0, gain: { hp: 0, atk: 0, def: 0 }, weapon: c.weapon, parts: [null, null] });
    const weak = Object.keys(TYPES).find(k => TYPES[k].strong === c.type);
    const side = c.enemyOnly ? 'enemy' : 'player';
    const w = WEAPONS[c.weapon];
    const where = Dex.unitWhere(id);
    const st = (n, v) => `<div class="st"><span>${n}</span><b>${v}</b></div>`;
    const mine = D().roster.find(u => u.cls === id && u.recruit) || D().roster.find(u => u.cls === id);
    let now = '';
    if (mine) {
      const m = Engine.calcStats(mine);
      now = `<div class="dexsec"><h4>いまの${mine.name}（Lv${mine.lv}）</h4>
        <div class="stats">${st('HP', m.maxhp)}${st('攻撃', m.atk)}${st('防御', m.def)}${st('移動', m.mov)}${st('射程', rangeText(m))}</div>
        <div class="dexeq">${Art.item(mine.weapon, true)}${WEAPONS[mine.weapon].name}${mine.parts.filter(Boolean).map(p => `<span class="sep">／</span>${Art.item(p, true)}${PARTS[p].name}`).join('')}</div></div>`;
    }
    // 場所は1つずつ折り返さない札で並べる
    const list = (title, arr, more) => (arr.length || more) ? `<div class="dexsec"><h4>${title}</h4><div class="dexwhere">${arr.map(n => `<span class="tag">${n}</span>`).join('')}${more ? `<span class="tag lock">未開放のステージ ほか${more}か所</span>` : ''}</div></div>` : '';
    modal(`<div class="dexhead"><div class="bigicon">${Pixel.img(`unit.${id}.${side}`, 'cimg')}</div>
        <div class="grow"><div class="uname big">${c.name}</div><div>${typeBadge(id)} <span class="muted">${c.role}・${MOVE_NAMES[c.move]}</span></div>
        <div class="stars">${stars(info.rank || 1)}</div></div></div>
      <p class="dexdesc">${info.desc || ''}</p>
      <div class="dexsec"><h4>基本の能力（Lv1・標準の武器）</h4><div class="stats">${st('HP', s.maxhp)}${st('攻撃', s.atk)}${st('防御', s.def)}${st('移動', s.mov)}${st('射程', rangeText(s))}</div></div>
      <div class="dexsec"><h4>相性</h4><div>得意：<b style="color:${TYPES[ty.strong].color}">${TYPES[ty.strong].name}</b>タイプに強い（ダメージ1.3倍）<br>苦手：<b style="color:${TYPES[weak].color}">${TYPES[weak].name}</b>タイプに弱い</div></div>
      <div class="dexsec"><h4>装備スロット</h4><div>武器：${c.cats.map(k => CAT_NAMES[k]).join('・')}（標準：${Art.item(c.weapon, true)}${w.name}）<br>パーツ：2つ</div></div>
      ${now}
      <div class="dexsec"><h4>仲間になる</h4><div>${c.enemyOnly ? '仲間にならない（敵専用）' : where.join}</div></div>
      ${list('ストーリーで出てくる（ステージ）', where.story, where.locked)}${list('荒野で出てくる（マップ）', where.wild)}
      <div class="btnrow"><button class="btn" data-act="ok">閉じる</button></div>`);
  }

  // ---------- カード合成 ----------
  let pot = []; // なべに入れた材料
  const potLeft = id => Save.cardCount(id) - pot.filter(x => x === id).length;
  function potMessage() {
    if (!pot.length) return '<span class="muted">下の手持ちカードをタップして、なべに入れよう（最大' + SYNTH_SLOTS + '枚）</span>';
    const rid = Save.findRecipe(pot);
    if (rid && D().recipes[rid]) return `→ <b>${Art.card(RECIPES[rid].out, true)}${CARDS[RECIPES[rid].out].name}</b> ができる！`;
    if (rid) return '<b class="c-gold">✨ 何かが起こりそう…！</b>';
    if (Save.nearRecipe(pot)) return '<span class="c-gold">あと少しで何かできそう…</span>';
    return '<span class="muted">この組み合わせでは何もできなさそう</span>';
  }
  function synthHtml() {
    const d = D();
    pot = pot.filter(id => Save.cardCount(id) > 0);
    while (pot.some(id => potLeft(id) < 0)) pot.splice(pot.findIndex(id => potLeft(id) < 0), 1);
    const slots = [];
    for (let i = 0; i < SYNTH_SLOTS; i++) {
      const id = pot[i];
      slots.push(id ? `<button class="potslot k-${CARDS[id].kind}" data-act="potdel" data-arg="${i}"><span>${Art.card(id)}</span><small>${CARDS[id].name}</small><i>×</i></button>` : '<div class="potslot empty">＋</div>');
    }
    const rids = Object.keys(RECIPES);
    const known = rids.filter(r => d.recipes[r]);
    const recipes = known.map(rid => {
      const r = RECIPES[rid], o = CARDS[r.out];
      const mats = Object.entries(r.in).map(([k, v]) => `<span class="mat ${Save.cardCount(k) >= v ? 'ok' : 'ng'}">${Art.card(k, true)}${CARDS[k].name}×${v} <small>(${Save.cardCount(k)})</small></span>`).join('');
      return `<div class="recipe"><div class="row"><span class="bc-icon">${Art.card(r.out)}</span><span class="grow"><b>${o.name}</b> <small class="stars">${'★'.repeat(o.rank)}</small></span>
        <button class="btn small ${Save.canCraft(rid) ? 'purple' : 'gray'}" data-act="potfill" data-arg="${rid}" ${Save.canCraft(rid) ? '' : 'disabled'}>材料を入れる</button></div><div class="mats">${mats}</div></div>`;
    }).join('');
    const own = Object.keys(d.cards).sort((a, b) => Object.keys(CARD_KINDS).indexOf(CARDS[a].kind) - Object.keys(CARD_KINDS).indexOf(CARDS[b].kind) || CARDS[a].rank - CARDS[b].rank)
      .map(id => `<button class="ownchip k-${CARDS[id].kind}" data-act="potadd" data-arg="${id}" ${potLeft(id) > 0 && pot.length < SYNTH_SLOTS ? '' : 'disabled'}>${Art.card(id, true)}<span>${CARDS[id].name}</span><b>${potLeft(id)}</b></button>`).join('');
    return `<div class="card pot"><div class="pot-title">🧪 合成なべ</div><div class="potslots">${slots.join('')}</div>
      <div class="potmsg">${potMessage()}</div>
      <div class="btnrow"><button class="btn purple" data-act="synth" ${pot.length ? '' : 'disabled'}>合成する</button><button class="btn gray" data-act="potclear" ${pot.length ? '' : 'disabled'}>空にする</button></div>
      <div class="muted small center">合わないときは何も起きません（カードは減りません）</div></div>
      <div class="card"><h3>手持ちのカード <small class="muted">タップでなべへ</small></h3><div class="ownchips">${own}</div></div>
      <div class="card"><h3>📜 レシピ帳 <small class="muted">${known.length} / ${rids.length}</small></h3>
      ${recipes}<div class="muted small center">新しいレシピは宝箱で見つかるほか、いろいろな組み合わせを試すと発見できます</div></div>`;
  }
  function doSynth() {
    const deckBefore = D().deck.length;
    const r = Save.synth(pot);
    if (!r.ok) {
      modal(`<h3>💨 何も起きなかった…</h3><p class="center">${r.near ? 'でも、あと少しで何かできそうな気がする…！<br><small class="muted">材料を足してみよう</small>' : 'この組み合わせではカードはできないようだ。'}</p>
        <p class="center muted small">カードは減っていません</p><div class="btnrow"><button class="btn" data-act="ok">OK</button></div>`);
      return;
    }
    pot = [];
    const lost = deckBefore - D().deck.length;
    modal(`<h3>${r.isNew ? '✨ 新レシピ発見！' : '🧪 合成成功！'}</h3><div class="cgrid one">${cardFace(r.out, true)}</div>
      <p class="center"><b>${CARDS[r.out].name}</b> ${'★'.repeat(CARDS[r.out].rank)}<br><small>${CARDS[r.out].desc}</small></p>
      ${lost > 0 ? `<p class="center down small">材料に使ったカードがデッキから${lost}枚外れました</p>` : ''}
      <div class="btnrow"><button class="btn" data-act="ok">OK</button></div>`, () => cardsPage('synth', null, true));
  }

  // ---------- 設定 ----------
  function settings(back) {
    const st = D().settings;
    const ac = Sound.cfg;
    // 音の種類ごとの行：オン・オフ（大きめのボタン）と音量のつまみ。ジングルはオン・オフだけ
    const KIND = [
      ['bgm', 'BGM', ''],
      ['battle', '戦闘の効果音', '攻撃・命中・撃破など'],
      ['ui', '操作音', 'ボタンのタップ'],
      ['jingle', 'ジングル', '勝利・敗北・レベルアップ'],
    ];
    const row = ([k, name, sub]) => `<div class="setrow snd ${ac[k + 'On'] ? '' : 'off'}">
        <div class="sndhead"><div class="grow"><b>${name}</b>${sub ? `<div class="muted small">${sub}</div>` : ''}</div>
          <button class="sndtog ${ac[k + 'On'] ? 'on' : ''}" data-snd="toggle" data-kind="${k}" aria-pressed="${ac[k + 'On']}">${ac[k + 'On'] ? 'オン' : 'オフ'}</button></div>
        ${k === 'jingle' ? '' : `<div class="volrow"><input type="range" min="0" max="100" step="5" value="${ac[k]}" data-vol="${k}" ${ac[k + 'On'] ? '' : 'disabled'} aria-label="${name}の音量"><span class="volnum" id="volnum-${k}">${ac[k]}%</span></div>`}
      </div>`;
    const now = Sound.presetNow();
    const presets = Object.keys(Sound.PRESETS).map(id => `<button class="sndpre ${now === id ? 'on' : ''}" data-snd="preset" data-kind="${id}">${Sound.PRESETS[id].name}</button>`).join('');
    modal(`<h3>⚙️ 設定</h3>
      <div class="sndpres">${presets}</div>
      ${KIND.map(row).join('')}
      <div class="setrow"><div class="grow"><b>攻撃カードのミニゲーム</b><div class="muted">オフにすると威力はいつも1.0倍</div></div>
      <button class="btn small ${st.minigame ? 'green' : 'gray'}" data-act="mg">${st.minigame ? 'オン' : 'オフ'}</button></div>
      <div class="setrow"><div class="grow"><b>データのバックアップ</b><div class="muted">書き出し・読み込み</div></div>
      <button class="btn small" data-act="backup">開く</button></div>
      <div class="muted center small">iPhone はマナーモード（消音スイッチ）がオンだと音が出ません</div>
      <div class="muted center small">版 ${typeof Updater !== 'undefined' && Updater.VERSION ? Updater.VERSION : '—'}</div>
      <div class="btnrow"><button class="btn gray" data-act="close">閉じる</button></div>`, act => {
      if (act === 'mg') { st.minigame = !st.minigame; Save.write(); settings(back); }
      else if (act === 'backup') backupPage(back);
      else if (back) back();
    });
    // 音のボタンは画面を閉じずにその場で反映（data-snd は modal の data-act とは別に受ける）
    for (const b of $('modalBox').querySelectorAll('[data-snd]')) {
      b.onclick = e => {
        if (e && e.stopPropagation) e.stopPropagation();
        if (b.dataset.snd === 'toggle') Sound.setOn(b.dataset.kind, !Sound.cfg[b.dataset.kind + 'On']);
        else Sound.preset(b.dataset.kind);
        settings(back);
      };
    }
    // つまみを動かしたらすぐ反映して保存（離したら、ためしに鳴らす）
    for (const r of $('modalBox').querySelectorAll('input[type=range]')) {
      r.oninput = () => { Sound.setVolume(r.dataset.vol, r.value); const n = $('volnum-' + r.dataset.vol); if (n) n.textContent = r.value + '%'; };
      r.onchange = () => { if (r.dataset.vol === 'battle') Sound.sfx('hit'); else if (r.dataset.vol === 'ui') Sound.sfx('tap'); };
    }
  }

  // ---------- データの書き出し・読み込み ----------
  // Safari とホーム画面のアプリは保存場所が別なので、文字列にしてメモなどに残せるようにする
  function backupPage(back, keepIn) {
    modal(`<h3>データのバックアップ</h3>
      <p class="muted small">Safari とホーム画面のアプリは、データの保存場所が別々です。Safari の履歴を消すとデータも消えます。ときどき書き出して、メモアプリなどに貼っておくと安心です。</p>
      <div class="bkbox"><b>書き出す</b>
        <button class="btn" data-bk="copy">データをコピーする</button>
        <textarea id="bkOut" class="bktext hidden" readonly aria-label="書き出したデータ"></textarea>
        <div class="muted small hidden" id="bkOutNote">コピーできなかったので、上の文字を長押しして全部選び、コピーしてください。</div></div>
      <div class="bkbox"><b>読み込む</b>
        <textarea id="bkIn" class="bktext" placeholder="書き出した文字をここに貼り付け" aria-label="読み込むデータ"></textarea>
        <button class="btn gold" data-bk="load">読み込む</button>
        <div class="bkerr" id="bkErr"></div></div>
      <div class="btnrow"><button class="btn gray" data-act="close">閉じる</button></div>`, () => settings(back));
    if (keepIn) $('bkIn').value = keepIn;
    for (const btn of $('modalBox').querySelectorAll('[data-bk]')) {
      btn.onclick = e => {
        if (e && e.stopPropagation) e.stopPropagation();
        if (btn.dataset.bk === 'copy') copyBackup();
        else loadBackup(back);
      };
    }
  }
  function copyBackup() {
    const text = Save.exportText(Sound.cfg);
    const fallback = () => {
      const out = $('bkOut');
      out.value = text;
      out.classList.remove('hidden');
      $('bkOutNote').classList.remove('hidden');
      try { out.focus(); out.select(); out.setSelectionRange(0, text.length); } catch (e) { /* 選べなくても表示はする */ }
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => toast('コピーしました。メモアプリなどに貼り付けて保存してください', 2600), fallback);
      } else fallback();
    } catch (e) { fallback(); }
  }
  function loadBackup(back) {
    const raw = $('bkIn').value;
    const p = Save.parseBackup(raw);
    if (!p.ok) { $('bkErr').textContent = p.err; return; }
    const s = p.summary;
    const when = s.at ? `<br><small class="muted">書き出した日時 ${String(s.at).slice(0, 16).replace(/[<>&]/g, '')}</small>` : '';
    modal(`<h3>データを上書きしますか？</h3>
      <p class="center">今のデータは消えて、読み込んだデータに置きかわります。<br>途中の戦闘も消えます。</p>
      <div class="card center">ストーリー クリア ${s.cleared}/${STAGES.length}・仲間 ${s.units}体・お金 ${s.money}${when}</div>
      <div class="btnrow"><button class="btn red" data-act="yes">上書きする</button><button class="btn gray" data-act="no">やめる</button></div>`,
    act => {
      if (act !== 'yes') { backupPage(back, raw); return; }
      if (!Save.importBackup(p)) { toast('読み込めませんでした'); backupPage(back, raw); return; }
      if (p.audio) Sound.setCfg(p.audio);
      sortie = null;
      title();
      toast('データを読み込みました');
    });
  }

  // ---------- ショップ ----------
  function shop(tab) {
    const d = D();
    const tabs = [['weapon', '武器'], ['part', 'パーツ'], ['card', 'カード'], ['sell', '売る']].map(([k, n]) =>
      `<button class="tab ${tab === k ? 'on' : ''}" data-act="tab" data-arg="${k}">${Art.ui({ weapon: 'free', part: 'settings', card: 'card', sell: 'coin' }[k])}${n}</button>`).join('');
    let list = '';
    if (tab === 'weapon' || tab === 'part') {
      const src = tab === 'weapon' ? WEAPONS : PARTS;
      const ids = Object.keys(src).filter(id => inShop(src[id]));
      const soon = Object.keys(src).filter(id => src[id].price > 0 && src[id].shop !== false && !inShop(src[id])).length;
      list = ids.map(id => {
        const it = src[id];
        const who = tab === 'weapon' ? Object.keys(CLASSES).filter(k => !CLASSES[k].enemyOnly && CLASSES[k].cats.includes(it.cat)).map(k => CLASSES[k].name.replace('型', '')).join('・') : '';
        return `<div class="item">${Art.item(id)}<div class="grow"><b>${it.name}</b> <small class="muted">所持${Save.count(id)}</small>
          <div class="muted">${tab === 'weapon' ? weaponLine(it) : it.desc}</div>
          ${tab === 'weapon' ? `<div class="muted small">${it.desc}／装備：${who}</div>` : ''}</div>
          <button class="btn small gold" data-act="buy" data-arg="${id}" ${d.money < it.price ? 'disabled' : ''}>💰${it.price}</button></div>`;
      }).join('') + (soon ? `<div class="muted center">ストーリーを進めると、あと${soon}種類が店に並びます</div>` : '');
    } else if (tab === 'card') {
      list = CARD_PACKS.map(pk => {
        const locked = pk.unlock && d.cleared < pk.unlock;
        return `<div class="item">${Art.pack(pk.id)}<div class="grow"><b>${pk.name}</b> <small class="muted">${pk.count}枚入り</small>
          <div class="muted">${locked ? `ストーリー${pk.unlock}ステージクリアで解放` : pk.desc}</div></div>
          <button class="btn small gold" data-act="pack" data-arg="${pk.id}" ${locked || d.money < pk.price ? 'disabled' : ''}>💰${pk.price}</button></div>`;
      }).join('') + '<div class="muted center">★4のカードはパックからは出ません（合成で作ろう）</div>';
    } else {
      const ids = Object.keys(d.inv).filter(id => d.inv[id] > 0);
      list = ids.length ? ids.map(id => {
        const it = Save.item(id);
        return `<div class="item">${Art.item(id)}<div class="grow"><b>${it.name}</b> <small class="muted">×${d.inv[id]}</small><div class="muted">${it.kind === 'weapon' ? weaponLine(it) : it.desc}</div></div>
          <button class="btn small" data-act="sell" data-arg="${id}">売る 💰${Save.sellPrice(id)}</button></div>`;
      }).join('') : '<div class="card muted center">売れるアイテムがありません<br><small>（装備中のものは外すと売れます）</small></div>';
    }
    page('ショップ', `<div class="tabs">${tabs}</div>${list}`, title, (a, arg) => {
      if (a === 'tab') shop(arg);
      else if (a === 'buy') { if (Save.buy(arg)) toast(`${Save.item(arg).name} を買った！`); shop(tab); }
      else if (a === 'sell') { if (Save.sell(arg)) toast(`${Save.item(arg).name} を売った`); shop(tab); }
      else if (a === 'pack') {
        const got = Save.buyPack(arg);
        if (!got) return;
        modal(`<h3>${Art.pack(arg) || Art.cardMark()}パックを開けた！</h3><div class="cgrid">${got.map(id => cardFace(id, true)).join('')}</div>
          <div class="btnrow"><button class="btn" data-act="ok">OK</button></div>`, () => shop('card'));
      }
    }, true);
  }

  // ---------- 初期化 ----------
  function init() {
    Save.load();
    BattleUI.init();
    document.addEventListener('click', e => {
      const b = e.target && e.target.closest ? e.target.closest('button') : null;
      if (b && !b.disabled) Sound.sfx('tap');
    }, true);
    $('pageBack').onclick = () => { if (pageBack) pageBack(); };
    $('pageBody').addEventListener('click', e => {
      const btn = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn || btn.disabled || !pageHandler) return;
      e.stopPropagation();
      pageHandler(btn.dataset.act, btn.dataset.arg);
    });
    $('btnMenu').onclick = () => modal(`<h3>メニュー</h3>
      <div class="btnrow"><button class="btn" data-act="help">あそびかた</button></div>
      <div class="muted center">ミニゲームの設定はタイトルの「⚙️設定」で変えられます<br>（次の戦闘から反映）</div>
      <div class="btnrow"><button class="btn gray" data-act="close">続ける</button><button class="btn red" data-act="quit">あきらめる</button></div>`,
    act => {
      if (act === 'help') help();
      if (act === 'quit') { BattleUI.stop(); Save.battleClear(); title(); }
    });
    title();
  }

  return { resumeBattle, backupPage, copyBackup, loadBackup, dexPage, dexUnitInfo, dexItemInfo, init, show, modal, title, storyList, freeBattle, unitsPage, shop, prep, stageIntro, unitDetail, makeFreeCfg, cardsPage, settings, doSynth, wildList, wildIntro, onBattleEnd, get pot() { return pot; }, set pot(v) { pot = v; }, get sortie() { return sortie; } };
})();

window.addEventListener('DOMContentLoaded', App.init);
