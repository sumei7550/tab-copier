import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const environment = process.argv.includes('--live') ? 'live' : 'sandbox';
const path = environment === 'live' ? '.env.live.local' : '.env.local';
const publicPath = environment === 'live' ? 'live-public-key.pem' : 'sandbox-public-key.pem';
let text = readFileSync(existsSync(path) ? path : '.env.example', 'utf8');
if (/^ENTITLEMENT_PRIVATE_KEY=.+/m.test(text) || /^TOKEN_DERIVATION_SECRET=.+/m.test(text)) {
  console.error('发现已有签名/派生密钥，拒绝覆盖，避免已存在授权失效。'); process.exit(1);
}
const keys = generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
text = text.replace(/^ENTITLEMENT_PRIVATE_KEY=.*$/m, `ENTITLEMENT_PRIVATE_KEY="${keys.privateKey.replace(/\n/g, '\\n')}"`)
  .replace(/^TOKEN_DERIVATION_SECRET=.*$/m, `TOKEN_DERIVATION_SECRET=${randomBytes(32).toString('hex')}`)
  .replace(/^PAYPAL_ENV=.*$/m, `PAYPAL_ENV=${environment}`)
  .replace(/^ENTITLEMENT_KEY_ID=.*$/m, `ENTITLEMENT_KEY_ID=${environment}-v1`);
writeFileSync(path, text, { mode: 0o600 });
writeFileSync(publicPath, keys.publicKey, { mode: 0o600 });
console.log(`已在未追踪的 ${path} 保存私钥；${environment} 公钥：${publicPath}。没有输出私钥。`);
