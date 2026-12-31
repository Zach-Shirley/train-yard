# Train Yard

A shunting puzzle. Move coloured train cars between dead-end sidings to make up the requested train on the departure track, in as few moves as possible.

**Play:** https://zach-shirley.github.io/train-yard/

**Status:** playable v1.2 (December 2026). 36 levels, each with an exact par.

## How to play

- Each siding is a dead end: cars leave and arrive at its open (right) end.
- Tap a car. The engine couples it and every car between it and the open end, up to the number it can haul.
- Tap another siding to push the group in. Coupled cars keep their order.
- The train to make is at the top, and faint cars on the Departure track show what goes in each gap.
- The level is solved when the departure track matches the requested train exactly, starting from the buffer stop. The other sidings can hold anything.
- **Trains in a row** (levels 22 to 36, open after level 6): two or three trains leave in order, each as soon as it's made. The next ones are shown small beside the first, so you can park cars ready for them. In all of these, making the first train the quickest way costs a move or two later.
- Stars: ★★★ at par, ★★ within two moves of par, ★ for any solution. Hint shows the next move of an optimal solution from where you are.
- Keys: Z undo, R restart, H hint, Esc let go.

Progress, including every level you're partway through, is saved in your browser.

## How it's built

Plain HTML, CSS and JavaScript, with no build step and relative paths only.

- `solver.js` holds the rules (moves, capacity, haul limit) and a breadth-first solver.
- `tools/gen.js` makes the levels. It scrambles random solved yards backwards, keeps those whose exact par falls in each stage's band, and writes `levels.js`. It's seeded, so it's repeatable.
- `tools/gen-trains.js` makes the levels with several trains and writes `levels-trains.js`. It keeps only yards where a solver that rushes each train needs more moves than par.
- `tools/test.js` proves every level. It replays the stored solution, checks it's legal and exactly par long, and confirms by a fresh search that nothing shorter exists. Run it with `node tools/test.js`.
- `tools/game-test.js` plays `game.js` against a stand-in page to check saves, keyboard shortcuts and the win card. Run it with `node tools/game-test.js`.

## Verification

- All 36 levels pass `tools/test.js`.
- In headless Chromium with audio muted, at 390×844 touch: the first 21 levels solved by tapping, each at par. Also checked there: no horizontal scroll, a mid-level reload restores the moves, and undo, hint and the level menu work.
- At 1366×768 desktop: the first 4 levels solved the same way. At 844×390, sideways: everything fits on one screen.
- Trains in a row: seven of the 15 levels played to par in the browser at 390×844, 844×390 and 1366×768, with no page errors and nothing off the screen.
- Not tested: a real phone, and the sound effects by ear.

## AI assistance and Zach's role

Zach asked for an original shunting puzzle with solver-proven levels. Claude (Anthropic's coding agent) designed the rules, wrote the code, solver, level generator and tests, and ran the checks.

## Attribution

All art is drawn in code (CSS and inline SVG): each colour is its own kind of wagon, and the engine visibly pulls the cars out and pushes them in. Sounds are synthesized in the browser. There are no third-party assets.

## License

No license. All rights reserved; source is public to read.
