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

  // 記号の色で塗った canvas を作る（ロゴや風景用の下ごしらえ）
  function blank(w, h) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const cv = document.createElement('canvas');
    if (!cv.getContext) return null;
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return cv;
  }
  const dot = (ctx, x, y, ch) => { ctx.fillStyle = PALETTE[ch]; ctx.fillRect(x, y, 1, 1); };

  // 文字をドット化する：端末の文字を小さく描き、にじんだ所を切り捨てて
  // 輪郭（'0'）・影・3段階の色（ramp = [暗, 中, 明]）を付ける。外部フォントは使わない
  function text(str, px, ramp) {
    const font = `900 ${px}px "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", sans-serif`;
    const probe = blank(8, 8);
    if (!probe) return null;
    const pctx = probe.getContext('2d');
    pctx.font = font;
    const w = Math.ceil(pctx.measureText(str).width) + 6, h = Math.ceil(px * 1.35) + 6;
    const src = blank(w, h), sctx = src.getContext('2d');
    sctx.font = font; sctx.textBaseline = 'top'; sctx.fillStyle = '#000';
    sctx.fillText(str, 3, 3);
    const a = sctx.getImageData(0, 0, w, h).data;
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] >= 120;
    let x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (x1 < x0) return null;
    // 文字のまわりは輪郭と影の分（上下左右1ドット＋下に影1ドット）だけ残して切り詰める
    const ox = x0 - 1, oy = y0 - 1;
    const out = blank(x1 - x0 + 3, y1 - y0 + 4), ctx = out.getContext('2d');
    for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      if (on(x, y)) continue;
      // 影（1つ下）と輪郭（まわり8方向）
      let edge = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (on(x + dx, y + dy)) edge = true;
      if (edge) { dot(ctx, x - ox, y - oy, '0'); dot(ctx, x - ox, y - oy + 1, '0'); }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!on(x, y)) continue;
      const t = (y - y0) / Math.max(1, y1 - y0);
      dot(ctx, x - ox, y - oy, t < 0.42 ? ramp[2] : t < 0.78 ? ramp[1] : ramp[0]);
    }
    return out;
  }

  // canvas を、実画素で整数倍・幅 maxCss 以内で表示する <img>
  function fitImg(cv, maxCss, cls) {
    const r = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const k = Math.max(1, Math.floor(maxCss * r / cv.width));
    return { k, unit: k / r, html: `<img class="px${cls ? ' ' + cls : ''}" src="${cv.toDataURL('image/png')}" style="width:${cv.width * k / r}px;height:${cv.height * k / r}px" alt="" draggable="false">` };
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
  // 小さいアイコンの大きさ：32ドットが実画素の整数倍になる大きさ（--pxs≒20px / --pxm≒32px / --pxl≒40px）
  (function setSizes() {
    if (typeof document === 'undefined' || !document.documentElement || !document.documentElement.style.setProperty) return;
    const r = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
    const fit = css => Math.max(1, Math.round(css * r / SIZE)) * SIZE / r + 'px';
    const st = document.documentElement.style;
    st.setProperty('--pxs', fit(20)); st.setProperty('--pxm', fit(32)); st.setProperty('--pxl', fit(42));
  })();

  return { SIZE, has, draw, url, img, step, snapCell, blank, dot, text, fitImg };
})();
