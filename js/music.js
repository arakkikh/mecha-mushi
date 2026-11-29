'use strict';
// ===== 曲データ（すべてオリジナル曲） =====
// 鳴らし方は js/audio.js の Music。ここは「楽譜」だけ。
//
// ・1小節＝16マス（16分音符）。音は 'D5' 'F#4' 'Bb3' のように書く。'-'＝前の音をのばす、'.'＝休み、'C4+E4'＝同時に鳴らす
// ・曲は「パート（数小節のまとまり）」を form の順に並べ、最後まで行ったら頭に戻ってループする
//   form には { p: 'A', tr: 2 } のように書くと、そのパートを半音2つ上げて使う（転調）
// ・ベース・分散和音・ドラムは下の道具（bassLine / arpLine / drums …）で型から作る。主旋律は1音ずつ手で書く
// ・inst で「パートの行の名前 → 楽器」を決める（楽器は js/audio.js の Music の INST）
// ・mix で「パートの行の名前 → 音量の倍率」を決める（書かなければ 1）

// ---------- 道具 ----------
const MusicKit = (() => {
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#' };
  const num = tok => { const m = /^([A-G][#b]?)(-?\d)$/.exec(tok); const p = FLAT[m[1]] || m[1]; return 12 * (Number(m[2]) + 1) + NAMES.indexOf(p); };
  const name = n => NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
  const up = (tok, s) => name(num(tok) + s);
  // 和音の名前 → 構成音（根音からの半音）
  const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6], sus4: [0, 5, 7], add9: [0, 4, 7, 14], 5: [0, 7, 12] };
  function chord(ch, oct) {
    const m = /^([A-G][#b]?)(.*)$/.exec(ch);
    const root = num(m[1] + oct);
    return (QUAL[m[2]] || QUAL['']).map(s => root + s);
  }
  // ベース：style の R=根音 O=1オクターブ上 F=5度上 '.'＝休み '-'＝のばす（16文字）
  const BASS = {
    drive:  'R.R.O.R.R.R.O.R.',
    gallop: 'R.RRR.RRR.RRO.RR',
    pump:   'R.RRR.R.R.RRR.OR',
    run16:  'RRRRRRRRRRRRRRRR',
    ost:    'RRORRRORRRORRFOR',
    half:   'R-------F-------',
    whole:  'R---------------',
    walk:   'R---F---O---F---',
  };
  function bassLine(roots, style) {
    const pat = BASS[style] || style;
    return roots.map(r => {
      const n = num(r);
      return pat.split('').map(c => c === 'R' ? name(n) : c === 'O' ? name(n + 12) : c === 'F' ? name(n + 7) : c).join(' ');
    });
  }
  // 分散和音：style の数字は和音の何番目の音か（0＝根音、3＝根音の1オクターブ上…）
  const ARP = {
    up:    '0120' + '1201' + '2012' + '0120',
    updown: '0123' + '2101' + '2321' + '0121',
    pulse: '0.1.2.1.0.1.2.1.',
    broken: '02130213' + '02130213',
    eighth: '0.2.1.2.0.2.1.2.',
  };
  function arpLine(chords, style, oct) {
    const pat = ARP[style] || style;
    return chords.map(ch => {
      const ns = chord(ch, oct || 4);
      const ext = [...ns, ...ns.map(n => n + 12)];
      return pat.split('').map(c => c === '.' ? '.' : c === '-' ? '-' : name(ext[Number(c)])).join(' ');
    });
  }
  // 和音を全音符でのばす（パッド）
  const padLine = (chords, oct) => chords.map(ch => [chord(ch, oct || 3).map(name).join('+'), ...Array(15).fill('-')].join(' '));
  // 旋律を半音 s だけずらしたもの（ハモり）
  const shift = (lines, s) => lines.map(l => l.trim().split(/\s+/).map(t => (t === '-' || t === '.') ? t : t.split('+').map(x => up(x, s)).join('+')).join(' '));
  // ドラムの型（k=バスドラ s=スネア h=ハイハット o=オープンハット c=シンバル t=高いタム l=低いタム）
  const DR = {
    rock:   { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    drive:  { k: 'x..x..x.x..x..x.', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
    gallop: { k: 'x.xx..x.x.xx..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    fill:   { k: 'x.......x.......', s: '....x.......x.xx', t: '........x.x.....', l: '............x...' },
    roll:   { k: 'x.......x.......', s: '....x...xxxxxxxx' },
    half:   { k: 'x...........x...', s: '........x.......', h: 'x...x...x...x...' },
    tension:{ k: 'x...x...x...x...', s: '......x.......x.', h: 'xxxxxxxxxxxxxxxx' },
    tomfill:{ k: 'x...x...x...x...', t: 'x.x.x.x.........', l: '........x.x.x.xx' },
    march:  { k: 'x.......x.......', s: 'x..xx..xx..xx.xx', h: '................' },
    quiet:  { k: 'x...............', h: '....x.......x...' },
    none:   {},
  };
  // drums(['rock','rock','rock','fill'], { crash: [0] }) → 小節ごとのドラム（crash に書いた小節の頭にシンバル）
  function drums(names, opt) {
    return names.map((n, i) => {
      const row = Object.assign({}, DR[n]);
      if (opt && opt.crash && opt.crash.includes(i)) row.c = 'x' + '.'.repeat(15);
      return row;
    });
  }
  return { bassLine, arpLine, padLine, shift, drums, chord, up };
})();

const SONGS = (() => {
  const { bassLine: B, arpLine: A, padLine: P, shift: H, drums: D } = MusicKit;

  // ===== 自軍ターン「出撃！メカムシ隊」 =====
  // ニ長調（ミクソリディア：D-C-G-A）。2拍半の短い動機を1音ずつ下げて重ね、全音上へ転調して盛り上げる
  const playerA = [
    'D5 - F#5 A5 . B5 A5 - F#5 . E5 - D5 . E5 .',
    'C5 - E5 G5 . A5 G5 - E5 . D5 - C5 . D5 .',
    'B4 - D5 G5 . A5 B5 - D6 . B5 - A5 . G5 .',
    'A5 - - - G5 - F#5 - E5 - - - C#5 - E5 -',
  ];
  const playerA2 = [
    playerA[0], playerA[1],
    'B4 - D5 G5 . A5 B5 - D6 - E6 - D6 . B5 .',
    'A5 - - - - - - - E5 F#5 G5 A5 B5 C#6 D6 E6',
  ];
  const battlePlayer = {
    name: '出撃！メカムシ隊', bpm: 168,
    inst: { lead: 'lead', harm: 'harm', bass: 'bass', arp: 'arp' },
    parts: {
      A: { bars: 4, lead: playerA, bass: B(['D2', 'C2', 'G2', 'A2'], 'drive'), arp: A(['D', 'C', 'G', 'A'], 'up', 4), drum: D(['rock', 'rock', 'rock', 'fill'], { crash: [0] }) },
      A2: { bars: 4, lead: playerA2, harm: H(playerA2.slice(0, 3), -5).concat(['. . . . . . . . . . . . . . . .']), bass: B(['D2', 'C2', 'G2', 'A2'], 'gallop'), arp: A(['D', 'C', 'G', 'A'], 'up', 4), drum: D(['drive', 'drive', 'drive', 'roll']) },
      B: {
        bars: 4,
        lead: [
          'F#5 - - - - - D5 - E5 - F#5 - - - A5 -',
          'G5 - - - - - B5 - A5 - G5 - F#5 - E5 -',
          'F#5 - - - A5 - - - D6 - - - C#6 - B5 -',
          'A5 - - - - - - - . . E5 - A5 - C#6 -',
        ],
        bass: B(['B1', 'G1', 'D2', 'A1'], 'pump'), arp: A(['Bm', 'G', 'D', 'A'], 'updown', 4), pad: P(['Bm', 'G', 'D', 'A'], 3),
        drum: D(['rock', 'rock', 'rock', 'fill'], { crash: [0] }),
      },
      BR: {
        bars: 4,
        lead: [
          'D6 . . . B5 . . . A5 . . . G5 . . .',
          'C#6 . . . A5 . . . G5 . . . E5 . . .',
          'F#5 - - - A5 - - - C#6 - - - E6 - - -',
          'D6 - - - - - - - F#5 - - - B5 - - -',
        ],
        bass: B(['G2', 'A2', 'F#2', 'B1'], 'half'), arp: A(['G', 'A', 'F#m', 'Bm'], 'broken', 4), pad: P(['G', 'A', 'F#m', 'Bm'], 3),
        drum: D(['half', 'half', 'half', 'tomfill']),
      },
      E: {
        bars: 4,
        lead: [
          'D6 - F#6 A6 . B6 A6 - F#6 . E6 - D6 . E6 .',
          'C6 - E6 G6 . A6 G6 - E6 . D6 - C6 . D6 .',
          'B5 - D6 G6 . A6 B6 - D7 - E7 - D7 . B6 .',
          'A6 - - - B6 - C#7 - D7 - - - C#7 - A6 -',
        ],
        harm: H(['D6 - F#6 A6 . B6 A6 - F#6 . E6 - D6 . E6 .', 'C6 - E6 G6 . A6 G6 - E6 . D6 - C6 . D6 .', 'B5 - D6 G6 . A6 B6 - D7 - E7 - D7 . B6 .', 'A6 - - - B6 - C#7 - D7 - - - C#7 - A6 -'], -12),
        bass: B(['D2', 'C2', 'G2', 'A2'], 'gallop'), arp: A(['D', 'C', 'G', 'A'], 'up', 5),
        drum: D(['drive', 'drive', 'drive', 'roll'], { crash: [0, 2] }),
      },
    },
    form: ['A', 'A2', 'B', { p: 'A', tr: 2 }, 'BR', 'E'],
  };

  // ===== 敵ターン「ガラクタ軍団の影」 =====
  // ホ短調。半音上（F）でぶつかる不安な動機と、16分のベースで緊張感。短3度上へ転調し、減和音でせり上げて戻る
  const enemyA = [
    'E5 - - . F5 - E5 . D#5 - - - B4 - - -',
    'E5 - - . F5 - G5 . F#5 - E5 - D#5 - - -',
    'C5 - - . D5 - E5 . G5 - - - F#5 - E5 -',
    'D#5 - - - - - F#5 - B5 - - - A5 - F#5 -',
  ];
  const battleEnemy = {
    name: 'ガラクタ軍団の影', bpm: 152,
    inst: { lead: 'leadsaw', harm: 'harm', bass: 'bass', arp: 'arp' },
    parts: {
      A: { bars: 4, lead: enemyA, bass: B(['E2', 'E2', 'C2', 'B1'], 'ost'), arp: A(['Em', 'Em', 'C', 'B'], 'pulse', 4), drum: D(['tension', 'tension', 'tension', 'fill'], { crash: [0] }) },
      A2: { bars: 4, lead: enemyA, harm: H(enemyA, -12), bass: B(['E2', 'E2', 'C2', 'B1'], 'run16'), arp: A(['Em', 'Em', 'C', 'B'], 'pulse', 4), drum: D(['gallop', 'gallop', 'gallop', 'roll']) },
      B: {
        bars: 4,
        lead: [
          'A5 - - - G5 - F5 - E5 - - - C5 - - -',
          'F5 - - - E5 - D5 - C5 - D5 - E5 - F5 -',
          'G5 - - - F#5 - E5 - B4 - - - E5 - G5 -',
          'F#5 - - - D#5 - - - B4 - - - - - - -',
        ],
        bass: B(['A1', 'F2', 'E2', 'B1'], 'pump'), pad: P(['Am', 'F', 'Em', 'B7'], 3), arp: A(['Am', 'F', 'Em', 'B7'], 'eighth', 4),
        drum: D(['rock', 'rock', 'rock', 'fill'], { crash: [0] }),
      },
      D: {
        bars: 4,
        lead: [
          'E5 - - - - - - - G5 - - - - - - -',
          'E5 - - - - - - - G5 - - - A#5 - - -',
          'F#5 - - - - - - - A5 - - - - - - -',
          'F#5 - A5 - C6 - - - B5 - A5 - F#5 - D#5 -',
        ],
        bass: B(['C2', 'C#2', 'D2', 'D#2'], 'run16'), arp: A(['C', 'C#dim', 'D', 'D#dim'], 'up', 4), pad: P(['C', 'C#dim', 'D', 'D#dim'], 3),
        drum: D(['tension', 'tension', 'tomfill', 'roll']),
      },
    },
    form: ['A', 'A2', 'B', { p: 'A', tr: 3 }, 'D'],
  };

  // ===== タイトル「鋼の羽音、夜明けの丘」 =====
  // ハ長調・テンポ128。鐘の動機で始まり、大きく跳ねる旋律で冒険の始まりを描く
  const titleA = [
    'C5 - - - G5 - - - E5 - F5 - G5 - - -',
    'D5 - - - B4 - - - D5 - E5 - F5 - - -',
    'E5 - - - A5 - - - G5 - F5 - E5 - D5 -',
    'F5 - - - E5 - D5 - G5 - - - - - - -',
  ];
  const titleSong = {
    name: '鋼の羽音、夜明けの丘', bpm: 128,
    mix: { bass: 0.5, bell: 1.6, lead: 1.2 },   // 楽器ごとの音量（1＝ふつう）
    inst: { lead: 'lead', harm: 'harm', bass: 'bass', arp: 'arp', bell: 'bell' },
    parts: {
      I: {
        bars: 4,
        bell: ['C6 . . . G5 . . . E6 . . . D6 . . .', 'C6 . . . E5 . . . A5 . . . G5 . . .', 'F5 . . . A5 . . . C6 . . . A5 . . .', 'B5 . . . D6 . . . G6 - - - F6 - - -'],
        pad: P(['C', 'Am', 'F', 'G'], 3), bass: B(['C2', 'A1', 'F1', 'G1'], 'whole'),
        drum: D(['none', 'none', 'quiet', 'roll'], { crash: [0] }),
      },
      A: { bars: 4, lead: titleA, bass: B(['C2', 'G1', 'A1', 'F1'], 'walk'), arp: A(['C', 'G', 'Am', 'F'], 'eighth', 4), pad: P(['C', 'G', 'Am', 'F'], 3), drum: D(['half', 'half', 'half', 'fill'], { crash: [0] }) },
      A2: { bars: 4, lead: H(titleA, 12), harm: titleA, bass: B(['C2', 'G1', 'A1', 'F1'], 'drive'), arp: A(['C', 'G', 'Am', 'F'], 'up', 4), drum: D(['rock', 'rock', 'rock', 'fill'], { crash: [0] }) },
      B: {
        bars: 4,
        lead: ['A5 - - - G5 - E5 - C6 - - - B5 - G5 -', 'A5 - - - F5 - - - C6 - - - A5 - - -', 'G5 - - - E5 - C5 - E5 - G5 - C6 - - -', 'B5 - - - - - - - D6 - - - B5 - G5 -'],
        bass: B(['A1', 'F1', 'C2', 'G1'], 'pump'), arp: A(['Am', 'F', 'C', 'G'], 'updown', 4), pad: P(['Am', 'F', 'C', 'G'], 3),
        drum: D(['rock', 'rock', 'rock', 'roll'], { crash: [0] }),
      },
    },
    form: ['I', 'A', 'A2', 'B', 'A2'],
  };

  // ===== 拠点「ひだまりの整備ドック」 =====
  // ヘ長調・テンポ108。やわらかい三角波の旋律と歩くベースで、のんびり明るく
  const baseSong = {
    name: 'ひだまりの整備ドック', bpm: 108,
    mix: { bass: 0.45, lead: 1.4, bell: 1.3 },
    inst: { lead: 'harm', arp: 'arp', bass: 'bass', bell: 'bell' },
    parts: {
      A: {
        bars: 4,
        lead: ['A4 - C5 - F5 - - - E5 - D5 - C5 - - -', 'D5 - - - F5 - A5 - G5 - F5 - D5 - - -', 'D5 - F5 - Bb5 - - - A5 - G5 - F5 - - -', 'E5 - - - G5 - - - C5 - - - - - - -'],
        bass: B(['F2', 'D2', 'Bb1', 'C2'], 'walk'), arp: A(['F', 'Dm', 'Bb', 'C'], 'pulse', 4), drum: D(['quiet', 'quiet', 'quiet', 'half']),
      },
      A2: {
        bars: 4,
        lead: ['A4 - C5 - F5 - - - E5 - D5 - C5 - - -', 'D5 - - - F5 - A5 - G5 - F5 - D5 - - -', 'D5 - F5 - Bb5 - - - A5 - G5 - F5 - - -', 'E5 - - - G5 - - - F5 - - - - - - -'],
        bell: ['. . . . . . . . F6 . . . . . . .', '. . . . . . . . A6 . . . . . . .', '. . . . . . . . D6 . . . . . . .', '. . . . . . . . C6 . . . . . . .'],
        bass: B(['F2', 'D2', 'Bb1', 'C2'], 'walk'), arp: A(['F', 'Dm', 'Bb', 'C'], 'eighth', 4), drum: D(['half', 'half', 'half', 'half']),
      },
      B: {
        bars: 4,
        lead: ['F5 - - - D5 - - - Bb4 - D5 - F5 - - -', 'G5 - - - E5 - - - C5 - E5 - G5 - - -', 'A5 - - - G5 - E5 - C5 - - - E5 - - -', 'F5 - - - - - - - . . . . . . . .'],
        bass: B(['Bb1', 'C2', 'A1', 'D2'], 'walk'), arp: A(['Bb', 'C', 'Am', 'Dm'], 'eighth', 4), pad: P(['Bb', 'C', 'Am', 'Dm'], 3), drum: D(['half', 'half', 'half', 'quiet']),
      },
      C: {
        bars: 4,
        lead: ['Bb4 - D5 - G5 - - - F5 - E5 - D5 - - -', 'E5 - - - G5 - - - Bb5 - A5 - G5 - - -', 'A5 - - - F5 - - - C5 - - - A4 - - -', 'F4 - - - - - - - . . . . . . . .'],
        bass: B(['G1', 'C2', 'F2', 'F2'], 'walk'), arp: A(['Gm', 'C7', 'F', 'F'], 'pulse', 4), pad: P(['Gm', 'C7', 'F', 'F'], 3), drum: D(['quiet', 'quiet', 'quiet', 'none']),
      },
    },
    form: ['A', 'A2', 'B', 'C'],
  };

  // ===== ボス戦「ガラクタ大王の玉座」 =====
  // ニ短調（フリギア）・テンポ176。半音上の Eb でぶつかる重いリフ、刻むベースとたたみかけるバスドラ
  const bossA = [
    'D5 - - D5 - - F5 - E5 - - Eb5 - - D5 -',
    'D5 - - D5 - - F5 - G5 - - F5 - - E5 -',
    'Bb4 - - Bb4 - - D5 - F5 - - E5 - - D5 -',
    'C#5 - - - - - E5 - A5 - - - G5 - E5 -',
  ];
  const bossSong = {
    name: 'ガラクタ大王の玉座', bpm: 176,
    inst: { lead: 'leadsaw', harm: 'leadsaw', bass: 'bass', arp: 'arp' },
    parts: {
      A: { bars: 4, lead: bossA, harm: H(bossA, -12), bass: B(['D2', 'D2', 'Bb1', 'A1'], 'gallop'), arp: A(['D5', 'D5', 'Bb5', 'A5'], 'pulse', 3), drum: D(['gallop', 'gallop', 'gallop', 'roll'], { crash: [0] }) },
      B: {
        bars: 4,
        lead: ['G5 - - - Bb5 - - - D6 - - - C6 - Bb5 -', 'G5 - - - Eb6 - - - D6 - C6 - Bb5 - G5 -', 'F5 - - - Bb5 - - - D6 - - - F6 - - -', 'E6 - - - C#6 - - - A5 - - - E5 - - -'],
        bass: B(['G1', 'Eb2', 'Bb1', 'A1'], 'run16'), arp: A(['Gm', 'Eb', 'Bb', 'A'], 'up', 4), pad: P(['Gm', 'Eb', 'Bb', 'A'], 3),
        drum: D(['drive', 'drive', 'drive', 'fill'], { crash: [0, 2] }),
      },
      D: {
        bars: 4,
        lead: ['D6 - - - - - - - - - - - Eb6 - - -', 'E6 - - - - - - - - - - - F6 - - -', 'F#6 - - - - - - - G6 - - - G#6 - - -', 'A6 - - - - - - - A5 - C#6 - E6 - G6 -'],
        bass: B(['D2', 'E2', 'F#2', 'A1'], 'run16'), pad: P(['Dm', 'E5', 'F#5', 'A'], 3), drum: D(['half', 'half', 'tomfill', 'roll']),
      },
    },
    form: ['A', 'A', 'B', { p: 'A', tr: 5 }, 'D', 'B'],
  };

  // ===== 荒野モード「風化した標識」 =====
  // イ・ドリア（F# が明るく浮く）・テンポ92。鐘の旋律がぽつぽつ鳴り、全音音階の流れで不思議に
  const wildSong = {
    name: '風化した標識', bpm: 92,
    mix: { bass: 0.3, bell: 3.5, lead: 1.4 },
    inst: { bell: 'bell', lead: 'harm', bass: 'bass', arp: 'arp' },
    parts: {
      A: {
        bars: 4,
        bell: ['A5 . . . E5 . . . F#5 . . . G5 . . .', '. . . . F#5 . . . D5 . . . A4 . . .', 'C6 . . . B5 . . . A5 . . . E5 . . .', 'G5 . . . F#5 . . . E5 . . . . . . .'],
        pad: P(['Am', 'D', 'Am', 'Em'], 3), bass: B(['A1', 'D2', 'A1', 'E2'], 'half'), arp: A(['Am', 'D', 'Am', 'Em'], 'broken', 4), drum: D(['quiet', 'quiet', 'quiet', 'quiet']),
      },
      B: {
        bars: 4,
        lead: ['F5 - - - G5 - - - A5 - - - B5 - - -', 'C#6 - - - - - - - B5 - - - A5 - - -', 'G5 - - - - - - - F5 - - - Eb5 - - -', 'D5 - - - - - - - E5 - - - - - - -'],
        bell: ['. . . . . . . . . . . . F6 . . .', '. . . . . . . . . . . . E6 . . .', '. . . . . . . . . . . . Bb5 . . .', '. . . . . . . . . . . . B5 . . .'],
        pad: P(['F', 'A', 'Eb', 'E'], 3), bass: B(['F1', 'A1', 'Eb2', 'E2'], 'half'), drum: D(['half', 'half', 'half', 'quiet']),
      },
    },
    form: ['A', 'B', { p: 'A', tr: -2 }, 'B'],
  };

  // ===== 勝利・敗北のジングル（数秒・ループしない） =====
  const winJingle = {
    name: '勝利のファンファーレ', bpm: 150, jingle: true,
    inst: { lead: 'lead', harm: 'harm', bass: 'bass' },
    parts: {
      W: {
        bars: 2,
        lead: ['E5 G5 C6 . G5 C6 E6 . D6 - C6 - D6 - E6 -', 'G6 - - - - - - - - - - - . . . .'],
        harm: ['C5 E5 G5 . E5 G5 C6 . B5 - A5 - B5 - C6 -', 'E6 - - - - - - - - - - - . . . .'],
        bass: ['C2 . . . C3 . . . G2 - - - G1 - - -', 'C2 - - - - - - - - - - - . . . .'],
        drum: [{ k: 'x.......x.......', s: '....x.......x.x.', c: 'x...............' }, { k: 'x...............', c: 'x...............' }],
      },
    },
    form: ['W'],
  };
  const loseJingle = {
    name: '敗北', bpm: 90, jingle: true,
    inst: { lead: 'harm', bass: 'bass' },
    parts: {
      L: {
        bars: 2,
        lead: ['E5 - - - D#5 - - - D5 - - - C#5 - - -', 'C5 - - - - - - - - - - - . . . .'],
        pad: P(['Am', 'Fm'], 3),
        bass: ['A1 - - - - - - - F1 - - - - - - -', 'A1 - - - - - - - - - - - . . . .'],
        drum: [{ k: 'x...............' }, {}],
      },
    },
    form: ['L'],
  };

  // ===== 章ごとの戦闘曲（同じ曲を、調・テンポ・音色を変えて章の雰囲気に） =====
  // base の曲の楽譜を使い、tr（半音いくつ上げるか）・bpm・inst を上書きする
  const v = (base, o) => Object.assign({ base }, o);
  return {
    title: titleSong, base: baseSong, boss: bossSong, wild: wildSong, win: winJingle, lose: loseJingle,
    battle_player: battlePlayer, battle_enemy: battleEnemy,
    // 第2章 大河と鉄の谷：少し高く速く
    battle_player_2: v('battle_player', { name: '出撃！メカムシ隊（大河）', tr: 2, bpm: 172 }),
    battle_enemy_2: v('battle_enemy', { name: 'ガラクタ軍団の影（大河）', tr: 2, bpm: 156 }),
    // 第3章 砂の荒野：低く、太い音色で
    battle_player_3: v('battle_player', { name: '出撃！メカムシ隊（砂）', tr: -3, bpm: 164, inst: { lead: 'leadsaw' } }),
    battle_enemy_3: v('battle_enemy', { name: 'ガラクタ軍団の影（砂）', tr: -2, bpm: 148 }),
    // 第4章 毒の花園：明るい三角波の主旋律で軽やかに
    battle_player_4: v('battle_player', { name: '出撃！メカムシ隊（花園）', tr: 5, bpm: 166, inst: { lead: 'harm', harm: 'lead' } }),
    battle_enemy_4: v('battle_enemy', { name: 'ガラクタ軍団の影（花園）', tr: 1, bpm: 150, inst: { lead: 'lead' } }),
    // 第5章 ガラクタ工場：硬く速く
    battle_player_5: v('battle_player', { name: '出撃！メカムシ隊（工場）', tr: 3, bpm: 176, inst: { lead: 'leadsaw' } }),
    battle_enemy_5: v('battle_enemy', { name: 'ガラクタ軍団の影（工場）', tr: 3, bpm: 156 }),
    // 第6章 空と溶岩の要塞：いちばん高く速く
    battle_player_6: v('battle_player', { name: '出撃！メカムシ隊（要塞）', tr: 4, bpm: 180 }),
    battle_enemy_6: v('battle_enemy', { name: 'ガラクタ軍団の影（要塞）', tr: 5, bpm: 158 }),
  };
})();

// 章ごとの戦闘曲（0＝第1章）。ここを書きかえると章の曲を変えられる
const CHAPTER_BGM = [
  { player: 'battle_player', enemy: 'battle_enemy' },
  { player: 'battle_player_2', enemy: 'battle_enemy_2' },
  { player: 'battle_player_3', enemy: 'battle_enemy_3' },
  { player: 'battle_player_4', enemy: 'battle_enemy_4' },
  { player: 'battle_player_5', enemy: 'battle_enemy_5' },
  { player: 'battle_player_6', enemy: 'battle_enemy_6' },
];
