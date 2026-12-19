// Proves every level: the stored solution is legal and reaches the train in exactly par
// moves, and a fresh breadth-first search finds no shorter solution.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { legal, apply, solve, solved } = require('../solver.js');
const window = {};
eval(fs.readFileSync(path.join(__dirname, '..', 'levels.js'), 'utf8'));
const L = window.TRAIN_YARD_LEVELS;
assert(L.length >= 20, 'at least 20 levels');
L.forEach((lv, i) => {
  assert(!solved(lv.start, lv), `level ${i + 1} starts solved`);
  assert.strictEqual(lv.start.length, lv.cap.length);
  lv.start.forEach((s, j) => assert(s.length <= lv.cap[j], `level ${i + 1} siding over capacity`));
  let s = lv.start;
  for (const m of lv.solution) { assert(legal(s, lv, m), `level ${i + 1} illegal stored move`); s = apply(s, m); }
  assert(solved(s, lv), `level ${i + 1} stored solution doesn't finish`);
  assert.strictEqual(lv.solution.length, lv.par);
  assert.strictEqual(solve(lv).par, lv.par, `level ${i + 1} par is not the minimum`);
});
// Rules: coupled groups keep their order; haul and capacity limits hold.
assert.deepStrictEqual(apply(['', 'XAB'], [1, 0, 2]), ['AB', 'X']);
assert(!legal(['ABC', ''], { cap: [3, 3], haul: 2 }, [0, 1, 3]), 'haul limit');
assert(!legal(['AB', 'CD'], { cap: [3, 3], haul: 2 }, [0, 1, 2]), 'capacity');
console.log(`ok: ${L.length} levels proven (pars ${L.map((l) => l.par).join(',')})`);
