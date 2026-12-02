'use strict';
// ===== 音（Web Audio API・音声ファイルなし） =====
// ・Sound.unlock()  … iOS は最初のタップまで音を出せないので、タイトルの「タップしてスタート」で呼ぶ
// ・Sound.sfx(名前) … 効果音（下の SFX にある名前）。鳴らしたら true
// ・音の種類：bgm（BGM）／battle（戦闘の効果音）／ui（操作音＝ボタンのタップ）／jingle（勝利・敗北・レベルアップ）
//   それぞれオン・オフ（jingle 以外は音量も）。localStorage の 'mecha-mushi-audio' に保存（セーブデータとは別）
// ・アプリを切りかえたり画面を消したりしたら止め、戻ったら再開する
const Sound = (() => {
  const KEY = 'mecha-mushi-audio';
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ctx = null, master = null, bgmBus = null, sfxBus = null, uiBus = null, noiseBuf = null;
  let curOut = null;   // 効果音を鳴らしている間の出口（種類ごとのバス）
  let unlocked = false;

  // ---------- 音の設定（種類ごとのオン・オフと音量） ----------
  const KINDS = ['bgm', 'battle', 'ui', 'jingle'];       // jingle は音量なし（BGM の音量・戦闘の効果音の音量で鳴る）
  const DEF = { bgmOn: true, bgm: 70, battleOn: true, battle: 80, uiOn: true, ui: 80, jingleOn: true };
  const clamp = v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  // 保存された設定を読む。前の形（bgm／sfx の音量とミュート）なら引き継ぐ
  function loadCfg(raw) {
    const c = Object.assign({}, DEF);
    if (!raw) return c;
    const o = JSON.parse(raw);
    if ('sfx' in o || 'bgmMute' in o || 'sfxMute' in o) {
      if ('bgm' in o) c.bgm = o.bgm;
      c.bgmOn = !o.bgmMute;
      if ('sfx' in o) { c.battle = o.sfx; c.ui = o.sfx; }
      c.battleOn = c.uiOn = !o.sfxMute;
    } else {
      for (const k in DEF) if (k in o) c[k] = typeof DEF[k] === 'boolean' ? !!o[k] : o[k];
    }
    c.bgm = clamp(c.bgm); c.battle = clamp(c.battle); c.ui = clamp(c.ui);
    return c;
  }
  let cfg;
  try { cfg = loadCfg(typeof localStorage !== 'undefined' && localStorage.getItem(KEY)); } catch (e) { cfg = Object.assign({}, DEF); }
  function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* 保存できなくても続ける */ } }
  // 0〜100% を聞こえ方に合わせて2乗の音量に（オン・オフは音量とは別に判定する）
  const level = v => Math.pow(v / 100, 2);
  function applyVolume() {
    if (!ctx) return;
    const t = ctx.currentTime;
    bgmBus.gain.setTargetAtTime(level(cfg.bgm) * 0.55, t, 0.02);
    sfxBus.gain.setTargetAtTime(level(cfg.battle) * 0.8, t, 0.02);
    uiBus.gain.setTargetAtTime(level(cfg.ui) * 0.8, t, 0.02);
  }
  const on = kind => !!cfg[kind + 'On'];
  function setVolume(kind, v) { if (kind === 'jingle') return; cfg[kind] = clamp(v); saveCfg(); applyVolume(); }
  function setOn(kind, v) {
    cfg[kind + 'On'] = !!v; saveCfg(); applyVolume();
    if (kind === 'bgm' && typeof Music !== 'undefined') Music.onBgmToggle(!!v);   // BGM をオンにしたら、その画面の曲がすぐ鳴る
  }
  // 書き出したデータの音の設定をまとめて戻す（js/save.js の読み込み）
  function setCfg(o) {
    const wasBgm = !!cfg.bgmOn;
    cfg = loadCfg(JSON.stringify(o || {}));
    saveCfg(); applyVolume();
    if (wasBgm !== !!cfg.bgmOn && typeof Music !== 'undefined') Music.onBgmToggle(!!cfg.bgmOn);
  }
  // よく使う組み合わせ（音量は変えない）
  const PRESETS = {
    all:  { name: 'すべてオン', bgmOn: true, battleOn: true, uiOn: true, jingleOn: true },
    ui:   { name: '操作音だけ', bgmOn: false, battleOn: false, uiOn: true, jingleOn: false },
    sfx:  { name: '効果音だけ', bgmOn: false, battleOn: true, uiOn: true, jingleOn: true },
    none: { name: 'すべてオフ', bgmOn: false, battleOn: false, uiOn: false, jingleOn: false },
  };
  function preset(id) {
    const p = PRESETS[id];
    if (!p) return;
    for (const k of KINDS) if (cfg[k + 'On'] !== p[k + 'On']) setOn(k, p[k + 'On']);
  }
  // 今の設定がどのプリセットと同じか（なければ null）
  const presetNow = () => Object.keys(PRESETS).find(id => KINDS.every(k => cfg[k + 'On'] === PRESETS[id][k + 'On'])) || null;

  // ---------- 準備 ----------
  function build() {
    if (ctx || !AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();          // 音が重なっても割れにくく（大きい音だけ抑える）
    master.threshold.value = -6; master.knee.value = 4; master.ratio.value = 6; master.attack.value = 0.002; master.release.value = 0.15;
    master.connect(ctx.destination);
    bgmBus = ctx.createGain(); bgmBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    uiBus = ctx.createGain(); uiBus.connect(master);
    // ノイズ（ザッという音）の元：1秒分
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyVolume();
  }
  function unlock() {
    if (!AC) return false;
    build();
    // iOS：タップの中で、無音を一瞬鳴らして resume すると以後音が出せる
    const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
    if (ctx.state !== 'running') ctx.resume();
    unlocked = true;
    return true;
  }
  // アプリの切りかえ・画面オフで止め、戻ったら再開
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend();
      else if (unlocked) ctx.resume();
    });
    // ページが前面に戻ったとき（Safari のタブの切りかえ・ホーム画面のアプリの再開）も再開を試す
    window.addEventListener('pageshow', () => { if (ctx && unlocked && !document.hidden) ctx.resume(); });
    window.addEventListener('focus', () => { if (ctx && unlocked && !document.hidden && ctx.state !== 'running') ctx.resume(); });
    // 戻ったときに resume が効かなかった（iOS・電話などで中断された後）場合は、次のタップで再開
    document.addEventListener('pointerdown', () => { if (ctx && unlocked && ctx.state !== 'running' && !document.hidden) ctx.resume(); }, true);
  }

  // ---------- 音の部品 ----------
  // 音程のある音：f=周波数, type=波形, t=開始（秒後）, dur=長さ, vol=音量, to=終わりの周波数（スライド）
  const SFX_GAIN = 3;   // 効果音の音の部品の基準の大きさ（曲は out を指定して別に決める）
  function tone(f, type, t, dur, vol, to, out) {
    const t0 = ctx.currentTime + (t || 0);
    if (!out) vol = Math.min(1, vol * SFX_GAIN);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(out || curOut || sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  // ノイズ：filter=フィルターの種類, f=中心の周波数, to=終わりの周波数
  function noise(t, dur, vol, filter, f, to, q, out) {
    const t0 = ctx.currentTime + (t || 0);
    if (!out) vol = Math.min(1, vol * SFX_GAIN);
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    fl.type = filter || 'bandpass'; fl.frequency.setValueAtTime(f || 2000, t0); fl.Q.value = q || 1;
    if (to) fl.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(fl); fl.connect(g); g.connect(out || curOut || sfxBus);
    s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  }
  const N = n => 440 * Math.pow(2, (n - 69) / 12);   // MIDIの音番号 → 周波数
  function arp(notes, type, step, dur, vol, t) { notes.forEach((n, i) => tone(N(n), type, (t || 0) + i * step, dur, vol)); }

  // ---------- 効果音 ----------
  const SFX = {
    tap: () => tone(1320, 'square', 0, 0.04, 0.08),
    move: () => tone(560, 'triangle', 0, 0.045, 0.12, 700),
    // 攻撃（武器の種類ごと）
    slash: () => { noise(0, 0.14, 0.35, 'highpass', 5000, 1200, 0.7); tone(900, 'sawtooth', 0, 0.08, 0.06, 300); },
    crunch: () => { noise(0, 0.06, 0.4, 'lowpass', 1800); noise(0.07, 0.07, 0.4, 'lowpass', 1400); tone(180, 'square', 0.07, 0.06, 0.1, 90); },
    pierce: () => { tone(700, 'sawtooth', 0, 0.06, 0.05, 2200); noise(0.05, 0.04, 0.2, 'highpass', 6000); },
    shot: () => { tone(1100, 'square', 0, 0.14, 0.16, 260); noise(0, 0.05, 0.3, 'bandpass', 3000); },
    puff: () => { noise(0, 0.25, 0.45, 'bandpass', 1200, 3000, 1.2); tone(1600, 'sine', 0.02, 0.12, 0.08, 2400); },
    wave: () => { tone(300, 'sine', 0, 0.22, 0.18, 1200); tone(305, 'triangle', 0.03, 0.2, 0.1, 1250); },
    web: () => { tone(400, 'triangle', 0, 0.1, 0.22, 1400); noise(0.08, 0.1, 0.3, 'bandpass', 2500, 800, 2); },
    smash: () => { tone(160, 'sine', 0, 0.2, 0.5, 45); noise(0, 0.12, 0.3, 'lowpass', 900); },
    // 結果
    hit: () => { noise(0, 0.12, 0.8, 'lowpass', 3000, 600); tone(140, 'square', 0, 0.1, 0.3, 60); },
    bighit: () => { noise(0, 0.25, 0.6, 'lowpass', 2500, 300); tone(110, 'square', 0, 0.22, 0.25, 40); tone(70, 'sine', 0, 0.3, 0.4, 35); },
    miss: () => noise(0, 0.2, 0.7, 'bandpass', 2400, 500, 1),
    kill: () => { noise(0, 0.45, 0.45, 'lowpass', 2000, 120); arp([76, 72, 67, 60], 'square', 0.05, 0.08, 0.1); tone(90, 'sine', 0, 0.4, 0.35, 30); },
    heal: () => { arp([72, 76, 79, 84], 'sine', 0.06, 0.18, 0.16); arp([96, 100], 'triangle', 0.05, 0.1, 0.05, 0.22); },
    chest: () => { noise(0, 0.08, 0.2, 'lowpass', 800); arp([79, 83, 86, 91], 'square', 0.07, 0.12, 0.08, 0.1); tone(N(98), 'triangle', 0.4, 0.4, 0.12); },
    card: () => { arp([84, 88, 91, 96, 100], 'triangle', 0.035, 0.1, 0.1); noise(0, 0.2, 0.08, 'highpass', 7000); },
    mgPerfect: () => { tone(N(88), 'square', 0, 0.08, 0.1); tone(N(95), 'square', 0.07, 0.14, 0.1); },
    mgGood: () => tone(N(84), 'square', 0, 0.12, 0.3),
    mgMiss: () => tone(220, 'sawtooth', 0, 0.2, 0.3, 110),
    levelup: () => {
      arp([72, 76, 79], 'square', 0.08, 0.1, 0.07);
      tone(N(84), 'square', 0.26, 0.35, 0.07); tone(N(79), 'square', 0.26, 0.35, 0.04); tone(N(88), 'triangle', 0.26, 0.35, 0.06);
    },
    buff: () => arp([79, 83, 86], 'triangle', 0.05, 0.1, 0.1),
    debuff: () => arp([74, 70, 66], 'triangle', 0.06, 0.12, 0.1),
  };
  // 武器ごとの攻撃音（無い武器は 近接=slash／遠距離=shot／支援=puff）
  const WEAPON_SFX = {
    scissor_arm: 'crunch', giga_scissor: 'crunch', king_scissor: 'crunch', ant_jaw: 'crunch', vampire_jaw: 'crunch',
    water_fang: 'crunch', poison_fang: 'crunch', mukade_fang: 'crunch', para_claw: 'crunch',
    needle: 'pierce', stun_needle: 'pierce', drill_horn: 'pierce', pierce_horn: 'pierce', sasori_tail: 'pierce', emperor_lance: 'pierce', rail_needle: 'pierce',
    kick_leg: 'smash', roll_tackle: 'smash', junk_hammer: 'smash', titan_horn: 'smash',
    rinpun_shot: 'puff', snipe_powder: 'puff', blast_spore: 'puff', dark_powder: 'puff', galaxy_spore: 'puff',
    sonic_wave: 'wave', web_shot: 'web',
  };
  function attackSfx(weaponId) {
    const w = typeof WEAPONS !== 'undefined' && WEAPONS[weaponId];
    return WEAPON_SFX[weaponId] || (w && w.cat === 'ranged' ? 'shot' : w && w.cat === 'support' ? 'puff' : 'slash');
  }

  // 効果音の種類：タップ＝操作音、レベルアップ＝ジングル、それ以外＝戦闘の効果音
  const kindOf = name => (name === 'tap' ? 'ui' : name === 'levelup' ? 'jingle' : 'battle');
  let lastTap = 0;
  function sfx(name) {
    if (!ctx || !unlocked || !SFX[name] || ctx.state !== 'running') return false;
    const kind = kindOf(name);
    if (!on(kind)) return false;
    if (name === 'tap') { const n = ctx.currentTime; if (n - lastTap < 0.04) return false; lastTap = n; }
    curOut = kind === 'ui' ? uiBus : sfxBus;   // レベルアップは戦闘の効果音の音量で鳴らす
    try { SFX[name](); } catch (e) { /* 音で止めない */ } finally { curOut = null; }
    return true;
  }
  // テスト用：本物の代わりの「音の場」を使う（時間を進めて流れを確かめる）
  function _useContext(ac) {
    ctx = ac;
    master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    bgmBus = ac.createGain(); bgmBus.connect(master);
    sfxBus = ac.createGain(); sfxBus.connect(master);
    uiBus = ac.createGain(); uiBus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    unlocked = true;
    applyVolume();
  }

  // 点検用：効果音や曲を、スピーカーに出さずに作って、いちばん大きい所（peak）と平均の大きさ（rms）を返す
  async function measure(play, seconds) {
    const OAC = typeof window !== 'undefined' && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    if (!OAC) return null;
    const save = { ctx, master, bgmBus, sfxBus, noiseBuf };
    const off = new OAC(1, Math.ceil(44100 * seconds), 44100);
    ctx = off;
    master = off.createDynamicsCompressor(); master.threshold.value = -6; master.knee.value = 4; master.ratio.value = 6; master.attack.value = 0.002; master.release.value = 0.15; master.connect(off.destination);
    bgmBus = off.createGain(); bgmBus.gain.value = 0.55; bgmBus.connect(master);
    sfxBus = off.createGain(); sfxBus.gain.value = 0.8; sfxBus.connect(master);
    noiseBuf = off.createBuffer(1, off.sampleRate, off.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    try { play(off); } finally { ({ ctx, master, bgmBus, sfxBus, noiseBuf } = save); }
    const buf = await off.startRendering();
    const d = buf.getChannelData(0);
    let peak = 0, sum = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > peak) peak = v; sum += d[i] * d[i]; }
    return { peak, rms: Math.sqrt(sum / d.length) };
  }
  const measureSfx = name => measure(() => SFX[name](), 1.2);

  return {
    unlock, sfx, attackSfx, on, setOn, setVolume, setCfg, preset, presetNow, PRESETS, KINDS, kindOf, loadCfg, measure, measureSfx, _useContext,
    get cfg() { return Object.assign({}, cfg); },
    get unlocked() { return unlocked; },
    get ctx() { return ctx; },
    get bgmBus() { return bgmBus; },
    names: Object.keys(SFX), WEAPON_SFX,
    _parts: { tone, noise, N },
  };
})();

// ===== 曲のシーケンサー（曲データは js/music.js） =====
// 1小節＝16マス（16分音符）。曲データを「何マス目に・どの楽器で・どの音を・何マス分」の一覧に直してから、
// 少し先（0.15秒）までを前もって予約していく。最後のマスの次は頭に戻るので、つなぎ目なくループする。
const Music = (() => {
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // 'F#4' → MIDIの音番号
  function midi(tok) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(tok);
    if (!m) throw new Error('音の書き方が違う: ' + tok);
    return 12 * (Number(m[3]) + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  const hz = n => 440 * Math.pow(2, (n - 69) / 12);

  // ---------- 楽器（ac=音の場, out=出口, t=開始時刻, d=長さ秒, n=音番号, v=強さ） ----------
  function env(ac, t, d, peak, a, r) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, Math.max(t + a, t + d - r));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.001);
    return g;
  }
  function osc(ac, type, f, t, d) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + d + 0.05); return o; }
  function lp(ac, f, q) { const x = ac.createBiquadFilter(); x.type = 'lowpass'; x.frequency.value = f; x.Q.value = q || 0.7; return x; }
  let noiseBuf = null;
  function noiseSrc(ac, t, d) {
    if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const x = noiseBuf.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = Math.random() * 2 - 1;
    }
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05); return s;
  }
  function vibrato(ac, o, t, d, depth) {
    if (d < 0.25) return;
    const l = ac.createOscillator(), g = ac.createGain();
    l.frequency.value = 5.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(depth, t + 0.2);
    l.connect(g); g.connect(o.frequency); l.start(t); l.stop(t + d + 0.05);
  }
  const INST = {
    // 主旋律：明るい矩形波（少しビブラート）
    lead: (ac, out, t, d, n, v) => { const o = osc(ac, 'square', hz(n), t, d), f = lp(ac, 3800), g = env(ac, t, d, 0.19 * v, 0.006, 0.05); vibrato(ac, o, t, d, hz(n) * 0.006); o.connect(f); f.connect(g); g.connect(out); },
    // 主旋律：太いのこぎり波（緊張感・重い曲）
    leadsaw: (ac, out, t, d, n, v) => { const o = osc(ac, 'sawtooth', hz(n), t, d), o2 = osc(ac, 'sawtooth', hz(n) * 1.004, t, d), f = lp(ac, 2600, 2), g = env(ac, t, d, 0.16 * v, 0.008, 0.06); vibrato(ac, o, t, d, hz(n) * 0.006); o.connect(f); o2.connect(f); f.connect(g); g.connect(out); },
    // ハモり：やわらかい三角波
    harm: (ac, out, t, d, n, v) => { const o = osc(ac, 'triangle', hz(n), t, d), g = env(ac, t, d, 0.12 * v, 0.01, 0.06); o.connect(g); g.connect(out); },
    // ベース：はじくようなのこぎり波＋低い正弦波
    bass: (ac, out, t, d, n, v) => {
      const o = osc(ac, 'sawtooth', hz(n), t, d), s = osc(ac, 'sine', hz(n), t, d), f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(320, t + Math.min(d, 0.18));
      const g = env(ac, t, d, 0.14 * v, 0.004, 0.03), gs = env(ac, t, d, 0.13 * v, 0.004, 0.03);
      o.connect(f); f.connect(g); g.connect(out); s.connect(gs); gs.connect(out);
    },
    // 分散和音：短くはじく矩形波
    arp: (ac, out, t, d, n, v) => { const o = osc(ac, 'square', hz(n), t, Math.min(d, 0.09)), f = lp(ac, 3000), g = env(ac, t, Math.min(d, 0.09), 0.045 * v, 0.003, 0.05); o.connect(f); f.connect(g); g.connect(out); },
    // 和音のパッド：ゆっくり立ち上がる三角波
    pad: (ac, out, t, d, n, v) => { const o = osc(ac, 'triangle', hz(n), t, d), o2 = osc(ac, 'sawtooth', hz(n) * 1.003, t, d), f = lp(ac, 1400), g = env(ac, t, d, 0.035 * v, Math.min(0.15, d / 3), 0.15); o.connect(g); o2.connect(f); f.connect(g); g.connect(out); },
    // 鐘のような音（タイトルなど）
    bell: (ac, out, t, d, n, v) => { const o = osc(ac, 'sine', hz(n), t, d), o2 = osc(ac, 'sine', hz(n) * 3.01, t, d), g = env(ac, t, d, 0.09 * v, 0.003, d * 0.9), g2 = env(ac, t, d * 0.5, 0.03 * v, 0.003, d * 0.4); o.connect(g); o2.connect(g2); g.connect(out); g2.connect(out); },
  };
  const DRUM = {
    k: (ac, out, t) => { const o = osc(ac, 'sine', 150, t, 0.2); o.frequency.exponentialRampToValueAtTime(42, t + 0.16); const g = env(ac, t, 0.2, 0.45, 0.002, 0.15); o.connect(g); g.connect(out); },
    s: (ac, out, t) => {
      const n = noiseSrc(ac, t, 0.14), f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
      const g = env(ac, t, 0.14, 0.26, 0.002, 0.12); n.connect(f); f.connect(g); g.connect(out);
      const o = osc(ac, 'triangle', 190, t, 0.08), g2 = env(ac, t, 0.08, 0.16, 0.002, 0.07); o.connect(g2); g2.connect(out);
    },
    h: (ac, out, t) => { const n = noiseSrc(ac, t, 0.035), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7500; const g = env(ac, t, 0.035, 0.09, 0.001, 0.03); n.connect(f); f.connect(g); g.connect(out); },
    o: (ac, out, t) => { const n = noiseSrc(ac, t, 0.16), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = env(ac, t, 0.16, 0.08, 0.002, 0.14); n.connect(f); f.connect(g); g.connect(out); },
    c: (ac, out, t) => { const n = noiseSrc(ac, t, 1.1), f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 4500; const g = env(ac, t, 1.1, 0.12, 0.002, 1.05); n.connect(f); f.connect(g); g.connect(out); },
    t: (ac, out, t) => { const o = osc(ac, 'sine', 210, t, 0.16); o.frequency.exponentialRampToValueAtTime(110, t + 0.15); const g = env(ac, t, 0.16, 0.35, 0.002, 0.14); o.connect(g); g.connect(out); },
    l: (ac, out, t) => { const o = osc(ac, 'sine', 140, t, 0.2); o.frequency.exponentialRampToValueAtTime(75, t + 0.18); const g = env(ac, t, 0.2, 0.38, 0.002, 0.17); o.connect(g); g.connect(out); },
  };

  // ---------- 曲データ → 音の一覧 ----------
  const cache = {};
  function compile(id) {
    if (cache[id]) return cache[id];
    let song = SONGS[id];
    if (!song) throw new Error('曲がない: ' + id);
    // 変奏：base の曲の楽譜を使い、調（tr）・テンポ・音色を上書き
    let gtr = 0;
    if (song.base) {
      const base = SONGS[song.base];
      gtr = song.tr || 0;
      song = Object.assign({}, base, song, { inst: Object.assign({}, base.inst, song.inst), parts: base.parts, form: base.form });
    }
    const ev = [];      // { step, inst, n, len, v } / { step, drum }
    let bar = 0;
    for (const item of song.form) {
      const ref = typeof item === 'string' ? { p: item, tr: 0 } : item;
      const part = song.parts[ref.p];
      if (!part) throw new Error(`${id}：パート ${ref.p} がない`);
      const bars = part.bars;
      for (const tk in part) {
        if (tk === 'bars') continue;
        const lines = part[tk];
        if (tk === 'drum') {
          lines.forEach((row, i) => { for (const dk in row) for (let s = 0; s < 16; s++) if (row[dk][s] === 'x') ev.push({ step: (bar + i) * 16 + s, drum: dk }); });
          continue;
        }
        const inst = (song.inst && song.inst[tk]) || tk;
        lines.forEach((line, i) => {
          const toks = line.trim().split(/\s+/);
          let last = null;
          toks.forEach((tok, s) => {
            if (tok === '-') { if (last) last.len++; return; }
            last = null;
            if (tok === '.') return;
            for (const nt of tok.split('+')) {   // 'C4+E4' は同時に鳴らす
              const e = { step: (bar + i) * 16 + s, inst, n: midi(nt) + (ref.tr || 0) + gtr, len: 1, v: (song.mix && song.mix[tk]) || 1 };
              ev.push(e); last = e;
            }
          });
        });
      }
      bar += bars;
    }
    ev.sort((a, b) => a.step - b.step);
    const total = bar * 16;
    // マスごとの一覧にしておく（予約のときに速く引けるように）
    const bySt = Array.from({ length: total }, () => []);
    for (const e of ev) bySt[e.step % total].push(e);
    // 同時に鳴らした音（'+'）の長さをそろえる
    return (cache[id] = { id, song, total, bySt, spb: 60 / song.bpm / 4, once: !!song.jingle });
  }
  const seconds = id => { const c = compile(id); return c.total * c.spb; };

  function scheduleStep(ac, out, c, step, t) {
    for (const e of c.bySt[step]) {
      try {
        if (e.drum) DRUM[e.drum](ac, out, t);
        else INST[e.inst](ac, out, t, e.len * c.spb * 0.95, e.n, e.v);
      } catch (err) { /* 1音の失敗で曲を止めない */ }
    }
  }

  // ---------- 再生 ----------
  let cur = null, timer = null, wanted = null;
  let scheduled = 0;   // 予約した音の数（テスト用）
  function tick() {
    const ac = Sound.ctx;
    if (!cur || !ac) return;
    if (ac.state !== 'running') return;              // 止まっている間は予約しない（戻ったら続きから）
    // ジングルは1回で終わり。最後の音を予約し終えたら、鳴り終わり（最後の音の時刻＋0.4秒）を待って、待っていた曲へ。
    // ※この判定は下の「遅れたら今から」より先に行う。逆だと最後の音の時刻が今の時刻に書き換えられ続け、
    //   ジングルがいつまでも終わらず、その後の曲がずっと鳴らなかった（戦闘後に BGM が鳴らない不具合）
    if (cur.c.once && cur.step >= cur.c.total) {
      if (ac.currentTime >= cur.end + 0.4) { const w = wanted; try { cur.gain.disconnect(); } catch (e) { /* 外すだけ */ } cur = null; if (w) play(w); }
      return;
    }
    if (cur.next < ac.currentTime - 0.3) cur.next = ac.currentTime + 0.05;   // 大きく遅れたら今から
    while (cur.next < ac.currentTime + 0.15) {
      if (cur.c.once && cur.step >= cur.c.total) { cur.end = cur.next; return; }
      if (cur.c.once || Sound.on('bgm')) { scheduleStep(ac, cur.gain, cur.c, cur.step % cur.c.total, cur.next); scheduled++; }
      cur.step = cur.c.once ? cur.step + 1 : (cur.step + 1) % cur.c.total;
      cur.next += cur.c.spb;
      if (cur.c.once && cur.step >= cur.c.total) { cur.end = cur.next; return; }
    }
  }
  function play(id) {
    if (cur && cur.id === id) { wanted = id; return; }
    if (cur && cur.c.once) { wanted = id; return; }   // ジングルの途中：鳴り終わってから id を鳴らす
    stop();
    wanted = id;   // stop() は wanted を消すので、そのあとで覚える（音が有効になる前に頼まれた曲も覚えておける）
    const ac = Sound.ctx;
    if (!ac || !Sound.unlocked || typeof SONGS === 'undefined' || !SONGS[id]) return;   // 音が有効になったら鳴らす
    const g = ac.createGain(); g.gain.value = Sound.on('bgm') ? 1 : 0; g.connect(Sound.bgmBus);
    cur = { id, c: compile(id), step: 0, next: ac.currentTime + 0.08, gain: g };
    startTimer();
    tick();
  }
  function startTimer() { if (!timer && typeof setInterval === 'function') timer = setInterval(tick, 25); }
  // BGM のオン・オフを切りかえたとき：オフなら鳴っている音を消し（予約もしない）、オンならすぐ続きを鳴らす
  function onBgmToggle(onNow) {
    if (!cur || cur.c.once) return;
    const ac = Sound.ctx;
    try { cur.gain.gain.cancelScheduledValues(ac.currentTime); cur.gain.gain.setTargetAtTime(onNow ? 1 : 0, ac.currentTime, 0.01); } catch (e) { /* 切りかえだけ */ }
    if (onNow) { cur.next = ac.currentTime + 0.05; tick(); }
  }
  // ジングル（勝利・敗北）：今の曲を止めて1回だけ鳴らす。終わったら、その後に頼まれた曲を鳴らす
  function jingle(id) {
    stop(0.15);
    wanted = null;
    const ac = Sound.ctx;
    if (!ac || !Sound.unlocked || !SONGS[id]) return;
    if (!Sound.on('jingle')) return;   // ジングルがオフ：鳴らさない（次の曲はすぐ鳴らせる）
    const g = ac.createGain(); g.connect(Sound.bgmBus);
    cur = { id, c: compile(id), step: 0, next: ac.currentTime + 0.05, end: Infinity, gain: g };
    startTimer();
    tick();
  }
  function stop(fade) {
    wanted = null;
    if (!cur) return;
    const ac = Sound.ctx, g = cur.gain;
    try { g.gain.setTargetAtTime(0, ac.currentTime, (fade || 0.25) / 4); setTimeout(() => g.disconnect(), ((fade || 0.25) + 0.3) * 1000); } catch (e) { /* 止めるだけ */ }
    cur = null;
  }
  // 音が有効になったとき（タップしてスタート）に、待っていた曲を鳴らす
  function resumeWanted() { if (wanted && !cur) { const w = wanted; wanted = null; play(w); } }

  // 点検用：曲を最初から seconds 秒ぶん作って大きさを返す
  // only を渡すと、その楽器（'lead' 'bass' 'drum' など）だけ鳴らす（音の釣り合いを調べる用）
  function measureSong(id, sec, only) {
    const c = compile(id);
    const cc = only ? Object.assign({}, c, { bySt: c.bySt.map(list => list.filter(e => (e.drum ? 'drum' : e.inst) === only || (only === 'lead' && e.inst === 'leadsaw'))) }) : c;
    return Sound.measure(ac => {
      const out = Sound.bgmBus;
      let t = 0.02, step = 0;
      while (t < sec) { scheduleStep(ac, out, cc, step, t); step = (step + 1) % cc.total; t += cc.spb; }
    }, sec + 1.5);
  }

  return {
    play, jingle, stop, resumeWanted, onBgmToggle, compile, seconds, measureSong, midi, INST, DRUM,
    get current() { return cur ? cur.id : null; },
    get wanted() { return wanted; },
    _tick: tick, get _scheduled() { return scheduled; },   // テスト用
  };
})();
