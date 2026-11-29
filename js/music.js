'use strict';
// ===== 曲データ（すべてオリジナル曲） =====
// 鳴らし方は js/audio.js の Music。ここは「楽譜」だけ。
//
// ・1小節＝16マス（16分音符）。音は 'D5' 'F#4' 'Bb3' のように書く。'-'＝前の音をのばす、'.'＝休み、'C4+E4'＝同時に鳴らす
// ・曲は「パート（数小節のまとまり）」を form の順に並べ、最後まで行ったら頭に戻ってループする
//   form には { p: 'A', tr: 2 } のように書くと、そのパートを半音2つ上げて使う（転調）
// ・ベース・分散和音・ドラムは下の道具（bassLine / arpLine / drums …）で型から作る。主旋律は1音ずつ手で書く
// ・inst で「パートの行の名前 → 楽器」を決める（楽器は js/audio.js の Music の INST）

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

  return { battle_player: battlePlayer, battle_enemy: battleEnemy };
})();
