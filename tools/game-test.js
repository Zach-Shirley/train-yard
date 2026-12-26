// Plays game.js against a tiny stand-in page: saves, shortcuts and the win card.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const KEY = 'train-yard:v1';

function el() {
  const on = {};
  let html = '';
  return {
    children: [], style: { setProperty() {} }, classList: { add() {}, remove() {} }, hidden: true, textContent: '',
    get innerHTML() { return html; }, set innerHTML(v) { html = v; this.children = []; },
    setAttribute() {}, focus() {}, appendChild(c) { this.children.push(c); },
    addEventListener(t, f) { on[t] = f; },
    click() { (on.click || this.onclick)({ stopPropagation() {} }); },
  };
}

function open(disk) {
  const ids = {}, timers = new Map();
  let keydown, next = 1;
  const window = vm.createContext({
    document: { getElementById: (id) => (ids[id] = ids[id] || el()), createElement: el, addEventListener: (t, f) => { keydown = f; } },
    localStorage: { getItem: (k) => disk[k] || null, setItem: (k, v) => { disk[k] = v; } },
    setTimeout: (f) => { timers.set(next, f); return next++; }, clearTimeout: (id) => timers.delete(id),
  });
  window.window = window;
  for (const f of ['solver.js', 'levels.js', 'game.js']) vm.runInContext(read(f), window);
  const L = window.TRAIN_YARD_LEVELS;
  const $ = (id) => ids[id];
  return {
    L, $,
    move([a, b, k], cars) { const row = $('yard').children[a]; row.children[cars - k].click(); $('yard').children[b].click(); },
    play(i, count) {
      let s = L[i].start;
      for (const m of L[i].solution.slice(0, count)) { this.move(m, s[m[0]].length); s = window.TrainYard.apply(s, m); }
    },
    level(i) { $('menuBtn').click(); $('levelGrid').children[i].click(); },
    key(key, mods) { keydown({ key, ...mods }); },
    moves: () => $('moves').textContent,
    tick() { const due = [...timers.values()]; timers.clear(); due.forEach((f) => f()); },
  };
}
const disk = (o) => ({ [KEY]: JSON.stringify({ level: 0, best: { 0: 99, 1: 99 }, muted: true, ...o }) });

// Browser shortcuts don't restart the level; plain keys and Ctrl+Z still work.
let g = open(disk());
g.play(0, 1);
g.key('r', { ctrlKey: true }); g.key('r', { metaKey: true }); g.key('r', { altKey: true });
assert.strictEqual(g.moves(), 1, 'Ctrl+R, Cmd+R and Alt+R leave the level alone');
g.key('z', { ctrlKey: true });
assert.strictEqual(g.moves(), 0, 'Ctrl+Z undoes');
g.play(0, 1); g.key('r');
assert.strictEqual(g.moves(), 0, 'R restarts');

// Each level keeps its own progress, across level changes and a reload.
let d = disk();
g = open(d);
g.play(0, 1); g.level(1); g.play(1, 1); g.level(0);
assert.strictEqual(g.moves(), 1, 'level 1 kept its move');
g = open(d); g.level(1);
assert.strictEqual(g.moves(), 1, 'level 2 kept its move after a reload');
g.level(0); g.key('r'); g.play(0); g.tick(); g.$('nextBtn').click();
assert.strictEqual(g.moves(), 1, 'Next level resumes level 2');

// An older save, with one level in progress, still resumes.
const old = open({}), m = old.L[1].solution[0];
const after = old.L[1].start.slice(), moved = after[m[0]].slice(-m[2]);
after[m[0]] = after[m[0]].slice(0, -m[2]); after[m[1]] += moved;
g = open(disk({ level: 1, play: { level: 1, state: after, history: [old.L[1].start] } }));
assert.strictEqual(g.moves(), 1, 'old single save resumes');

// The win card shows on the level just won, and never over another one.
g = open(disk());
g.play(0); g.tick();
assert(!g.$('winModal').hidden, 'win card shows');
g = open(disk());
g.play(0); g.level(1); g.tick();
assert(g.$('winModal').hidden, 'no old card when the level changes first');
g = open(disk());
g.play(0); g.$('menuBtn').click(); g.tick(); g.$('levelGrid').children[1].click();
assert(g.$('winModal').hidden, 'no old card when it appeared under the level list');
console.log('ok: saves, shortcuts and win card');
