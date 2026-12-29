/**
 * Copies static web assets into ./www for Capacitor iOS/Android bundling.
 * Excludes Cloudflare Functions, git metadata, and node_modules.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'www');

const INCLUDE_ITEMS = [
  'index.html',
  'rate.html',
  'results.html',
  'history.html',
  'certified.html',
  'contact.html',
  'cigar_rating_config.html',
  'role_management.html',
  'manifest.json',
  'Certifiedstamp.png',
  'module-proxy.js',
  'partials',
  'scripts',
  'styles',
  'locales',
  'vendor'
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const item of INCLUDE_ITEMS) {
  const src = path.join(root, item);
  if (!fs.existsSync(src)) continue;
  const dest = path.join(outDir, item);
  fs.cpSync(src, dest, { recursive: true });
}

console.log('[prepare-capacitor] Bundled web assets into ./www');
