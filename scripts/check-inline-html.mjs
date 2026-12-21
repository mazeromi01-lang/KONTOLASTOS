import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const matches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
if (matches.length !== 1) {
  throw new Error(`Expected one inline application script, found ${matches.length}.`);
}
new Script(matches[0][1], { filename: 'public/index.html:inline-script' });
console.log('Roti Manis inline page script syntax passed.');
