# snobbird

Two animated landing pages in TypeScript and Three.js.

- [snobbird](https://mahmodfaqe.github.io/snobbird/): a sulking ostrich in 3D whose eyes and head follow the pointer. START NOW opens a short game, and every item of the menu has a room of its own.
- [Veldrah](https://mahmodfaqe.github.io/snobbird/veldrah/): a tree in blossom over still water while the sky turns from night to day, with a story in four chapters.

The design follows a showreel by the design studio ARKKHE: the layout, the motion and the wording of the two opening views are theirs. The code, the 3D bird, the tree, the lettering and the pictures were made for this project, and so were the game, the rooms behind the menu and chapters two to four.

## The game

Things keep coming at the bird. Hold the pointer, a finger or the arrow keys on one until it pops, and let the hearts through. Three hits end the game. The fans it earns buy sweaters and extras in the shop. Everything is kept in the browser's own storage; nothing is sent anywhere.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

`npm run build` checks the types and writes the site to `dist/`. Every push to `main` publishes it to GitHub Pages.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/snobbird/main.ts` | First page: pointer, opening sequence, and what connects the rest |
| `src/snobbird/bird/` | The bird: shape, down, eyes, lids, sweater, extras, and the things that fly at it |
| `src/snobbird/performer.ts` | Turns pointer movement, pokes and scenes into poses |
| `src/snobbird/game/` | Rules, feathers and sounds of the game; `play.ts` runs it on the page |
| `src/snobbird/rooms.ts` | The rooms of the menu |
| `src/snobbird/closet.ts` | Birds, sweaters, extras and their prices |
| `src/snobbird/route.ts` | Rooms and games as steps in the browser's history, so that Back works |
| `404.html` | Shown by GitHub Pages for addresses that do not exist; holds the name of the repository in `<base>` |
| `src/shared/` | Pointer ring, picture quality for slow devices, small helpers |
| `src/veldrah/` | Second page; the later chapters are in `chapters.ts` |
| `src/veldrah/scene/` | Sky, water and tree |
| `scripts/sculpt.ts` | Rebuilds `public/bird.bin` after a change to the bird's shape: `npm run sculpt` |
| `scripts/lettering.ts` | Prints the paths of the VELDRAH title: `npm run lettering` |
| `studio/` | Repaints the still pictures; open `/studio/` in the dev server |

Fonts: Titan One, Nunito, Italiana and Cormorant Garamond, under the SIL Open Font License. The licences of the fonts and of Three.js are in `public/licenses.txt` and are published with the site.
