import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

// The former link-only Hunter must not intercept Instagram searches.
assert.doesNotMatch(html, /ig-profile-hunter\.js|RotiInstagramHunter|showInstagramHunter|Empat tujuan pencarian telah disiapkan/);
assert.match(html, /profileData\(S\.p,q\)/);
assert.match(html, /showProfile\(await profileData\(S\.p,q\)\)/);
assert.match(html, /function showInstagramMedia\(result, title\)/);
assert.match(html, /function mediaGrid\(items, title\)/);
assert.match(html, /Mengambil data profil TikTok/);
assert.doesNotMatch(html, /tautan layanan dalam satu hasil/);
assert.match(html, /runScramjetSearch\(q,mode\)/);
assert.match(html, /showScramjetResults\(batch,q,mode\)/);
assert.match(html, /Cukup isi username satu kali di Roti/);
assert.match(html, /Scramjet akan menelusuri situs viewer yang tersedia secara otomatis/);

console.log('Instagram UI tests passed: profile/story/highlights are sent to Scramjet and results render inside Roti.');
