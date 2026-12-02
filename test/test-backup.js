// データの書き出し・読み込みのテスト
(async () => {
  try {
    const modalHtml = () => document.getElementById('modalBox')._html;
    Save.reset(); App.init();
    const d = Save.data;
    d.money = 1234; d.cleared = 3; Save.syncRecruits();
    d.roster[0].name = 'ツノマル改🪲'; d.roster[0].lv = 9;
    const cardBefore = Save.cardCount('kazekiri'); Save.addCard('kazekiri', 2);
    Save.write();
    Sound.setOn('bgm', false); Sound.setVolume('ui', 35);
    const units = d.roster.length;

    // ---- 書き出し ----
    const text = Save.exportText(Sound.cfg);
    ok(text.indexOf('MECHAMUSHI1:') === 0, '書き出しの文字は MECHAMUSHI1: で始まる');
    ok(/^MECHAMUSHI1:[A-Za-z0-9+/=]+$/.test(text), '記号が変わらないよう英数字だけ');

    // ---- 読み込み：別のデータになっていても戻せる ----
    Save.reset(); Sound.setOn('bgm', true); Sound.setVolume('ui', 80);
    ok(Save.data.money === 500, '消したあとは最初のデータ');
    const p = Save.parseBackup(text);
    ok(p.ok && p.summary.money === 1234 && p.summary.cleared === 3 && p.summary.units === units, '中身を確かめられる（クリア数・仲間・お金）');
    ok(typeof p.summary.at === 'string' && /^\d{4}\/\d\d\/\d\d \d\d:\d\d$/.test(p.summary.at), '書き出した日時（端末の時刻）');
    ok(Save.importBackup(p), '読み込める');
    ok(Save.data.money === 1234 && Save.data.cleared === 3 && Save.data.roster.length === units, 'セーブが戻る');
    ok(Save.data.roster[0].name === 'ツノマル改🪲' && Save.data.roster[0].lv === 9, '日本語・絵文字の名前とレベルも戻る');
    ok(Save.cardCount('kazekiri') === cardBefore + 2, 'カードも戻る');
    Save.load();
    ok(Save.data.money === 1234, '読み込んだデータは保存されている（開き直しても残る）');
    Sound.setCfg(p.audio);
    ok(Sound.cfg.bgmOn === false && Sound.cfg.ui === 35, '音の設定も戻る');

    // ---- メモアプリなどで改行や空白が入っても読める ----
    const wrapped = text.replace(/(.{40})/g, '$1\n ') + '\n';
    ok(Save.parseBackup(wrapped).ok, '改行・空白が入っても読める');

    // ---- 壊れた文字は読み込まない ----
    const before = JSON.stringify(Save.data);
    const enc = o => 'MECHAMUSHI1:' + Save.exportText(null).slice(0, 0) + b64(o);
    function b64(o) { // テスト用：JSON を書き出しと同じ形にする
      const s = unescape(encodeURIComponent(JSON.stringify(o)));
      const T = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      let r = '';
      for (let i = 0; i < s.length; i += 3) {
        const n = (s.charCodeAt(i) << 16) | ((s.charCodeAt(i + 1) || 0) << 8) | (s.charCodeAt(i + 2) || 0);
        r += T[(n >> 18) & 63] + T[(n >> 12) & 63] + (i + 1 < s.length ? T[(n >> 6) & 63] : '=') + (i + 2 < s.length ? T[n & 63] : '=');
      }
      return r;
    }
    const cases = [
      ['', '空'], ['こんにちは', 'ほかの文字'], ['MECHAMUSHI1:!!!!', '記号まじり'], [text.slice(0, text.length - 7), '途中で切れた'],
      ['MECHAMUSHI1:' + b64('not json'.split('')), 'JSON ではない'], [enc({ app: 'other', v: 1, save: { v: 1, roster: [], money: 1 } }), 'ほかのアプリ'],
      [enc({ app: 'mecha-mushi', v: 1, save: { v: 1, roster: 'x', money: 1 } }), '仲間の形がちがう'],
      [enc({ app: 'mecha-mushi', v: 1, save: { v: 1, roster: [{ cls: 'nazo' }], money: 1 } }), '知らない兵種だけ'],
      [enc({ app: 'mecha-mushi', v: 2, save: { v: 1, roster: [], money: 1 } }), '形の版がちがう'],
    ];
    for (const [t, name] of cases) {
      const q = Save.parseBackup(t);
      ok(!q.ok && typeof q.err === 'string' && q.err.length > 0, '読み込まない：' + name);
      ok(!Save.importBackup(q), '上書きしない：' + name);
    }
    ok(JSON.stringify(Save.data) === before, '壊れた文字ではデータは変わらない');

    // ---- 画面：設定 → バックアップ ----
    App.settings(App.title);
    ok(modalHtml().includes('データのバックアップ') && modalHtml().includes('data-act="backup"'), '設定画面に「データのバックアップ」');
    App.backupPage(App.title);
    for (const w of ['書き出す', '読み込む', 'データをコピーする', 'Safari とホーム画面のアプリ', 'id="bkIn"', 'id="bkOut"'])
      ok(modalHtml().includes(w), 'バックアップの画面に「' + w + '」');

    // コピー：クリップボードが使えないとき → 選べる欄に表示
    const out = document.getElementById('bkOut');
    out.value = ''; out.classList.add('hidden');
    App.copyBackup();
    ok(out.value.indexOf('MECHAMUSHI1:') === 0 && !out.classList.contains('hidden'), 'コピーできないときは文字を欄に表示する');
    // コピー：クリップボードが使えるとき
    let copied = null;
    globalThis.navigator = { clipboard: { writeText: t => { copied = t; return Promise.resolve(); } } };
    out.value = ''; out.classList.add('hidden');
    App.copyBackup();
    for (let k = 0; k < 20; k++) await sleep();
    ok(copied && copied.indexOf('MECHAMUSHI1:') === 0 && out.classList.contains('hidden'), 'クリップボードにコピーする');
    ok(document.getElementById('toast').textContent.includes('コピーしました'), 'コピーしたら知らせる');
    // クリップボードが断られたとき → 欄に表示
    globalThis.navigator = { clipboard: { writeText: () => Promise.reject(new Error('no')) } };
    App.copyBackup();
    for (let k = 0; k < 20; k++) await sleep();
    ok(!out.classList.contains('hidden'), 'コピーが断られたら欄に表示する');
    delete globalThis.navigator;

    // 読み込み：壊れた文字 → エラーを出して何もしない
    const good = Save.exportText(Sound.cfg);
    Save.data.money = 7; Save.write();
    App.backupPage(App.title);
    document.getElementById('bkIn').value = 'ぜんぜんちがう文字';
    App.loadBackup(App.title);
    ok(document.getElementById('bkErr').textContent.length > 0 && Save.data.money === 7, '壊れた文字はエラーを出して何もしない');
    // 正しい文字 → 確認 → やめる
    document.getElementById('bkErr').textContent = '';
    document.getElementById('bkIn').value = good;
    App.loadBackup(App.title);
    ok(modalHtml().includes('上書きしますか') && modalHtml().includes('お金 7') === false && modalHtml().includes('お金 1234'), '上書きの前に中身を見せて確かめる');
    pressModal('no');
    ok(Save.data.money === 7 && modalHtml().includes('データのバックアップ') && document.getElementById('bkIn').value === good, '「やめる」なら上書きしない（貼った文字は残す）');
    // 途中の戦闘があっても、読み込んだら消える
    localStorage.setItem('mecha-mushi-battle', '{"v":1}');
    App.loadBackup(App.title);
    pressModal('yes');
    ok(Save.data.money === 1234, '「上書きする」で読み込む');
    ok(localStorage.getItem('mecha-mushi-battle') === null, '読み込んだら途中の戦闘は消える');
    ok(document.getElementById('toast').textContent.includes('読み込みました'), '読み込んだら知らせる');

    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
