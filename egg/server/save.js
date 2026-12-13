// What the family keeps between runs: golden feathers (they open new things), the furthest island, and
// which hatchlings have been seen. A damaged file is set aside, never silently overwritten.
import fs from 'node:fs';

const EMPTY = { feathers: 0, best: 0, runs: 0, wins: 0, found: [] };
const count = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);

export function loadSave(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return structuredClone(EMPTY); }
  try {
    const s = JSON.parse(text);
    return { feathers: count(s.feathers), best: count(s.best), runs: count(s.runs), wins: count(s.wins), found: Array.isArray(s.found) ? s.found.filter((x) => typeof x === 'string') : [] };
  } catch {
    try { fs.renameSync(file, `${file}.broken`); } catch { /* read-only folder */ }
    console.error(`Progress file was damaged and is now ${file}.broken`);
    return structuredClone(EMPTY);
  }
}
export function writeSave(file, save) {
  try { // write next to it, then swap, so a power cut cannot leave half a file
    fs.writeFileSync(`${file}.new`, JSON.stringify(save, null, 1));
    fs.renameSync(`${file}.new`, file);
  } catch (e) { console.error('Could not save progress:', e.message); }
}
