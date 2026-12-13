// Writes docs/EGG_RUN.md's tables from shared/data.js:  npm run egg:tables
import fs from 'node:fs';
import { TABLES, toMarkdown } from './shared/tables.js';

const FILE = new URL('../docs/EGG_RUN.md', import.meta.url), MARK = '<!-- tables: made by npm run egg:tables, do not edit below -->';
const intro = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8').split(MARK)[0].trimEnd() : '# Egg Run';
fs.writeFileSync(FILE, `${intro}\n\n${MARK}\n\n${TABLES.map(toMarkdown).join('\n')}`);
console.log(`Wrote ${TABLES.length} tables to docs/EGG_RUN.md`);
