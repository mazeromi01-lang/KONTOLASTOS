import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

// TikTok profile cards must keep download and in-app viewing as separate actions.
assert.match(html, /class:'post-actions'/);
assert.match(html, /downloadPost\(p\.url\)/);
assert.match(html, /previewPost\(p\.url,p\.cover,p\.title\)/);
assert.match(html, /'Download'\),h\('button'.*?'Buka postingan'/s);

// The in-app post viewer must support every slideshow image.
assert.match(html, /function postMediaItems\(result,cover\)/);
assert.match(html, /result\.items/);
assert.match(html, /result\.images/);
assert.match(html, /function openPostViewer\(items,cover,title\)/);
assert.match(html, /Berikutnya/);
assert.match(html, /Sebelumnya/);
assert.match(html, /dBtn\(item\.url/);

// TikTok cards must not use an external anchor to open a post.
const profileSection = html.slice(html.indexOf('function showProfile'), html.indexOf('function showInstagramViewer'));
assert.doesNotMatch(profileSection, /href:p\.url/);

console.log('TikTok profile UI tests passed: separate Download/Open actions, in-app carousel, and no external post link.');
