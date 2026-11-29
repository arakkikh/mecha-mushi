// 版の番号のテスト：index.html の app-version と、読み込むファイルの ?v= がそろっているか
(async () => {
  try {
    const html = read('index.html');
    const m = /<meta name="app-version" content="([^"]+)">/.exec(html);
    ok(m, 'index.html に版の番号がある');
    const v = m && m[1];
    const vs = (html.match(/\?v=([\w.-]+)"/g) || []).map(s => s.slice(3, -1));
    ok(vs.length >= 10, '読み込むファイルに ?v= が付いている ' + vs.length);
    ok(vs.every(x => x === v), 'index.html の ?v= が全部 ' + v + ' と同じ');
    const tools = read('tools/sprites.html');
    ok((tools.match(/\?v=([\w.-]+)"/g) || []).every(s => s.slice(3, -1) === v), '確認ページの ?v= も ' + v + ' と同じ');
    ok(/<script src="js\/update\.js\?v=/.test(html), '自動切りかえ（update.js）を読み込む');
    // テスト環境（画面なし）では何もしない
    ok(typeof Updater !== 'undefined' && typeof Updater.onScreen === 'function', 'Updater がある');
    print(fails === 0 ? 'ALL OK' : `FAILED: ${fails}`);
  } catch (e) { print('ERROR: ' + e + '\n' + e.stack); }
})();
