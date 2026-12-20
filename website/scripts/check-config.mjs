import { createPrivateKey } from 'node:crypto';
import { resolveDatabaseSchema } from '../src/lib/database-schema.mjs';
const required = ['PAYPAL_ENV','APP_URL','PAYPAL_CLIENT_ID','PAYPAL_CLIENT_SECRET','PAYPAL_MERCHANT_ID','PAYPAL_WEBHOOK_ID','SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY','TOKEN_DERIVATION_SECRET','ENTITLEMENT_PRIVATE_KEY','ENTITLEMENT_KEY_ID','CRON_SECRET'];
let failures = 0;
for (const name of required) { const ok = !!process.env[name]; if (!ok) failures++; console.log(`${name}: ${ok ? '已配置' : '缺失'}`); }
if (process.env.PAYPAL_ENV && !['sandbox','live'].includes(process.env.PAYPAL_ENV)) { failures++; console.log('PAYPAL_ENV 只能为 sandbox 或 live'); }
if (process.env.PAYPAL_ENV === 'sandbox' || process.env.PAYPAL_ENV === 'live') {
  const schema = resolveDatabaseSchema(process.env.PAYPAL_ENV, process.env.SUPABASE_DB_SCHEMA);
  if (!schema) failures++;
  console.log(`SUPABASE_DB_SCHEMA: ${schema ?? '无效，只能为 public 或 tab_copier'}`);
}
if (process.env.PAYPAL_ENV === 'live' && process.env.ENTITLEMENT_KEY_ID?.startsWith('sandbox')) { failures++; console.log('Live 不能使用沙盒签名 key ID'); }
if (process.env.ENTITLEMENT_PRIVATE_KEY) {
  try { if (createPrivateKey(process.env.ENTITLEMENT_PRIVATE_KEY.replace(/\\n/g,'\n')).asymmetricKeyType !== 'ed25519') throw new Error(); }
  catch { failures++; console.log('签名私钥格式无效，需要 Ed25519 PKCS8 PEM'); }
}
console.log('只检查本地配置是否存在，不验证账号权限、不连接外部服务。');
process.exitCode = failures ? 1 : 0;
