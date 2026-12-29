import { readFile, writeFile, mkdir, cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const root = resolve(import.meta.dirname, '../..');
const built = resolve(root, 'build/extension-sandbox');
const target = resolve(import.meta.dirname, 'assets/current-build');
const manifest = JSON.parse(await readFile(resolve(built, 'manifest.json'), 'utf8'));
if (manifest.version !== '1.3.0') throw new Error('Expected current 1.3.0 sandbox build');
const popup = await readFile(resolve(built, 'popup.html'), 'utf8');
const css = await readFile(resolve(built, 'popup.css'));
await mkdir(resolve(target, 'icons'), { recursive: true });
await cp(resolve(built, 'icons/icon24.png'), resolve(target, 'icons/icon24.png'));
await writeFile(resolve(target, 'popup.css'), css);
const isolated = popup.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
  .replace('</body>', '<script src="fixture.js"></script></body>');
await writeFile(resolve(target, 'popup.html'), isolated);
await cp(resolve(import.meta.dirname, 'capture-fixture.js'), resolve(target, 'fixture.js'));
await writeFile(resolve(target, 'source.json'), JSON.stringify({
  version: manifest.version,
  versionName: manifest.version_name,
  builtPopupSha256: createHash('sha256').update(popup).digest('hex'),
  builtCssSha256: createHash('sha256').update(css).digest('hex'),
  fixture: 'Illustrative tab titles and URLs. Built UI markup and CSS are used; runtime scripts are replaced for isolated capture.'
}, null, 2) + '\n');
console.log('Built UI capture page: /prototype/assets/current-build/popup.html');
