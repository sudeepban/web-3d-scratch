# Three family games

| Game | Start it | Port |
|---|---|---|
| **Flock & Knock**: a two-minute party game, everyone against everyone | `npm run play` | 8080 |
| **Egg Run**: a cooperative roguelike, carry one giant egg home together. See [docs/EGG_RUN.md](docs/EGG_RUN.md) | `npm run egg` | 8081 |
| **The Deep**: a cooperative diving game. Share your air, find pearls, save friends who pass out, build things from what each layer has to offer, go inside the submarine, vote on going deeper, watch out for the octopus, the eels, the anglerfish and the thief crab, and bring a lost baby whale home from the tenth layer | `npm run deep` | 8082 |

# Flock & Knock

A two-minute party game for 1–8 players on the same Wi-Fi. Everyone plays on their own phone or tablet, in the browser, with nothing to install.

Grab crystals, dash into other birds to make them drop theirs, and don't fall off the island. The leader wears the crown and loses more when hit. The best-placed person takes a trophy each round, and the first to three trophies wins the night. Computer birds fill the empty places; set them to Easy for small children.

## Play

```
npm install      # first time only
npm run play
```

Open the address it prints on this computer, then scan the QR code with each phone or tablet. The first time, Windows may ask whether Node.js can use the network: allow it on **private** networks, or other devices can't connect.

On Android phones, Chrome may ask to "connect to nearby devices" (or open its App Permissions). Allow it: that is how Chrome reaches a game on your own Wi-Fi.

Optional: open the game on a TV or laptop and choose "Use this as the shared big screen" for a view of the whole arena.

| | Touch | Keyboard |
|---|---|---|
| Move | Left thumb, anywhere on the left half | WASD / arrows |
| Dash | Right thumb, anywhere on the right half | Space / Shift |

- **Gold pads** throw you to the outer islets, where the 5-point crystals are. They don't grow back while you stand there.
- **Purple mushrooms** bounce you.
- **The vent** in the middle erupts every 20 seconds. Stand clear of the pink ring, then rush in.
- **A bubble** means a bird was just hit and can't be hit again yet.
- **Last place** finds double-value crystals (marked ×2).
- **From round two**, every round has a surprise: eruptions, gold rush, turbo dash, mega knock, treasure isles or ice.
- **The last 20 seconds** are worth double.

## Develop

| Command | What it does |
|---|---|
| `npm run dev` | Server with live reload, this computer only |
| `npm run deep:notes` | Shows the notes players wrote in The Deep that nobody has read yet |
| `npm run egg:dev`, `npm run deep:dev` | The same for Egg Run and The Deep |
| `npm run egg:tables` | Rewrite the tables in `docs/EGG_RUN.md` after editing `egg/shared/data.js` |
| `npm test` | Both games: physics, rules, whole rounds and runs, and play over WebSockets |
| `npm run arena` | Regenerate `shared/arena.json` after editing `shared/arena.js` |

The server (`server/`) owns the rules and runs at 30 Hz. The browser (`src/`) runs the same physics (`shared/sim.js`) to predict your own bird, so controls feel instant.

Models come from `blender/build_game_assets.py`, run inside Blender, which writes `public/models/game.glb` from the arena layout.

Useful URL options: `?debug` (exposes `window.__fk` and keeps running in background tabs), `?seat=2` (a second player in the same browser), `?tv` (big screen). Environment: `PORT`, `HOST`, `ROUND` (seconds).

The server is meant for a home network: anyone who can reach it can join and start rounds. Don't expose it to the internet.

`experiments/sky-island/` is an earlier demo, kept for reference.
