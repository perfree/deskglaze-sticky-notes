// 桌面便签：每张便签是一块贴着桌面的图层，写字在面板里。主程序只管放在哪、画什么
const T = (zh, en) => desk.lang === 'zh' ? zh : en;
const clamp = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v));
const num = (v, d) => Number.isFinite(v) ? v : d;
const copy = v => JSON.parse(JSON.stringify(v));

const MOST = 16;                  // 主程序给每个插件最多 16 块图层，一张便签一块
const LINES = 40, CHARS = 200;    // 每张最多几行、每行几个字
const UNDO = 10;
const L = 22, TOP = 16, B = 30;   // 图层比纸大一圈，放影子和胶带；和 art/make.mjs 一致
const PAD = 17, HEAD = 30, FOOT = 18, FOLD = 22;
const WIDE = [196, 236, 296];
const TEXT = 0, TODO = 1, TITLE = 2;
// 每种纸 [纸, 字, 淡字]，前面浅色、后面深色；折角的颜色在 fold.png 里，顺序一样
const PAPER = [
  [['#FFE98A', '#463A10', '#857430'], ['#57491F', '#F8EAB4', '#B3A46E']],
  [['#FFCDD7', '#57222F', '#9C5A69'], ['#5A2F3B', '#FBD5DE', '#BC8D99']],
  [['#C3E2FF', '#173A5C', '#4F7596'], ['#26425E', '#CFE6FB', '#86A5C0']],
  [['#CFEDBA', '#24431A', '#5A7D4C'], ['#33492B', '#D5EFC5', '#90AB83']],
  [['#DFD4FC', '#36265F', '#7565A3'], ['#40365F', '#E3DAFC', '#A093C8']],
  [['#F8F5EE', '#33302A', '#7F796C'], ['#3A3A3E', '#ECEAE4', '#A09EA2']],
];

// ---------- 存档：可能是坏的或旧的，逐项检查 ----------

const line = v => ({ t: String(v?.t ?? '').slice(0, CHARS), k: [TEXT, TODO, TITLE].includes(v?.k) ? v.k : TEXT, d: v?.d ? 1 : 0 });
const note = v => v && typeof v === 'object' && Number.isInteger(v.id) && v.id > 0 ? {
  id: v.id, x: num(v.x, 60), y: num(v.y, 60), c: PAPER[v.c] ? Number(v.c) : 0, s: WIDE[v.s] ? Number(v.s) : 1,
  lines: (Array.isArray(v.lines) ? v.lines : []).filter(l => l?.t).slice(0, LINES).map(line),
} : null;
const list = v => (Array.isArray(v) ? v : []).map(note).filter((n, i, all) => n && all.findIndex(m => m?.id === n.id) === i).slice(0, MOST);

const saved = desk.storage.get('state');
const fresh = !Array.isArray(saved?.notes);
const st = { notes: list(saved?.notes), hidden: !!saved?.hidden, sel: num(saved?.sel, 0), todo: !!saved?.todo };
let trash = (Array.isArray(desk.storage.get('trash')) ? desk.storage.get('trash') : [])
  .map(u => ({ note: note(u?.note), at: num(u?.at, 0), del: !!u?.del })).filter(u => u.note).slice(-UNDO);

function save() {
  try { desk.storage.set('state', st); } catch (e) { console.error(e); tip = T('没存下来，内容可能太多了', 'Could not save, maybe too much text'); }
}
function remember(n, del) {
  trash = [...trash, { note: copy(n), at: st.notes.indexOf(n), del }].slice(-UNDO);
  try { desk.storage.set('trash', trash); } catch (e) { console.error(e); }
}
const find = id => st.notes.find(n => n.id === id);
const newId = () => Math.max(0, ...st.notes.map(n => n.id), ...trash.map(u => u.note.id)) + 1;

// ---------- 换行：没有量字宽的接口，按字体里的实际宽度估 ----------

// Segoe UI 从空格到 ~ 的宽度，单位是字号的百分之一
const LATIN = [27,28,39,59,54,82,80,23,30,30,42,68,22,40,22,39,54,54,54,54,54,54,54,54,54,54,22,100,68,68,68,45,96,64,57,62,70,51,49,69,71,27,36,58,47,90,75,75,56,75,60,53,52,69,62,93,59,55,57,30,38,30,68,42,27,51,59,46,59,52,31,59,57,24,24,50,24,86,57,59,59,59,35,42,34,57,48,72,46,48,45,30,24,30,68];
/** 拆成一个个看得见的字：组合表情、肤色、变音符号不能拆开 */
function glyphs(s) {
  const out = [];
  let glue = false, flag = false;
  for (const ch of s) {
    const c = ch.codePointAt(0), ri = c >= 0x1F1E6 && c <= 0x1F1FF;
    const tail = c === 0x200D || c >= 0xFE00 && c <= 0xFE0F || c >= 0x1F3FB && c <= 0x1F3FF || c >= 0x300 && c <= 0x36F || c >= 0x20D0 && c <= 0x20FF || c >= 0xE0000;
    if (out.length && (tail || glue || ri && flag)) { out[out.length - 1] += ch; flag = false; } else { out.push(ch); flag = ri; }
    glue = c === 0x200D;
  }
  return out;
}
const latin = g => { const c = g.charCodeAt(0); return c >= 32 && c < 127 && c !== 59; };
function em(g) {
  const c = g.codePointAt(0);
  if (c >= 32 && c < 127) return LATIN[c - 32] / 100;
  if (c >= 0x1F000 || c >= 0x2300 && c < 0x2400 || c >= 0x2600 && c < 0x27C0 || g.includes('\uFE0F')) return 1.4;
  return c < 0x1100 ? 0.75 : 1;
}
/** 两种量法取大的：雅黑的字母比 Segoe UI 宽一成，宋体、楷体每个字母都是半个字宽 */
function span(gs) {
  let a = 0, b = 0;
  for (const g of gs) { const w = em(g); a += latin(g) ? w * 1.09 : w; b += latin(g) ? 0.5 : w; }
  return Math.max(a, b);
}
const real = s => glyphs(s).reduce((n, g) => n + em(g), 0);
// 不放在行首的标点
const HANG = '，。、！？；：）」』】》”’…,.!?:;)]}%';

function wrap(text, room) {
  // 字母连成词，其余一个字一段
  const parts = [];
  for (const g of glyphs(text)) {
    const word = latin(g) && g !== ' ', last = parts[parts.length - 1];
    if (word && last?.word) last.gs.push(g); else parts.push({ word, gs: [g] });
  }
  const rows = [];
  // a、b 是这一行按两种量法的宽度，同 span；边加边记，不用每次从头量
  let row = [], a = 0, b = 0, size = 0;
  const flush = () => { const s = row.join('').trimEnd(); if (s) rows.push(s); row = []; a = b = size = 0; };
  const add = (gs, force) => {
    let a1 = a, b1 = b, n = size;
    for (const g of gs) { const w = em(g), l = latin(g); a1 += l ? w * 1.09 : w; b1 += l ? 0.5 : w; n += g.length; }
    // 画布一条文字最多 100 个字符
    if (!force && (Math.max(a1, b1) > room || n > 96)) return false;
    row.push(...gs); a = a1; b = b1; size = n;
    return true;
  };
  for (const { word, gs } of parts) {
    if (!row.length && gs[0] === ' ' || add(gs)) continue;
    if (gs[0] === ' ') { flush(); continue; }
    if (HANG.includes(gs[0]) && row.length > 1 && !latin(row[row.length - 1])) { const back = [row.pop()]; while (row.length > 1 && back.length < 4 && HANG.includes(back[0])) back.unshift(row.pop()); flush(); add(back, true); if (add(gs)) continue; }
    // 长网址一行放不下：另起一行，按字母断开
    if (word && span(gs) > room) { flush(); for (const g of gs) if (!add([g])) { flush(); add([g], true); } continue; }
    flush();
    add(gs, true);
  }
  flush();
  return rows.length ? rows : [''];
}

// ---------- 画便签 ----------

let screen = null, shown = false, tip = '';
let line_ = -1, mode = 0;          // 面板里选中的那一行；写的字怎么放：0 替换 1 接在后面 2 插到下面
const prefill = desk.panel.supportsPrefill === true;
let picker = null;                // 旧版输入框不能预填，选字只在当前行编辑期间有效
const at = new Map();              // 现在显示在哪（纸的左上角）；存档里的是主人放的地方，屏幕变小时两者不同
const laid = new Map();            // 换行的结果，内容和字号没变就不重算
const top = new Map();             // 太长的便签滚到第几行
const spots = new Map();           // 每张便签上能点的待办
const anims = new Map();
let animTimer = 0, grab = null;

const layer = n => `note${n.id}`;
const byLayer = s => find(Number(String(s).slice(4)));
const font = () => clamp(num(Number(desk.settings.size), 14), 12, 20);
const dark = () => desk.settings.tone === 'light' ? 0 : desk.settings.tone === 'dark' ? 1 : desk.dark ? 1 : 0;
const calm = () => !screen || screen.full || screen.saver || screen.idle;
const f1 = v => Number(v.toFixed(1)), f3 = v => Number(v.toFixed(3));

function layout(n) {
  const old = laid.get(n.id);
  if (old) return old;
  const w = WIDE[n.s], size = font(), rows = [];
  n.lines.forEach((l, i) => {
    const z = l.k === TITLE ? size * 1.2 : size, x = l.k === TODO ? Math.round(size * 1.65) : 0;
    wrap(l.t, (w - PAD * 2 - x) / z).forEach((t, j) => rows.push({ t, i, z, x, h: Math.round(z * 1.5), gap: j || !rows.length ? 0 : 3, first: !j }));
  });
  const full = rows.reduce((s, r) => s + r.h + r.gap, 0) + HEAD + FOOT;
  const most = Math.min(Math.round(w * 1.75), Math.max(160, (screen?.h ?? 800) - 80));
  const o = { w, rows, h: Math.min(most, Math.max(Math.round(w * 0.8), full)), long: full > most };
  laid.set(n.id, o);
  return o;
}
/** 从第 from 行起能放下几行 */
function fit(o, from) {
  let y = HEAD, k = from;
  const end = o.h - FOOT - (o.long ? 16 : 0);
  while (k < o.rows.length && y + o.rows[k].h + (k > from ? o.rows[k].gap : 0) <= end) { y += o.rows[k].h + (k > from ? o.rows[k].gap : 0); k++; }
  return Math.max(k, Math.min(from + 1, o.rows.length));
}

function paint(n) {
  const o = layout(n), { w, h } = o, tone = dark(), [paper, ink, soft] = PAPER[n.c][tone];
  const lift = grab?.id === n.id && grab.moved, d = [];
  // 纸边对齐到整个像素：半个像素的边叠在一起会露出接缝
  const z = screen.scale > 0 ? screen.scale : 1, edge = v => Math.round(v * z) / z, x0 = edge(L), y0 = edge(TOP);
  const X = v => f3(x0 + v), Y = v => f3(y0 + v), W = v => f3(edge(v));
  const k = h / w, g = lift ? 5 : 0;
  // 拿起来时影子大一圈、往下落一点
  d.push(`img ${-g} ${g / 2} ${w + L * 2 + g * 2} ${h + TOP + B} 0 shade${k < 0.92 ? 1 : k < 1.33 ? 2 : 3}.png`);
  // 右下角空出来，露出折角
  d.push(`rect ${X(0)} ${Y(0)} ${W(w)} ${W(h - FOLD)} 2 ${paper}`, `rect ${X(0)} ${Y(W(h - FOLD - 12))} ${W(w - FOLD)} ${f3(W(h) - W(h - FOLD - 12))} 2 ${paper}`);
  d.push(`img ${X(0)} ${Y(0)} ${w} 44 2 sheen.png`, `sprite ${X(w - FOLD - 6)} ${Y(h - FOLD - 6)} 32 32 4 3 ${n.c + tone * 6} fold.png`);
  if (desk.settings.deco === 'pin') d.push(`img ${X(w / 2 - 17)} ${Y(-11)} 34 34 0 pin.png`);
  else if (desk.settings.deco !== 'none') d.push(`img ${X(w / 2 - 44)} ${Y(-41)} 88 88 0 tape.png`);
  if (shown && st.sel === n.id) d.push(`icon ${X(w - 27)} ${Y(10)} 12 E70F ${soft}`);

  const hot = [];
  let y = HEAD;
  if (!o.rows.length) d.push(`text ${X(PAD)} ${Y(y)} ${w - PAD * 2} 22 ${font()} l ${soft} ${T('点一下，写点什么', 'Click to write')}`);
  let from = o.long ? clamp(top.get(n.id) ?? 0, 0, o.rows.length - 1) : 0;
  while (from > 0 && fit(o, from - 1) >= o.rows.length) from--;
  top.set(n.id, from);
  const to = fit(o, from);
  for (let r = from; r < to; r++) {
    const v = o.rows[r], l = n.lines[v.i];
    if (r > from) y += v.gap;
    const done = l.k === TODO && l.d, x = PAD + v.x;
    if (l.k === TODO) {
      if (v.first) {
        const b = Math.round(v.z * 1.05), by = y + (v.h - b) / 2;
        d.push(`rect ${X(PAD)} ${Y(by)} ${b} ${b} ${f1(b * 0.28)} ${done ? soft : ink}`);
        if (done) d.push(`poly ${f1(b * 0.13)} ${paper} ${X(PAD + b * 0.25)} ${Y(by + b * 0.52)} ${X(PAD + b * 0.43)} ${Y(by + b * 0.7)} ${X(PAD + b * 0.76)} ${Y(by + b * 0.32)}`);
        else d.push(`rect ${X(PAD + 1.4)} ${Y(by + 1.4)} ${f1(b - 2.8)} ${f1(b - 2.8)} ${f1(b * 0.28 - 1)} ${paper}`);
      }
      hot.push({ y0: y - 1, y1: y + v.h + 1, i: v.i });
    }
    d.push(`text ${X(x)} ${Y(y)} ${f1(w - x - PAD + 6)} ${v.h} ${f1(v.z)} l ${done ? soft : ink} ${v.t}`);
    if (done) {
      const cut = anims.get(`tick${n.id}:${v.i}`)?.k ?? 1;
      const end = Math.min(real(v.t) * v.z, w - x - PAD) * cut;
      if (end > 1) d.push(`line ${X(x)} ${Y(y + v.h / 2 + 1)} ${X(x + end)} ${Y(y + v.h / 2 + 1)} 1.2 ${soft}`);
    }
    y += v.h;
  }
  if (o.long) {
    const more = o.rows.length - to;
    const s = more ? T(`还有 ${more} 行`, `${more} more`) : T(`上面还有 ${from} 行`, `${from} above`);
    d.push(`line ${X(PAD)} ${Y(h - 29)} ${X(w - PAD - FOLD)} ${Y(h - 29)} 0.8 ${soft}`, `text ${X(PAD)} ${Y(h - 26)} ${w - PAD * 2 - FOLD} 18 11 l ${soft} ${s}`);
  }
  spots.set(n.id, hot);
  return d;
}

// ---------- 动画：只有新便签落下、勾选、松手归位时动一小会儿 ----------

const ease = k => 1 - (1 - k) ** 3;
const spring = k => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
function animate(key, ms, step) {
  if (calm()) { anims.delete(key); return step(1); }
  anims.set(key, { t0: Date.now(), ms, k: 0, step });
  step(0);
  if (!animTimer) animTimer = setTimeout(frame, 16);
}
function frame() {
  animTimer = 0;
  for (const [key, a] of [...anims]) {
    a.k = calm() ? 1 : clamp((Date.now() - a.t0) / a.ms, 0, 1);
    if (a.k >= 1) anims.delete(key);
    a.step(a.k);
  }
  if (anims.size) animTimer = setTimeout(frame, 16);
}
const move = (n, x, y) => { at.set(n.id, { x, y }); desk.layer(layer(n), { x: f1(x - L), y: f1(y - TOP) }); };
function glide(n, to, from = at.get(n.id), ms = 240, curve = spring) {
  if (!from || Math.hypot(to.x - from.x, to.y - from.y) < 1) { anims.delete(`go${n.id}`); return move(n, to.x, to.y); }
  animate(`go${n.id}`, ms, k => { if (find(n.id) && !st.hidden) move(n, from.x + (to.x - from.x) * curve(k), from.y + (to.y - from.y) * curve(k)); });
}

// ---------- 摆放 ----------

const inside = (n, p) => { const o = layout(n); return { x: clamp(p.x, 6, screen.w - o.w - 6), y: clamp(p.y, 6, screen.h - o.h - 6) }; };
/** 收进屏幕里；几张被挤到同一处时错开，每张都看得见 */
function home(n) {
  const p = inside(n, n);
  if (Math.hypot(p.x - n.x, p.y - n.y) < 1) return p;
  const before = st.notes.slice(0, st.notes.indexOf(n)).map(m => at.get(m.id)).filter(Boolean);
  for (let i = 0; i < MOST && before.some(q => Math.abs(q.x - p.x) < 20 && Math.abs(q.y - p.y) < 20); i++) Object.assign(p, inside(n, { x: p.x > 40 ? p.x - 28 : screen.w, y: p.y > 60 ? p.y - 24 : screen.h }));
  return p;
}
/** 给新便签找一块空地：从右上角往左，避开顶栏和别的便签，左边常有桌面图标 */
function room(n) {
  const o = layout(n), y0 = (screen.bar && !screen.bar.low ? screen.bar.y + screen.bar.h : 0) + 26;
  const y1 = (screen.dock?.pos === 0 ? screen.dock.y : screen.h) - o.h - 16;
  const others = st.notes.filter(m => m !== n && at.has(m.id)).map(m => ({ ...at.get(m.id), w: layout(m).w, h: layout(m).h }));
  for (let x = screen.w - o.w - 36; x >= 20; x -= 24) for (let y = y0; y <= y1; y += 24) {
    if (!others.some(q => x < q.x + q.w + 18 && q.x < x + o.w + 18 && y < q.y + q.h + 22 && q.y < y + o.h + 22)) return { x, y };
  }
  const k = others.length % 8;
  return inside(n, { x: screen.w / 2 - o.w / 2 + k * 30, y: y0 + 30 + k * 28 });
}

/** 画一张；位置没变时也一起给，图层可能是新建的 */
function put(n) {
  if (!screen || st.hidden) return;
  if (!(grab?.id === n.id && grab.moved) && !anims.has(`go${n.id}`)) at.set(n.id, home(n));
  const o = layout(n), p = at.get(n.id) ?? home(n);
  desk.layer(layer(n), { x: f1(p.x - L), y: f1(p.y - TOP), w: o.w + L * 2, h: o.h + TOP + B, level: 'desktop', draw: paint(n) });
}
const putAll = () => st.notes.forEach(put);
function gone(id) {
  desk.layer(`note${id}`, null);
  for (const m of [at, laid, top, spots]) m.delete(id);
  for (const k of [...anims.keys()]) if (k === `go${id}` || k.startsWith(`tick${id}:`)) anims.delete(k);
  if (grab?.id === id) grab = null;
}
const changed = n => { laid.delete(n.id); save(); put(n); };

// ---------- 对便签做的事 ----------

const FULL = () => T(`已经有 ${MOST} 张了，删掉一张才能再加`, `${MOST} notes is the limit, delete one first`);
function pick(id) {
  const was = st.sel;
  if (was === id) return;
  st.sel = id; line_ = -1; mode = 0;
  save();
  for (const n of [find(was), find(id)]) if (n && shown) put(n);
}
const open = () => { if (!shown) desk.open(':plugin:sticky-notes'); };
function hide(on) {
  if (st.hidden === on) return;
  st.hidden = on;
  save();
  if (on) { anims.clear(); grab = null; st.notes.forEach(n => desk.layer(layer(n), null)); } else putAll();
}
function create(lines = [], c = null) {
  if (st.notes.length >= MOST) { tip = FULL(); return null; }
  hide(false);
  const used = PAPER.map((_, i) => st.notes.filter(n => n.c === i).length);
  const n = { id: newId(), x: 60, y: 60, c: c ?? used.indexOf(Math.min(...used)), s: 1, lines };
  st.notes.push(n);
  if (screen) {
    Object.assign(n, room(n));
    const to = home(n);
    at.set(n.id, to);
    put(n);
    glide(n, to, { x: to.x, y: to.y - 34 }, 420);
  }
  pick(n.id);
  save();
  return n;
}
function remove(n) {
  remember(n, true);
  const i = st.notes.indexOf(n);
  st.notes.splice(i, 1);
  gone(n.id);
  if (st.sel === n.id) { st.sel = 0; pick((st.notes[i] ?? st.notes[i - 1])?.id ?? 0); line_ = -1; }
  // 小屏幕上后面的便签可能为它让过位置，立即按新顺序重新避让，保持和重载一致。
  st.notes.slice(i).forEach(put);
  save();
}
function undo() {
  const u = trash[trash.length - 1];
  if (!u) return;
  if (u.del && st.notes.length >= MOST) { tip = FULL(); return; }
  trash = trash.slice(0, -1);
  try { desk.storage.set('trash', trash); } catch (e) { console.error(e); }
  let n = find(u.note.id);
  if (n) n.lines = u.note.lines; else if (u.del) { n = u.note; st.notes.splice(clamp(u.at, 0, st.notes.length), 0, n); } else return;
  line_ = -1;
  laid.delete(n.id);
  hide(false);
  changed(n);
  pick(n.id);
  if (u.del) st.notes.slice(st.notes.indexOf(n) + 1).forEach(put);
}
function tick(n, i) {
  const l = n.lines[i];
  l.d = l.d ? 0 : 1;
  save();
  if (l.d && !st.hidden) animate(`tick${n.id}:${i}`, 200, () => { if (find(n.id)) put(n); });
  else { anims.delete(`tick${n.id}:${i}`); put(n); }
}
const sweep = n => { remember(n, false); n.lines = n.lines.filter(l => !(l.k === TODO && l.d)); line_ = -1; changed(n); };

/** 「- 买菜」「[ ] 买菜」「[x] 买菜」是待办，「# 标题」是标题；没写记号的按 kind */
function read(s, kind) {
  let m = /^[-*•－–—]?\s*(?:\[\s*([xX√✓✔]?)\s*\]|【\s*([xX√✓✔]?)\s*】|([☐□☑✅]))\s*(.+)$/.exec(s);
  if (m) return { t: m[4], k: TODO, d: m[1] || m[2] || m[3] === '☑' || m[3] === '✅' ? 1 : 0 };
  m = /^(?:[-*•－]\s+|[-－•](?=[^\x00-\x7F]))(.+)$/.exec(s);
  if (m) return { t: m[1], k: TODO, d: 0 };
  m = /^(?:#+\s+|＃\s*)(.+)$/.exec(s);
  return m ? { t: m[1], k: TITLE, d: 0 } : { t: s, k: kind, d: 0 };
}
/** 太长的拆成几行，不丢字 */
function split(l) {
  const out = [], gs = glyphs(l.t);
  let t = '';
  for (const g of gs) { if (t.length + g.length > CHARS) { out.push({ ...l, t }); t = ''; } t += g; }
  if (t) out.push({ ...l, t });
  return out;
}
function write(text, erase = false) {
  text = text.trim();
  if (!text && !erase) return;
  let n = find(st.sel);
  if (!n && !(n = create())) return;
  const old = n.lines[line_], before = n.lines;
  const partial = picker && picker.line === old && picker.start >= 0 && mode === 0;
  if (erase && !partial) return;
  const put = (from, cut, add) => [...before.slice(0, from), ...add, ...before.slice(from + cut)];
  let next, sel = -1;
  if (!old) next = [...before, ...split(read(text, st.todo ? TODO : TEXT))];
  else if (mode === 0) {
    if (partial) {
      const { chars, start, end } = picker;
      text = chars.slice(0, start).join('') + text + chars.slice(end + 1).join('');
    }
    // 只在普通行新加了标记时转换类型。选区内容、标题和待办中的标记都是正文。
    const v = !partial && old.k === TEXT && read(old.t, TEXT).k === TEXT
      ? read(text, TEXT) : { ...old, t: text };
    if (v.t === old.t && v.k === old.k) { line_ = -1; return; }
    next = put(line_, 1, v.t.trim() ? split(v) : []);
  } else {
    const more = split(mode === 1 ? { ...old, t: old.t + (latin(old.t.slice(-1)) && latin(text[0]) ? ' ' : '') + text } : read(text, old.k));
    next = mode === 1 ? put(line_, 1, more) : put(line_ + 1, 0, more);
    // 接着写、接着插都不用再点一次
    sel = line_ + more.length - (mode === 1 ? 1 : 0);
  }
  if (next.length > LINES) { tip = T(`一张最多 ${LINES} 行，这次没有加上，换一张写吧`, `A note holds ${LINES} lines, use another one`); return; }
  if (old && mode < 2) remember(n, false);
  n.lines = next;
  line_ = sel;
  changed(n);
}

// ---------- 面板、菜单、顶栏 ----------

const TILE = 34, STEP = (290 - TILE) / 7;
const tile = i => ({ x: f1(3 + (i % 8) * STEP), y: 3 + Math.floor(i / 8) * 42 });
function tabs() {
  const d = [], tone = dark(), n = st.notes.length;
  st.notes.forEach((v, i) => {
    const { x, y } = tile(i), [paper, ink] = PAPER[v.c][tone], gs = glyphs(v.lines[0]?.t ?? '');
    const s = gs.slice(0, gs[0] && latin(gs[0]) ? 3 : 2).join('').trim();
    if (v.id === st.sel) d.push(`rect ${x - 2.5} ${y - 2.5} ${TILE + 5} ${TILE + 5} 9 accent`);
    d.push(`rect ${x} ${y} ${TILE} ${TILE} 6.5 ${paper}`);
    if (s) d.push(`text ${x} ${y} ${TILE} ${TILE} 11.5 c ${ink} ${s}`);
  });
  if (n < MOST) { const { x, y } = tile(n); d.push(`rect ${x} ${y} ${TILE} ${TILE} 6.5 track`, `icon ${x + 10.5} ${y + 10.5} 13 E710 fg2`); }
  return { tag: 'canvas', w: 296, size: n >= 8 ? 83 : 41, act: 'tab', draw: d };
}
function swatches(n) {
  const d = [], tone = dark();
  PAPER.forEach((p, i) => {
    const x = 14 + i * 36;
    if (i === n.c) d.push(`circle ${x} 14 13.5 accent`);
    d.push(`circle ${x} 14 11 ${p[tone][0]}`, `ring ${x} 14 10.8 0.8 1 ${p[tone][2]}`);
  });
  return { tag: 'canvas', w: 296, size: 30, act: 'color', draw: d };
}
const modes = () => [T('替换', 'Replace'), T('接在后面', 'Append'), T('插到下面', 'Insert below')];
const kinds = () => [T('文字', 'Text'), T('待办', 'To-do')];
const sizes = () => [T('小', 'Small'), T('中', 'Medium'), T('大', 'Large')];
const btn = (text, act, check) => ({ tag: 'button', text, act, ...(check ? { check: true } : {}) });
const undoText = () => trash[trash.length - 1]?.del ? T('撤销删除', 'Undo delete') : T('撤销修改', 'Undo edit');

// 每格对应一个可见字符。点击首尾两格选中一段，第三次点击重新开始，可跨页或反向选。
const COLS = 12, CELL = 24, PAGE = COLS * 4;
function pickChar(x, y) {
  const col = Math.floor((x - 4) / CELL), row = Math.floor(y / CELL);
  const i = picker.page * PAGE + row * COLS + col;
  if (!(col >= 0 && col < COLS && row >= 0 && row < 4 && i < picker.chars.length)) return;
  if (picker.start < 0 || picker.start !== picker.end) picker.start = picker.end = i;
  else if (i === picker.start) picker.start = picker.end = -1;
  else [picker.start, picker.end] = [Math.min(i, picker.start), Math.max(i, picker.start)];
}
function charGrid() {
  const { chars, page, start, end } = picker;
  const offset = page * PAGE, visible = chars.slice(offset, offset + PAGE), draw = [];
  visible.forEach((g, i) => {
    const x = 4 + i % COLS * CELL, y = Math.floor(i / COLS) * CELL;
    const on = offset + i >= start && offset + i <= end;
    draw.push(`rect ${x + 1} ${y + 1} 22 22 5 ${on ? '#2466C5' : 'track'}`,
      `text ${x} ${y} 24 24 13 c ${on ? '#FFFFFF' : g.trim() ? 'fg' : 'fg2'} ${g.trim() || '·'}`);
  });
  return { tag: 'canvas', act: 'pickChar', w: 296, size: Math.ceil(visible.length / COLS) * CELL, draw };
}
function lineButtons(v, l) {
  v.push(l.k === TODO ? btn(l.d ? T('没完成', 'Not done') : T('完成', 'Done'), 'tick', !l.d) : btn(T('变待办', 'To-do'), 'as:1'),
    btn(T('上移', 'Up'), 'up'), btn(T('下移', 'Down'), 'down'), btn(T('删除整行', 'Delete line'), 'cut'));
  if (l.k !== TEXT) v.push(btn(T('变回普通文字', 'Make it plain text'), 'as:0'));
}
// 旧主程序不能让输入框自动滚入视野。选行后把长列表收成一页，末行也能就地编辑。
function editPage(cur, input, select) {
  const v = [{ tag: 'title', text: T(`编辑第 ${line_ + 1} 行`, `Edit line ${line_ + 1}`), right: T('取消编辑', 'Cancel edit'), act: 'cancelEdit' }, select];
  if (tip) v.push({ tag: 'text', text: tip, color: '#FF9F0A' });
  if (picker) {
    const { start, end, page, chars } = picker, pages = Math.ceil(chars.length / PAGE);
    const mark = pages > 1 ? `  ${page + 1} / ${pages}` : '';
    v.push({ tag: 'text', text: T('点一个字，或依次点首尾选一段', 'Pick a character or the two ends of a range') + mark, dim: true, size: 11.5 }, charGrid());
    if (pages > 1) v.push(btn(T('上一页', 'Prev'), 'prevChars'), btn(T('下一页', 'Next'), 'nextChars'));
    if (start >= 0) {
      input.text = T(`输入新内容，回车替换选中的 ${end - start + 1} 个字`, 'Type and press Enter to replace selection');
      v.push(btn(T('取消选中', 'Deselect'), 'clearChars'), btn(T('删除选中', 'Delete'), 'cutChars'));
    }
  } else v.push({ tag: 'text', text: cur.t });
  v.push(input, { tag: 'gap' });
  lineButtons(v, cur);
  if (trash.length) v.push(btn(undoText(), 'undo'));
  return v;
}

function panel() {
  const n = find(st.sel), cur = n?.lines[line_];
  if (!cur || mode !== 0 || prefill) picker = null;
  else if (picker?.line !== cur) picker = { line: cur, chars: glyphs(cur.t), start: -1, end: -1, page: 0 };
  const v = [{ tag: 'title', text: T('桌面便签', 'Sticky notes'), right: `${st.notes.length} / ${MOST}` }, tabs()];
  if (tip) v.push({ tag: 'text', text: tip, color: '#FF9F0A' });
  else if (st.notes.length >= MOST) v.push({ tag: 'text', text: FULL(), dim: true, size: 11.5 });
  if (st.hidden) v.push({ tag: 'row', text: T('便签都藏起来了', 'Notes are hidden'), right: T('显示', 'Show'), icon: 'E7B3', act: 'show' });
  v.push({ tag: 'gap' });
  if (!n) {
    v.push({ tag: 'input', text: T('写一行，回车就贴出一张', 'Type a line, Enter makes a note'), act: 'put', icon: 'E70F' });
    if (trash.length) v.push(btn(undoText(), 'undo'));
    return v;
  }
  const hint = !cur ? st.todo ? T('写一件待办，回车添加', 'Add a to-do, press Enter') : T('写一行，回车添加；「- 」开头是待办', 'Add a line; start with "- " for a to-do')
    : [T('写新的内容，回车换掉这一行', 'Type the new line, press Enter'), T('接着写，回车加到这一行后面', 'Type more, Enter adds it to the line'), T('写一行，回车插到这一行下面', 'Type a line to insert below')][mode];
  const input = { tag: 'input', text: hint, act: 'put', icon: 'E70F' };
  const select = cur ? { tag: 'select', options: modes(), value: modes()[mode], act: 'mode' } : { tag: 'select', options: kinds(), value: kinds()[st.todo ? 1 : 0], act: 'kind' };
  if (cur && !prefill) return editPage(cur, input, select);
  if (cur && mode === 0) Object.assign(input, { prefill: cur.t, edit_id: `${n.id}:${line_}`, esc_act: 'cancelEdit' });
  v.push(input, select);
  if (n.lines.length) v.push({ tag: 'title', text: T('内容', 'Lines'), right: cur ? T('再点一下取消选择', 'Click again to deselect') : T('点一行来改', 'Click a line to edit') });
  n.lines.forEach((l, i) => {
    const on = i === line_;
    v.push({ tag: 'row', text: l.t, act: `line:${i}`, ...(l.k === TODO ? { check: !!l.d } : {}), ...(l.k === TITLE ? { bold: true } : {}), ...(l.d ? { dim: true } : {}), ...(on ? { bold: true, right: '✎' } : {}) });
    if (!on) return;
    lineButtons(v, l);
    if (i < n.lines.length - 1) v.push({ tag: 'line' });
  });
  v.push({ tag: 'title', text: T('这张便签', 'This note') }, swatches(n), { tag: 'select', options: sizes(), value: sizes()[n.s], act: 'wide' });
  const b = [btn(T('删除便签', 'Delete note'), 'drop')];
  if (n.lines.some(l => l.k === TODO && l.d)) b.push(btn(T('清掉已完成', 'Clear done'), 'sweep'));
  if (trash.length) b.push(btn(undoText(), 'undo'));
  v.push(...b, { tag: 'gap' }, btn(st.hidden ? T('显示全部', 'Show all') : T('隐藏全部', 'Hide all'), st.hidden ? 'show' : 'hide'));
  return v;
}
function menu(n) {
  const v = [], it = (text, icon, act) => v.push({ text, icon, act });
  if (n) {
    it(T('编辑', 'Edit'), 'E70F', `edit:${n.id}`);
    it(T('换个颜色', 'Next color'), 'E790', `tint:${n.id}`);
    it(T('换个大小', 'Next size'), 'E740', `grow:${n.id}`);
    if (n.lines.some(l => l.k === TODO && l.d)) it(T('清掉已完成', 'Clear done'), 'E73E', `sweep:${n.id}`);
    it(T('删除这张', 'Delete'), 'E74D', `drop:${n.id}`);
    v.push({ sep: true });
  }
  // 没有 act 的显示成灰色，正好当提示
  if (st.notes.length < MOST) it(T('新建便签', 'New note'), 'E710', 'new'); else v.push({ text: FULL() });
  if (trash.length) it(undoText(), 'E7A7', 'undo');
  if (st.notes.length) it(st.hidden ? T('显示全部', 'Show all') : T('隐藏全部', 'Hide all'), st.hidden ? 'E7B3' : 'ED1A', st.hidden ? 'show' : 'hide');
  return v;
}
let over = 0; // 鼠标在哪张便签上，右键菜单就是哪张的
function ui() {
  const left = st.notes.reduce((s, n) => s + n.lines.filter(l => l.k === TODO && !l.d).length, 0);
  desk.bar({ icon: 'E70B', text: desk.settings.count !== '0' && left ? String(left) : '' });
  desk.menu(menu(st.hidden ? null : find(over)));
  desk.panel(panel());
}

// ---------- 事件 ----------

desk.on('act', ({ act, text = '' }) => {
  const [what, arg] = String(act).split(':'), n = arg && !['line', 'as'].includes(what) ? find(Number(arg)) : find(st.sel);
  const xy = () => String(text).split(',').map(Number), cur = n?.lines[line_];
  tip = '';
  if (what === 'put') write(String(text));
  if (what === 'new' && create()) open();
  if (what === 'undo') undo();
  if (what === 'hide') hide(true);
  if (what === 'show') hide(false);
  if (what === 'kind') { st.todo = text === kinds()[1]; save(); }
  if (what === 'mode') mode = Math.max(0, modes().indexOf(text));
  if (what === 'cancelEdit') { line_ = -1; mode = 0; }
  if (picker && picker.line === cur) {
    if (what === 'pickChar') pickChar(...xy());
    if (what === 'clearChars') picker.start = picker.end = -1;
    if (what === 'cutChars') write('', true);
    if (what === 'prevChars' && picker.page > 0) picker.page--;
    if (what === 'nextChars' && (picker.page + 1) * PAGE < picker.chars.length) picker.page++;
  }
  if (what === 'tab') {
    const [x, y] = xy(), i = clamp(Math.floor(x / STEP), 0, 7) + (y > 42 ? 8 : 0);
    if (st.notes[i]) pick(st.notes[i].id); else if (i === st.notes.length) create();
  }
  if (n) {
    if (what === 'edit') { pick(n.id); open(); }
    if (what === 'line') { const i = Number(arg); line_ = i === line_ || !n.lines[i] ? -1 : i; mode = 0; }
    if (what === 'color') { const i = Math.floor((xy()[0] + 4) / 36); if (PAPER[i]) { n.c = i; changed(n); } }
    if (what === 'tint') { n.c = (n.c + 1) % PAPER.length; changed(n); }
    if (what === 'wide') { n.s = Math.max(0, sizes().indexOf(text)); changed(n); }
    if (what === 'grow') { n.s = (n.s + 1) % WIDE.length; changed(n); }
    if (what === 'sweep' && n.lines.some(l => l.k === TODO && l.d)) sweep(n);
    if (what === 'drop') remove(n);
  }
  if (cur) {
    const i = line_, j = what === 'up' ? i - 1 : i + 1;
    if (what === 'tick' && cur.k === TODO) tick(n, i);
    if (what === 'as') { cur.k = arg === '1' ? TODO : TEXT; cur.d = 0; changed(n); }
    if ((what === 'up' || what === 'down') && n.lines[j]) { n.lines[i] = n.lines[j]; n.lines[j] = cur; line_ = j; changed(n); }
    if (what === 'cut') { remember(n, false); n.lines.splice(i, 1); line_ = -1; changed(n); }
  }
  ui();
});

desk.on('layer', e => {
  const n = byLayer(e.name);
  if (!n || !screen || st.hidden) return;
  if (e.type === 'enter' || e.type === 'down') { if (over !== n.id) { over = n.id; ui(); } }
  if (e.type === 'leave') { over = 0; ui(); }
  if (e.type === 'wheel' && layout(n).long) { top.set(n.id, Math.max(0, (top.get(n.id) ?? 0) - Math.sign(num(e.delta, 0)) * 2)); put(n); }
  // 和别的小组件一起对齐了：记下新位置
  if (e.type === 'place') { n.x = num(e.x, n.x - L) + L; n.y = num(e.y, n.y - TOP) + TOP; anims.delete(`go${n.id}`); save(); put(n); }
  if (e.button !== 0) return;
  if (e.type === 'down') {
    anims.delete(`go${n.id}`);
    const p = at.get(n.id) ?? home(n);
    grab = { id: n.id, mx: e.x, my: e.y, x: p.x, y: p.y, moved: false };
  }
  if (grab?.id !== n.id) return;
  const x = grab.x + e.x - grab.mx, y = grab.y + e.y - grab.my;
  if (e.type === 'move') {
    const first = !grab.moved;
    if (first && Math.hypot(x - grab.x, y - grab.y) < 4) return;
    grab.moved = true;
    move(n, x, y);
    if (first) put(n);
  }
  if (e.type === 'up') {
    const g = grab;
    grab = null;
    if (g.moved) {
      const to = inside(n, { x, y });
      n.x = f1(to.x); n.y = f1(to.y);
      save();
      at.set(n.id, { x, y });
      glide(n, to);
      return put(n);
    }
    const hit = (spots.get(n.id) ?? []).find(s => e.y - g.y >= s.y0 && e.y - g.y < s.y1 && e.x - g.x < layout(n).w - PAD + 6);
    tip = '';
    if (hit) tick(n, hit.i); else { pick(n.id); open(); }
    ui();
  }
});

desk.on('space', s => {
  if (!(s?.w > 0 && s?.h > 0)) return;
  const was = screen;
  screen = s;
  if (!was && fresh && !st.notes.length) welcome();
  else if (!was || was.w !== s.w || was.h !== s.h) { laid.clear(); at.clear(); anims.clear(); grab = null; putAll(); }
});
desk.on('show', () => { shown = true; const n = find(st.sel); if (n) put(n); ui(); });
desk.on('hide', () => { shown = false; line_ = -1; mode = 0; tip = ''; const n = find(st.sel); if (n) put(n); ui(); });
desk.on('theme', () => { putAll(); ui(); });
desk.on('set', () => { laid.clear(); putAll(); ui(); });

function welcome() {
  const say = (s, d = 0) => ({ ...read(s, TEXT), d });
  create([say(T('# 今天', '# Today')), say(T('- 点这一行，就能勾掉', '- Click me to tick me off')), say(T('- 装好桌面便签', '- Install Sticky notes'), 1), say(T('- 给绿萝浇水', '- Water the plants'))], 2);
  create([say(T('# 你好呀', '# Hello')), say(T('按住拖动，贴到哪都行。', 'Drag me anywhere you like.')), say(T('点空白的地方写字，右键换颜色、删除。', 'Click a blank spot to write, right-click for more.'))], 0);
  ui();
}

if (!find(st.sel)) st.sel = st.notes[0]?.id ?? 0;
ui();
