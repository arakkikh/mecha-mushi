// 音の流れのテスト：時計を手で進められる「偽の音の場」を使い、
// 「戦闘終了 → 各画面に戻る」で曲が正しく鳴るか、各オン・オフ設定が効くかを確かめる
function FakeAC() {
  const param = () => ({ value: 1, setValueAtTime() {}, setTargetAtTime(v) { this.value = v; }, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = extra => Object.assign({ connect() {}, disconnect() {} }, extra);
  const ac = {
    currentTime: 0, state: 'running', sampleRate: 8000, destination: node(), oscCount: 0,
    createGain: () => node({ gain: param() }),
    createOscillator: () => { ac.oscCount++; return node({ type: '', frequency: param(), start() {}, stop() {} }); },
    createBiquadFilter: () => node({ type: '', frequency: param(), Q: param() }),
    createBufferSource: () => node({ buffer: null, loop: false, start() {}, stop() {} }),
    createBuffer: (ch, len, sr) => ({ sampleRate: sr, getChannelData: () => new Float32Array(len) }),
    createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    resume() { ac.state = 'running'; return Promise.resolve(); }, suspend() { ac.state = 'suspended'; return Promise.resolve(); },
  };
  return ac;
}
(async () => {
  try {
    const ac = FakeAC();
    Sound._useContext(ac);
    Sound.preset('all');
    // 時計を sec 秒進める（25ミリ秒ごとに曲の予約を進める）
    const advance = sec => { for (let t = 0; t < sec; t += 0.025) { ac.currentTime += 0.025; Music._tick(); } };
    // その曲が実際に鳴っている（音が予約され続けている）か
    const sounding = id => { const n = Music._scheduled; advance(0.6); return Music.current === id && Music._scheduled > n; };
    const startTap = () => document.getElementById('titleMenu').onclick({ target: { closest: () => ({ dataset: { act: 'start' } }) } });

    App.init(); startTap();
    ok(sounding('title'), 'タイトルでタイトル曲が鳴る');

    // ---- ① 戦闘終了 → 各画面に戻る ----
    // 勝利：ジングルが鳴り終わったあとにタイトルへ（今回の不具合の再現）
    Music.play('battle_player'); advance(1);
    Music.jingle('win');
    ok(Music.current === 'win', '勝利ジングルが鳴る');
    advance(Music.seconds('win') + 1);
    ok(Music.current === null, '勝利ジングルが鳴り終わる（再生中のまま残らない）');
    App.title();
    ok(sounding('title'), '勝利 → タイトル：タイトル曲が鳴る');

    // 勝利：ジングルの途中でタイトルへ → 鳴り終わったらタイトル曲
    Music.play('battle_player'); advance(1);
    Music.jingle('win'); advance(0.5);
    App.title();
    ok(Music.current === 'win' && Music.wanted === 'title', 'ジングルの途中はジングルを最後まで鳴らす');
    advance(Music.seconds('win') + 1);
    ok(sounding('title'), 'ジングルが鳴り終わったらタイトル曲');

    // 敗北 → ステージ選択（拠点の曲）
    Music.play('battle_enemy'); advance(1);
    Music.jingle('lose'); advance(1);
    App.storyList();
    advance(Music.seconds('lose') + 1);
    ok(sounding('base'), '敗北 → ステージ選択：拠点の曲が鳴る');

    // リタイア（ジングルなし）→ タイトル
    Music.play('battle_player'); advance(1);
    App.title();
    ok(sounding('title'), 'リタイア → タイトル：タイトル曲が鳴る');

    // 荒野モード：勝利 → 荒野マップ（荒野の曲）→ タイトル
    Music.play('battle_player_3'); advance(1);
    Music.jingle('win');
    App.wildList();
    advance(Music.seconds('win') + 1);
    ok(sounding('wild'), '荒野で勝利 → 荒野マップ：荒野の曲が鳴る');
    App.title();
    ok(sounding('title'), '荒野 → タイトル：タイトル曲が鳴る');

    // 実際の戦闘を最後まで進める（決着でジングル）→ ステージ選択 → タイトル
    const r = await autoPlay(STAGES[0], [{ cls: 'kabuto' }, { cls: 'kuwagata' }, { cls: 'chou' }, { cls: 'hachi' }, { cls: 'tentou' }], STAGES[0].enemies, { noChests: true });
    ok(r.result && ['win', 'lose'].includes(Music.current), '実際の戦闘の決着でジングル（' + r.result + '）');
    advance(Music.seconds(Music.current) + 1);
    App.storyList();
    ok(sounding('base'), '実際の戦闘のあと → ステージ選択：拠点の曲が鳴る');
    App.title();
    ok(sounding('title'), '実際の戦闘のあと → タイトル：タイトル曲が鳴る');

    // ---- ② 音の種類ごとのオン・オフ ----
    // BGM：オフなら予約しない。オンに戻したらすぐ鳴る
    Sound.setOn('bgm', false);
    let n = Music._scheduled; advance(1);
    ok(Music._scheduled === n, 'BGMオフ：曲を鳴らさない');
    App.storyList(); n = Music._scheduled; advance(1);
    ok(Music.current === 'base' && Music._scheduled === n, 'BGMオフのまま画面を移っても鳴らさない（曲は覚えておく）');
    n = Music._scheduled;
    Sound.setOn('bgm', true);
    ok(Music._scheduled > n, 'BGMをオンに戻したら、その画面の曲がすぐ鳴る');
    // 戦闘の効果音
    Sound.setOn('battle', false);
    ok(!Sound.sfx('hit') && !Sound.sfx('kill') && !Sound.sfx('slash'), '戦闘の効果音オフ：攻撃・命中・撃破が鳴らない');
    ac.currentTime += 1;
    ok(Sound.sfx('tap'), '戦闘の効果音オフでも操作音は鳴る');
    Sound.setOn('battle', true);
    ok(Sound.sfx('hit'), '戦闘の効果音オン：鳴る');
    // 操作音
    Sound.setOn('ui', false); ac.currentTime += 1;
    ok(!Sound.sfx('tap'), '操作音オフ：タップ音が鳴らない');
    ok(Sound.sfx('hit'), '操作音オフでも戦闘の効果音は鳴る');
    Sound.setOn('ui', true); ac.currentTime += 1;
    ok(Sound.sfx('tap'), '操作音オン：鳴る');
    // ジングル（勝利・敗北・レベルアップ）
    Sound.setOn('jingle', false);
    ok(!Sound.sfx('levelup'), 'ジングルオフ：レベルアップが鳴らない');
    Music.play('battle_player'); advance(0.5);
    Music.jingle('win');
    ok(Music.current === null, 'ジングルオフ：勝利ジングルを鳴らさない');
    App.title();
    ok(sounding('title'), 'ジングルオフで勝利 → タイトル：すぐタイトル曲が鳴る');
    Music.jingle('lose');
    ok(Music.current === null, 'ジングルオフ：敗北ジングルを鳴らさない');
    Sound.setOn('jingle', true);
    ok(Sound.sfx('levelup'), 'ジングルオン：レベルアップが鳴る');
    // ジングルはBGMがオフでも鳴る（別の設定）
    Sound.setOn('bgm', false);
    Music.jingle('win'); n = Music._scheduled; advance(0.5);
    ok(Music.current === 'win' && Music._scheduled > n, 'BGMオフでもジングルは鳴る');
    advance(Music.seconds('win') + 1);
    Sound.setOn('bgm', true);

    // プリセット（音量は変えない）
    Sound.setVolume('bgm', 40); Sound.setVolume('battle', 60); Sound.setVolume('ui', 20);
    const flags = () => Sound.KINDS.map(k => Sound.cfg[k + 'On'] ? 1 : 0).join('');   // bgm battle ui jingle
    const expect = { all: '1111', ui: '0010', sfx: '0111', none: '0000' };
    for (const id in expect) {
      Sound.preset(id);
      ok(flags() === expect[id] && Sound.presetNow() === id, `プリセット「${Sound.PRESETS[id].name}」`);
    }
    ok(Sound.cfg.bgm === 40 && Sound.cfg.battle === 60 && Sound.cfg.ui === 20, 'プリセットで音量は変わらない');
    Sound.preset('none'); ac.currentTime += 1;
    ok(!Sound.sfx('tap') && !Sound.sfx('hit') && !Sound.sfx('levelup'), 'すべてオフ：何も鳴らない');
    Sound.preset('ui'); ac.currentTime += 1;
    ok(Sound.sfx('tap') && !Sound.sfx('hit'), '操作音だけ：タップ音だけ鳴る');
    Sound.preset('all');
    const saved = JSON.parse(localStorage.getItem('mecha-mushi-audio'));
    ok(saved.bgmOn && saved.battleOn && saved.uiOn && saved.jingleOn && saved.bgm === 40, '設定を localStorage に保存');

    // 前の形の設定（BGM・効果音の音量とミュート）を引き継ぐ
    const old = Sound.loadCfg(JSON.stringify({ bgm: 35, sfx: 60, bgmMute: true, sfxMute: false }));
    ok(old.bgm === 35 && old.bgmOn === false && old.battle === 60 && old.ui === 60 && old.battleOn && old.uiOn && old.jingleOn, '前の音量設定を引き継ぐ');
    const old2 = Sound.loadCfg(JSON.stringify({ bgm: 70, sfx: 0, bgmMute: false, sfxMute: true }));
    ok(old2.bgmOn && !old2.battleOn && !old2.uiOn && old2.battle === 0, '前の効果音ミュートを引き継ぐ');
    ok(Sound.loadCfg(null).bgmOn && Sound.loadCfg(null).bgm === 70, '設定が無いときは初期値');

    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
