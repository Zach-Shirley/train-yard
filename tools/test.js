// Proves every level: the stored solution is legal and reaches the train in exactly par
// moves, and a fresh breadth-first search finds no shorter solution.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { legal, apply, play, solve, solved, turn } = require('../solver.js');
const window = {};
for (const f of ['levels.js', 'levels-trains.js']) eval(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'));
const L = window.TRAIN_YARD_LEVELS;
assert(L.length >= 20, 'at least 20 levels');
L.forEach((lv, i) => {
  assert(!solved(lv.start, lv), `level ${i + 1} starts solved`);
  assert.strictEqual(lv.start.length, lv.cap.length);
  lv.start.forEach((s, j) => assert(s.length <= lv.cap[j], `level ${i + 1} siding over capacity`));
  let s = lv.start;
  for (const m of lv.solution) { assert(legal(s, lv, m), `level ${i + 1} illegal stored move`); s = play(s, lv, m); }
  assert(solved(s, lv), `level ${i + 1} stored solution doesn't finish`);
  assert.strictEqual(lv.solution.length, lv.par);
  assert.strictEqual(solve(lv).par, lv.par, `level ${i + 1} par is not the minimum`);
});
// The first 21 keep their places, because saved stars go by number; the rest have trains in a row.
assert(L.slice(0, 21).every((l) => l.target && !l.trains) && L.slice(21).every((l) => l.trains.length > 1));
// A finished train leaves only when it is the one asked for, and the last one stays to finish the level.
const two = { start: ['', 'BR', 'RB'], trains: ['RB', 'BR'], cap: [4, 4, 4], haul: 2 };
let y = play(two.start, two, [1, 0, 2]);
assert.deepStrictEqual([y, turn(y, two)], [['BR', '', 'RB'], 0], 'the second train does not leave first');
y = play(two.start, two, [2, 0, 2]);
assert.deepStrictEqual([y, turn(y, two), solved(y, two)], [['', 'BR', ''], 1, false], 'the first train leaves');
y = play(y, two, [1, 0, 2]);
assert(solved(y, two) && y[0] === 'BR', 'the last train finishes the level');
// Rules: coupled groups keep their order; haul and capacity limits hold.
assert.deepStrictEqual(apply(['', 'XAB'], [1, 0, 2]), ['AB', 'X']);
assert(!legal(['ABC', ''], { cap: [3, 3], haul: 2 }, [0, 1, 3]), 'haul limit');
assert(!legal(['AB', 'CD'], { cap: [3, 3], haul: 2 }, [0, 1, 2]), 'capacity');
console.log(`ok: ${L.length} levels proven (pars ${L.map((l) => l.par).join(',')})`);
