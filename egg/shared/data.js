// Everything in Egg Run that has a name: the rules read their numbers from here, the screens their
// words, and docs/EGG_RUN.md its tables (npm run egg:tables). Change it here and it changes everywhere.

export const ROLES = {
  guardian: { icon: '🛡️', name: 'Guardian', skill: 'Bubble', cd: 16, text: 'A bubble for 4.5 seconds: nothing inside can be hurt, not even the egg.' },
  mender: { icon: '💚', name: 'Mender', skill: 'Warm song', cd: 20, text: 'Heals the egg by 8, and every bird nearby by one heart. (The egg listens once every 8 seconds.)' },
  stomper: { icon: '💥', name: 'Stomper', skill: 'Big stomp', cd: 10, text: 'Slams the ground: 4 damage to everything around, and sends it flying.' },
  scout: { icon: '🌬️', name: 'Scout', skill: 'Tailwind', cd: 12, text: 'A gust does 3 damage to everything near you and blows it away, and the whole flock runs 40% faster for 5 seconds, even with the egg.' },
  catcher: { icon: '🪝', name: 'Catcher', skill: 'Come here!', cd: 9, text: 'The egg flies into your wings from up to 16 metres, even out of a thief\'s paws, and lands with a bump of 6 damage. If a bird is carrying it, it just goes bump.' },
  singer: { icon: '🎵', name: 'Singer', skill: 'Lullaby', cd: 15, text: 'Every enemy nearby falls asleep for 4 seconds, and takes 30% more damage while it dreams.' },
};

// Bird powers: everyone picks their own after each island. The same one can be taken again, up to `max`
// levels, and some do something extra (`top`) at the last level.
export const PERKS = {
  beak: { icon: '🗡️', name: 'Sharp beak', rare: 0, max: 5, text: 'Your dash does 2 more damage.', top: 'Every hit also bursts into everything around it.' },
  reach: { icon: '🏹', name: 'Long dash', rare: 0, max: 3, text: 'You dash 25% further.', top: 'Nothing can hurt you while you dash.' },
  quick: { icon: '⏱️', name: 'Quick feathers', rare: 0, max: 4, text: 'Your dash is ready 20% sooner.', top: 'Beating an enemy gives your dash straight back.' },
  swift: { icon: '👟', name: 'Swift feet', rare: 0, max: 4, text: 'You run 10% faster.', top: 'The egg no longer slows you down.' },
  wings: { icon: '💪', name: 'Strong wings', rare: 0, max: 2, text: 'The egg slows you down much less.' },
  arm: { icon: '🎯', name: 'Cannon arm', rare: 0, max: 3, text: 'Throw 25% further. Your throws do 4 damage where they land.', top: 'They land with a huge bang.' },
  heart: { icon: '❤️', name: 'Big heart', rare: 0, max: 999, text: 'Two more hearts.' },
  hands: { icon: '🧤', name: 'Soft wings', rare: 0, max: 3, text: 'Catching the egg heals it by 3, and you by half a heart.', top: 'A catch protects you and the birds near you for 2 seconds.' },
  guard: { icon: '🤺', name: 'Bodyguard', rare: 0, max: 4, text: '3 more damage while you are close to the egg.' },
  thorns: { icon: '🌵', name: 'Prickly', rare: 0, max: 3, text: 'Enemies that hurt you take 5 damage.', top: 'So does every other enemy near you.' },
  magnet: { icon: '🧲', name: 'Seed magnet', rare: 0, max: 2, text: 'Seeds and berries fly to you from far away, and seeds are sometimes worth double.' },
  skill: { icon: '🔋', name: 'Quick skill', rare: 0, max: 4, text: 'Your skill is ready 20% sooner.', top: 'Every enemy you beat makes it ready 1 second sooner.' },
  fluff: { icon: '🧶', name: 'Extra fluff', rare: 0, max: 4, text: 'One in six blows bounces off you.' },
  lucky: { icon: '🍀', name: 'Lucky peck', rare: 0, max: 4, text: 'One in eight of your hits does triple damage.' },
  cheer: { icon: '📣', name: 'Cheerleader', rare: 0, max: 3, text: 'Friends near you do 25% more damage.' },
  nimble: { icon: '🌀', name: 'Nimble wings', rare: 0, max: 3, text: 'Perfect dodges are easier: you can dash 0.15 seconds earlier.', top: 'A perfect dodge gives your dash straight back.' },
  footwork: { icon: '💃', name: 'Fancy footwork', rare: 0, max: 2, text: 'A perfect dodge heals half a heart.' },
  counter: { icon: '⚔️', name: 'Counter-strike', rare: 1, max: 3, text: 'The bonk after a perfect dodge is even stronger: 4 times the damage, then 5, then 6.' },
  steady: { icon: '🧘', name: 'Steady hold', rare: 0, max: 3, text: 'The bird on your bar waits 0.2 seconds longer at the end before it bumps its head.', top: 'It never bumps its head: at the end, you simply go.' },
  starter: { icon: '🏁', name: 'Head start', rare: 0, max: 3, text: 'Your bar starts 15% full, so quick taps are stronger.' },
  golden: { icon: '🌟', name: 'Golden end', rare: 1, max: 3, text: 'Let go in the golden end of your bar, and your dash does 50% more damage.' },
  sling: { icon: '🪃', name: 'Slingshot', rare: 1, max: 2, text: 'A throw from the golden end of your bar does 6 damage to everything it flies over.' },
  double: { icon: '⏩', name: 'Double dash', rare: 1, max: 2, text: 'One more dash in a row.' },
  fire: { icon: '🔥', name: 'Fire trail', rare: 1, max: 4, text: 'Your dash sets enemies on fire: 2 damage a second for 3 seconds.', top: 'Burning enemies explode when they are beaten.' },
  frost: { icon: '❄️', name: 'Frost peck', rare: 1, max: 3, text: 'Your dash freezes enemies. Frozen enemies take double damage from everyone.' },
  chain: { icon: '⚡', name: 'Chain spark', rare: 1, max: 3, text: 'Your hits jump to 2 more enemies nearby.' },
  orbit: { icon: '🪶', name: 'Whirling feather', rare: 1, max: 4, text: 'A feather circles you and cuts whatever it touches.', top: 'The feathers cut twice as deep.' },
  boomer: { icon: '💣', name: 'Boom beak', rare: 1, max: 3, text: 'Every third hit of your dash explodes for 6 damage.' },
  berry: { icon: '🫐', name: 'Berry hunter', rare: 1, max: 2, text: 'Enemies you beat often drop a berry. A berry heals one heart.' },
  nurse: { icon: '🍼', name: 'Egg nurse', rare: 1, max: 3, text: 'Every 4 enemies you beat heal the egg by 3.' },
  shelter: { icon: '☂️', name: 'Umbrella wing', rare: 1, max: 3, text: 'The egg takes 15% less damage while you are close to it.' },
  revenge: { icon: '😤', name: 'Grudge', rare: 1, max: 1, text: 'After you are hurt, your next dash does triple damage.' },
  spirit: { icon: '👻', name: 'Friendly ghost', rare: 1, max: 1, text: 'As a ghost chick you do damage, and you come back twice as fast.' },
  team: { icon: '🤝', name: 'Team spirit', rare: 1, max: 2, text: 'Birds near you run and recharge 15% faster.' },
  juggle: { icon: '🤹', name: 'Egg and elbows', rare: 2, max: 2, text: 'While you carry the egg, you bonk everything that touches you.' },
  phoenix: { icon: '🌅', name: 'Phoenix', rare: 2, max: 1, text: 'Once per island, you bounce straight back instead of becoming a ghost.' },
  storm: { icon: '🌩️', name: 'Thunder wings', rare: 2, max: 2, text: 'Using your skill also strikes 4 enemies with lightning.' },
  big: { icon: '🦖', name: 'Big bird', rare: 2, max: 2, text: 'You grow! Half as much damage again, and 2 more hearts.' },
  comet: { icon: '☄️', name: 'Comet dash', rare: 2, max: 2, text: 'A comet lands wherever your dash ends: 10 damage.' },
  rocket: { icon: '🚀', name: 'Feather rocket', rare: 2, max: 2, text: 'A dash from the golden end of your bar: nothing can hurt you on the way, and it ends with a bang of 8 damage.' },
  dizzy: { icon: '💫', name: 'Dizzy dodge', rare: 2, max: 2, text: 'A perfect dodge makes every enemy near you dizzy for 1 second, even a boss.' },
  encore: { icon: '🔁', name: 'Encore', rare: 2, max: 1, text: 'Your skill happens twice.' },
  // two for every role's own skill; only birds with that role are offered them
  bubble: { icon: '🫧', name: 'Bigger bubble', role: 'guardian', rare: 0, max: 3, text: 'Your bubble is 20% bigger and lasts 1 second longer.', top: 'Birds inside get half a heart back every second.' },
  pop: { icon: '🎈', name: 'Big pop', role: 'guardian', rare: 1, max: 2, text: 'When your bubble pops, it does 8 damage to everything around it.' },
  song: { icon: '🎶', name: 'Stronger song', role: 'mender', rare: 0, max: 3, text: 'Your song heals the egg by 4 more and reaches 2 metres further.', top: 'It heals every bird by two hearts.' },
  rally: { icon: '🎺', name: 'Wake-up song', role: 'mender', rare: 1, max: 1, text: 'Your song brings ghost chicks near you straight back.' },
  quake: { icon: '🌋', name: 'Earthquake', role: 'stomper', rare: 0, max: 3, text: 'Your stomp does 3 more damage and reaches 25% further.', top: 'The ground shakes a second time, even wider.' },
  daze: { icon: '🥴', name: 'Shaky ground', role: 'stomper', rare: 1, max: 2, text: 'Whatever your stomp hits is dizzy for 1 second, even a boss.' },
  gale: { icon: '🍃', name: 'Stronger wind', role: 'scout', rare: 0, max: 3, text: 'Your wind is 10% faster and lasts 1 second longer.', top: 'The gust reaches twice as far and does 6 more damage.' },
  kite: { icon: '🪁', name: 'Kite tail', role: 'scout', rare: 1, max: 1, text: 'In your wind, everybody\'s dash is ready twice as fast.' },
  line: { icon: '🎣', name: 'Longer line', role: 'catcher', rare: 0, max: 3, text: 'You can call the egg from 5 metres further, and it heals by 2 when it arrives.', top: 'It does 8 damage to everything on its way.' },
  grand: { icon: '🧨', name: 'Grand catch', role: 'catcher', rare: 1, max: 2, text: 'The bump of the egg does 8 more damage.' },
  lull: { icon: '🌙', name: 'Deep sleep', role: 'singer', rare: 0, max: 3, text: 'Enemies sleep 1 second longer, and your lullaby reaches 20% further.', top: 'Sleeping enemies take double damage.' },
  mare: { icon: '🦇', name: 'Nightmare', role: 'singer', rare: 1, max: 2, text: 'Enemies that you sing to sleep take 2 damage a second.' },
};
export const RARITY = ['Common', 'Rare', 'Legendary'];

// Egg powers: the flock votes. The first six are elements; the strongest one decides what hatches. When the
// egg hatches the chick takes the elements along; the new egg keeps all the others.
export const EGG_POWERS = {
  ember: { icon: '🔥', name: 'Ember egg', element: true, color: '#ff6a3c', max: 3, text: 'Burns enemies close to it. Too hot to hold for long: pass it on within 7 seconds!' },
  frost: { icon: '🧊', name: 'Frost egg', element: true, color: '#7fd8ff', max: 3, text: 'Enemies near it are slow. Whoever carries it slides.' },
  thunder: { icon: '⚡', name: 'Thunder egg', element: true, color: '#ffe14d', max: 3, text: 'Every catch zaps the 3 nearest enemies. Keep throwing!' },
  bouncy: { icon: '🏀', name: 'Bouncy egg', element: true, color: '#ff8fd0', max: 3, text: 'Bounces when it lands and bonks enemies. Falling off the world does not hurt it.' },
  golden: { icon: '🪙', name: 'Golden egg', element: true, color: '#ffc928', max: 3, text: 'Twice as many seeds, but bandits love it.' },
  mossy: { icon: '🌿', name: 'Mossy egg', element: true, color: '#7cc653', max: 3, text: 'Slowly heals itself, but it is heavy: throws are shorter.' },
  shell: { icon: '🥚', name: 'Thick shell', color: '#ffffff', max: 999, text: '40 more health for the egg, and heals it by 40.' },
  mirror: { icon: '🪞', name: 'Mirror shell', color: '#d9e6ff', max: 2, text: 'Blocks one hit completely, then needs 10 seconds to shine again.' },
  homing: { icon: '🧭', name: 'Homing egg', color: '#b99bff', max: 1, text: 'Throws go further and find your friends by themselves.' },
  spiky: { icon: '🌰', name: 'Spiky egg', color: '#d9a066', max: 3, text: 'Whoever hurts the egg takes 5 damage.' },
  cuddle: { icon: '🤗', name: 'Cuddly egg', color: '#ffb3c8', max: 3, text: 'Birds close to the egg get half a heart back every 6 seconds.' },
  loud: { icon: '📢', name: 'Loud egg', color: '#ffd9a0', max: 3, text: 'It shouts every 8 seconds and blows enemies away.' },
  cosy: { icon: '🧣', name: 'Cosy egg', color: '#ffb08a', max: 2, text: 'Ghost chicks come back twice as fast, and from further away.' },
};
// Super powers: every tenth island the egg hatches, the chick lays a new one, and the flock votes for one of
// these. They are never lost: every later egg has all of them, and every chick inherits (`bird`) all that were
// chosen before it hatched.
export const SUPERS = {
  sun: { icon: '☀️', name: 'Sun egg', color: '#ffd23c', max: 3, text: 'Every 5 seconds it bursts with light and burns everything near it.', bird: 'Their pecks set enemies on fire.' },
  storm: { icon: '🌪️', name: 'Storm egg', color: '#9fb8ff', max: 3, text: 'Lightning strikes 4 enemies every 3 seconds, all by itself.', bird: 'Their pecks jump on as lightning.' },
  time: { icon: '⏳', name: 'Time egg', color: '#c9a6ff', max: 2, text: 'Every enemy is 25% slower. Bosses know how to resist.', bird: 'Their pecks stop enemies for a moment.' },
  rebirth: { icon: '🐦‍🔥', name: 'Phoenix egg', color: '#ff7a3c', max: 3, text: 'Once per island, a breaking egg is born again with half its health, in a blast of fire.', bird: 'Their pecks explode.' },
  dino: { icon: '🦕', name: 'Dino egg', color: '#7cd07a', max: 3, text: 'Your hatched birds become giants that hit twice as hard.', bird: 'They are giants.' },
  winged: { icon: '🪽', name: 'Winged egg', color: '#f2fbff', max: 2, text: 'It weighs nothing: the carrier runs at full speed and more, and falling never hurts it.', bird: 'They peck much faster.' },
  parade: { icon: '🐥', name: 'Chick parade', color: '#ffe98a', max: 3, text: 'Two little chicks join you at once and peck whatever they see.', bird: 'They peck two more enemies at a time.' },
  royal: { icon: '👑', name: 'Royal egg', color: '#ffc928', max: 3, text: 'Everybody does 50% more damage.', bird: 'They do 50% more damage.' },
  gold: { icon: '💗', name: 'Golden heart', color: '#ff8fb8', max: 3, text: 'Everybody has 3 more hearts, and gets one back every 10 seconds near the egg.', bird: 'They bring hearts to whoever needs them most.' },
  diamond: { icon: '💎', name: 'Diamond egg', color: '#8fe9ff', max: 3, text: 'The egg takes 30% less damage from everything.', bird: 'They knock enemies far away from the egg.' },
};
export const HATCHLINGS = {
  none: { icon: '🐔', name: 'Mighty Chicken', text: 'Pecks very hard. Nobody knows why.' },
  ember: { icon: '🐉', name: 'Dragon chick', text: 'Breathes fire over everything in front of it.' },
  frost: { icon: '🐧', name: 'Frost penguin', text: 'Freezes enemies, and slows Stormclaw down.' },
  thunder: { icon: '🦅', name: 'Thunderbird', text: 'Lightning that jumps between 4 enemies.' },
  bouncy: { icon: '🦘', name: 'Boing bird', text: 'Jumps high and lands on everybody.' },
  golden: { icon: '🪿', name: 'Golden goose', text: 'Honks at enemies and drops berries for you.' },
  mossy: { icon: '🦚', name: 'Forest peacock', text: 'Heals the whole flock every few seconds.' },
};

// hp, speed, size; `cost` is how much of an island's enemy budget one uses, `from` the first island it appears on.
export const ENEMIES = {
  nibbler: { icon: '🐭', name: 'Nibbler', hp: 2, speed: 4.6, r: 0.5, cost: 1, from: 1, egg: 2, does: 'Scurries straight to the egg and nibbles it.', beat: 'One bonk. Or knock it off the edge.' },
  hedgehog: { icon: '🦔', name: 'Spiker', hp: 5, speed: 2.6, r: 0.75, cost: 2, from: 2, egg: 3, does: 'Puts its spikes up every few seconds. Ouch.', beat: 'Wait until the spikes are down.' },
  crow: { icon: '🐦‍⬛', name: 'Swooper', hp: 3, speed: 5, r: 0.6, cost: 2, from: 2, egg: 3, fly: true, does: 'Circles above, then swoops and knocks the egg out of your wings.', beat: 'Step off the red line, then hit it while it is low.' },
  frog: { icon: '🐸', name: 'Spitter', hp: 4, speed: 3.2, r: 0.7, cost: 2, from: 2, egg: 4, does: 'Keeps its distance and lobs sticky bubbles.', beat: 'Run at it. It is no good up close.' },
  bandit: { icon: '🦝', name: 'Bandit', hp: 5, speed: 5, r: 0.7, cost: 3, from: 3, egg: 1, does: 'Steals the egg and runs away with it!', beat: 'Any hit makes it drop the egg.' },
  ram: { icon: '🐏', name: 'Ram', hp: 9, speed: 2.6, r: 0.95, cost: 4, from: 6, egg: 5, does: 'Charges in a straight line and sends birds flying.', beat: 'Dodge, then hit it while it is dizzy.' },
  cloud: { icon: '🌩️', name: 'Grumble', hp: 5, speed: 2.4, r: 0.85, cost: 3, from: 7, egg: 5, fly: true, does: 'A cross little cloud that drops lightning below itself.', beat: 'Hit it between the lightning strikes.' },
  boinger: { icon: '🪀', name: 'Boinger', hp: 4, speed: 3.4, r: 0.7, cost: 2, from: 4, egg: 2, does: 'Leaps at you on its spring. It does not hurt, but it bounces you high into the air, maybe right off the island!', beat: 'Leave the red circle, then bonk it while it wobbles.' },
  mole: { icon: '⛏️', name: 'Digger', hp: 6, speed: 4, r: 0.7, cost: 3, from: 8, egg: 4, does: 'Tunnels under the egg and bursts out of the ground.', beat: 'Move when the ground shakes, then bonk it.' },
};
export const AFFIXES = {
  giant: { icon: '🗻', name: 'Giant', text: 'Twice the size and three times the health.' },
  speedy: { icon: '💨', name: 'Speedy', text: 'Moves and attacks much faster.' },
  armoured: { icon: '🪖', name: 'Armoured', text: 'Every hit does 1 less damage, and it cannot be pushed.' },
  splitting: { icon: '➗', name: 'Splitting', text: 'Bursts into three Nibblers when beaten.' },
};
export const BOSSES = {
  baron: {
    icon: '🦝', name: 'Baron Von Bandit', hp: 150, r: 1.7, does: 'The king of egg thieves.',
    moves: ['Charges along a red line', 'Throws bombs at everyone', 'Leaps onto the egg and runs off with it', 'Whistles for Nibblers', 'Stomps on everybody who stays too close (not on Chick)'], beat: 'Hit him while he is out of breath, then get away from his feet. If he has the egg, hit him until he drops it. On Eagle he sometimes only pretends to attack: watch whether he trembles.',
  },
  stormclaw: {
    icon: '🦅', name: 'Stormclaw', hp: 190, r: 2, does: 'The eagle at the top of the world, who wants your egg.',
    moves: ['Dives across the island', 'Rains sharp feathers', 'Beats up a wind that pushes you to the edge', 'Calls Swoopers and Grumbles', 'Stomps before it takes off again (not on Chick)'], beat: 'It can only be hit when it dives or lands to rest. Step back before it takes off. On Eagle it sometimes only pretends to attack: watch whether it trembles.',
  },
};

// What there is to do. `from` is the first island it can turn up on, `egg` means the flock also votes for an
// egg power afterwards, `rest` that nobody attacks. `goal` is the line at the top of the screen.
export const ISLANDS = {
  trail: { icon: '🥾', name: 'Trail', from: 1, goal: 'Carry the egg to the nest', text: 'Carry the egg to the nest at the far end.' },
  guard: { icon: '🪺', name: 'Last stand', from: 2, egg: true, goal: 'Keep the egg in the nest', text: 'Keep the egg in the nest while they come from everywhere.' },
  hunt: { icon: '🥊', name: 'Bonk party', from: 3, goal: 'Beat them all', text: 'Beat enough enemies before they get to the egg.' },
  toss: { icon: '🤾', name: 'Egg toss', from: 3, goal: 'Throw the egg to each other', text: 'Throw the egg from bird to bird, again and again. Hold it too long or drop it, and you lose one.' },
  hop: { icon: '🐇', name: 'Runaway nest', from: 3, egg: true, goal: 'Follow the nest', text: 'The nest keeps jumping to another island. Bring the egg to it every time.' },
  danger: { icon: '💀', name: 'Danger trail', from: 5, egg: true, rare: true, goal: 'Beat the champion, then bring the egg home', text: 'A trail with a champion on it. Beat it to open the nest.' },
  crumble: { icon: '🏃', name: 'Crumbling trail', from: 4, goal: 'Run! The islands are falling', text: 'The islands fall down behind you. Run for the nest!' },
  heist: { icon: '🦹', name: 'Egg robbery', from: 4, egg: true, goal: 'Get the egg back', text: 'A gang of bandits has your egg! Find them, take it back, and bring it home to the first island.' },
  sunbeam: { icon: '☀️', name: 'Sunbeam', from: 3, egg: true, goal: 'Keep the egg in the sunbeam', text: 'The egg needs sunshine, but the sunbeam never stands still. Carry the egg along in it.' },
  stones: { icon: '🗿', name: 'Magic stones', from: 4, goal: 'Make all the stones glow at once', text: 'Stand on a stone to make it glow. The glow fades, so split up: they must all glow at the same time.' },
  harvest: { icon: '🌻', name: 'Seed rain', from: 4, goal: 'Catch the seeds', text: 'It rains seeds! Grab as many as you can, and watch out for bandits.' },
  stampede: { icon: '🐏', name: 'Stampede', from: 5, egg: true, goal: 'Stay out of the red lanes', text: 'Herds of Rams thunder across. Carry the egg out of their way.' },
  boss: { icon: '👹', name: 'Boss', from: 5, egg: true, rare: true, goal: 'Beat the boss, protect the egg', text: 'Beat the boss and look after the egg.' },
  spring: { icon: '♨️', name: 'Warm spring', from: 4, rest: true, goal: '', text: 'No enemies. Heal the egg, toughen it, or train.' },
  market: { icon: '🛖', name: 'Market', from: 4, rest: true, goal: '', text: 'No enemies. Buy things together with the flock\'s seeds.' },
  hatch: { icon: '🐣', name: 'Hatching day', from: 10, goal: 'Bring the egg to the great nest', text: 'Every tenth island. Bring the egg to the great nest and defend it until it hatches.' },
};
export const SIZES = { small: 'Small', medium: 'Middle-sized', big: 'Big', huge: 'HUGE' };
// Ten islands each. `twist` is what makes a biome harder than the one before, apart from stronger enemies.
export const BIOMES = [
  { icon: '🌼', name: 'Sunny meadows', twist: '', text: 'Nothing to worry about. Yet.', sky: '#62b8ff', ground: '#8fd45f', prop: 'Tree' },
  { icon: '🏜️', name: 'Windy dunes', twist: 'wind', text: 'Sudden gusts push everybody around.', sky: '#ffb877', ground: '#ecc27a', prop: 'Cactus' },
  { icon: '❄️', name: 'Frozen peaks', twist: 'ice', text: 'The ground is slippery.', sky: '#a9d8f5', ground: '#e4f1fa', prop: 'SnowPine' },
  { icon: '🍄', name: 'Glowing night', twist: 'mutant', text: 'Many enemies are giant, speedy, armoured or splitting.', sky: '#2c2a66', ground: '#4b7d90', prop: 'GlowShroom' },
  { icon: '🌋', name: 'Fire mountains', twist: 'rocks', text: 'Hot rocks fall from the sky.', sky: '#c9643f', ground: '#a09aa0', prop: 'Charred' },
  { icon: '⚡', name: 'Storm crown', twist: 'bolts', text: 'Lightning strikes wherever you stand too long.', sky: '#3c3f7c', ground: '#8d84cc', prop: 'SkyCrystal' },
];
export const GIFTS = {
  warm: { icon: '♨️', name: 'Warm bath', text: 'Heals the egg by 40 and everybody completely.' },
  tough: { icon: '🥚', name: 'Harden the shell', text: 'The egg can have 30 more health, and heals by 30.' },
  train: { icon: '🥋', name: 'Training camp', text: 'Everybody picks one extra bird power.' },
};
// `grand` ones are worth saving up for. A market has three of each.
export const GOODS = {
  soup: { icon: '🍲', name: 'Egg soup', price: 45, text: 'Heals the egg by 40. No eggs inside, promise.' },
  cake: { icon: '🍰', name: 'Seed cake', price: 35, text: 'Everybody gets all their hearts back.' },
  book: { icon: '📘', name: 'Book of tricks', price: 90, text: 'Everybody picks one extra bird power.' },
  charm: { icon: '🔮', name: 'Egg charm', price: 100, text: 'Vote for one extra egg power.' },
  bell: { icon: '🔔', name: 'Lucky bell', price: 70, text: 'Better cards for the rest of the run.' },
  chest: { icon: '🧰', name: 'Treasure chest', price: 200, grand: true, text: 'Everybody picks one extra bird power, and one of the three cards is always legendary.' },
  dragon: { icon: '🐲', name: 'Dragon shell', price: 220, grand: true, text: 'The egg can have 150 more health, and is completely healed.' },
  spare: { icon: '🧺', name: 'Spare egg', price: 280, grand: true, text: 'If the egg breaks, a spare one takes its place with full health. Works once.' },
  mystery: { icon: '🎁', name: 'Mystery bird', price: 320, grand: true, text: 'A surprise bird hatches right here and stays with you for the rest of the run.' },
  star: { icon: '🌠', name: 'Fallen star', price: 450, grand: true, text: 'Vote for a super power right now, without hatching an egg.' },
};

export const LEVELS = {
  chick: { icon: '🐣', name: 'Chick', hurt: 0.45, foes: 0.65, boss: 0.5, rest: 1.6, hearts: 2, guard: true, calm: true, text: 'Gentle. Dashes and mushrooms stop at the edge, so nobody falls by accident, and bosses do not stomp.' },
  bird: { icon: '🐦', name: 'Bird', hurt: 1, foes: 1, boss: 1, rest: 1, hearts: 0, guard: false, text: 'The normal way to play.' },
  eagle: { icon: '🦅', name: 'Eagle', hurt: 1.6, foes: 1.7, boss: 1.3, rest: 0.9, hearts: 0, guard: false, fake: 0.25, text: 'For flocks that have already hatched an egg. Or two. Bosses sometimes only pretend to attack.' },
  // A secret: no button with a name, and not in the guide. `mean` is the chance that any enemy has something extra, from the first island on.
  hawk: { icon: '🔱', name: 'Supreme Hawk', hurt: 2.4, foes: 2.4, boss: 2, rest: 0.7, hearts: -2, guard: false, speed: 1.2, mean: 0.35, fake: 0.4, secret: true, text: 'You found it. 3 hearts, and so many fast, mean enemies. You will need those perfect dodges. Nobody will blame you for going back.' },
};
// Every run earns golden feathers: one per island finished, 2 more for a boss, 3 more for a hatching. They are never spent.
export const UNLOCKS = [
  { at: 3, kind: 'role', id: 'scout' }, { at: 6, kind: 'perk', id: 'orbit' }, { at: 9, kind: 'role', id: 'catcher' }, { at: 13, kind: 'perk', id: 'chain' }, { at: 17, kind: 'egg', id: 'homing' },
  { at: 22, kind: 'role', id: 'singer' }, { at: 27, kind: 'perk', id: 'juggle' }, { at: 33, kind: 'egg', id: 'bouncy' }, { at: 40, kind: 'perk', id: 'phoenix' }, { at: 48, kind: 'perk', id: 'storm' },
  { at: 57, kind: 'perk', id: 'big' }, { at: 68, kind: 'perk', id: 'comet' }, { at: 80, kind: 'perk', id: 'encore' },
];
export const thing = ({ kind, id }) => ({ role: ROLES, perk: PERKS, egg: EGG_POWERS })[kind][id];
export const isOpen = (kind, id, feathers) => { const u = UNLOCKS.find((x) => x.kind === kind && x.id === id); return !u || feathers >= u.at; };

export const HEARTS = 5, EGG_HP = 100, CLEAR_HEAL = 10;

// --- how it gets harder, and how the flock keeps up ---
export const TEN = 10;
/** 0 for islands 1-10, 1 for 11-20, and so on. */
export const ageOf = (n) => Math.floor((Math.max(1, n) - 1) / TEN);
/** After the last biome they come round again, without the meadows. */
export const biomeOf = (n) => { const a = ageOf(n); return a < BIOMES.length ? a : 1 + ((a - 1) % (BIOMES.length - 1)); };
/** All damage the flock does: 8% more for every island finished. */
export const flockPower = (n) => 1 + 0.08 * (n - 1);
export const foeHealth = (n) => (1 + 0.1 * (n - 1)) * 2.2 ** ageOf(n);
export const foeDamage = (n) => (1 + 0.04 * (n - 1)) * 1.8 ** ageOf(n);
/** What an island may spend on enemies, for a flock of one. */
export const foeBudget = (n) => ([0, 3, 7, 12][n] ?? 9 + n * 1.9) * 1.25 ** ageOf(n);
