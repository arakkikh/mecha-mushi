'use strict';
// ===== ドット絵のデータ（32×32） =====
// ・1文字 = 1ドット。'.' は透明、それ以外は PALETTE の記号。
// ・画像ファイルに差し替えるときは、その絵に src を書くだけ（例：src: 'img/units/kabuto_player.png'）。
//   src があればファイルを使い、なければ下の px から作る。ファイルも 32×32（または同じ倍率）で作ること。
// ・tools/sprites.html で拡大表示と PNG の書き出しができる。

// 全体で使う16色。新しい絵もこの中の色だけで描く。
const PALETTE = {
  '0': '#14121f', // 輪郭（いちばん濃い色）
  '1': '#3b4058', // 金属・暗
  '2': '#7d8aa3', // 金属・中
  '3': '#c9d3e2', // 金属・明
  '4': '#f4f7fb', // 光（ハイライト）
  '5': '#1f3d8f', // 味方の青・暗
  '6': '#3c7ae6', // 味方の青・中
  '7': '#92c5ff', // 味方の青・明
  '8': '#6ff7ff', // 目・ライト（シアン）
  '9': '#8a1e2c', // 敵の赤・暗
  'a': '#e0484a', // 敵の赤・中
  'b': '#ffd34d', // 金色・黄
  'c': '#2b5a2b', // 緑・暗
  'd': '#4c9a3c', // 緑・中
  'e': '#8ccf55', // 緑・明
  'f': '#7a5230', // 土・木
};

const SPRITES = {
  // 味方のカブト型：Y字の角・二つに割れる甲羅・6本の金属脚・後ろにスラスター
  'unit.kabuto.player': {
    // src: 'img/units/kabuto_player.png',
    px: [
      '..........00........00..........',
      '.........0340......0210.........',
      '..........0340....0210..........',
      '...........0342322210...........',
      '............00042000............',
      '..............0320..............',
      '..............0320..............',
      '....0.........0320.........0....',
      '...010.....0000320000.....010...',
      '...020....022223222220....020...',
      '...030...01211111111110...030...',
      '....020..01148111188110..020....',
      '....020..01181111118110..020....',
      '.....0300.011111111110.0030.....',
      '......02200777707777700220......',
      '.......002744770777777200.......',
      '........0747777077766670........',
      '.......074777770776666660.......',
      '.......074777770666666660.......',
      '....000777777760666666666000....',
      '...02327777766606666666662320...',
      '..0300077766666066666666600030..',
      '.020..07666366606666366660..020.',
      '.010..06666666606666666650..010.',
      '..0...06666666606666665550...0..',
      '.......066666660566655550.......',
      '......02666366605655355520......',
      '.....0300666666055555550030.....',
      '.....020.06666505555550.020.....',
      '....020...065550555550...020....',
      '....010....0011051100....010....',
      '.....0......080.0080......0.....',
    ],
  },

  // 地形：草地（となりのマスとつながるよう、模様は端で折り返してある）
  'tile.G': {
    // src: 'img/tiles/grass.png',
    px: [
      'dddddddddddddddddddddddddddddddd',
      'dddddddddddededddddddddddddddede',
      'ddddddddddddeddddddddddddddddded',
      'ddededdddddcccdddddddddddddddccc',
      'dddedddddddddddddddddddddddddddd',
      'ddcccdddddddddddddddddededdddddd',
      'dddddddddedddddddddddddedddddddd',
      'ddddddddddddddddddddddcccddddddd',
      'ddddddcddddddddddddddddddddddddd',
      'ddddddddddddddeddddddddddddddddd',
      'ddddddddddddddddededdddddcdddddd',
      'dddddddddddddddddedddddddddddddd',
      'ddddddededddddddcccddddddddededd',
      'dddddddeddddddddddddddddddddeddd',
      'ddddddcccdddddddddddeddddddcccdd',
      'dddddddddddddddcdddddddddddddddd',
      'ddddddddddddddddddddddddddddddde',
      'ddddcddddddddddddddddededddddddd',
      'ddddddddddddddddddddddeddddddddd',
      'ddddddddfdddededdddddcccdddddddd',
      'dddddddddddddedddddddddddddddcdd',
      'dededdddddddcccddddddddddddddddd',
      'ddedddddddddddddddddddddddeddddd',
      'dcccddddddddddddddcddddddddddddd',
      'dddddddddddddddddddddddddddddddd',
      'dddddddddddcddddddddddddddededdd',
      'dddddeddddddddddddededdddddedddd',
      'ddddddddededdddddddeddddddcccddd',
      'dddddddddeddddddddcccddddddddddd',
      'ddddddddcccddddddddddddddddddddd',
      'dcddddddddddddddfdddddddcddddddd',
      'dddddddddddddddddddddddddddddddd',
    ],
  },
};
