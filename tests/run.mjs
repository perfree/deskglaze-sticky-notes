// 用假的 desk 和假时钟随机折腾插件：node tests/run.mjs [轮数]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const code = fs.readFileSync(path.resolve(import.meta.dirname, '../main.js'), 'utf8');
const fail = m => { throw new Error(m); };
const ok = (c, m) => { if (!c) fail(m); };
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function start({ store = {}, lang = 'zh', dark = false, settings = {} } = {}) {
  const w = { now: 1e12, timers: new Map(), on: {}, layers: new Map(), panel: [], menu: [], bar: null, opens: 0, errors: [], store: structuredClone(store), most: 0, puts: 0, draws: 0, sets: 0 };
  let seq = 0;
  const check = v => {
    ok(!/NaN|undefined|Infinity/.test(JSON.stringify(v, (k, x) => typeof x === 'number' && !Number.isFinite(x) ? 'NaN' : k === 'text' ? '' : x)), '有 NaN：' + JSON.stringify(v).slice(0, 300));
    return v;
  };
  const desk = {
    lang, dark, api: 5, settings: { size: '14', tone: 'auto', deco: 'tape', count: '1', ...settings },
    bar: v => { w.bar = check(v); }, menu: v => { ok(v.length <= 30, '菜单太长'); w.menu = check(v); },
    panel: v => { ok(v.length <= 200, `面板 ${v.length} 个元素`); ok(v.filter(e => e.tag === 'input').length <= 1, '输入框多于一个'); w.panel = check(v); },
    layer(name, v) {
      if (v === null) return void w.layers.delete(name);
      w.puts++;
      check({ ...v, draw: 0 });
      for (const o of v.draw ?? []) {
        const [op, ...a] = o.split(' ');
        const n = { rect: 5, line: 5, circle: 3, ring: 5, text: 5, icon: 3, img: 5, sprite: 7, poly: 1 }[op];
        ok(n && a.slice(0, n).every(x => x !== '' && Number.isFinite(Number(x))), '画法不对：' + o);
        if (op === 'text') ok(a.slice(7).join(' ').length <= 100, '文字超过 100 个字符');
      }
      if (v.draw) { w.draws++; ok(v.draw.length <= 500, `画了 ${v.draw.length} 条`); }
      ok(w.layers.has(name) || v.draw, '还没画就挪动：' + name);
      w.layers.set(name, { ...w.layers.get(name), ...v });
      w.most = Math.max(w.most, w.layers.size);
      ok(w.layers.size <= 16, '图层超过 16 块');
    },
    open: t => { ok(t === ':plugin:sticky-notes', t); w.opens++; },
    on: (k, f) => { (w.on[k] ??= []).push(f); },
    storage: { get: (k, d) => k in w.store ? structuredClone(w.store[k]) : d, set: (k, v) => { w.sets++; w.store[k] = JSON.parse(JSON.stringify(v)); ok(JSON.stringify(w.store).length < 1 << 20, '存档超过 1 MB'); } },
  };
  const time = class extends Date { static now() { return w.now; } };
  const c = vm.createContext({ desk, Date: time, console: { log() {}, error: e => w.errors.push(e), warn() {} }, setTimeout: (f, ms) => { w.timers.set(++seq, { f, at: w.now + Math.max(1, ms) }); return seq; }, clearTimeout: id => w.timers.delete(id) });
  vm.runInContext(code + '\n;globalThis.inner = { wrap, span, read, glyphs, st, at, layout, find };', c);
  w.inner = c.inner; w.desk = desk;
  w.emit = (k, v = {}) => { if (k === 'set') Object.assign(desk.settings, v); if (k === 'theme') desk.dark = v.dark; for (const f of w.on[k] ?? []) f(v); };
  w.run = ms => { const end = w.now + ms; for (;;) { const n = [...w.timers].filter(t => t[1].at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!n) break; w.now = n[1].at; w.timers.delete(n[0]); n[1].f(); } w.now = end; };
  w.act = (act, text = '') => w.emit('act', { act, text });
  w.mouse = (name, type, x, y, button = 0) => w.emit('layer', { name, type, x, y, button });
  return w;
}
const SPACE = { w: 1920, h: 1080, scale: 1, full: false, saver: false, idle: false, bar: { x: 0, y: 0, w: 1920, h: 32, low: false, items: [] }, dock: { x: 600, y: 1000, w: 700, h: 76, pos: 0 } };
const seen = (w, s) => { for (const [n, l] of w.layers) { const o = w.inner.layout(w.inner.find(Number(n.slice(4)))); ok(l.x + 22 >= -1 && l.x + 22 + o.w <= s.w + 1 && l.y + 16 >= -1 && l.y + 16 + o.h <= s.h + 1, `${n} 在屏幕外：${l.x},${l.y}`); } };

// ---------- 逐项 ----------
{
  const w = start();
  ok(w.layers.size === 0, '还不知道屏幕大小就画了');
  w.emit('space', SPACE); w.run(1000);
  ok(w.layers.size === 2 && !w.timers.size, '第一次应有两张，动画停下');
  const [a] = w.layers.keys(), l = w.layers.get(a), n = w.inner.find(Number(a.slice(4)));
  // 点待办是勾，点空白是编辑
  const cx = l.x + 80, cy = l.y + 16 + 30 + 25 + 3 + 10, was = n.lines[1].d;
  w.mouse(a, 'down', cx, cy); w.mouse(a, 'up', cx, cy); w.run(500);
  ok(n.lines[1].d !== was && w.opens === 0, '点待办没有勾上');
  w.mouse(a, 'down', cx, l.y + 20); w.mouse(a, 'up', cx, l.y + 20);
  ok(w.opens === 1, '点空白没有打开面板');
  w.emit('show');
  w.mouse(a, 'down', cx, l.y + 20); w.mouse(a, 'up', cx, l.y + 20);
  ok(w.opens === 1, '面板开着时又打开一次，会把它关掉');
  // 拖动结束才存；重启后还在原位
  const sets = w.sets;
  w.mouse(a, 'down', 1700, 60);
  for (let i = 1; i <= 20; i++) w.mouse(a, 'move', 1700 - i * 40, 60 + i * 10);
  ok(w.sets === sets, '拖动中就存了');
  w.mouse(a, 'up', 900, 260); w.run(1000);
  const p = { x: w.layers.get(a).x, y: w.layers.get(a).y }, w2 = start({ store: w.store });
  w2.emit('space', SPACE); w2.run(1000);
  ok(w.sets === sets + 1 && w2.layers.get(a).x === p.x && w2.layers.get(a).y === p.y, '重启后位置变了');
  // 屏幕变小再变回来
  for (const id of [...w2.layers.keys()]) { const v = w2.layers.get(id); w2.emit('layer', { name: id, type: 'place', x: 1500, y: 600 }); ok(v, id); }
  const small = { ...SPACE, w: 1024, h: 640 };
  w2.emit('space', small); w2.run(500); seen(w2, small);
  const q = [...w2.layers.values()];
  ok(Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y) >= 20, '缩小后叠在同一处');
  w2.emit('space', SPACE);
  ok([...w2.layers.values()].every(v => v.x === 1500 && v.y === 600), '屏幕恢复后没有回到原处');
}
{
  // 改、接、插、移、删、撤销
  const w = start({ store: { state: { notes: [] } } });
  w.emit('space', SPACE);
  ok(w.layers.size === 0, '全删光以后不该再冒出示例');
  w.act('put', '- 买菜'); w.act('put', '普通一行'); w.act('put', '[x] 完成的'); w.act('put', '# 标题');
  const n = w.inner.st.notes[0], t = () => n.lines.map(l => `${l.k}${l.d}${l.t}`).join('|');
  ok(t() === '10买菜|00普通一行|11完成的|20标题', t());
  w.act('line:0'); w.act('put', '买米'); ok(n.lines[0].t === '买米' && n.lines[0].k === 1, '替换：' + t());
  w.act('undo'); ok(n.lines[0].t === '买菜', '撤销替换：' + t());
  w.act('line:0'); w.act('mode', '接在后面'); w.act('put', '和蛋'); w.act('put', '还有葱'); ok(n.lines[0].t === '买菜和蛋还有葱', '接着写：' + t());
  w.act('mode', '插到下面'); w.act('put', '甲'); w.act('put', '乙'); ok(n.lines[1].t === '甲' && n.lines[2].t === '乙', '插入：' + t());
  w.act('down'); ok(n.lines[3].t === '乙', '下移：' + t());
  w.act('cut'); ok(n.lines.length === 5, '删行'); w.act('undo'); ok(n.lines[3].t === '乙', '撤销删行');
  w.act('sweep:1'); ok(!n.lines.some(l => l.d), '清掉已完成');
  const long = '很长的一段'.repeat(100); w.act('put', long);
  ok(n.lines.slice(-3).map(l => l.t).join('') === long, '太长的拆行后丢了字');
  for (let i = 0; i < 60; i++) w.act('put', `第 ${i} 行`);
  ok(n.lines.length === 40 && w.panel.some(e => e.tag === 'text' && /40/.test(e.text)), '超过 40 行没有提示');
  w.act('drop:1'); ok(!w.layers.size, '删除'); w.act('undo'); ok(w.layers.size === 1 && w.inner.st.notes[0].lines.length === 40, '撤销删除');
  for (let i = 0; i < 20; i++) w.act('new');
  ok(w.layers.size === 16 && w.menu.some(m => !m.act && /16/.test(m.text ?? '')), '到上限没有提示');
  w.run(2000); seen(w, SPACE);
  w.act('hide'); ok(!w.layers.size, '隐藏'); w.act('show'); ok(w.layers.size === 16, '显示');
}
{
  // 记号
  const { read, wrap, span, glyphs } = start().inner;
  for (const [s, k, d, t] of [['- a', 1, 0, 'a'], ['-5 度', 0, 0, '-5 度'], ['-买菜', 1, 0, '买菜'], ['* a', 1, 0, 'a'], ['[] a', 1, 0, 'a'], ['- [x] a', 1, 1, 'a'], ['【】买', 1, 0, '买'], ['☑ 买', 1, 1, '买'], ['## 标题', 2, 0, '标题'], ['#1 a', 0, 0, '#1 a'], ['-', 0, 0, '-']]) {
    const r = read(s, 0); ok(r.k === k && r.d === d && r.t === t, `${s} → ${JSON.stringify(r)}`);
  }
  const r = rng(7), bag = ['a', 'W', ' ', '好', '，', '。', '👨‍👩‍👧', '👍🏽', '🇨🇳', '1', '.', 'é', ';', '（', 'i'];
  for (let i = 0; i < 3000; i++) {
    const s = Array.from({ length: 1 + r() * 80 | 0 }, () => bag[r() * bag.length | 0]).join(''), room = 6 + r() * 14, v = wrap(s, room);
    ok(v.every(x => span(glyphs(x)) <= room + 1e-6), `超宽：${s}`);
    ok(v.join('').replace(/ /g, '') === s.replace(/ /g, ''), `丢字：${s} → ${v}`);
  }
}
for (const bad of [null, 5, 'x', { notes: 3 }, { notes: [null, 1, {}, { id: 'a' }, { id: 1, x: 'q', y: null, c: 99, s: -1, lines: 5 }, { id: 1 }, { id: 2, x: 1e9, y: -1e9, c: '2', lines: [null, 3, { t: 5 }, { t: 'a', k: 9, d: 'x' }] }], sel: 'z' }]) {
  const w = start({ store: { state: bad, trash: bad } });
  w.emit('space', SPACE); w.run(1000); seen(w, SPACE);
  for (const a of ['undo', 'new', 'drop', 'edit:abc', 'line:99', 'tick', 'tab', 'color', '']) w.act(a, '');
}

// ---------- 全屏、省电时不动 ----------
for (const k of ['full', 'saver', 'idle']) {
  const w = start(); w.emit('space', { ...SPACE, [k]: true });
  w.act('new'); w.act('put', '- a'); w.act('line:0'); w.act('tick');
  ok(!w.timers.size, k + ' 时还有定时器');
}

// ---------- 随机 ----------
const rounds = Number(process.argv[2]) || 40;
let steps = 0, slow = 0;
for (let seed = 1; seed <= rounds; seed++) {
  const r = rng(seed), any = a => a[r() * a.length | 0], w = start({ lang: any(['zh', 'en']), dark: r() < 0.5 });
  let s = SPACE, held = null;
  w.emit('space', s);
  for (let i = 0; i < 1500; i++, steps++) {
    const names = [...w.layers.keys()], name = held ?? any(names), l = w.layers.get(name), k = r(), t0 = performance.now();
    if (k < 0.35 && l) {
      const x = l.x + r() * l.w, y = l.y + r() * l.h;
      if (held) { if (r() < 0.8) w.mouse(name, 'move', r() * 4000 - 1000, r() * 3000 - 1000); else { w.mouse(name, 'up', x, y); held = null; } }
      else if (r() < 0.6) { w.mouse(name, 'down', x, y); if (r() < 0.6) w.mouse(name, 'up', x, y); else held = name; }
      else w.emit('layer', any([{ name, type: 'enter', x, y }, { name, type: 'leave', x, y }, { name, type: 'wheel', delta: any([-3, -1, 1, 0.4]) }, { name, type: 'down', button: 1, x, y }, { name, type: 'up', button: 1, x, y }, { name, type: 'place', x, y }, { name: 'note9999', type: 'down', button: 0, x, y }]));
    } else if (k < 0.75) {
      // 点面板或菜单里真有的东西
      const e = any([...w.panel, ...w.menu].filter(e => e.act)) ?? { act: 'new' };
      const text = e.tag === 'canvas' ? `${r() * 296 | 0},${r() * e.size | 0}` : e.tag === 'select' ? any(e.options) : e.tag === 'input' ? any(['- 买菜', '一二三四五六七，'.repeat(1 + r() * 30 | 0), 'hello world '.repeat(1 + r() * 9 | 0), '# 标题', '👍🏽👨‍👩‍👧 ok; x']) : '';
      w.act(e.act, text);
    } else if (k < 0.8) w.emit('set', any([{ size: String(12 + (r() * 9 | 0)) }, { tone: any(['auto', 'light', 'dark']) }, { deco: any(['tape', 'pin', 'none']) }, { count: any(['0', '1']) }]));
    else if (k < 0.82) w.emit('theme', { dark: r() < 0.5 });
    else if (k < 0.86) w.emit(any(['show', 'hide']));
    else if (k < 0.92) {
      const [W, H] = any([[1920, 1080], [2560, 1440], [1280, 720], [800, 600], [1080, 1920]]);
      s = { ...SPACE, w: W, h: H, scale: any([1, 1.25, 1.5, 2]), full: r() < 0.2, saver: r() < 0.2, idle: r() < 0.2 };
      if (r() < 0.3) { delete s.bar; delete s.dock; }
      w.emit('space', s);
    } else w.run(r() * 400);
    slow = Math.max(slow, performance.now() - t0);
    ok(w.timers.size <= 1, `定时器 ${w.timers.size} 个`);
  }
  if (held) w.mouse(held, 'up', 100, 100);
  w.run(3000);
  ok(!w.timers.size, '停下来后还有定时器');
  ok(!w.errors.length, String(w.errors[0]));
  seen(w, s);
  const a = [...w.layers], w2 = start({ store: w.store, settings: w.desk.settings });
  w2.emit('space', s); w2.run(1000);
  ok(a.length === w2.layers.size && a.every(([n, l]) => Math.hypot(w2.layers.get(n).x - l.x, w2.layers.get(n).y - l.y) < 1), `重启后不一样（种子 ${seed}）`);
}
console.log(`✓ 逐项检查和 ${rounds} 轮、${steps} 步随机操作都通过；最慢一步 ${slow.toFixed(1)} 毫秒`);
