# snobbird

Two animated landing pages in TypeScript and Three.js.

- [snobbird](https://mahmodfaqe.github.io/snobbird/): a sulking ostrich in 3D whose eyes and head follow the pointer. Poke it and it loses its patience.
- [Veldrah](https://mahmodfaqe.github.io/snobbird/veldrah/): a tree in blossom over still water while the sky turns from night to day.

The layout and motion follow a showreel by the design studio ARKKHE. The code, the 3D bird, the tree, the lettering and the pictures were made for this project; nothing was taken from the reel itself.

## Run it

```bash
npm install
npm run dev
```

`npm run build` checks the types and writes the site to `dist/`. Every push to `main` publishes it to GitHub Pages.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/snobbird/` | First page: menu, speech bubble, opening sequence |
| `src/snobbird/bird/` | The bird: shape, down, eyes, lids, sweater |
| `src/snobbird/performer.ts` | Turns pointer movement and pokes into poses |
| `src/veldrah/` | Second page |
| `src/veldrah/scene/` | Sky, water and tree |
| `scripts/sculpt.ts` | Rebuilds `public/bird.bin` after a change to the bird's shape: `npm run sculpt` |
| `scripts/lettering.ts` | Prints the paths of the VELDRAH title: `npm run lettering` |
| `studio/` | Repaints the still pictures; open `/studio/` in the dev server |

Fonts: Titan One, Nunito, Italiana and Cormorant Garamond, under the SIL Open Font License (`src/fonts/OFL.txt`).
