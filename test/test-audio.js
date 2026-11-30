// 音のテスト（テスト環境には音の仕組みが無いので、鳴らさなくても壊れないこと・設定の保存・武器ごとの音の割り当てを確かめる）
(async () => {
  try {
    // 必要な効果音がそろっている
    for (const n of ['tap', 'move', 'slash', 'crunch', 'pierce', 'shot', 'puff', 'wave', 'web', 'smash', 'hit', 'bighit', 'miss', 'kill', 'heal', 'chest', 'card', 'mgPerfect', 'mgGood', 'mgMiss', 'levelup'])
      ok(Sound.names.includes(n), '効果音がある ' + n);
    // 全部の武器に攻撃音がある
    for (const id in WEAPONS) ok(Sound.names.includes(Sound.attackSfx(id)), '武器の攻撃音 ' + id);
    for (const id in Sound.WEAPON_SFX) ok(WEAPONS[id], '攻撃音の表にある武器が存在する ' + id);
    // 音の仕組みが無くても止まらない
    ok(Sound.unlock() === false, '音の仕組みが無いときは unlock しない');
    Sound.sfx('hit'); Sound.sfx('存在しない');
    // 音の設定の保存（セーブデータとは別の名前で保存する）
    Save.write(); const before = localStorage.getItem('mechamushi_save_v1');
    ok(before, 'セーブデータがある');
    Sound.setVolume('bgm', 35); Sound.setVolume('battle', 150); Sound.setOn('bgm', false);
    const saved = JSON.parse(localStorage.getItem('mecha-mushi-audio'));
    ok(saved.bgm === 35 && saved.battle === 100 && saved.bgmOn === false, '音量とオン・オフを保存（0〜100%に収める）');
    ok(localStorage.getItem('mechamushi_save_v1') === before, 'セーブデータは変えない');
    Sound.setOn('bgm', true); Sound.setVolume('bgm', 70); Sound.setVolume('battle', 80);
    // 画面：タイトルの「タップしてスタート」と設定の音量
    App.init();
    ok(document.getElementById('titleMenu')._html.includes('タップしてスタート'), 'タイトルに「タップしてスタート」');
    App.settings();
    const m = document.getElementById('modalBox')._html;
    ok(['bgm', 'battle', 'ui', 'jingle'].every(k => m.includes(`data-snd="toggle" data-kind="${k}"`)), '設定に BGM・戦闘の効果音・操作音・ジングルのオン・オフ');
    ok(['bgm', 'battle', 'ui'].every(k => m.includes(`data-vol="${k}"`)) && !m.includes('data-vol="jingle"'), '音量は BGM・戦闘の効果音・操作音（ジングルはオン・オフだけ）');
    ok(['all', 'ui', 'sfx', 'none'].every(k => m.includes(`data-snd="preset" data-kind="${k}"`)), 'プリセット4つ');
    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
// 曲データのテスト（音の書き方・長さ・ループの秒数）
(async () => {
  try {
    for (const id in SONGS) {
      const s = SONGS[id];
      if (s.base) {   // 章ごとの変奏：元の曲があって、ループが30〜60秒
        ok(SONGS[s.base] && SONGS[s.base].parts, `${id} の元の曲 ${s.base} がある`);
        const sec = Music.seconds(id);
        ok(sec >= 30 && sec <= 60, `${id} ループは30〜60秒 ${sec.toFixed(1)}秒`);
        continue;
      }
      for (const k in s.parts) {
        const p = s.parts[k];
        for (const tk in p) {
          if (tk === 'bars') continue;
          ok(p[tk].length === p.bars, `${id} ${k} ${tk} は ${p.bars} 小節`);
          for (const line of p[tk]) {
            if (tk === 'drum') { for (const dk in line) ok(line[dk].length === 16 && Music.DRUM[dk], `${id} ${k} ドラム ${dk} は16マス`); continue; }
            const toks = line.trim().split(/\s+/);
            ok(toks.length === 16, `${id} ${k} ${tk} 1小節16マス: ${line}`);
            for (const t of toks) if (t !== '-' && t !== '.') for (const n of t.split('+')) { let okN = true; try { Music.midi(n); } catch (e) { okN = false; } ok(okN, `${id} 音の書き方 ${n}`); }
          }
          const inst = (s.inst && s.inst[tk]) || tk;
          if (tk !== 'drum') ok(Music.INST[inst], `${id} 楽器がある ${inst}`);
        }
      }
      for (const f of s.form) ok(s.parts[typeof f === 'string' ? f : f.p], `${id} form のパートがある`);
      const sec = Music.seconds(id);
      if (s.jingle) ok(sec >= 1 && sec <= 8, `${id} ジングルは数秒 ${sec.toFixed(1)}秒`);
      else ok(sec >= 30 && sec <= 60, `${id} ループは30〜60秒 ${sec.toFixed(1)}秒`);
    }
    for (const id of ['title', 'base', 'battle_player', 'battle_enemy', 'boss', 'wild', 'win', 'lose']) ok(SONGS[id], '曲がある ' + id);
    ok(SONGS.win.jingle && SONGS.lose.jingle, '勝利・敗北はジングル');
    ok(CHAPTER_BGM.length === CHAPTERS.length, '章ごとの戦闘曲が章の数だけある');
    for (const c of CHAPTER_BGM) ok(SONGS[c.player] && SONGS[c.enemy], '章の戦闘曲がある ' + c.player + ' / ' + c.enemy);
    Music.play('battle_player'); Music.stop();   // 音の仕組みが無くても止まらない
    print(fails === 0 ? 'ALL OK（曲）' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
