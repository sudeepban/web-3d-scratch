// The whole game as tables, made from data.js: the Guide on every screen and docs/EGG_RUN.md both use these.
import { ROLES, PERKS, RARITY, EGG_POWERS, HATCHLINGS, ENEMIES, AFFIXES, BOSSES, ISLANDS, GIFTS, GOODS, LEVELS, UNLOCKS, thing } from './data.js';

const list = (o) => Object.entries(o);
const lock = (kind, id) => UNLOCKS.find((u) => u.kind === kind && u.id === id)?.at || 0;
const times = (n) => (n > 1 ? `up to ${n}×` : 'once');

/** Each row: icon, name, the other columns, and how many golden feathers open it (0 = always there). */
export const TABLES = [
  { id: 'roles', tab: 'Roles', title: 'Roles', note: 'Everyone picks one in the lobby. It decides your skill button.', head: ['Role', 'Skill', 'What it does', 'Ready again'], rows: list(ROLES).map(([k, r]) => [r.icon, r.name, [r.skill, r.text, `${r.cd} s`], lock('role', k)]) },
  { id: 'perks', tab: 'Bird powers', title: 'Bird powers', note: 'After an island, everyone picks one of three for their own bird.', head: ['Power', 'What it does', 'Kind', 'How often'], rows: list(PERKS).map(([k, p]) => [p.icon, p.name, [p.text, RARITY[p.rare], times(p.max)], lock('perk', k)]) },
  { id: 'egg', tab: 'Egg powers', title: 'Egg powers', note: 'The flock votes for these. They change the egg itself.', head: ['Power', 'What it does', 'Hatches into', 'How often'], rows: list(EGG_POWERS).map(([k, p]) => [p.icon, p.name, [p.text, p.element ? HATCHLINGS[k].name : '', times(p.max)], lock('egg', k)]) },
  { id: 'hatch', tab: 'Hatchlings', title: 'What can hatch', note: 'At the final boss the egg hatches. Your strongest egg element decides into what.', head: ['Chick', 'What it does', 'From'], rows: list(HATCHLINGS).map(([k, h]) => [h.icon, h.name, [h.text, EGG_POWERS[k]?.name ?? 'No element at all'], 0]) },
  { id: 'enemies', tab: 'Enemies', title: 'Enemies', note: 'Red on the ground always means: get out of there.', head: ['Enemy', 'What it does', 'How to beat it', 'Health', 'From island'], rows: list(ENEMIES).map(([, e]) => [e.icon, e.name, [e.does, e.beat, e.hp, e.from], 0]) },
  { id: 'champs', tab: 'Champions', title: 'Champions', note: 'Danger trails have one or two extra strong enemies.', head: ['Kind', 'What is different'], rows: list(AFFIXES).map(([, a]) => [a.icon, a.name, [a.text], 0]) },
  { id: 'bosses', tab: 'Bosses', title: 'Bosses', head: ['Boss', 'Island', 'Moves', 'How to win'], rows: list(BOSSES).map(([, b]) => [b.icon, b.name, [b.island, b.moves.join('. ') + '.', b.beat], 0]) },
  { id: 'islands', tab: 'Islands', title: 'Islands', note: 'The flock votes on the way up.', head: ['Island', 'What happens', 'Reward'], rows: list(ISLANDS).map(([, i]) => [i.icon, i.name, [i.text, i.reward], 0]) },
  { id: 'extras', tab: 'Spring & market', title: 'Warm spring and market', head: ['Thing', 'What it does', 'Price'], rows: [...list(GIFTS).map(([, g]) => [g.icon, g.name, [g.text, 'Free at a spring'], 0]), ...list(GOODS).map(([, g]) => [g.icon, g.name, [g.text, `${g.price} seeds`], 0])] },
  { id: 'levels', tab: 'Difficulty', title: 'Difficulty', head: ['Level', 'What it is like'], rows: list(LEVELS).map(([, l]) => [l.icon, l.name, [l.text], 0]) },
  { id: 'unlocks', tab: 'Unlocks', title: 'Golden feathers', note: 'Every finished island earns one, a boss two more, win or lose. They open new things for good.', head: ['Opens', 'What', 'Feathers'], rows: UNLOCKS.map((u) => [thing(u).icon, thing(u).name, [{ role: 'Role', perk: 'Bird power', egg: 'Egg power' }[u.kind], u.at], u.at]) },
];

export const toMarkdown = (t) => {
  const cell = (s) => String(s).replace(/\|/g, '\\|');
  return [`## ${t.title}`, '', ...(t.note ? [t.note, ''] : []), `| ${t.head.join(' | ')} |`, `|${t.head.map(() => '---').join('|')}|`,
    ...t.rows.map(([icon, name, rest, at]) => `| ${icon} **${name}**${at && t.id !== 'unlocks' ? ` (opens at ${at} feathers)` : ''} | ${rest.map(cell).join(' | ')} |`), ''].join('\n');
};
