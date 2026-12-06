import { readFile, mkdir, cp, writeFile, unlink } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),arg=k=>{const i=args.indexOf(k);return i<0?null:args[i+1];};
const environment=arg('--environment')||'sandbox';
if(!['sandbox','live'].includes(environment))throw new Error('Use --environment sandbox or live');
const origin=new URL(arg('--api-base')||'http://localhost:3000');
if(origin.protocol!=='https:'&&!(origin.protocol==='http:'&&['localhost','127.0.0.1'].includes(origin.hostname)))throw new Error('Use HTTPS or localhost for the API');
let publicKey='';if(arg('--public-key'))publicKey=await readFile(resolve(arg('--public-key')),'utf8');
const keyId=arg('--key-id')||(environment==='sandbox'?'sandbox-v1':null);
if(environment==='live'&&(origin.protocol!=='https:'||!publicKey||!keyId||keyId.startsWith('sandbox')))throw new Error('Live build requires HTTPS API, public key and a non-sandbox key ID');
const out=resolve(root,'build',`extension-${environment}`);await mkdir(out,{recursive:true});
// Explicit allowlist prevents copying website dependencies, credentials, docs or private keys.
for(const file of ['popup.html','popup.js','popup.css','options.html','options.js','options.css','offscreen.html','offscreen.js','background.mjs','analytics.js','i18n.js','icons','_locales'])await cp(resolve(root,file),resolve(out,file),{recursive:true});
await mkdir(resolve(out,'extension'),{recursive:true});
for(const file of ['client.mjs','core.mjs','labels.mjs','purchase.mjs','payment-errors.mjs','verify.mjs','watch-state.mjs','quota-clock.mjs'])await cp(resolve(root,'extension',file),resolve(out,'extension',file));
// Older builds copied this redundant PEM; Chrome warns about key files in extensions.
// The trusted public key is embedded in generated config.mjs below.
await unlink(resolve(out,'extension','sandbox-public-key.pem')).catch(error=>{if(error.code!=='ENOENT')throw error;});
const manifest=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'));
// Keep the localized package title in live builds; only sandbox needs a distinct name.
if(environment==='sandbox')manifest.name='Tab Copier 1.3 Sandbox';
manifest.version_name=environment==='sandbox'?'1.3.0 sandbox — not for store release':'1.3.0';
// Replace the development API origin with the exact deployed service host.
manifest.host_permissions=[...new Set((manifest.host_permissions||[]).filter(host=>host!=='http://localhost:3000/*').concat(origin.origin+'/*'))];
delete manifest.optional_host_permissions;
await writeFile(resolve(out,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
await writeFile(resolve(out,'extension','config.mjs'),'export const config = Object.freeze('+JSON.stringify({apiBase:origin.origin,environment,publicKey,keyId,preserveOriginalOnUpgrade:true})+');\n');
console.log(`${environment} extension: ${out}`);console.log(publicKey?'Signing public key configured.':'No signing public key: free UI can be checked; upgrades remain unavailable.');
