# snobbird

Two animated landing pages in TypeScript and Three.js.

- [snobbird](https://mahmodfaqe.github.io/snobbird/): a sulking ostrich in 3D whose eyes and head follow the pointer and whose wings, usually folded, say the rest. START NOW opens a short game, and every item of the menu has a room of its own. On the runway the whole bird walks up in five outfits, and at dinner it eats with its own hands: pasta, shawarma, pizza, a burger, dolma and gelato.
- [Veldrah](https://mahmodfaqe.github.io/snobbird/veldrah/): a tree in blossom over still water while the sky turns from night to day, with a story in four chapters. The ashes ask for a name, and the fire takes it into the crown.

The design follows a showreel by the design studio ARKKHE: the layout, the motion and the wording of the two opening views are theirs. The code, the 3D bird, the tree, the lettering and the pictures were made for this project, and so were the game, the rooms behind the menu, the food, the sounds and chapters two to four.

## The game

Things keep coming at the bird. Hold the pointer, a finger or the arrow keys on one until it pops, but let the hearts and the food through. A look into the mirror slows time down, whatever is made of gold brings five times the fans, and twelve judgements charge the glare, which clears everything in sight (space bar, or the eye in the corner). Three hits end the game. The fans it earns buy sweaters, necklaces and other extras in the shop, and there are twenty-one medals to win. A rush lasts sixty seconds, which hits shorten and hearts and food make longer. Every third level sends a giant, which takes a long stare.

Everything that is judged or eaten, every medal and every mission counts towards the visitor's level. Three missions are open at a time and pay in fans. Fans also furnish the mansion, the room behind the bird; the better pieces are for sale from a certain level on, two birds of the flock wait for a level as well, and the gramophone plays a tune to dance to. In the drama club the bird makes a row of signs, which the visitor repeats on the buttons; every row is one sign longer than the last. Fan mail waits once a day and grows with every day in a row.

A pink box stands in a room of its own, and in it a jar of old jewellery. Once a day a wing goes in for nothing, after that for fans, and what it finds is up to chance: earrings, necklaces, bracelets, rings, a brooch, a clip. Nothing comes twice, the rarer pieces take longer, and the ribbon of the jar comes last. The bird wears all of it, one piece in each place, and the jury on the runway notices. There is no real money anywhere in the game.

A mention is a link with a friend's name and, after a first game, a number of fans to beat. The names stand behind the `#`, so they never reach a server, and it is the visitor who sends the link.

The search knows more than the rooms: a word such as dance, sneeze or sleep is an order for the bird, in English or in Kurdish. Every second dance is a halparke. At the turn of the year there are fireworks behind the bird and at Newroz a great fire; the words fireworks and newroz bring them on any other day. A question, with its question mark, gets an answer in the same language, and always the same one. Left alone for 45 seconds it falls asleep, and rubbing it back and forth makes it laugh.

## Languages

English, Kurdish (Sorani), Arabic, Turkish and Persian. A page opens in the language of the browser until the visitor picks another behind the globe; `?lang=ckb` at the end of an address asks for one as well. For Kurdish, Arabic and Persian the first page is mirrored, and numbers have the digits of the language. The Kurdish follows the orthography of the Ministry of Education of the Kurdistan Region.

The English texts stand in the pages and in the code, and `src/i18n/` has one book for each other language with the English text as the key. In the dev server the console names every text that a book lacks.

## As an app

Both pages can be installed from the browser and then open without a connection. The build writes `sw.js` with the list of all files; pages come from the network while there is one, so a new version shows at once. On iPhones the install button explains the way through Safari.

## Accounts

Without an account everything stays in the browser's own storage and nothing is sent anywhere. With one, fans, sweaters, furniture, medals, missions and dinners are the same on every device: Firebase Authentication knows who somebody is (e-mail and password, or Google), and Cloud Firestore keeps one document for each account. What two devices have done apart is added up, not overwritten. Every change that is sent carries a mark, by which a device finds out later whether it arrived, so that nothing counts twice when the answer gets lost.

The Firebase project behind this site is `snobbird-game`. Without the two values in `src/account/config.ts` the page offers no accounts. A copy of the site needs a project of its own:

1. In the Firebase console, create a project and add a web app to it.
2. Authentication: turn on the provider Email/Password.
3. Firestore Database: create a database in production mode, and under Rules publish the content of `firestore.rules`.
4. Put the project ID and the web API key into `src/account/config.ts`.
5. For the Google button, turn on the provider Google. In the Google Cloud console, under Credentials, open the web client that Firebase has made and add the address of the site to its authorized redirect URIs. Client ID and address go into `config.ts` as well; at any other address, the dev server included, the button stays away.

These values are meant to be public. A service account key must never get into this repository: it would open every document. The rules give each visitor nothing but the document with their own ID.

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
| `src/snobbird/bird/` | The bird: shape, down, eyes, lids, knitted sweater, arms and hands, legs, necklaces and other extras, food, and the things that fly at it |
| `src/snobbird/bird/traits.ts` | Moustache and brows for the gentlemen of the flock, a flower and pearls for the ladies |
| `src/snobbird/performer.ts` | Turns pointer movement, pokes and scenes into poses |
| `src/snobbird/gestures.ts`, `limb.ts` | What the wings can say, as wide as the window lets them, and the springs that take them from one gesture to the next |
| `src/snobbird/laugh.ts` | When each "ha" of the laugh falls, for the bill, the wings and the sound |
| `src/snobbird/game/` | Rules, feathers and sounds of the game; `play.ts` runs it on the page |
| `src/snobbird/rooms.ts` | The rooms of the menu |
| `src/snobbird/mimic.ts`, `oracle.ts` | The row of signs to copy, and the answers to questions |
| `src/snobbird/dinner.ts` | Serves a dish and lets the bird eat it; the food itself is in `bird/recipes.ts` |
| `src/snobbird/trove.ts`, `unboxing.ts` | What is in the mystery box and how often it comes out; the table, the box, and the wing that reaches into the jar |
| `src/snobbird/bird/trinkets.ts`, `jar.ts` | Models and materials of the jewellery; the jar, the gift box and the table |
| `src/snobbird/closet.ts` | Birds, sweaters, extras and their prices |
| `src/snobbird/dance.ts` | The tune, note by note, and its tempo, which the steps go by |
| `src/snobbird/mail.ts` | The daily fan mail |
| `src/snobbird/level.ts`, `missions.ts` | What counts towards the level, and what the missions ask for and pay |
| `src/snobbird/mansion.ts` | The furniture of the mansion, drawn as SVG, with prices and levels |
| `src/snobbird/mention.ts` | Writes and reads the links that mention a friend |
| `src/snobbird/jury.ts` | The marks the flock gives after the runway |
| `src/snobbird/festival.ts` | Fireworks at new year, the fire of Newroz |
| `src/snobbird/season.ts` | Snow, petals and leaves in the lobby, by the month |
| `src/snobbird/medals.ts`, `portrait.ts` | What the medals ask for, and the poster to save or share |
| `src/snobbird/route.ts` | Rooms and games as steps in the browser's history, so that Back works |
| `src/i18n/` | The languages: which one it is, the books, numbers, and the list to pick from |
| `src/account/` | Sign-in, storage, and the joining of two devices |
| `firestore.rules` | Who may read and write what is stored for the accounts |
| `src/app/` | Offline worker and install button |
| `404.html` | Shown by GitHub Pages for addresses that do not exist; holds the name of the repository in `<base>` |
| `src/shared/` | Pointer ring, picture quality for slow devices, small helpers |
| `src/veldrah/` | Second page; the later chapters are in `chapters.ts` |
| `src/veldrah/scene/` | Sky, water, tree and burning names |
| `src/veldrah/ambience.ts` | Wind, water, embers and crickets |
| `scripts/sculpt.ts` | Rebuilds `src/snobbird/bird/bird.bin` after a change to the bird's shape: `npm run sculpt` |
| `scripts/lettering.ts` | Prints the paths of the VELDRAH title: `npm run lettering` |
| `studio/` | Repaints the still pictures and the icons; open `/studio/` in the dev server |

Fonts: Titan One, Nunito, Italiana, Cormorant Garamond, Estedad and Noto Naskh Arabic, under the SIL Open Font License. Titan One has no capital I with a dot, which Turkish needs, so `dotted-i.woff2` adds that one letter. The licences of the fonts and of Three.js are in `public/licenses.txt` and are published with the site.
