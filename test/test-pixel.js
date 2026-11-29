// ドット絵データのテスト
(async () => {
  try {
    const cols = Object.keys(PALETTE);
    ok(cols.length <= 16, 'パレットは16色以内 ' + cols.length);
    ok(new Set(Object.values(PALETTE).map(c => c.toLowerCase())).size === cols.length, 'パレットに同じ色がない');
    for (const k in SPRITES) {
      const s = SPRITES[k];
      ok(s.src || s.px, '絵かファイルがある ' + k);
      if (!s.px) continue;
      ok(s.px.length === Pixel.SIZE, `${k} 縦${Pixel.SIZE}ドット`);
      s.px.forEach((row, y) => {
        ok(row.length === Pixel.SIZE, `${k} ${y}行目 横${Pixel.SIZE}ドット`);
        for (const ch of row) ok(ch === '.' || PALETTE[ch], `${k} ${y}行目 パレットにない色 ${ch}`);
      });
      if (k.startsWith('unit.')) {
        ok(s.px.join('').includes('0'), k + ' 輪郭線がある');
      }
      if (k.startsWith('tile.')) ok(!s.px.join('').includes('.'), k + ' 地形は透明なし');
    }
    // 全部そろっている
    for (const k in CLASSES) ok(Pixel.has(`unit.${k}.player`) && Pixel.has(`unit.${k}.enemy`), '機体のドット絵 ' + k);
    for (const k in TERRAIN) ok(Pixel.has('tile.' + k), '地形のドット絵 ' + k);
    for (const k in WEAPONS) ok(Pixel.has('item.' + k), '武器のアイコン ' + k);
    for (const k in PARTS) ok(Pixel.has('item.' + k), 'パーツのアイコン ' + k);
    ok(Pixel.has('obj.chest') && Pixel.has('obj.chest_lid'), '宝箱のドット絵');
    for (const k in CARDS) ok(Pixel.has('card.' + k), 'カードのドット絵 ' + k);
    for (const k in CARD_KINDS) ok(Pixel.has('kind.' + k), 'カードの種類のドット絵 ' + k);
    for (const p of CARD_PACKS) ok(Pixel.has('ui.pack_' + p.id), 'パックのドット絵 ' + p.id);
    ok(Pixel.has('ui.card'), 'カードの記号のドット絵');
    for (const e in Pixel.EMOJI) ok(Pixel.has(Pixel.EMOJI[e]), '絵文字の代わりのドット絵 ' + e);
    // 絵は32×32の中心に描く（地形・宝箱のように位置に意味がある絵は除く）
    for (const k in SPRITES) {
      const px = SPRITES[k].px;
      if (!px || k.startsWith('tile.') || k.startsWith('obj.')) continue;
      let x0 = 99, x1 = -1, y0 = 99, y1 = -1;
      px.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
      ok(Math.abs((x0 + x1) / 2 - 15.5) <= 0.5 && Math.abs((y0 + y1) / 2 - 15.5) <= 0.5, '絵が中心にある ' + k);
    }
    // 行動済みの機体：灰色は filter ではなく灰色の絵で（iPhone の Safari で絵が消える不具合を避ける）
    const css = read('css/style.css');
    ok(!/\.unit\.acted \.ubody\s*\{[^}]*filter/.test(css), '行動済みの箱に filter を使わない');
    ok(/img\.px\.gray/.test(css), '行動済みは灰色の絵に切りかえる');
    // マスの大きさ：画素比3（iPhone）で 32ドットの整数倍になる
    window.devicePixelRatio = 3;
    for (const px of [33, 44, 47, 52, 60]) {
      const v = Pixel.snapCell(px, 'floor');
      ok(v <= px && Math.abs(v * 3 / 32 - Math.round(v * 3 / 32)) < 1e-9, `整数倍にそろう ${px}→${v}`);
    }
    ok(Pixel.snapCell(52, "round") > Pixel.snapCell(40, "round"), '拡大で大きくなる');
    window.devicePixelRatio = 1;
    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
