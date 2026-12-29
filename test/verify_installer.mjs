// Verifies game_check.js, manifest.json, and ZipWriter against a local disc folder.
// Usage: node test/verify_installer.mjs <extracted-game-folder>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { checkGameFiles } from '../lib/game_check.js';
import { ZipWriter, zipSize } from '../lib/zip.js';

const gameDir = process.argv[2];
if (!gameDir || !fs.existsSync(gameDir)) {
  console.error('Usage: node test/verify_installer.mjs <extracted-game-folder>');
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, '..');
const gameCfg = JSON.parse(fs.readFileSync(path.join(root, 'game.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'release', 'manifest.json'), 'utf8'));

// 1. Verify release/ files match manifest.json SHA-256 and sizes
for (const item of manifest.files) {
  const fp = path.join(root, 'release', item.path);
  const buf = fs.readFileSync(fp);
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (buf.length !== item.size || sha !== item.sha256) {
    throw new Error(`release/${item.path} mismatch: size=${buf.length}/${item.size} sha=${sha}/${item.sha256}`);
  }
  console.log(`[ok] release/${item.path} (${buf.length} bytes, sha256 verified)`);
}

// 2. Walk extracted disc folder and verify checkGameFiles()
function walk(dir, base = dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(full, base, out);
    else {
      const st = fs.statSync(full);
      out.push({
        path: path.relative(base, full).replace(/\\/g, '/'),
        size: st.size,
        readAll: async () => new Uint8Array(fs.readFileSync(full)),
      });
    }
  }
  return out;
}

const files = walk(gameDir);
const res = await checkGameFiles(files, gameCfg);
console.log('checkGameFiles:', res);
if (!res.ok) throw new Error(`checkGameFiles failed: ${res.error}`);

// 3. Test ZipWriter exact size calculation against release files
const entries = manifest.files.map((item) => ({
  path: `switch/${gameCfg.package}/${item.path}`,
  bytes: new Uint8Array(fs.readFileSync(path.join(root, 'release', item.path))),
}));
const expected = zipSize(entries.map((e) => ({ path: e.path, size: e.bytes.length })));
let actual = 0;
const writer = new ZipWriter({
  async write(chunk) { actual += chunk.length; },
  async close() {},
});
for (const e of entries) {
  await writer.addBytes(e.path, e.bytes);
}
const finalSz = await writer.finish();
if (finalSz !== expected || actual !== expected) {
  throw new Error(`ZipWriter size mismatch: expected=${expected} actual=${actual} final=${finalSz}`);
}
console.log(`[ok] ZipWriter exact ZIP64 size verified (${finalSz} bytes)`);
console.log('ALL INSTALLER CHECKS PASSED');
