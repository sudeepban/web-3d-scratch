// Everything in Egg Run that has a name: the rules read their numbers from here, the screens their
// words, and docs/EGG_RUN.md its tables (npm run egg:tables). Change it here and it changes everywhere.

export const ROLES = {
  guardian: { icon: '🛡️', name: 'Guardian', skill: 'Bubble', cd: 16, text: 'A bubble for 4.5 seconds: nothing inside can be hurt, not even the egg.' },
  mender: { icon: '💚', name: 'Mender', skill: 'Warm song', cd: 20, text: 'Heals the egg by 8, and every bird nearby by one heart. (The egg listens once every 8 seconds.)' },
  stomper: { icon: '💥', name: 'Stomper', skill: 'Big stomp', cd: 10, text: 'Slams the ground: 4 damage to everything around, and sends it flying.' },
  scout: { icon: '🌬️', name: 'Scout', skill: 'Tailwind', cd: 15, text: 'The whole flock runs 40% faster for 4 seconds, even with the egg.' },
  catcher: { icon: '🪝', name: 'Catcher', skill: 'Come here!', cd: 11, text: 'The egg flies into your wings from up to 16 metres, even out of a thief\'s paws.' },
  singer: { icon: '🎵', name: 'Singer', skill: 'Lullaby', cd: 17, text: 'Every enemy nearby falls asleep for 3.5 seconds.' },
};

// Bird powers: everyone picks their own after each island. `max` is how often the same one can be taken.
export const PERKS = {
  beak: { icon: '🗡️', name: 'Sharp beak', rare: 0, max: 3, text: 'Your dash does 1 more damage.' },
  reach: { icon: '🏹', name: 'Long dash', rare: 0, max: 2, text: 'You dash 25% further.' },
  quick: { icon: '⏱️', name: 'Quick feathers', rare: 0, max: 3, text: 'Your dash is ready 20% sooner.' },
  swift: { icon: '👟', name: 'Swift feet', rare: 0, max: 3, text: 'You run 10% faster.' },
  wings: { icon: '💪', name: 'Strong wings', rare: 0, max: 2, text: 'The egg slows you down much less.' },
  arm: { icon: '🎯', name: 'Cannon arm', rare: 0, max: 2, text: 'Throw 30% further. Your throws do 3 damage where they land.' },
  heart: { icon: '❤️', name: 'Big heart', rare: 0, max: 3, text: 'Two more hearts.' },
  hands: { icon: '🧤', name: 'Soft wings', rare: 0, max: 2, text: 'Catching the egg heals it by 2, and you by half a heart.' },
  guard: { icon: '🤺', name: 'Bodyguard', rare: 0, max: 2, text: '2 more damage while you are close to the egg.' },
  thorns: { icon: '🌵', name: 'Prickly', rare: 0, max: 2, text: 'Enemies that hurt you take 3 damage.' },
  magnet: { icon: '🧲', name: 'Seed magnet', rare: 0, max: 2, text: 'Seeds and berries fly to you from far away, and seeds are sometimes worth double.' },
  skill: { icon: '🔋', name: 'Quick skill', rare: 0, max: 3, text: 'Your skill is ready 25% sooner.' },
  double: { icon: '⏩', name: 'Double dash', rare: 1, max: 1, text: 'Two dashes in a row.' },
  fire: { icon: '🔥', name: 'Fire trail', rare: 1, max: 2, text: 'Your dash sets enemies on fire: 1 damage a second for 3 seconds.' },
  frost: { icon: '❄️', name: 'Frost peck', rare: 1, max: 2, text: 'Your dash freezes enemies. Frozen enemies take double damage from everyone.' },
  chain: { icon: '⚡', name: 'Chain spark', rare: 1, max: 2, text: 'Your hits jump to 2 more enemies nearby.' },
  orbit: { icon: '🪶', name: 'Whirling feather', rare: 1, max: 3, text: 'A feather circles you and cuts whatever it touches.' },
  berry: { icon: '🫐', name: 'Berry hunter', rare: 1, max: 2, text: 'Enemies you beat often drop a berry. A berry heals one heart.' },
  revenge: { icon: '😤', name: 'Grudge', rare: 1, max: 1, text: 'After you are hurt, your next dash does triple damage.' },
  spirit: { icon: '👻', name: 'Friendly ghost', rare: 1, max: 1, text: 'As a ghost chick you do damage, and you come back twice as fast.' },
  team: { icon: '🤝', name: 'Team spirit', rare: 1, max: 2, text: 'Birds near you run and recharge 15% faster.' },
  juggle: { icon: '🤹', name: 'Egg and elbows', rare: 2, max: 1, text: 'While you carry the egg, you bonk everything that touches you.' },
  phoenix: { icon: '🌅', name: 'Phoenix', rare: 2, max: 1, text: 'Once per island, you bounce straight back instead of becoming a ghost.' },
  storm: { icon: '🌩️', name: 'Thunder wings', rare: 2, max: 1, text: 'Using your skill also strikes 4 enemies with lightning.' },
};
export const RARITY = ['Common', 'Rare', 'Legendary'];

// Egg powers: the flock votes. The first six are elements; the strongest one decides what hatches.
export const EGG_POWERS = {
  ember: { icon: '🔥', name: 'Ember egg', element: true, color: '#ff6a3c', max: 3, text: 'Burns enemies close to it. Too hot to hold for long: pass it on within 7 seconds!' },
  frost: { icon: '🧊', name: 'Frost egg', element: true, color: '#7fd8ff', max: 3, text: 'Enemies near it are slow. Whoever carries it slides.' },
  thunder: { icon: '⚡', name: 'Thunder egg', element: true, color: '#ffe14d', max: 3, text: 'Every catch zaps the 3 nearest enemies. Keep throwing!' },
  bouncy: { icon: '🏀', name: 'Bouncy egg', element: true, color: '#ff8fd0', max: 3, text: 'Bounces when it lands and bonks enemies. Falling off the world does not hurt it.' },
  golden: { icon: '🪙', name: 'Golden egg', element: true, color: '#ffc928', max: 3, text: 'Twice as many seeds, but bandits love it.' },
  mossy: { icon: '🌿', name: 'Mossy egg', element: true, color: '#7cc653', max: 3, text: 'Slowly heals itself, but it is heavy: throws are shorter.' },
  shell: { icon: '🥚', name: 'Thick shell', color: '#ffffff', max: 3, text: '30 more health for the egg, and heals it by 30.' },
  mirror: { icon: '🪞', name: 'Mirror shell', color: '#d9e6ff', max: 2, text: 'Blocks one hit completely, then needs 10 seconds to shine again.' },
  homing: { icon: '🧭', name: 'Homing egg', color: '#b99bff', max: 1, text: 'Throws go further and find your friends by themselves.' },
  cosy: { icon: '🧣', name: 'Cosy egg', color: '#ffb08a', max: 2, text: 'Ghost chicks come back twice as fast, and from further away.' },
};
export const HATCHLINGS = {
  none: { icon: '🐔', name: 'Mighty Chicken', text: 'Pecks very hard. Nobody knows why.' },
  ember: { icon: '🐉', name: 'Dragon chick', text: 'Breathes fire over everything in front of it.' },
  frost: { icon: '🐧', name: 'Frost penguin', text: 'Freezes enemies, and slows the boss down.' },
  thunder: { icon: '🦅', name: 'Thunderbird', text: 'Lightning that jumps between 4 enemies.' },
  bouncy: { icon: '🦘', name: 'Boing bird', text: 'Jumps high and lands on everybody.' },
  golden: { icon: '🪿', name: 'Golden goose', text: 'Honks at enemies and drops berries for you.' },
  mossy: { icon: '🦚', name: 'Forest peacock', text: 'Heals the whole flock every few seconds.' },
};

// hp, speed, size; `cost` is how much of an island's enemy budget one uses, `from` the first island it appears on.
export const ENEMIES = {
  nibbler: { icon: '🐭', name: 'Nibbler', hp: 2, speed: 4.6, r: 0.5, cost: 1, from: 1, egg: 2, does: 'Scurries straight to the egg and nibbles it.', beat: 'One bonk. Or knock it off the edge.' },
  hedgehog: { icon: '🦔', name: 'Spiker', hp: 5, speed: 2.6, r: 0.75, cost: 2, from: 1, egg: 3, does: 'Puts its spikes up every few seconds. Ouch.', beat: 'Wait until the spikes are down.' },
  crow: { icon: '🐦‍⬛', name: 'Swooper', hp: 3, speed: 5, r: 0.6, cost: 2, from: 2, egg: 3, fly: true, does: 'Circles above, then swoops and knocks the egg out of your wings.', beat: 'Step off the red line, then hit it while it is low.' },
  frog: { icon: '🐸', name: 'Spitter', hp: 4, speed: 3.2, r: 0.7, cost: 2, from: 2, egg: 4, does: 'Keeps its distance and lobs sticky bubbles.', beat: 'Run at it. It is no good up close.' },
  bandit: { icon: '🦝', name: 'Bandit', hp: 5, speed: 5, r: 0.7, cost: 3, from: 3, egg: 1, does: 'Steals the egg and runs away with it!', beat: 'Any hit makes it drop the egg.' },
  ram: { icon: '🐏', name: 'Ram', hp: 9, speed: 2.6, r: 0.95, cost: 4, from: 5, egg: 5, does: 'Charges in a straight line and sends birds flying.', beat: 'Dodge, then hit it while it is dizzy.' },
  cloud: { icon: '🌩️', name: 'Grumble', hp: 5, speed: 2.4, r: 0.85, cost: 3, from: 5, egg: 5, fly: true, does: 'A cross little cloud that drops lightning below itself.', beat: 'Hit it between the lightning strikes.' },
  mole: { icon: '⛏️', name: 'Digger', hp: 6, speed: 4, r: 0.7, cost: 3, from: 6, egg: 4, does: 'Tunnels under the egg and bursts out of the ground.', beat: 'Move when the ground shakes, then bonk it.' },
};
export const AFFIXES = {
  giant: { icon: '🗻', name: 'Giant', text: 'Twice the size and three times the health.' },
  speedy: { icon: '💨', name: 'Speedy', text: 'Moves and attacks much faster.' },
  armoured: { icon: '🪖', name: 'Armoured', text: 'Every hit does 1 less damage, and it cannot be pushed.' },
  splitting: { icon: '➗', name: 'Splitting', text: 'Bursts into three Nibblers when beaten.' },
};
export const BOSSES = {
  baron: {
    icon: '🦝', name: 'Baron Von Bandit', island: 4, hp: 150, r: 1.7, does: 'The king of egg thieves.',
    moves: ['Charges along a red line', 'Throws bombs at everyone', 'Leaps onto the egg and runs off with it', 'Whistles for Nibblers'], beat: 'Hit him while he is out of breath. If he has the egg, hit him until he drops it.',
  },
  stormclaw: {
    icon: '🦅', name: 'Stormclaw', island: 8, hp: 290, r: 2, does: 'The eagle at the top of the world, who wants the nest.',
    moves: ['Dives across the island', 'Rains sharp feathers', 'Beats up a wind that pushes you to the edge', 'Calls Swoopers and Grumbles'], beat: 'It can only be hit when it dives or lands to rest. At half health, your egg hatches and joins in!',
  },
};

export const ISLANDS = {
  trail: { icon: '🥾', name: 'Trail', reward: 'A bird power each', text: 'Carry the egg to the nest at the far end.' },
  guard: { icon: '🪺', name: 'Last stand', reward: 'A bird power each, and an egg power', text: 'Keep the egg in the nest while they come from everywhere.' },
  danger: { icon: '💀', name: 'Danger trail', reward: 'A rare bird power each, and an egg power', text: 'A trail with a champion on it. Beat it to open the nest.' },
  spring: { icon: '♨️', name: 'Warm spring', reward: 'Choose one gift', text: 'No enemies. Heal the egg, toughen it, or train.' },
  market: { icon: '🛖', name: 'Market', reward: 'Spend your seeds', text: 'No enemies. Buy things together with the flock\'s seeds.' },
  boss: { icon: '👑', name: 'Boss', reward: 'A rare bird power each, and an egg power', text: 'Beat the boss and look after the egg.' },
};
export const GIFTS = {
  warm: { icon: '♨️', name: 'Warm bath', text: 'Heals the egg by 40 and everybody completely.' },
  tough: { icon: '🥚', name: 'Harden the shell', text: 'The egg can have 20 more health, and heals by 20.' },
  train: { icon: '🥋', name: 'Training camp', text: 'Everybody picks one extra bird power.' },
};
export const GOODS = {
  soup: { icon: '🍲', name: 'Egg soup', price: 18, text: 'Heals the egg by 30. No eggs inside, promise.' },
  cake: { icon: '🍰', name: 'Seed cake', price: 12, text: 'Everybody gets all their hearts back.' },
  book: { icon: '📘', name: 'Book of tricks', price: 34, text: 'Everybody picks one extra bird power.' },
  charm: { icon: '🔮', name: 'Egg charm', price: 40, text: 'Vote for one extra egg power.' },
  bell: { icon: '🔔', name: 'Lucky bell', price: 22, text: 'Better cards for the rest of the run.' },
};

export const LEVELS = {
  chick: { icon: '🐣', name: 'Chick', hurt: 0.45, foes: 0.65, boss: 0.5, rest: 1.6, hearts: 2, guard: true, text: 'Gentle. Dashes and mushrooms stop at the edge, so nobody falls by accident.' },
  bird: { icon: '🐦', name: 'Bird', hurt: 1, foes: 1, boss: 1, rest: 1, hearts: 0, guard: false, text: 'The normal way to play.' },
  eagle: { icon: '🦅', name: 'Eagle', hurt: 1.6, foes: 1.7, boss: 1.3, rest: 0.9, hearts: 0, guard: false, text: 'For flocks that have already hatched an egg.' },
};
// Every run earns golden feathers, win or lose: one per island finished, 2 more per boss. They are never spent.
export const UNLOCKS = [
  { at: 3, kind: 'role', id: 'scout' }, { at: 6, kind: 'perk', id: 'orbit' }, { at: 9, kind: 'role', id: 'catcher' }, { at: 13, kind: 'perk', id: 'chain' }, { at: 17, kind: 'egg', id: 'homing' },
  { at: 22, kind: 'role', id: 'singer' }, { at: 27, kind: 'perk', id: 'juggle' }, { at: 33, kind: 'egg', id: 'bouncy' }, { at: 40, kind: 'perk', id: 'phoenix' }, { at: 48, kind: 'perk', id: 'storm' },
];
export const thing = ({ kind, id }) => ({ role: ROLES, perk: PERKS, egg: EGG_POWERS })[kind][id];
export const isOpen = (kind, id, feathers) => { const u = UNLOCKS.find((x) => x.kind === kind && x.id === id); return !u || feathers >= u.at; };

export const LAST = 8, HEARTS = 5, EGG_HP = 100, CLEAR_HEAL = 10;
