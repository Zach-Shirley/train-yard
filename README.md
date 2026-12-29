# Train Yard

A shunting puzzle. Move coloured train cars between dead-end sidings to make up the requested train on the departure track, in as few moves as possible.

**Play:** https://zach-shirley.github.io/train-yard/

**Status:** playable v1.1 (December 2026). 21 levels, each with an exact par.

## How to play

- Each siding is a dead end: cars leave and arrive at its open (right) end.
- Tap a car. The engine couples it and every car between it and the open end, up to the number it can haul.
- Tap another siding to push the group in. Coupled cars keep their order.
- The train to make is at the top, and faint cars on the Departure track show what goes in each gap.
- The level is solved when the departure track matches the requested train exactly, starting from the buffer stop. The other sidings can hold anything.
- Stars: ★★★ at par, ★★ within two moves of par, ★ for any solution. Hint shows the next move of an optimal solution from where you are.
- Keys: Z undo, R restart, H hint, Esc let go.

Progress, including every level you're partway through, is saved in your browser.

## How it's built

Plain HTML, CSS and JavaScript, with no build step and relative paths only.

- `solver.js` holds the rules (moves, capacity, haul limit) and a breadth-first solver.
- `tools/gen.js` makes the levels. It scrambles random solved yards backwards, keeps those whose exact par falls in each stage's band, and writes `levels.js`. It's seeded, so it's repeatable.
- `tools/test.js` proves every level. It replays the stored solution, checks it's legal and exactly par long, and confirms by a fresh search that nothing shorter exists. Run it with `node tools/test.js`.
- `tools/game-test.js` plays `game.js` against a stand-in page to check saves, keyboard shortcuts and the win card. Run it with `node tools/game-test.js`.

## Verification

- All 21 levels pass `tools/test.js`.
- In headless Chromium with audio muted, at 390×844 touch: all 21 levels solved by tapping, each at par. Also checked there: no horizontal scroll, a mid-level reload restores the moves, and undo, hint and the level menu work.
- At 1366×768 desktop: the first 4 levels solved the same way. At 844×390, sideways: everything fits on one screen.
- Not tested: a real phone, and the sound effects by ear.

## AI assistance and Zach's role

Zach asked for an original shunting puzzle with solver-proven levels. Claude (Anthropic's coding agent) designed the rules, wrote the code, solver, level generator and tests, and ran the checks.

## Attribution

All art is drawn in code (CSS and inline SVG): each colour is its own kind of wagon, and the engine visibly pulls the cars out and pushes them in. Sounds are synthesized in the browser. There are no third-party assets.

## License

No license. All rights reserved; source is public to read.
