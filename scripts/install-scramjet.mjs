import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { bootstrap } from '@mercuryworkshop/proxy-bootstrap';
import { transform } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const SCRAMJET_PUBLIC = path.join(PUBLIC, 'scramjet');
const require = createRequire(import.meta.url);
const bootstrapEntry = require.resolve('@mercuryworkshop/proxy-bootstrap');
const bootstrapDir = path.dirname(bootstrapEntry);
const downloadsDir = path.join(bootstrapDir, '.downloads');

const copyMap = [
  ['controller/package/dist/controller.api.js', 'controller/controller.api.js'],
  ['controller/package/dist/controller.inject.js', 'controller/controller.inject.js'],
  ['controller/package/dist/controller.sw.js', 'controller/controller.sw.js'],
  ['scramjet/package/dist/scramjet.js', 'scramjet/scramjet.js'],
  ['scramjet/package/dist/scramjet.wasm', 'scramjet/scramjet.wasm'],
  ['scramjet-utils/package/dist/scramjet-utils.js', 'utils/scramjet-utils.js'],
  ['libcurl-transport/package/dist/index.js', 'libcurl/index.js'],
];

function swSource() {
  return `importScripts('/controller/controller.sw.js');\n\n` +
    `self.addEventListener('install', () => self.skipWaiting());\n` +
    `self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));\n` +
    `self.addEventListener('fetch', (event) => {\n` +
    `  if ($scramjetController.shouldRoute(event)) event.respondWith($scramjetController.route(event));\n` +
    `});\n`;
}

try {
  console.log('Preparing Scramjet browser packages for static Netlify hosting…');
  await bootstrap({ transport: 'libcurl' });

  for (const [source, destination] of copyMap) {
    const sourcePath = path.join(downloadsDir, source);
    const destinationPath = path.join(PUBLIC, destination);
    await fs.access(sourcePath);
    await fs.mkdir(path.dirname(destinationPath), { recursive: true });
    await fs.copyFile(sourcePath, destinationPath);
    console.log(`Copied ${source} -> public/${destination}`);
  }

  // iOS < 16.4 tidak bisa membaca blok static{} di scramjet.js; terjemahkan ke sintaks lama.
  const coreFile = path.join(PUBLIC, 'scramjet/scramjet.js');
  const core = await transform((await fs.readFile(coreFile, 'utf8')).replaceAll('(?i:url)', '[uU][rR][lL]'), {
    target: 'safari15', minifyWhitespace: true, charset: 'utf8',
    banner: 'if(!Object.hasOwn)Object.hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);',
  });
  await fs.writeFile(coreFile, core.code, 'utf8');

  await fs.mkdir(SCRAMJET_PUBLIC, { recursive: true });
  await fs.copyFile(path.join(ROOT, 'scramjet-proxy/public/index.html'), path.join(SCRAMJET_PUBLIC, 'index.html'));
  await fs.copyFile(path.join(ROOT, 'scramjet-proxy/public/app.js'), path.join(SCRAMJET_PUBLIC, 'app.js'));
  await fs.copyFile(path.join(ROOT, 'scramjet-proxy/public/bootstrap-init.js'), path.join(SCRAMJET_PUBLIC, 'bootstrap-init.js'));
  await fs.writeFile(path.join(PUBLIC, 'sw.js'), swSource(), 'utf8');

  // Fail the Netlify build instead of publishing a half-installed browser.
  const requiredAssets = [
    'scramjet/index.html', 'scramjet/app.js', 'scramjet/bootstrap-init.js',
    'scramjet/scramjet.js', 'scramjet/scramjet.wasm',
    'controller/controller.api.js', 'controller/controller.inject.js',
    'controller/controller.sw.js', 'utils/scramjet-utils.js', 'libcurl/index.js', 'sw.js'
  ];
  const manifest = [];
  for (const relativePath of requiredAssets) {
    const absolutePath = path.join(PUBLIC, relativePath);
    const stat = await fs.stat(absolutePath);
    if (!stat.isFile() || stat.size < 100) {
      throw new Error(`Scramjet asset is missing or unexpectedly small: public/${relativePath}`);
    }
    manifest.push({ path: '/' + relativePath.replaceAll(path.sep, '/'), bytes: stat.size });
  }
  await fs.writeFile(path.join(SCRAMJET_PUBLIC, 'asset-manifest.json'), JSON.stringify({ ok: true, assets: manifest }, null, 2) + '\n', 'utf8');

  console.log(`Verified ${manifest.length} Scramjet static assets. No proxy server is started by this build.`);
} catch (error) {
  console.error('Failed to prepare Scramjet static assets:', error);
  process.exitCode = 1;
}
