# Shuffle

A sliding picture puzzle for phones and desktops. Pick a picture, we scramble it, you slide it back together.

![The home screen in all five themes](img/screen-themes.png)

## Playing

- **Tap** any tile in line with the gap and the whole row or column slides at once.
- **Drag** a tile and it follows your finger. Let go a third of the way across, or flick it, to commit the move; drag it back to cancel.
- **Swipe** anywhere on the board to push a tile into the gap.
- **Keyboard:** arrow keys or WASD slide tiles, hold Shift to peek at the finished picture, H for a hint, N for numbers, Esc or P to pause.

Four grids: Easy 3×3, Classic 4×4, Hard 5×5 and Master 6×6. Every shuffle is guaranteed solvable.
Each puzzle gets a par computed from a real solution, and you earn up to three stars against it.
A hint points at the next move of a solution, and using one caps the stars at two.

Your game is saved as you play. Close the tab mid-puzzle and **Continue** picks up exactly where you left off.
The clock pauses when you switch away. Records keep your best time and moves for each grid, plus your daily streak.

![A game in progress in each theme](img/screen-play.png)

## Themes

| Theme | Look |
| --- | --- |
| **Midnight** | Dark glass, a soft pink glow, Bricolage Grotesque |
| **Paper** | Ink outlines and offset shadows on cream stock, Fraunces italic |
| **Arcade** | A yellow bezel, bevelled blocks and scanlines, Silkscreen |
| **Riso** | Blue ink with fluoro pink printed off-register, halftone dots, extra-wide Archivo |
| **Grove** | Clay and moss, pebble-shaped tiles, Young Serif |

Each theme has its own sounds (glass, wood, chiptune, boops, marimba) and its own confetti.
Sound and vibration can be switched off in Settings.

## Pictures

Photos come from Unsplash in five categories: nature, city, abstract, animals and space.
The **Originals** are eight illustrations drawn in code. They need no network, so the game falls back to them when a photo won't load.
You can also use one of your own photos. It's cropped to a square on your device and never uploaded.

![The desktop layout, with a hint showing](img/screen-desktop.png)

## Running it

There is no build step. The game is plain HTML, CSS and JavaScript modules, but it has to be served over HTTP because browsers refuse to load modules from `file://`.

```sh
npm install
npm start        # serves the folder on http://localhost:3000
npm test         # puzzle engine and solver tests
```

Any static host works, including GitHub Pages, and all paths are relative so it runs fine from a subfolder.
A service worker caches the app after the first visit, so it also works offline and can be installed to a home screen.

## Project layout

```
index.html            markup, icon sprite and dialogs
css/fonts.css         self-hosted fonts (see fonts/LICENSE.md)
css/app.css           layout and components, driven by theme tokens
css/themes.css        the five themes
js/main.js            screens, game flow, input and dialogs
js/engine.js          board model, moves and solvable shuffles
js/solver.js          optimal 3×3 solver and fast solver for larger grids (hints and par)
js/board.js           tile rendering, tap/drag/swipe, and the demo board on the home screen
js/images.js          photo catalogue, loading and upload cropping
js/art.js             the Originals artwork
js/audio.js           sound effects, synthesised with Web Audio
js/fx.js              confetti and vibration
js/storage.js         settings, saved game and records
sw.js                 offline cache
```

Made by [Hiren Sojitra](https://www.postnew.in/).
