// Notes that players write about the game, and whether somebody has read them. They stay on this PC, in deep/notes.txt:
// every line is one thing that happened, so the game and the person reading can both write without losing anything.
//   node deep/server/notes.js                          show the new notes, and those that are read but not in the game yet
//   node deep/server/notes.js read 3 "Good idea!"      mark note 3 as read, with an answer if you like
//   node deep/server/notes.js added 3 "Try it!"        what note 3 asked for is in the game now
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FILE = process.env.DEEP_NOTES || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'notes.txt');
const clean = (s, n) => String(s ?? '').replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, n);

export function loadNotes() {
  const notes = [];
  let text = ''; try { text = fs.readFileSync(FILE, 'utf8'); } catch { /* none yet */ }
  for (const line of text.split('\n')) {
    let o; try { o = JSON.parse(line); } catch { continue; }
    if (o?.text) notes.push({ id: notes.length + 1, at: o.at, name: o.name, where: o.where, text: o.text, read: false, added: false, answer: '' });
    else if (o?.added) { const n = notes[o.added - 1]; if (n) { n.read = n.added = true; n.answer = o.answer || n.answer; } } else { const n = notes[o?.read - 1]; if (n) { n.read = true; n.answer = o.answer || n.answer; } }
  }
  return notes;
}
const add = (o) => fs.appendFileSync(FILE, JSON.stringify(o) + '\n');
export function writeNote(name, where, text) {
  text = clean(text, 500); if (!text) return false;
  try { if (fs.statSync(FILE).size > 300000) return false; } catch { /* the first one */ }
  add({ at: new Date().toLocaleString('sv').slice(0, 16), name, where, text }); return true;
}
export const markRead = (id, answer = '') => add({ read: id, answer: clean(answer, 300) });
export const markAdded = (id, answer = '') => add({ added: id, answer: clean(answer, 300) });
/** Calls back when somebody has read or answered something. */
export const onNotes = (f) => fs.watchFile(FILE, { interval: 2000 }, f);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , cmd, id, ...answer] = process.argv;
  if (cmd === 'read' || cmd === 'added') { if (loadNotes()[id - 1]) { (cmd === 'read' ? markRead : markAdded)(Number(id), answer.join(' ')); console.log(`Note ${id} is ${cmd}.`); } else console.log('There is no such note.'); }
  else {
    const all = loadNotes(), show = (list) => list.map((n) => `${n.id}. [${n.at}, ${n.name}, ${n.where}] ${n.text}`).join('\n');
    console.log(show(all.filter((n) => !n.read)) || 'No new notes.'); const todo = all.filter((n) => n.read && !n.added); if (todo.length) console.log(`\nRead, but not in the game yet:\n${show(todo)}`);
  }
}
