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
  // 絵の下の透明な行の数（絵の見えている下端をそろえるのに使う）
  function padBottom(key) {
    const f = find(key);
    if (!f || !f.s.px) return 0;
    const rows = f.s.px;
    let n = 0;
    for (let y = rows.length - 1; y >= 0 && !/[^.]/.test(rows[y]); y--) n++;
    return n;
  }

  // 絵の文字データを canvas に描く（1ドット = scale×scale）
  // 行動済みの灰色：色の明るさから、暗めの灰色（輪郭・灰色の暗・中）に置きかえる
  const GRAY = {};
  for (const ch in PALETTE) {
    const c = PALETTE[ch], r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
    const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    GRAY[ch] = l < 0.15 ? '0' : l < 0.5 ? '1' : '2';
  }

  function draw(key, scale, gray) {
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
        let ch = f.swap && f.swap[row[x]] || row[x];
        if (gray === 'shadow' && ch !== '.') ch = (row[x - 1] === '.' || row[x + 1] === '.' || !row[x - 1] || !row[x + 1]) ? '1' : '0';   // 未発見のシルエット（ふちだけ少し明るく）
        else if (gray && ch !== '.') ch = GRAY[ch];
        const col = PALETTE[ch];
        if (!col) continue;            // '.' は透明
        ctx.fillStyle = col;
        ctx.fillRect(x * n, y * n, n, n);
      }
    });
    return cv;
  }

  // 画像のURL（ファイル指定があればそれ、なければ等倍で作ったPNG）
  // gray=true で行動済みの灰色版、gray='shadow' で図鑑の未発見のシルエット（ファイル指定の絵でも、ドットのデータから作る）
  function url(key, gray) {
    const ck = key + (gray ? '#' + gray : '');
    if (ck in cache) return cache[ck];
    const f = find(key);
    let u = '';
    // 色替えする敵は、ファイル指定があっても色替え用のファイル（src の .png → _enemy.png）を使う
    if (f && f.s.src && !gray) u = f.enemy ? f.s.src.replace(/\.png$/, '_enemy.png') : f.s.src;
    else { const cv = draw(key, 1, gray); if (cv) u = cv.toDataURL('image/png'); }
    return (cache[ck] = u);
  }

  function img(key, cls, gray) {
    return `<img class="px${cls ? ' ' + cls : ''}" src="${url(key, gray)}" alt="" draggable="false">`;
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
    // カード一覧の絵：--pxl の約1.3倍（iPhone なら 42.7px → 53.3px ＝ 32ドットの5倍）
    st.setProperty('--pxxl', fit(parseFloat(fit(42)) * 1.3));
  })();

  // ===== 絵文字をドット絵に置きかえる =====
  // 画面に出る文章（データの説明文・通知・ポップアップなど）に絵文字があれば、自動でドット絵の <span class="pxi"> にする。
  // ★や→のような「文字」はそのまま。新しい絵文字を使うときはここに足す。
  const EMOJI = {
    '💰': 'ui.coin', '🏠': 'ui.home', '🎯': 'ui.target', '🎁': 'ui.gift', '✨': 'ui.sparkle', '🧪': 'ui.flask', '⚔': 'ui.free',
    '🚩': 'ui.flag', '⚙': 'ui.settings', '💫': 'ui.dizzy', '🏆': 'ui.trophy', '↩': 'ui.back', '🔒': 'ui.lock', '✔': 'ui.check',
    '📜': 'ui.scroll', '💨': 'ui.puff', '⏸': 'ui.wait', '📖': 'ui.story', '🏜': 'ui.wild', '🔧': 'ui.units', '🛒': 'ui.shop',
    '🃏': 'ui.card', '⬆': 'kind.buff', '💥': 'kind.attack', '💚': 'kind.heal', '💀': 'kind.status', '🪲': 'unit.kabuto.player',
    '🌲': 'tile.F', '🪨': 'tile.R', '🌼': 'tile.B', '⚡': 'tile.E', '🔥': 'tile.L', '☁': 'tile.C', '🫧': 'tile.M',
  };
  // カードの絵文字（データの icon）もカードの絵に
  if (typeof CARDS !== 'undefined') for (const id in CARDS) if (CARDS[id].icon && !EMOJI[CARDS[id].icon] && SPRITES['card.' + id]) EMOJI[CARDS[id].icon] = 'card.' + id;
  const EMO_RE = new RegExp('(' + Object.keys(EMOJI).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')\uFE0F?', 'g');
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1 };
  function emojiNode(t) {
    const s = t.nodeValue;
    if (!s || !EMO_RE.test(s)) return;
    EMO_RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0, m;
    while ((m = EMO_RE.exec(s))) {
      if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
      const k = EMOJI[m[1]];
      if (has(k)) {
        const sp = document.createElement('span');
        sp.className = 'pxi emo';
        sp.innerHTML = img(k);
        frag.appendChild(sp);
      } else frag.appendChild(document.createTextNode(m[0]));
      last = m.index + m[0].length;
    }
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
    t.parentNode.replaceChild(frag, t);
  }
  function emojify(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (root.parentNode && !SKIP[root.parentNode.nodeName]) emojiNode(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const w = document.createTreeWalker(root, 4);
    const list = [];
    while (w.nextNode()) list.push(w.currentNode);
    list.forEach(t => { if (t.parentNode && !SKIP[t.parentNode.nodeName]) emojiNode(t); });
  }
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined' && document.body) {
    emojify(document.body);
    new MutationObserver(muts => {
      for (const m of muts) {
        if (m.type === 'characterData') emojify(m.target);
        else m.addedNodes.forEach(n => emojify(n));
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  // ユニットの状態マーク（マヒ・毒）と、タブのアイコン
  (function installMarks() {
    if (typeof document === 'undefined' || !document.head) return;
    const d = url('ui.dizzy'), f = url('ui.flask');
    if (d && f) {
      const st = document.createElement('style');
      st.textContent = `.unit.para::after,.unit.poison::after{content:''!important;width:calc(var(--cell)*.5);height:calc(var(--cell)*.5);image-rendering:pixelated;background-size:100% 100%;background-repeat:no-repeat;}
.unit.para::after{background-image:url("${d}");}.unit.poison::after{background-image:url("${f}");}
.unit.para.poison::after{width:var(--cell);background-image:url("${d}"),url("${f}");background-size:50% 100%,50% 100%;background-position:left,right;}`;
      document.head.appendChild(st);
    }
    const icon = url('unit.kabuto.player');
    const link = document.querySelector && document.querySelector('link[rel=icon]');
    if (icon && link) link.href = icon;
  })();

  return { SIZE, has, padBottom, draw, url, img, step, snapCell, blank, dot, text, fitImg, emojify, EMOJI };
})();
