// The whole game as tables, made from data.js: the Guide on every screen and docs/EGG_RUN.md both use these.
import { ROLES, PERKS, RARITY, EGG_POWERS, SUPERS, BIOMES, HATCHLINGS, ENEMIES, AFFIXES, BOSSES, ISLANDS, GIFTS, GOODS, LEVELS, UNLOCKS, thing } from './data.js';

const list = (o) => Object.entries(o);
const lock = (kind, id) => UNLOCKS.find((u) => u.kind === kind && u.id === id)?.at || 0;
const times = (n) => (n > 1 ? `up to ${n}×` : 'once');

/** Each row: icon, name, the other columns, and how many golden feathers open it (0 = always there). */
export const TABLES = [
  { id: 'roles', tab: 'Roles', title: 'Roles', note: 'Everyone picks one in the lobby. It decides your skill button.', head: ['Role', 'Skill', 'What it does', 'Ready again'], rows: list(ROLES).map(([k, r]) => [r.icon, r.name, [r.skill, r.text, `${r.cd} s`], lock('role', k)]) },
  { id: 'perks', tab: 'Bird powers', title: 'Bird powers', note: 'After an island, everyone picks one of three for their own bird. Taking the same one again makes it stronger. Besides, everybody hits 8% harder for every island finished.', head: ['Power', 'What it does, every time', 'Bonus at the last level', 'Kind', 'Levels'], rows: list(PERKS).map(([k, p]) => [p.icon, p.name, [p.text, p.top ?? '', RARITY[p.rare], p.max > 20 ? 'no limit' : p.max], lock('perk', k)]) },
  { id: 'egg', tab: 'Egg powers', title: 'Egg powers', note: 'The flock votes for these. When the egg hatches, the chick takes the elements along (they decide what it is), and the next egg keeps all the others.', head: ['Power', 'What it does', 'Hatches into', 'How often'], rows: list(EGG_POWERS).map(([k, p]) => [p.icon, p.name, [p.text, p.element ? HATCHLINGS[k].name : '', times(p.max)], lock('egg', k)]) },
  { id: 'supers', tab: 'Super powers', title: 'Super powers', note: 'Every tenth island the egg hatches and the new bird lays another one. The flock votes for its super power. You never lose them: every later egg has them all, and every later bird inherits them.', head: ['Super power', 'What it does', 'What later birds do with it', 'How often'], rows: list(SUPERS).map(([, p]) => [p.icon, p.name, [p.text, p.bird, times(p.max)], 0]) },
  { id: 'hatch', tab: 'Hatchlings', title: 'What can hatch', note: 'On every tenth island the egg hatches, and the bird stays with you for the rest of the run. Your strongest egg element decides what it is.', head: ['Chick', 'What it does', 'From'], rows: list(HATCHLINGS).map(([k, h]) => [h.icon, h.name, [h.text, EGG_POWERS[k]?.name ?? 'No element at all'], 0]) },
  { id: 'enemies', tab: 'Enemies', title: 'Enemies', note: 'Red on the ground always means: get out of there. Dash out at the very last moment for a perfect dodge: your next bonk within 4 seconds does triple damage.', head: ['Enemy', 'What it does', 'How to beat it', 'Health', 'From island'], rows: list(ENEMIES).map(([, e]) => [e.icon, e.name, [e.does, e.beat, e.hp, e.from], 0]) },
  { id: 'champs', tab: 'Champions', title: 'Champions', note: 'Extra strong enemies: on danger trails, on hatching days, and everywhere once you are high enough.', head: ['Kind', 'What is different'], rows: list(AFFIXES).map(([, a]) => [a.icon, a.name, [a.text], 0]) },
  { id: 'bosses', tab: 'Bosses', title: 'Bosses', note: 'You meet one in every ten islands, and sometimes two later on. They are stronger every time. Stormclaw first shows up after island 10, and after island 20 they sometimes come together.', head: ['Boss', 'Moves', 'How to win'], rows: list(BOSSES).map(([, b]) => [b.icon, b.name, [b.moves.join('. ') + '.', b.beat], 0]) },
  { id: 'islands', tab: 'Islands', title: 'Islands', note: 'Nobody chooses: you never know what comes next. Each can be small, middle-sized, big or huge.', head: ['Island', 'What you do', 'You get', 'From island'], rows: list(ISLANDS).map(([k, i]) => [i.icon, i.name, [i.text, k === 'hatch' ? 'A new bird, a new egg, a super power and an epic bird power' : i.rest ? 'A rest' : `${i.egg ? 'An egg power and a' : 'A'} bird power${i.rare ? ', one of them rare' : ''}`, i.from], 0]) },
  { id: 'biomes', tab: 'Worlds', title: 'Worlds', note: 'After every hatching the world changes and everything gets a lot harder. After the last one they come round again, two tricks at a time.', head: ['World', 'Islands', 'What is different'], rows: BIOMES.map((b, i) => [b.icon, b.name, [`${i * 10 + 1}-${i * 10 + 10}`, b.text], 0]) },
  { id: 'extras', tab: 'Spring & market', title: 'Warm spring and market', head: ['Thing', 'What it does', 'Price'], rows: [...list(GIFTS).map(([, g]) => [g.icon, g.name, [g.text, 'Free at a spring'], 0]), ...list(GOODS).map(([, g]) => [g.icon, g.name, [g.text, `${g.price} seeds`], 0])] },
  { id: 'levels', tab: 'Difficulty', title: 'Difficulty', head: ['Level', 'What it is like'], rows: list(LEVELS).filter(([, l]) => !l.secret).map(([, l]) => [l.icon, l.name, [l.text], 0]) },
  { id: 'unlocks', tab: 'Unlocks', title: 'Golden feathers', note: 'Every finished island earns one, a boss two more and a hatching three more. They open new things for good.', head: ['Opens', 'What', 'Feathers'], rows: UNLOCKS.map((u) => [thing(u).icon, thing(u).name, [{ role: 'Role', perk: 'Bird power', egg: 'Egg power' }[u.kind], u.at], u.at]) },
];

export const toMarkdown = (t) => {
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  return [`## ${t.title}`, '', ...(t.note ? [t.note, ''] : []), `| ${t.head.join(' | ')} |`, `|${t.head.map(() => '---').join('|')}|`,
    ...t.rows.map(([icon, name, rest, at]) => `| ${icon} **${name}**${at && t.id !== 'unlocks' ? ` (opens at ${at} feathers)` : ''} | ${rest.map(cell).join(' | ')} |`), ''].join('\n');
};
