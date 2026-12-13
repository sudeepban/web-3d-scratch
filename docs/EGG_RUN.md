# Egg Run

A game for 1 to 8 players on the same Wi-Fi. Your flock looks after one giant egg on a climb through
floating islands that never ends and keeps getting harder. Everyone shares the egg, and if it breaks, the run is
over. The goal: beat your own record.

## Start it

```
npm run egg
```

Open the address it prints (port 8081) on the phones and tablets, and `http://localhost:8081/?tv` on a big
screen if you like. Flock & Knock has its own command and port, so both can run at once.

## How to play

- **Left thumb:** move. Walk into the egg to pick it up.
- **Big button:** hold it, then let go to dash into enemies. With the egg in your wings it becomes **Throw**, and helps
  you aim at friends. A bird runs along a bar while you hold, faster and faster: the further it got, the further and
  harder your dash, or the further your throw. Hold for more than a second and it hits the wall, and you are dizzy.
  However long the dash was, it is ready again just as soon. While you hold, arrows show where the dash ends and dots
  where the egg lands: green is a friend who will catch it, red with a cross is the abyss.
- **Small button:** your role's skill.
- The one with the egg is slow and cannot fight, so the others protect them.
- The egg is too heavy for the hop pads. Somebody hops over the gap first, then you throw it across.
- Red on the ground means: get out of there.
- Dash out of it in the last half second for a **perfect dodge**: your next bonk within 4 seconds does triple damage.
- No hearts left? You become a ghost chick. Scare enemies with **Boo**, and stay in the circle round the egg to come back.
- Nobody chooses the way. Some islands want the egg carried to a nest, others want it defended, thrown around,
  kept out of a stampede and so on. Now and then it is a boss. The line at the top says what to do.
- After most islands everybody chooses a power. Some let the flock vote for an egg power as well.
- Every tenth island is a hatching: bring the egg to the great nest and defend it. The bird that hatches stays
  with you and lays a new egg, and the flock votes for that egg's **super power**. Every later bird inherits all
  the super powers so far. Then the world changes, and everything gets a lot harder.
- There is one record for each level, shown in the lobby.
- Every run earns golden feathers, even a lost one. They open new roles and powers for good
  (kept in `egg/progress.json`; delete that file to start over).

On a keyboard: WASD or arrows, Space, and E for the skill.

## How it is made

- `shared/data.js` has every name, number and text. The tables below and the in-game Guide come from it.
  After changing it, run `npm run egg:tables`.
- `shared/sim.js` moves a bird, on the server and on your own screen alike. `shared/world.js` makes the islands.
- `server/run.js` has the rules, `server/islands.js` what happens on each kind of island, `server/family.js` the
  hatched birds and super powers, `server/enemies.js` the enemies and bosses. `server/caller.js` decides when The
  Bird speaks, `server/lines.js` what it says.
- `src/view.js` draws it, on top of Flock & Knock's view. Models: `blender/build_egg_assets.py`.
- `npm run egg:dev` serves a live-reloading version to this PC only. `ISLAND=14` starts a run at island 14,
  `ISLAND=45:stampede:big` at a big stampede (types: trail, guard, hunt, toss, hop, danger, crumble, harvest,
  stampede, boss, spring, market, hatch; sizes: small, medium, big, huge). Set `EGG_SAVE` to another file when
  testing, so that the family's records stay as they are.
- `tests/egg.test.js` plays whole runs on every level.

<!-- tables: made by npm run egg:tables, do not edit below -->

## Roles

Everyone picks one in the lobby. It decides your skill button.

| Role | Skill | What it does | Ready again |
|---|---|---|---|
| 🛡️ **Guardian** | Bubble | A bubble for 4.5 seconds: nothing inside can be hurt, not even the egg. | 16 s |
| 💚 **Mender** | Warm song | Heals the egg by 8, and every bird nearby by one heart. (The egg listens once every 8 seconds.) | 20 s |
| 💥 **Stomper** | Big stomp | Slams the ground: 4 damage to everything around, and sends it flying. | 10 s |
| 🌬️ **Scout** (opens at 3 feathers) | Tailwind | A gust does 3 damage to everything near you and blows it away, and the whole flock runs 40% faster for 5 seconds, even with the egg. | 12 s |
| 🪝 **Catcher** (opens at 9 feathers) | Come here! | The egg flies into your wings from up to 16 metres, even out of a thief's paws, and lands with a bump of 6 damage. If a bird is carrying it, it just goes bump. | 9 s |
| 🎵 **Singer** (opens at 22 feathers) | Lullaby | Every enemy nearby falls asleep for 4 seconds, and takes 30% more damage while it dreams. | 15 s |

## Bird powers

After an island, everyone picks one of three for their own bird. Taking the same one again makes it stronger. Some are only for one role, and make its skill better. Besides, everybody hits 8% harder for every island finished.

| Power | What it does, every time | Bonus at the last level | Kind | Levels |
|---|---|---|---|---|
| 🗡️ **Sharp beak** | Your dash does 2 more damage. | Every hit also bursts into everything around it. | Common | 5 |
| 🏹 **Long dash** | You dash 25% further. | Nothing can hurt you while you dash. | Common | 3 |
| ⏱️ **Quick feathers** | Your dash is ready 20% sooner. | Beating an enemy gives your dash straight back. | Common | 4 |
| 👟 **Swift feet** | You run 10% faster. | The egg no longer slows you down. | Common | 4 |
| 💪 **Strong wings** | The egg slows you down much less. |  | Common | 2 |
| 🎯 **Cannon arm** | Throw 25% further. Your throws do 4 damage where they land. | They land with a huge bang. | Common | 3 |
| ❤️ **Big heart** | Two more hearts. |  | Common | no limit |
| 🧤 **Soft wings** | Catching the egg heals it by 3, and you by half a heart. | A catch protects you and the birds near you for 2 seconds. | Common | 3 |
| 🤺 **Bodyguard** | 3 more damage while you are close to the egg. |  | Common | 4 |
| 🌵 **Prickly** | Enemies that hurt you take 5 damage. | So does every other enemy near you. | Common | 3 |
| 🧲 **Seed magnet** | Seeds and berries fly to you from far away, and seeds are sometimes worth double. |  | Common | 2 |
| 🔋 **Quick skill** | Your skill is ready 20% sooner. | Every enemy you beat makes it ready 1 second sooner. | Common | 4 |
| 🧶 **Extra fluff** | One in six blows bounces off you. |  | Common | 4 |
| 🍀 **Lucky peck** | One in eight of your hits does triple damage. |  | Common | 4 |
| 📣 **Cheerleader** | Friends near you do 25% more damage. |  | Common | 3 |
| 🌀 **Nimble wings** | Perfect dodges are easier: you can dash 0.15 seconds earlier. | A perfect dodge gives your dash straight back. | Common | 3 |
| 💃 **Fancy footwork** | A perfect dodge heals half a heart. |  | Common | 2 |
| ⚔️ **Counter-strike** | The bonk after a perfect dodge is even stronger: 4 times the damage, then 5, then 6. |  | Rare | 3 |
| 🧘 **Steady hold** | The bird on your bar waits 0.2 seconds longer at the end before it bumps its head. | It never bumps its head: at the end, you simply go. | Common | 3 |
| 🏁 **Head start** | Your bar starts 15% full, so quick taps are stronger. |  | Common | 3 |
| 🌟 **Golden end** | Let go in the golden end of your bar, and your dash does 50% more damage. |  | Rare | 3 |
| 🪃 **Slingshot** | A throw from the golden end of your bar does 6 damage to everything it flies over. |  | Rare | 2 |
| ⏩ **Double dash** | One more dash in a row. |  | Rare | 2 |
| 🔥 **Fire trail** | Your dash sets enemies on fire: 2 damage a second for 3 seconds. | Burning enemies explode when they are beaten. | Rare | 4 |
| ❄️ **Frost peck** | Your dash freezes enemies. Frozen enemies take double damage from everyone. |  | Rare | 3 |
| ⚡ **Chain spark** (opens at 13 feathers) | Your hits jump to 2 more enemies nearby. |  | Rare | 3 |
| 🪶 **Whirling feather** (opens at 6 feathers) | A feather circles you and cuts whatever it touches. | The feathers cut twice as deep. | Rare | 4 |
| 💣 **Boom beak** | Every third hit of your dash explodes for 6 damage. |  | Rare | 3 |
| 🫐 **Berry hunter** | Enemies you beat often drop a berry. A berry heals one heart. |  | Rare | 2 |
| 🍼 **Egg nurse** | Every 4 enemies you beat heal the egg by 3. |  | Rare | 3 |
| ☂️ **Umbrella wing** | The egg takes 15% less damage while you are close to it. |  | Rare | 3 |
| 😤 **Grudge** | After you are hurt, your next dash does triple damage. |  | Rare | 1 |
| 👻 **Friendly ghost** | As a ghost chick you do damage, and you come back twice as fast. |  | Rare | 1 |
| 🤝 **Team spirit** | Birds near you run and recharge 15% faster. |  | Rare | 2 |
| 🤹 **Egg and elbows** (opens at 27 feathers) | While you carry the egg, you bonk everything that touches you. |  | Legendary | 2 |
| 🌅 **Phoenix** (opens at 40 feathers) | Once per island, you bounce straight back instead of becoming a ghost. |  | Legendary | 1 |
| 🌩️ **Thunder wings** (opens at 48 feathers) | Using your skill also strikes 4 enemies with lightning. |  | Legendary | 2 |
| 🦖 **Big bird** (opens at 57 feathers) | You grow! Half as much damage again, and 2 more hearts. |  | Legendary | 2 |
| ☄️ **Comet dash** (opens at 68 feathers) | A comet lands wherever your dash ends: 10 damage. |  | Legendary | 2 |
| 🚀 **Feather rocket** | A dash from the golden end of your bar: nothing can hurt you on the way, and it ends with a bang of 8 damage. |  | Legendary | 2 |
| 💫 **Dizzy dodge** | A perfect dodge makes every enemy near you dizzy for 1 second, even a boss. |  | Legendary | 2 |
| 🔁 **Encore** (opens at 80 feathers) | Your skill happens twice. |  | Legendary | 1 |
| 🫧 **Bigger bubble** | Your bubble is 20% bigger and lasts 1 second longer. | Birds inside get half a heart back every second. | Common, only 🛡️ Guardian | 3 |
| 🎈 **Big pop** | When your bubble pops, it does 8 damage to everything around it. |  | Rare, only 🛡️ Guardian | 2 |
| 🎶 **Stronger song** | Your song heals the egg by 4 more and reaches 2 metres further. | It heals every bird by two hearts. | Common, only 💚 Mender | 3 |
| 🎺 **Wake-up song** | Your song brings ghost chicks near you straight back. |  | Rare, only 💚 Mender | 1 |
| 🌋 **Earthquake** | Your stomp does 3 more damage and reaches 25% further. | The ground shakes a second time, even wider. | Common, only 💥 Stomper | 3 |
| 🥴 **Shaky ground** | Whatever your stomp hits is dizzy for 1 second, even a boss. |  | Rare, only 💥 Stomper | 2 |
| 🍃 **Stronger wind** | Your wind is 10% faster and lasts 1 second longer. | The gust reaches twice as far and does 6 more damage. | Common, only 🌬️ Scout | 3 |
| 🪁 **Kite tail** | In your wind, everybody's dash is ready twice as fast. |  | Rare, only 🌬️ Scout | 1 |
| 🎣 **Longer line** | You can call the egg from 5 metres further, and it heals by 2 when it arrives. | It does 8 damage to everything on its way. | Common, only 🪝 Catcher | 3 |
| 🧨 **Grand catch** | The bump of the egg does 8 more damage. |  | Rare, only 🪝 Catcher | 2 |
| 🌙 **Deep sleep** | Enemies sleep 1 second longer, and your lullaby reaches 20% further. | Sleeping enemies take double damage. | Common, only 🎵 Singer | 3 |
| 🦇 **Nightmare** | Enemies that you sing to sleep take 2 damage a second. |  | Rare, only 🎵 Singer | 2 |

## Egg powers

The flock votes for these. When the egg hatches, the chick takes the elements along (they decide what it is), and the next egg keeps all the others.

| Power | What it does | Hatches into | How often |
|---|---|---|---|
| 🔥 **Ember egg** | Burns enemies close to it. Too hot to hold for long: pass it on within 7 seconds! | Dragon chick | up to 3× |
| 🧊 **Frost egg** | Enemies near it are slow. Whoever carries it slides. | Frost penguin | up to 3× |
| ⚡ **Thunder egg** | Every catch zaps the 3 nearest enemies. Keep throwing! | Thunderbird | up to 3× |
| 🏀 **Bouncy egg** (opens at 33 feathers) | Bounces when it lands and bonks enemies. Falling off the world does not hurt it. | Boing bird | up to 3× |
| 🪙 **Golden egg** | Twice as many seeds, but bandits love it. | Golden goose | up to 3× |
| 🌿 **Mossy egg** | Slowly heals itself, but it is heavy: throws are shorter. | Forest peacock | up to 3× |
| 🥚 **Thick shell** | 40 more health for the egg, and heals it by 40. |  | up to 999× |
| 🪞 **Mirror shell** | Blocks one hit completely, then needs 10 seconds to shine again. |  | up to 2× |
| 🧭 **Homing egg** (opens at 17 feathers) | Throws go further and find your friends by themselves. |  | once |
| 🌰 **Spiky egg** | Whoever hurts the egg takes 5 damage. |  | up to 3× |
| 🤗 **Cuddly egg** | Birds close to the egg get half a heart back every 6 seconds. |  | up to 3× |
| 📢 **Loud egg** | It shouts every 8 seconds and blows enemies away. |  | up to 3× |
| 🧣 **Cosy egg** | Ghost chicks come back twice as fast, and from further away. |  | up to 2× |

## Super powers

Every tenth island the egg hatches and the new bird lays another one. The flock votes for its super power. You never lose them: every later egg has them all, and every later bird inherits them.

| Super power | What it does | What later birds do with it | How often |
|---|---|---|---|
| ☀️ **Sun egg** | Every 5 seconds it bursts with light and burns everything near it. | Their pecks set enemies on fire. | up to 3× |
| 🌪️ **Storm egg** | Lightning strikes 4 enemies every 3 seconds, all by itself. | Their pecks jump on as lightning. | up to 3× |
| ⏳ **Time egg** | Every enemy is 25% slower. Bosses know how to resist. | Their pecks stop enemies for a moment. | up to 2× |
| 🐦‍🔥 **Phoenix egg** | Once per island, a breaking egg is born again with half its health, in a blast of fire. | Their pecks explode. | up to 3× |
| 🦕 **Dino egg** | Your hatched birds become giants that hit twice as hard. | They are giants. | up to 3× |
| 🪽 **Winged egg** | It weighs nothing: the carrier runs at full speed and more, and falling never hurts it. | They peck much faster. | up to 2× |
| 🐥 **Chick parade** | Two little chicks join you at once and peck whatever they see. | They peck two more enemies at a time. | up to 3× |
| 👑 **Royal egg** | Everybody does 50% more damage. | They do 50% more damage. | up to 3× |
| 💗 **Golden heart** | Everybody has 3 more hearts, and gets one back every 10 seconds near the egg. | They bring hearts to whoever needs them most. | up to 3× |
| 💎 **Diamond egg** | The egg takes 30% less damage from everything. | They knock enemies far away from the egg. | up to 3× |

## What can hatch

On every tenth island the egg hatches, and the bird stays with you for the rest of the run. Your strongest egg element decides what it is.

| Chick | What it does | From |
|---|---|---|
| 🐔 **Mighty Chicken** | Pecks very hard. Nobody knows why. | No element at all |
| 🐉 **Dragon chick** | Breathes fire over everything in front of it. | Ember egg |
| 🐧 **Frost penguin** | Freezes enemies, and slows Stormclaw down. | Frost egg |
| 🦅 **Thunderbird** | Lightning that jumps between 4 enemies. | Thunder egg |
| 🦘 **Boing bird** | Jumps high and lands on everybody. | Bouncy egg |
| 🪿 **Golden goose** | Honks at enemies and drops berries for you. | Golden egg |
| 🦚 **Forest peacock** | Heals the whole flock every few seconds. | Mossy egg |

## Enemies

Red on the ground always means: get out of there. Dash out at the very last moment for a perfect dodge: your next bonk within 4 seconds does triple damage.

| Enemy | What it does | How to beat it | Health | From island |
|---|---|---|---|---|
| 🐭 **Nibbler** | Scurries straight to the egg and nibbles it. | One bonk. Or knock it off the edge. | 2 | 1 |
| 🦔 **Spiker** | Puts its spikes up every few seconds. Ouch. | Wait until the spikes are down. | 5 | 2 |
| 🐦‍⬛ **Swooper** | Circles above, then swoops and knocks the egg out of your wings. | Step off the red line, then hit it while it is low. | 3 | 2 |
| 🐸 **Spitter** | Keeps its distance and lobs sticky bubbles. | Run at it. It is no good up close. | 4 | 2 |
| 🦝 **Bandit** | Steals the egg and runs away with it! | Any hit makes it drop the egg. | 5 | 3 |
| 🐏 **Ram** | Charges in a straight line and sends birds flying. | Dodge, then hit it while it is dizzy. | 9 | 6 |
| 🌩️ **Grumble** | A cross little cloud that drops lightning below itself. | Hit it between the lightning strikes. | 5 | 7 |
| 🪀 **Boinger** | Leaps at you on its spring. It does not hurt, but it bounces you high into the air, maybe right off the island! | Leave the red circle, then bonk it while it wobbles. | 4 | 4 |
| ⛏️ **Digger** | Tunnels under the egg and bursts out of the ground. | Move when the ground shakes, then bonk it. | 6 | 8 |

## Champions

Extra strong enemies: on danger trails, on hatching days, and everywhere once you are high enough.

| Kind | What is different |
|---|---|
| 🗻 **Giant** | Twice the size and three times the health. |
| 💨 **Speedy** | Moves and attacks much faster. |
| 🪖 **Armoured** | Every hit does 1 less damage, and it cannot be pushed. |
| ➗ **Splitting** | Bursts into three Nibblers when beaten. |

## Bosses

You meet one in every ten islands, and sometimes two later on. They are stronger every time. Stormclaw first shows up after island 10, and after island 20 they sometimes come together.

| Boss | Moves | How to win |
|---|---|---|
| 🦝 **Baron Von Bandit** | Charges along a red line. Throws bombs at everyone. Leaps onto the egg and runs off with it. Whistles for Nibblers. Stomps on everybody who stays too close (not on Chick). | Hit him while he is out of breath, then get away from his feet. If he has the egg, hit him until he drops it. On Eagle he sometimes only pretends to attack: watch whether he trembles. |
| 🦅 **Stormclaw** | Dives across the island. Rains sharp feathers. Beats up a wind that pushes you to the edge. Calls Swoopers and Grumbles. Stomps before it takes off again (not on Chick). | It can only be hit when it dives or lands to rest. Step back before it takes off. On Eagle it sometimes only pretends to attack: watch whether it trembles. |

## Islands

Nobody chooses: you never know what comes next. Each can be small, middle-sized, big or huge.

| Island | What you do | You get | From island |
|---|---|---|---|
| 🥾 **Trail** | Carry the egg to the nest at the far end. | A bird power | 1 |
| 🪺 **Last stand** | Keep the egg in the nest while they come from everywhere. | An egg power and a bird power | 2 |
| 🥊 **Bonk party** | Beat enough enemies before they get to the egg. | A bird power | 3 |
| 🤾 **Egg toss** | Throw the egg from bird to bird, again and again. Hold it too long or drop it, and you lose one. | A bird power | 3 |
| 🐇 **Runaway nest** | The nest keeps jumping to another island. Bring the egg to it every time. | An egg power and a bird power | 3 |
| 💀 **Danger trail** | A trail with a champion on it. Beat it to open the nest. | An egg power and a bird power, one of them rare | 5 |
| 🏃 **Crumbling trail** | The islands fall down behind you. Run for the nest! | A bird power | 4 |
| 🦹 **Egg robbery** | A gang of bandits has your egg! Find them, take it back, and bring it home to the first island. | An egg power and a bird power | 4 |
| ☀️ **Sunbeam** | The egg needs sunshine, but the sunbeam never stands still. Carry the egg along in it. | An egg power and a bird power | 3 |
| 🗿 **Magic stones** | Stand on a stone to make it glow. The glow fades, so split up: they must all glow at the same time. | A bird power | 4 |
| 🌻 **Seed rain** | It rains seeds! Grab as many as you can, and watch out for bandits. | A bird power | 4 |
| 🐏 **Stampede** | Herds of Rams thunder across. Carry the egg out of their way. | An egg power and a bird power | 5 |
| 👹 **Boss** | Beat the boss and look after the egg. | An egg power and a bird power, one of them rare | 5 |
| ♨️ **Warm spring** | No enemies. Heal the egg, toughen it, or train. | A rest | 4 |
| 🛖 **Market** | No enemies. Buy things together with the flock's seeds. | A rest | 4 |
| 🐣 **Hatching day** | Every tenth island. Bring the egg to the great nest and defend it until it hatches. | A new bird, a new egg, a super power and an epic bird power | 10 |

## Worlds

After every hatching the world changes and everything gets a lot harder. After the last one they come round again, two tricks at a time.

| World | Islands | What is different |
|---|---|---|
| 🌼 **Sunny meadows** | 1-10 | Nothing to worry about. Yet. |
| 🏜️ **Windy dunes** | 11-20 | Sudden gusts push everybody around. |
| ❄️ **Frozen peaks** | 21-30 | The ground is slippery. |
| 🍄 **Glowing night** | 31-40 | Many enemies are giant, speedy, armoured or splitting. |
| 🌋 **Fire mountains** | 41-50 | Hot rocks fall from the sky. |
| ⚡ **Storm crown** | 51-60 | Lightning strikes wherever you stand too long. |

## Warm spring and market

A market has three ordinary things and three grand ones. Seeds are precious, so save up together!

| Thing | What it does | Price |
|---|---|---|
| ♨️ **Warm bath** | Heals the egg by 40 and everybody completely. | Free at a spring |
| 🥚 **Harden the shell** | The egg can have 30 more health, and heals by 30. | Free at a spring |
| 🥋 **Training camp** | Everybody picks one extra bird power. | Free at a spring |
| 🍲 **Egg soup** | Heals the egg by 40. No eggs inside, promise. | 45 seeds |
| 🍰 **Seed cake** | Everybody gets all their hearts back. | 35 seeds |
| 📘 **Book of tricks** | Everybody picks one extra bird power. | 90 seeds |
| 🔮 **Egg charm** | Vote for one extra egg power. | 100 seeds |
| 🔔 **Lucky bell** | Better cards for the rest of the run. | 70 seeds |
| 🧰 **Treasure chest** | Everybody picks one extra bird power, and one of the three cards is always legendary. | 200 seeds |
| 🐲 **Dragon shell** | The egg can have 150 more health, and is completely healed. | 220 seeds |
| 🧺 **Spare egg** | If the egg breaks, a spare one takes its place with full health. Works once. | 280 seeds |
| 🎁 **Mystery bird** | A surprise bird hatches right here and stays with you for the rest of the run. | 320 seeds |
| 🌠 **Fallen star** | Vote for a super power right now, without hatching an egg. | 450 seeds |

## Difficulty

| Level | What it is like |
|---|---|
| 🐣 **Chick** | Gentle. Dashes and mushrooms stop at the edge, so nobody falls by accident, and bosses do not stomp. |
| 🐦 **Bird** | The normal way to play. |
| 🦅 **Eagle** | For flocks that have already hatched an egg. Or two. Bosses sometimes only pretend to attack. |

## Golden feathers

Every finished island earns one, a boss two more and a hatching three more. They open new things for good.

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
| 🦖 **Big bird** | Bird power | 57 |
| ☄️ **Comet dash** | Bird power | 68 |
| 🔁 **Encore** | Bird power | 80 |
