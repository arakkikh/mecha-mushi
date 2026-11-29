'use strict';
// ===== 音（Web Audio API・音声ファイルなし） =====
// ・Sound.unlock()  … iOS は最初のタップまで音を出せないので、タイトルの「タップしてスタート」で呼ぶ
// ・Sound.sfx(名前) … 効果音（下の SFX にある名前）
// ・音量は localStorage の 'mecha-mushi-audio' に保存（セーブデータとは別）
// ・アプリを切りかえたり画面を消したりしたら止め、戻ったら再開する
const Sound = (() => {
  const KEY = 'mecha-mushi-audio';
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  let ctx = null, master = null, bgmBus = null, sfxBus = null, noiseBuf = null;
  let unlocked = false;

  // ---------- 音量設定 ----------
  const DEF = { bgm: 70, sfx: 80, bgmMute: false, sfxMute: false };
  let cfg = Object.assign({}, DEF);
  try {
    const raw = typeof localStorage !== 'undefined' && localStorage.getItem(KEY);
    if (raw) Object.assign(cfg, JSON.parse(raw));
  } catch (e) { /* 読めなければ初期値 */ }
  const clamp = v => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
  cfg.bgm = clamp(cfg.bgm); cfg.sfx = clamp(cfg.sfx);
  function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* 保存できなくても続ける */ } }
  // 0〜100% を聞こえ方に合わせて2乗の音量に
  const level = (v, mute) => (mute ? 0 : Math.pow(v / 100, 2));
  function applyVolume() {
    if (!ctx) return;
    const t = ctx.currentTime;
    bgmBus.gain.setTargetAtTime(level(cfg.bgm, cfg.bgmMute) * 0.55, t, 0.02);
    sfxBus.gain.setTargetAtTime(level(cfg.sfx, cfg.sfxMute) * 0.8, t, 0.02);
  }
  function setVolume(kind, v) { cfg[kind] = clamp(v); saveCfg(); applyVolume(); }
  function setMute(kind, on) { cfg[kind + 'Mute'] = !!on; saveCfg(); applyVolume(); }

  // ---------- 準備 ----------
  function build() {
    if (ctx || !AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor();          // 音が重なっても割れにくく（大きい音だけ抑える）
    master.threshold.value = -6; master.knee.value = 4; master.ratio.value = 6; master.attack.value = 0.002; master.release.value = 0.15;
    master.connect(ctx.destination);
    bgmBus = ctx.createGain(); bgmBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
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
    // 戻ったときに resume が効かなかった（iOS）場合は、次のタップで再開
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
    o.connect(g); g.connect(out || sfxBus);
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
    s.connect(fl); fl.connect(g); g.connect(out || sfxBus);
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

  let lastTap = 0;
  function sfx(name) {
    if (!ctx || !unlocked || !SFX[name] || ctx.state !== 'running') return;
    if (cfg.sfxMute || cfg.sfx === 0) return;
    if (name === 'tap') { const n = ctx.currentTime; if (n - lastTap < 0.04) return; lastTap = n; }
    try { SFX[name](); } catch (e) { /* 音で止めない */ }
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
    unlock, sfx, attackSfx, setVolume, setMute, measure, measureSfx,
    get cfg() { return Object.assign({}, cfg); },
    get unlocked() { return unlocked; },
    get ctx() { return ctx; },
    get bgmBus() { return bgmBus; },
    names: Object.keys(SFX), WEAPON_SFX,
    _parts: { tone, noise, N },
  };
})();
