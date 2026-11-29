'use strict';
// ===== 新しい版への自動切りかえ =====
// ホーム画面のアイコンから開いたアプリは、開き直しても前の画面を再開するだけで読み込み直さない。
// また公開ページの index.html は10分間キャッシュされる。そこで、
//   ・開いたとき／裏から戻ってきたときに、キャッシュを使わず最新の index.html の版の番号を確かめ
//   ・新しければ「?v=版」を付けたURLで開き直す（URLが変わるのでキャッシュを通らない。同じサイトなのでセーブデータはそのまま）
//   ・戦闘中は開き直さず、戦闘が終わって別の画面に移ったときに切りかえる
// 版の番号は index.html の <meta name="app-version"> の1か所（読み込むファイルの ?v= も同じ番号にする）。
const Updater = (() => {
  const off = { VERSION: '', check() {}, onScreen() {} };
  if (typeof document === 'undefined' || typeof fetch === 'undefined' || !document.querySelector) return off;
  const meta = document.querySelector('meta[name="app-version"]');
  const VERSION = meta ? meta.content : '';
  if (!VERSION || location.protocol === 'file:') return off;

  const TRIED = 'mm-update-tried';   // 同じ版への開き直しを何度もくり返さないための印（セーブとは別の、一時的な記録）
  let pending = null, busy = false, last = 0;

  const inBattle = () => {
    const b = document.getElementById('scr-battle');
    return !!(b && b.classList.contains('active'));
  };

  async function latest() {
    const res = await fetch('./index.html?check=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) return null;
    const m = /<meta name="app-version" content="([^"]+)"/.exec(await res.text());
    return m ? m[1] : null;
  }

  function apply() {
    if (!pending) return;
    try {
      if (sessionStorage.getItem(TRIED) === pending) return;   // 開き直しても古いまま → これ以上くり返さない
      sessionStorage.setItem(TRIED, pending);
    } catch (e) { /* 記録できなくても切りかえは行う */ }
    location.replace(location.pathname + '?v=' + encodeURIComponent(pending));
  }

  function notice() {
    if (document.getElementById('updNotice')) return;
    const el = document.createElement('div');
    el.id = 'updNotice';
    el.className = 'upd-notice';
    el.textContent = '新しい版があります。戦闘が終わると切りかわります';
    document.body.appendChild(el);
  }

  async function check() {
    const now = Date.now();
    if (busy || now - last < 20000) return;   // 続けて何度も確かめない（20秒あける）
    busy = true; last = now;
    try {
      const v = await latest();
      if (v && v !== VERSION) {
        pending = v;
        if (inBattle()) notice(); else apply();
      }
    } catch (e) {
      // 電波が無いときなどは何もしない（次に開いたときにまた確かめる）
    } finally {
      busy = false;
    }
  }

  // 画面が切りかわったとき（main.js の show から呼ぶ）：戦闘から出たら、待っていた切りかえを行う
  function onScreen(id) {
    if (pending && id !== 'scr-battle') apply();
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });
  window.addEventListener('focus', () => check());
  check();
  return { VERSION, check, onScreen };
})();
