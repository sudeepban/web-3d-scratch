# Egg Run

A game for 1 to 8 players on the same Wi-Fi. Your flock carries one giant egg across eight floating
islands to the nest at the top. Everyone shares the egg, and if it breaks, the run is over.

## Start it

```
npm run egg
```

Open the address it prints (port 8081) on the phones and tablets, and `http://localhost:8081/?tv` on a big
screen if you like. Flock & Knock has its own command and port, so both can run at once.

## How to play

- **Left thumb:** move. Walk into the egg to pick it up.
- **Big button:** dash into enemies. With the egg in your wings it becomes **Throw**, and helps you aim at friends.
- **Small button:** your role's skill.
- The one with the egg is slow and cannot fight, so the others protect them.
- The egg is too heavy for the hop pads. Somebody hops over the gap first, then you throw it across.
- Red on the ground means: get out of there.
- No hearts left? You become a ghost chick. Scare enemies with **Boo**, and stay in the circle round the egg to come back.
- After each island you choose powers and vote on the way. Boss on islands 4 and 8.
- The egg's strongest element decides what hatches during the last fight.
- Every run earns golden feathers, even a lost one. They open new roles and powers for good
  (kept in `egg/progress.json`; delete that file to start over).

On a keyboard: WASD or arrows, Space, and E for the skill.

## How it is made

- `shared/data.js` has every name, number and text. The tables below and the in-game Guide come from it.
  After changing it, run `npm run egg:tables`.
- `shared/sim.js` moves a bird, on the server and on your own screen alike. `shared/world.js` makes the islands.
- `server/run.js` has the rules, `server/enemies.js` the enemies and bosses, `server/caller.js` The Bird's lines.
- `src/view.js` draws it, on top of Flock & Knock's view. Models: `blender/build_egg_assets.py`.
- `npm run egg:dev` serves a live-reloading version to this PC only. `ISLAND=4` starts a run at the Baron,
  `ISLAND=6:danger` at a danger trail (types: trail, guard, danger, spring, market).
- `tests/egg.test.js` plays whole runs on every level.

<!-- tables: made by npm run egg:tables, do not edit below -->

## Roles

Everyone picks one in the lobby. It decides your skill button.

| Role | Skill | What it does | Ready again |
|---|---|---|---|
| 🛡️ **Guardian** | Bubble | A bubble for 4.5 seconds: nothing inside can be hurt, not even the egg. | 16 s |
| 💚 **Mender** | Warm song | Heals the egg by 8, and every bird nearby by one heart. (The egg listens once every 8 seconds.) | 20 s |
| 💥 **Stomper** | Big stomp | Slams the ground: 4 damage to everything around, and sends it flying. | 10 s |
| 🌬️ **Scout** (opens at 3 feathers) | Tailwind | The whole flock runs 40% faster for 4 seconds, even with the egg. | 15 s |
| 🪝 **Catcher** (opens at 9 feathers) | Come here! | The egg flies into your wings from up to 16 metres, even out of a thief's paws. | 11 s |
| 🎵 **Singer** (opens at 22 feathers) | Lullaby | Every enemy nearby falls asleep for 3.5 seconds. | 17 s |

## Bird powers

After an island, everyone picks one of three for their own bird.

| Power | What it does | Kind | How often |
|---|---|---|---|
| 🗡️ **Sharp beak** | Your dash does 1 more damage. | Common | up to 3× |
| 🏹 **Long dash** | You dash 25% further. | Common | up to 2× |
| ⏱️ **Quick feathers** | Your dash is ready 20% sooner. | Common | up to 3× |
| 👟 **Swift feet** | You run 10% faster. | Common | up to 3× |
| 💪 **Strong wings** | The egg slows you down much less. | Common | up to 2× |
| 🎯 **Cannon arm** | Throw 30% further. Your throws do 3 damage where they land. | Common | up to 2× |
| ❤️ **Big heart** | Two more hearts. | Common | up to 3× |
| 🧤 **Soft wings** | Catching the egg heals it by 2, and you by half a heart. | Common | up to 2× |
| 🤺 **Bodyguard** | 2 more damage while you are close to the egg. | Common | up to 2× |
| 🌵 **Prickly** | Enemies that hurt you take 3 damage. | Common | up to 2× |
| 🧲 **Seed magnet** | Seeds and berries fly to you from far away, and seeds are sometimes worth double. | Common | up to 2× |
| 🔋 **Quick skill** | Your skill is ready 25% sooner. | Common | up to 3× |
| ⏩ **Double dash** | Two dashes in a row. | Rare | once |
| 🔥 **Fire trail** | Your dash sets enemies on fire: 1 damage a second for 3 seconds. | Rare | up to 2× |
| ❄️ **Frost peck** | Your dash freezes enemies. Frozen enemies take double damage from everyone. | Rare | up to 2× |
| ⚡ **Chain spark** (opens at 13 feathers) | Your hits jump to 2 more enemies nearby. | Rare | up to 2× |
| 🪶 **Whirling feather** (opens at 6 feathers) | A feather circles you and cuts whatever it touches. | Rare | up to 3× |
| 🫐 **Berry hunter** | Enemies you beat often drop a berry. A berry heals one heart. | Rare | up to 2× |
| 😤 **Grudge** | After you are hurt, your next dash does triple damage. | Rare | once |
| 👻 **Friendly ghost** | As a ghost chick you do damage, and you come back twice as fast. | Rare | once |
| 🤝 **Team spirit** | Birds near you run and recharge 15% faster. | Rare | up to 2× |
| 🤹 **Egg and elbows** (opens at 27 feathers) | While you carry the egg, you bonk everything that touches you. | Legendary | once |
| 🌅 **Phoenix** (opens at 40 feathers) | Once per island, you bounce straight back instead of becoming a ghost. | Legendary | once |
| 🌩️ **Thunder wings** (opens at 48 feathers) | Using your skill also strikes 4 enemies with lightning. | Legendary | once |

## Egg powers

The flock votes for these. They change the egg itself.

| Power | What it does | Hatches into | How often |
|---|---|---|---|
| 🔥 **Ember egg** | Burns enemies close to it. Too hot to hold for long: pass it on within 7 seconds! | Dragon chick | up to 3× |
| 🧊 **Frost egg** | Enemies near it are slow. Whoever carries it slides. | Frost penguin | up to 3× |
| ⚡ **Thunder egg** | Every catch zaps the 3 nearest enemies. Keep throwing! | Thunderbird | up to 3× |
| 🏀 **Bouncy egg** (opens at 33 feathers) | Bounces when it lands and bonks enemies. Falling off the world does not hurt it. | Boing bird | up to 3× |
| 🪙 **Golden egg** | Twice as many seeds, but bandits love it. | Golden goose | up to 3× |
| 🌿 **Mossy egg** | Slowly heals itself, but it is heavy: throws are shorter. | Forest peacock | up to 3× |
| 🥚 **Thick shell** | 30 more health for the egg, and heals it by 30. |  | up to 3× |
| 🪞 **Mirror shell** | Blocks one hit completely, then needs 10 seconds to shine again. |  | up to 2× |
| 🧭 **Homing egg** (opens at 17 feathers) | Throws go further and find your friends by themselves. |  | once |
| 🧣 **Cosy egg** | Ghost chicks come back twice as fast, and from further away. |  | up to 2× |

## What can hatch

At the final boss the egg hatches. Your strongest egg element decides into what.

| Chick | What it does | From |
|---|---|---|
| 🐔 **Mighty Chicken** | Pecks very hard. Nobody knows why. | No element at all |
| 🐉 **Dragon chick** | Breathes fire over everything in front of it. | Ember egg |
| 🐧 **Frost penguin** | Freezes enemies, and slows the boss down. | Frost egg |
| 🦅 **Thunderbird** | Lightning that jumps between 4 enemies. | Thunder egg |
| 🦘 **Boing bird** | Jumps high and lands on everybody. | Bouncy egg |
| 🪿 **Golden goose** | Honks at enemies and drops berries for you. | Golden egg |
| 🦚 **Forest peacock** | Heals the whole flock every few seconds. | Mossy egg |

## Enemies

Red on the ground always means: get out of there.

| Enemy | What it does | How to beat it | Health | From island |
|---|---|---|---|---|
| 🐭 **Nibbler** | Scurries straight to the egg and nibbles it. | One bonk. Or knock it off the edge. | 2 | 1 |
| 🦔 **Spiker** | Puts its spikes up every few seconds. Ouch. | Wait until the spikes are down. | 5 | 1 |
| 🐦‍⬛ **Swooper** | Circles above, then swoops and knocks the egg out of your wings. | Step off the red line, then hit it while it is low. | 3 | 2 |
| 🐸 **Spitter** | Keeps its distance and lobs sticky bubbles. | Run at it. It is no good up close. | 4 | 2 |
| 🦝 **Bandit** | Steals the egg and runs away with it! | Any hit makes it drop the egg. | 5 | 3 |
| 🐏 **Ram** | Charges in a straight line and sends birds flying. | Dodge, then hit it while it is dizzy. | 9 | 5 |
| 🌩️ **Grumble** | A cross little cloud that drops lightning below itself. | Hit it between the lightning strikes. | 5 | 5 |
| ⛏️ **Digger** | Tunnels under the egg and bursts out of the ground. | Move when the ground shakes, then bonk it. | 6 | 6 |

## Champions

Danger trails have one or two extra strong enemies.

| Kind | What is different |
|---|---|
| 🗻 **Giant** | Twice the size and three times the health. |
| 💨 **Speedy** | Moves and attacks much faster. |
| 🪖 **Armoured** | Every hit does 1 less damage, and it cannot be pushed. |
| ➗ **Splitting** | Bursts into three Nibblers when beaten. |

## Bosses

| Boss | Island | Moves | How to win |
|---|---|---|---|
| 🦝 **Baron Von Bandit** | 4 | Charges along a red line. Throws bombs at everyone. Leaps onto the egg and runs off with it. Whistles for Nibblers. | Hit him while he is out of breath. If he has the egg, hit him until he drops it. |
| 🦅 **Stormclaw** | 8 | Dives across the island. Rains sharp feathers. Beats up a wind that pushes you to the edge. Calls Swoopers and Grumbles. | It can only be hit when it dives or lands to rest. At half health, your egg hatches and joins in! |

## Islands

The flock votes on the way up.

| Island | What happens | Reward |
|---|---|---|
| 🥾 **Trail** | Carry the egg to the nest at the far end. | A bird power each |
| 🪺 **Last stand** | Keep the egg in the nest while they come from everywhere. | A bird power each, and an egg power |
| 💀 **Danger trail** | A trail with a champion on it. Beat it to open the nest. | A rare bird power each, and an egg power |
| ♨️ **Warm spring** | No enemies. Heal the egg, toughen it, or train. | Choose one gift |
| 🛖 **Market** | No enemies. Buy things together with the flock's seeds. | Spend your seeds |
| 👑 **Boss** | Beat the boss and look after the egg. | A rare bird power each, and an egg power |

## Warm spring and market

| Thing | What it does | Price |
|---|---|---|
| ♨️ **Warm bath** | Heals the egg by 40 and everybody completely. | Free at a spring |
| 🥚 **Harden the shell** | The egg can have 20 more health, and heals by 20. | Free at a spring |
| 🥋 **Training camp** | Everybody picks one extra bird power. | Free at a spring |
| 🍲 **Egg soup** | Heals the egg by 30. No eggs inside, promise. | 18 seeds |
| 🍰 **Seed cake** | Everybody gets all their hearts back. | 12 seeds |
| 📘 **Book of tricks** | Everybody picks one extra bird power. | 34 seeds |
| 🔮 **Egg charm** | Vote for one extra egg power. | 40 seeds |
| 🔔 **Lucky bell** | Better cards for the rest of the run. | 22 seeds |

## Difficulty

| Level | What it is like |
|---|---|
| 🐣 **Chick** | Gentle. Dashes and mushrooms stop at the edge, so nobody falls by accident. |
| 🐦 **Bird** | The normal way to play. |
| 🦅 **Eagle** | For flocks that have already hatched an egg. |

## Golden feathers

Every finished island earns one, a boss two more, win or lose. They open new things for good.

| Opens | What | Feathers |
|---|---|---|
| 🌬️ **Scout** | Role | 3 |
| 🪶 **Whirling feather** | Bird power | 6 |
| 🪝 **Catcher** | Role | 9 |
| ⚡ **Chain spark** | Bird power | 13 |
| 🧭 **Homing egg** | Egg power | 17 |
| 🎵 **Singer** | Role | 22 |
| 🤹 **Egg and elbows** | Bird power | 27 |
| 🏀 **Bouncy egg** | Egg power | 33 |
| 🌅 **Phoenix** | Bird power | 40 |
| 🌩️ **Thunder wings** | Bird power | 48 |
