'use strict';
// ===== ドット絵の表示 =====
// SPRITES（js/sprites.js）の絵を画像URLにして、ぼやけないように表示する。
const Pixel = (() => {
  const SIZE = 32;          // 1マス・1キャラの基準ドット数
  const cache = {};
  // 敵の色替え（味方の青 → 敵の赤。明るい段は金色、目も金色）
  const ENEMY_SWAP = { '5': '9', '6': 'a', '7': 'b', '8': 'b' };

  // 'unit.X.enemy' の絵が無ければ 'unit.X.player' を色替えして使う
  function find(key) {
    if (SPRITES[key]) return { s: SPRITES[key] };
    const m = /^unit\.(.+)\.enemy$/.exec(key);
    if (m && SPRITES[`unit.${m[1]}.player`]) return { s: SPRITES[`unit.${m[1]}.player`], swap: ENEMY_SWAP, enemy: true };
    return null;
  }
  const has = key => !!find(key);

  // 絵の文字データを canvas に描く（1ドット = scale×scale）
  function draw(key, scale) {
    const f = find(key);
    const s = f && f.s;
    if (!s || !s.px || typeof document === 'undefined' || !document.createElement) return null;
    const cv = document.createElement('canvas');
    if (!cv.getContext) return null;   // テスト環境など
    const n = scale || 1;
    cv.width = s.px[0].length * n; cv.height = s.px.length * n;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    s.px.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = f.swap && f.swap[row[x]] || row[x];
        const col = PALETTE[ch];
        if (!col) continue;            // '.' は透明
        ctx.fillStyle = col;
        ctx.fillRect(x * n, y * n, n, n);
      }
    });
    return cv;
  }

  // 画像のURL（ファイル指定があればそれ、なければ等倍で作ったPNG）
  function url(key) {
    if (key in cache) return cache[key];
    const f = find(key);
    let u = '';
    // 色替えする敵は、ファイル指定があっても色替え用のファイル（src の .png → _enemy.png）を使う
    if (f && f.s.src) u = f.enemy ? f.s.src.replace(/\.png$/, '_enemy.png') : f.s.src;
    else { const cv = draw(key, 1); if (cv) u = cv.toDataURL('image/png'); }
    return (cache[key] = u);
  }

  function img(key, cls) {
    return `<img class="px${cls ? ' ' + cls : ''}" src="${url(key)}" alt="" draggable="false">`;
  }

  // マスの大きさを「32ドット × 整数倍」の実画素にそろえる。
  // iPhone（画素比3）なら 32/3≒10.67px 刻み。合わせると縮みすぎる場合（75%未満。画素比2の小さい画面など）はそのまま。
  const step = () => SIZE / ((typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  function snapCell(px, mode) {
    const unit = step();
    const n = Math.max(1, (mode === 'floor' ? Math.floor : Math.round)(px / unit + 1e-6));
    const v = n * unit;
    return mode === 'floor' && v < px * 0.75 ? px : v;
  }

  // 地形の背景をCSSに登録（.t-G など）
  function installTiles() {
    if (typeof document === 'undefined' || !document.head) return;
    const css = Object.keys(SPRITES).filter(k => k.startsWith('tile.')).map(k => {
      const u = url(k);
      // 絵文字の飾り（::after）はドット絵に置きかえるので消す
      return u ? `.t-${k.slice(5)}{background-image:url("${u}");background-size:100% 100%;}.t-${k.slice(5)}::after{content:none!important;}` : '';
    }).join('');
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
  }
  installTiles();

  return { SIZE, has, draw, url, img, step, snapCell };
})();
