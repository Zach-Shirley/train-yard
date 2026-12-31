// Train Yard rules and solver. Shared by the game, the level generator and the tests.
// A yard is a list of dead-end sidings. Each siding is a string of car colours from the
// buffer stop (index 0) to the open end (last). The engine couples onto the open end,
// pulls up to `haul` cars out together and pushes them into another siding, so a group
// keeps its order. Siding 0 is the departure track: the level is solved when it holds
// exactly the requested train, buffer stop first. A level with `trains` asks for several in
// order: each one leaves as soon as it is made, and the last one solves the level.
(function (root) {
  function moves(state, level) {
    const out = [];
    for (let a = 0; a < state.length; a++) {
      const src = state[a];
      if (!src.length) continue;
      for (let b = 0; b < state.length; b++) {
        if (a === b) continue;
        const room = level.cap[b] - state[b].length;
        const most = Math.min(level.haul, src.length, room);
        for (let k = 1; k <= most; k++) out.push([a, b, k]);
      }
    }
    return out;
  }
  function apply(state, m) {
    const [a, b, k] = m;
    const next = state.slice();
    const group = state[a].slice(state[a].length - k);
    next[a] = state[a].slice(0, state[a].length - k);
    next[b] = state[b] + group;
    return next;
  }
  function legal(state, level, m) {
    const [a, b, k] = m;
    return a !== b && k >= 1 && k <= level.haul && k <= state[a].length && state[b].length + k <= level.cap[b];
  }
  const trainsOf = (level) => level.trains || [level.target];
  const count = (state) => state.reduce((n, s) => n + s.length, 0);
  // Which train is being made. Cars only ever leave as whole trains, so counting the cars tells.
  function turn(state, level) {
    const trains = trainsOf(level);
    let gone = count(level.start) - count(state), i = 0;
    while (gone > 0 && i < trains.length - 1) gone -= trains[i++].length;
    return i;
  }
  // A move, and the train leaving if that finished one with more still to come.
  function play(state, level, m) {
    const next = apply(state, m), i = turn(state, level), trains = trainsOf(level);
    if (i < trains.length - 1 && next[0] === trains[i]) next[0] = '';
    return next;
  }
  const solved = (state, level) => { const t = trainsOf(level); return state[0] === t[t.length - 1] && turn(state, level) === t.length - 1; };
  // Breadth-first search: the exact fewest moves, and one optimal solution.
  // `start` can be any position reached in the level.
  function solve(level, limit = 2e6, start = level.start) {
    const key = (s) => s.join('|');
    if (solved(start, level)) return { par: 0, path: [] };
    const prev = new Map([[key(start), null]]);
    let frontier = [start];
    while (frontier.length) {
      const next = [];
      for (const s of frontier) {
        for (const m of moves(s, level)) {
          const t = play(s, level, m);
          const kt = key(t);
          if (prev.has(kt)) continue;
          prev.set(kt, [key(s), m]);
          if (solved(t, level)) {
            const path = [];
            let k = kt;
            while (prev.get(k)) { const [p, mv] = prev.get(k); path.unshift(mv); k = p; }
            return { par: path.length, path, explored: prev.size, end: t };
          }
          next.push(t);
        }
        if (prev.size > limit) return null;
      }
      frontier = next;
    }
    return null;
  }
  const api = { moves, apply, play, legal, solved, solve, turn, trainsOf };
  if (typeof module !== 'undefined') module.exports = api;
  else root.TrainYard = api;
})(this);
