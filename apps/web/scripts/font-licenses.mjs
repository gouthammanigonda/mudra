import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { log } from 'node:console';
import { URL } from 'node:url';

const directory = new URL('../public/font-licenses/', import.meta.url);
mkdirSync(directory, { recursive: true });

for (const family of ['inter', 'archivo-black', 'allura', 'dancing-script', 'caveat']) {
  const root = new URL(`../node_modules/@fontsource/${family}/`, import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  const license = readFileSync(new URL('LICENSE', root), 'utf8');
  if (manifest.license !== 'OFL-1.1' || !/SIL OPEN FONT LICENSE/i.test(license)) {
    throw new Error(`Unexpected license for ${family}`);
  }
  writeFileSync(new URL(`${family}.txt`, directory), license);
  const digest = createHash('sha256').update(license).digest('hex');
  // Package metadata and public license text only.
  log(`FONT_LICENSE ${manifest.name}@${manifest.version} ${manifest.license} ${digest}`);
}
