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
    // 音量の保存（セーブデータとは別の名前で保存する）
    Save.write(); const before = localStorage.getItem('mechamushi_save_v1');
    ok(before, 'セーブデータがある');
    Sound.setVolume('bgm', 35); Sound.setVolume('sfx', 150); Sound.setMute('bgm', true);
    const saved = JSON.parse(localStorage.getItem('mecha-mushi-audio'));
    ok(saved.bgm === 35 && saved.sfx === 100 && saved.bgmMute === true, '音量とミュートを保存（0〜100%に収める）');
    ok(localStorage.getItem('mechamushi_save_v1') === before, 'セーブデータは変えない');
    Sound.setMute('bgm', false); Sound.setVolume('bgm', 70); Sound.setVolume('sfx', 80);
    // 画面：タイトルの「タップしてスタート」と設定の音量
    App.init();
    ok(document.getElementById('titleMenu')._html.includes('タップしてスタート'), 'タイトルに「タップしてスタート」');
    App.settings();
    const m = document.getElementById('modalBox')._html;
    ok(m.includes('BGMの音量') && m.includes('効果音の音量') && m.includes('data-act="mute"'), '設定にBGM・効果音の音量とミュート');
    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
