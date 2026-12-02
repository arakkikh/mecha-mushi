'use strict';
// ===== セーブデータ（localStorage） =====
const Save = (() => {
  const KEY = 'mechamushi_save_v1';
  let d = null;

  function newUnit(cls, name, recruit) {
    return {
      id: d.nextId++, cls, name, lv: 1, exp: 0,
      gain: { hp: 0, atk: 0, def: 0 },
      weapon: CLASSES[cls].weapon, parts: [null, null], recruit: !!recruit,
    };
  }

  function fresh() {
    d = { v: 1, money: 500, roster: [], inv: {}, cleared: 0, nextId: 1, freeWins: 0 };
    upgrade();
    syncRecruits();
    return d;
  }

  // ストーリーの進行に応じて仲間を加える。新しく加わった仲間を返す
  function syncRecruits() {
    const added = [];
    for (const r of RECRUITS) {
      if (r.join <= d.cleared && !d.roster.some(u => u.recruit && u.cls === r.cls)) {
        // 途中から加わる仲間は、今の仲間の平均レベル-1で加入
        const avg = d.roster.length ? Math.round(d.roster.reduce((a, x) => a + x.lv, 0) / d.roster.length) : 1;
        const u = newUnit(r.cls, r.name, true);
        if (r.join > 0 && avg > 2) { u.lv = Math.min(Engine.MAX_LV, avg - 1); u.gain = Engine.defaultGain(r.cls, u.lv); }
        d.roster.push(u);
        added.push(u);
        dexUnit(r.cls, 'ally'); dexItem(u.weapon);   // 仲間と、その仲間が持っている標準の武器を図鑑に
      }
    }
    return added;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const o = JSON.parse(raw);
        if (o && o.v === 1 && Array.isArray(o.roster)) {
          d = o;
          // 壊れたデータの補正
          for (const u of d.roster) {
            if (!CLASSES[u.cls]) continue;
            if (!WEAPONS[u.weapon]) u.weapon = CLASSES[u.cls].weapon;
            if (!Array.isArray(u.parts)) u.parts = [null, null];
            u.parts = [0, 1].map(i => (PARTS[u.parts[i]] ? u.parts[i] : null));
            u.gain = u.gain || { hp: 0, atk: 0, def: 0 };
          }
          d.roster = d.roster.filter(u => CLASSES[u.cls]);
          d.inv = d.inv || {};
          upgrade();
          syncRecruits();
          return d;
        }
      }
    } catch (e) { /* 読み込み失敗時は新規作成 */ }
    fresh();
    write();
    return d;
  }

  // 古いセーブに新しい項目を足す（以前のデータはそのまま引き継ぐ）
  function upgrade() {
    if (!d.chests || typeof d.chests !== 'object') d.chests = {}; // { ステージキー: [取得済みの宝箱番号] }
    if (!d.settings || typeof d.settings !== 'object') d.settings = {};
    if (d.settings.minigame === undefined) d.settings.minigame = true;  // 攻撃カードのミニゲーム
    if (!d.cards || typeof d.cards !== 'object') {
      // カード導入前のセーブ：最初のカードと、クリア済みステージの報酬カードを配る
      d.cards = {}; d.seen = {};
      for (const id in STARTER_CARDS) addCard(id, STARTER_CARDS[id]);
      for (let i = 0; i < Math.min(d.cleared || 0, STAGES.length); i++) for (const id of STAGES[i].reward.cards || []) addCard(id);
      d.deck = [];
      for (const id in STARTER_CARDS) for (let k = 0; k < STARTER_CARDS[id]; k++) d.deck.push(id);
    }
    if (!d.seen || typeof d.seen !== 'object') d.seen = {};
    if (!d.recipes || typeof d.recipes !== 'object') d.recipes = {}; // 知っているレシピ
    if (!d.wild || typeof d.wild !== 'object') d.wild = {};       // 荒野モード { key: クリア回数 }
    for (const id in RECIPES) if (RECIPES[id].known) d.recipes[id] = true;
    for (const id in d.cards) if (!CARDS[id]) delete d.cards[id];
    if (!Array.isArray(d.deck)) d.deck = [];
    fixDeck();
    // 図鑑（ユニット・装備）。導入前のセーブは、持っているもの・クリアしたステージの敵を登録済みにする
    if (!d.dex || typeof d.dex !== 'object') {
      d.dex = { units: {}, items: {} };
      for (let i = 0; i < Math.min(d.cleared || 0, STAGES.length); i++) dexEnemies(stageEnemies(STAGES[i]));
      WILDS.forEach(w => { if (d.wild[w.key]) dexEnemies(stageEnemies(w)); });
    }
    d.dex.units = d.dex.units || {}; d.dex.items = d.dex.items || {};
    syncDex();
  }

  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* 容量不足など */ }
  }

  function reset() { localStorage.removeItem(KEY); battleClear(); fresh(); write(); }

  // ---------- 戦闘の途中セーブ ----------
  // セーブデータとは別のキーに、いま遊んでいる戦闘を1つだけ保存する（アプリが閉じられても続きから遊べるように）
  // { v: 1, cfg: { mode, index, name, key, stage?, enemies?, reward? }, party, before, got, dexSnap, minigame, chapter, b, enemyNext }
  const BKEY = 'mecha-mushi-battle';
  function battleSave(rec) {
    try { localStorage.setItem(BKEY, JSON.stringify(rec)); } catch (e) { /* 保存できなくても続ける */ }
  }
  function battleClear() {
    try { localStorage.removeItem(BKEY); } catch (e) { /* 何もしない */ }
  }
  // 読めないデータ・いまのゲームと合わないデータは捨てて null を返す
  function battleLoad() {
    let rec = null;
    try { rec = JSON.parse(localStorage.getItem(BKEY) || 'null'); } catch (e) { rec = null; }
    if (rec && battleValid(rec)) return rec;
    if (rec !== null || localStorage.getItem(BKEY) !== null) battleClear();
    return null;
  }
  function battleValid(r) {
    if (!r || r.v !== 1 || !r.cfg || !r.b || !Array.isArray(r.party)) return false;
    const c = r.cfg, b = r.b;
    if (c.mode === 'story') { if (!STAGES[c.index] || STAGES[c.index].name !== c.name) return false; }
    else if (c.mode === 'wild') { if (!WILDS[c.index] || WILDS[c.index].key !== c.key) return false; }
    else if (c.mode === 'free') {
      if (!c.stage || !Array.isArray(c.stage.rows) || !Array.isArray(c.stage.start) || !Array.isArray(c.enemies) || !c.reward) return false;
    } else return false;
    if (!Array.isArray(b.tiles) || !Array.isArray(b.units) || !Array.isArray(b.deck) || !Array.isArray(b.chests)) return false;
    if (b.phase !== 'player' || !(b.turn >= 1) || !(b.w > 0) || !(b.h > 0) || b.tiles.length !== b.h) return false;
    if (!b.units.length || !b.units.every(u => u && CLASSES[u.cls] && (u.side === 'player' || u.side === 'enemy') && typeof u.hp === 'number')) return false;
    if (!b.units.some(u => u.side === 'player' && u.hp > 0)) return false;
    if (!b.deck.every(c2 => c2 && CARDS[c2.id])) return false;
    return true;
  }

  // ---------- データの書き出し・読み込み ----------
  // セーブと音の設定を1つの文字列にする。メモアプリで記号が変わらないように、英数字だけ（base64）にする
  const BACKUP_HEAD = 'MECHAMUSHI1:';
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  function utf8Bytes(str) {
    const out = [];
    const enc = encodeURIComponent(str);
    for (let i = 0; i < enc.length; i++) {
      if (enc[i] === '%') { out.push(parseInt(enc.substr(i + 1, 2), 16)); i += 2; }
      else out.push(enc.charCodeAt(i));
    }
    return out;
  }
  function utf8Text(bytes) {
    let s = '';
    for (const x of bytes) s += '%' + (x < 16 ? '0' : '') + x.toString(16);
    return decodeURIComponent(s);
  }
  function b64Encode(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
    }
    return s;
  }
  function b64Decode(s) {
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4) throw new Error('bad base64');
    const out = [];
    for (let i = 0; i < s.length; i += 4) {
      const n = [0, 1, 2, 3].map(k => (s[i + k] === '=' ? 0 : B64.indexOf(s[i + k])));
      const v = (n[0] << 18) | (n[1] << 12) | (n[2] << 6) | n[3];
      out.push((v >> 16) & 255);
      if (s[i + 2] !== '=') out.push((v >> 8) & 255);
      if (s[i + 3] !== '=') out.push(v & 255);
    }
    return out;
  }
  function exportText(audioCfg) {
    const t = new Date(), p2 = n => (n < 10 ? '0' : '') + n;
    const at = `${t.getFullYear()}/${p2(t.getMonth() + 1)}/${p2(t.getDate())} ${p2(t.getHours())}:${p2(t.getMinutes())}`;   // 端末の時刻
    const o = { app: 'mecha-mushi', v: 1, at, save: d, audio: audioCfg || null };
    return BACKUP_HEAD + b64Encode(utf8Bytes(JSON.stringify(o)));
  }
  // 文字列を確かめる。{ ok: true, save, audio, summary } か { ok: false, err: 'わけ' }
  function parseBackup(text) {
    const s = String(text || '').replace(/\s+/g, '');
    if (!s) return { ok: false, err: '文字が貼り付けられていません' };
    if (s.indexOf(BACKUP_HEAD) !== 0) return { ok: false, err: 'メカムシ・タクティクスの書き出しデータではありません' };
    let o;
    try { o = JSON.parse(utf8Text(b64Decode(s.slice(BACKUP_HEAD.length)))); } catch (e) { return { ok: false, err: 'データが壊れています（全部コピーできているか確かめてください）' }; }
    const sv = o && o.save;
    if (!o || o.app !== 'mecha-mushi' || o.v !== 1 || !sv || sv.v !== 1 || !Array.isArray(sv.roster) || typeof sv.money !== 'number') {
      return { ok: false, err: 'データの形が正しくありません' };
    }
    if (!sv.roster.some(u => u && CLASSES[u.cls])) return { ok: false, err: '仲間のデータがありません' };
    const summary = {
      cleared: Math.min(sv.cleared || 0, STAGES.length), units: sv.roster.filter(u => u && CLASSES[u.cls]).length,
      money: sv.money, at: typeof o.at === 'string' ? o.at : '',
    };
    return { ok: true, save: sv, audio: o.audio && typeof o.audio === 'object' ? o.audio : null, summary };
  }
  // parseBackup の結果で今のデータを上書きする（途中の戦闘は消す）
  function importBackup(p) {
    if (!p || !p.ok) return false;
    try { localStorage.setItem(KEY, JSON.stringify(p.save)); } catch (e) { return false; }
    battleClear();
    load();
    write();
    return true;
  }

  // ---------- アイテム ----------
  function item(id) {
    if (WEAPONS[id]) return Object.assign({ id, kind: 'weapon' }, WEAPONS[id]);
    if (PARTS[id]) return Object.assign({ id, kind: 'part' }, PARTS[id]);
    return null;
  }
  const count = id => d.inv[id] || 0;
  function addItem(id, n) { d.inv[id] = count(id) + (n || 1); dexItem(id); }
  function removeItem(id) {
    if (!count(id)) return false;
    d.inv[id]--;
    if (!d.inv[id]) delete d.inv[id];
    return true;
  }
  const isDefaultWeapon = id => WEAPONS[id] && WEAPONS[id].price === 0;
  const canEquip = (u, wid) => {
    const w = WEAPONS[wid];
    return !!w && !w.enemyOnly && CLASSES[u.cls].cats.includes(w.cat);
  };

  // 武器の付け替え（初期武器は何本でも使える）
  function equipWeapon(u, wid) {
    if (!canEquip(u, wid)) return false;
    if (!isDefaultWeapon(wid) && !removeItem(wid)) return false;
    if (!isDefaultWeapon(u.weapon)) addItem(u.weapon);
    u.weapon = wid;
    write();
    return true;
  }
  function equipPart(u, slot, pid) {
    if (pid && !removeItem(pid)) return false;
    if (u.parts[slot]) addItem(u.parts[slot]);
    u.parts[slot] = pid || null;
    write();
    return true;
  }

  function buy(id) {
    const it = item(id);
    if (!it || !it.price || d.money < it.price) return false;
    d.money -= it.price;
    addItem(id);
    write();
    return true;
  }
  const sellPrice = id => Math.floor((item(id).price || 0) / 2);
  function sell(id) {
    if (!removeItem(id)) return false;
    d.money += sellPrice(id);
    write();
    return true;
  }

  // ---------- 宝箱 ----------
  const stageKey = st => st.key || 's' + st.id;
  const chestsTaken = st => (d.chests[stageKey(st)] || []).slice();
  function chestCount(st) {
    const total = (st.chests || []).length;
    const got = chestsTaken(st).filter(i => i < total).length;
    return { got, total };
  }
  // 宝箱の中身を受け取る（お金・武器・パーツ）
  function grant(get) {
    if (get.money) d.money += get.money;
    if (get.item && item(get.item)) addItem(get.item);
    if (get.card) addCard(get.card);
    if (get.recipe && RECIPES[get.recipe]) d.recipes[get.recipe] = true;
  }
  function getLabel(get) {
    if (get.money) return `💰${get.money}`;
    if (get.item) { const it = item(get.item); return it ? it.name : '？'; }
    if (get.recipe) return RECIPES[get.recipe] ? `レシピ「${CARDS[RECIPES[get.recipe].out].name}」` : '？';
    if (get.card) return CARDS[get.card] ? `${CARDS[get.card].name}${'★'.repeat(CARDS[get.card].rank)}` : '？';
    return '？';
  }
  // 宝箱を開けた：中身を受け取って記録
  function takeChest(st, idx, get) {
    const k = stageKey(st);
    d.chests[k] = d.chests[k] || [];
    if (!d.chests[k].includes(idx)) d.chests[k].push(idx);
    grant(get);
    write();
  }

  // ---------- カード ----------
  const cardCount = id => (d.cards[id] || 0);
  function addCard(id, n) {
    if (!CARDS[id]) return;
    d.cards[id] = cardCount(id) + (n || 1);
    d.seen[id] = true;
  }
  function removeCard(id, n) {
    if (cardCount(id) < (n || 1)) return false;
    d.cards[id] -= (n || 1);
    if (!d.cards[id]) delete d.cards[id];
    fixDeck();
    return true;
  }
  const inDeck = id => d.deck.filter(x => x === id).length;
  const deckLimit = id => Math.min(DECK_MAX_SAME, cardCount(id));
  // 持っていないカード・入れすぎを取り除く
  function fixDeck() {
    const n = {};
    d.deck = d.deck.filter(id => CARDS[id] && (n[id] = (n[id] || 0) + 1) <= deckLimit(id)).slice(0, DECK_SIZE);
  }
  function deckAdd(id) {
    if (d.deck.length >= DECK_SIZE || inDeck(id) >= deckLimit(id)) return false;
    d.deck.push(id); write(); return true;
  }
  function deckRemove(id) {
    const i = d.deck.lastIndexOf(id);
    if (i < 0) return false;
    d.deck.splice(i, 1); write(); return true;
  }
  function deckClear() { d.deck = []; write(); }
  // おまかせ：強いカードから、種類のバランスを見ながら20枚
  function autoDeck() {
    const ids = Object.keys(d.cards).sort((a, b) => CARDS[b].rank - CARDS[a].rank || (CARDS[b].pow || CARDS[b].heal || 0) - (CARDS[a].pow || CARDS[a].heal || 0));
    const want = { attack: 9, heal: 5, buff: 2, status: 3, warp: 1 };
    const deck = [];
    const put = (id, max) => { while (deck.filter(x => x === id).length < Math.min(max, deckLimit(id)) && deck.length < DECK_SIZE) deck.push(id); };
    for (const k in want) {
      for (const id of ids.filter(x => CARDS[x].kind === k)) {
        if (deck.filter(x => CARDS[x].kind === k).length >= want[k]) break;
        put(id, Math.min(DECK_MAX_SAME, want[k] - deck.filter(x => CARDS[x].kind === k).length));
      }
    }
    for (const id of ids) put(id, DECK_MAX_SAME);
    d.deck = deck; write();
  }
  // カードパックを買う → 出たカードの配列
  function buyPack(packId, rng) {
    rng = rng || Math.random;
    const pk = CARD_PACKS.find(p => p.id === packId);
    if (!pk || d.money < pk.price || (pk.unlock && d.cleared < pk.unlock)) return null;
    d.money -= pk.price;
    const got = [];
    for (let i = 0; i < pk.count; i++) {
      let r = rng() * 100, rank = 1;
      for (let k = 0; k < 4; k++) { if (r < pk.rate[k]) { rank = k + 1; break; } r -= pk.rate[k]; }
      const pool = Object.keys(CARDS).filter(id => CARDS[id].rank === rank && !CARDS[id].only);
      const id = pool[Math.floor(rng() * pool.length)];
      addCard(id); got.push(id);
    }
    write();
    return got;
  }

  // ---------- カード合成 ----------
  // 材料の配列（例: ['hari_dan','hari_dan','hari_dan']）→ 合うレシピID
  function countList(list) { const n = {}; for (const id of list) n[id] = (n[id] || 0) + 1; return n; }
  function findRecipe(list) {
    const n = countList(list);
    for (const rid in RECIPES) {
      const r = RECIPES[rid].in;
      const keys = Object.keys(r);
      if (keys.length === Object.keys(n).length && keys.every(k => n[k] === r[k])) return rid;
    }
    return null;
  }
  // 今の材料が、まだ知らないレシピの「途中」になっているか（ヒント用）
  function nearRecipe(list) {
    if (!list.length) return false;
    const n = countList(list);
    return Object.keys(RECIPES).some(rid => !d.recipes[rid] && Object.keys(n).every(k => (RECIPES[rid].in[k] || 0) >= n[k]));
  }
  const canCraft = rid => Object.entries(RECIPES[rid].in).every(([k, v]) => cardCount(k) >= v);
  // 合成する → { ok, out, recipe, isNew } / 失敗時 { ok: false, near }
  function synth(list) {
    const n = countList(list);
    if (!list.length || Object.keys(n).some(k => cardCount(k) < n[k])) return { ok: false, near: false, lack: true };
    const rid = findRecipe(list);
    if (!rid) return { ok: false, near: nearRecipe(list) };
    for (const k in n) removeCard(k, n[k]);
    const out = RECIPES[rid].out;
    addCard(out);
    const isNew = !d.recipes[rid];
    d.recipes[rid] = true;
    d.synthCount = (d.synthCount || 0) + 1;
    write();
    return { ok: true, out, recipe: rid, isNew };
  }
  function recipeList(rid) {
    return Object.entries(RECIPES[rid].in).flatMap(([k, v]) => Array(v).fill(k));
  }

  // 戦闘結果（レベル・経験値）をロスターに反映
  function applyBattle(b) {
    for (const u of b.units) {
      if (u.side !== 'player') continue;
      const r = d.roster.find(x => x.id === u.rosterId);
      if (!r) continue;
      r.lv = u.lv; r.exp = u.exp;
      if (u.gain) r.gain = Object.assign({}, u.gain);
    }
    write();
  }

  // ---------- 図鑑 ----------
  // d.dex = { units: { 兵種: { ally: 1（仲間にした）, enemy: 1（戦った） } }, items: { 武器・パーツのID: 1 } }
  // 新しく登録したら true
  function dexUnit(cls, side) {
    if (!CLASSES[cls] || !d.dex) return false;
    const u = d.dex.units[cls] || (d.dex.units[cls] = {});
    if (u[side]) return false;
    u[side] = 1;
    return true;
  }
  function dexItem(id) {
    if (!d.dex || !item(id) || (WEAPONS[id] && WEAPONS[id].enemyOnly) || d.dex.items[id]) return false;
    d.dex.items[id] = 1;
    return true;
  }
  // ステージの敵（増援もふくむ）
  const stageEnemies = st => (st.enemies || []).concat(...(st.waves || []).map(w => w.enemies || []));
  function dexEnemies(list) { for (const e of list || []) dexUnit(e.cls, 'enemy'); }
  // 持っている仲間・装備（装備中もふくむ）を登録する
  function syncDex() {
    for (const u of d.roster) {
      dexUnit(u.cls, 'ally');
      dexItem(u.weapon);
      for (const p of u.parts || []) if (p) dexItem(p);
    }
    for (const id in d.inv) if (d.inv[id] > 0) dexItem(id);
  }
  const dexHasUnit = cls => !!(d.dex && d.dex.units[cls] && (d.dex.units[cls].ally || d.dex.units[cls].enemy));
  const dexHasItem = id => !!(d.dex && d.dex.items[id]);
  // 登録状況の写し（戦闘の前に取っておき、あとで新しく登録されたものを調べる）
  const dexSnapshot = () => JSON.stringify({ u: d.dex.units, i: d.dex.items, c: d.seen });
  function dexNew(snap) {
    const o = JSON.parse(snap);
    const has = (m, k) => !!(m[k] && (m[k] === 1 || m[k].ally || m[k].enemy || m[k] === true));
    return {
      units: Object.keys(d.dex.units).filter(k => dexHasUnit(k) && !has(o.u, k)),
      items: Object.keys(d.dex.items).filter(k => !o.i[k]),
      cards: Object.keys(d.seen).filter(k => d.seen[k] && !o.c[k]),
    };
  }

  return {
    dexUnit, dexItem, dexEnemies, stageEnemies, syncDex, dexHasUnit, dexHasItem, dexSnapshot, dexNew,
    load, write, reset, battleSave, battleLoad, battleClear, exportText, parseBackup, importBackup, item, count, addItem, removeItem, canEquip, equipWeapon, equipPart,
    buy, sell, sellPrice, applyBattle, syncRecruits, isDefaultWeapon,
    stageKey, chestsTaken, chestCount, grant, getLabel, takeChest,
    findRecipe, nearRecipe, canCraft, synth, recipeList,
    cardCount, addCard, removeCard, inDeck, deckLimit, deckAdd, deckRemove, deckClear, autoDeck, buyPack, fixDeck,
    get data() { return d; },
  };
})();
