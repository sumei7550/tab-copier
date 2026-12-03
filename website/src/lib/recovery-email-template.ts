const supportEmail='sumei7550@outlook.com';

function escapeHtml(value:string){
  return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!));
}

export function recoveryEmailTemplate(url:string,purpose:'recovery'|'activation'='recovery'){
  const link=escapeHtml(url);
  if(purpose==='activation'){
    const text=`Tab Copier Pro — activate your website purchase\n\nYou requested to connect a paid website purchase to your Chrome extension. Open this link and select Confirm activation:\n${url}\n\nAfter confirming, reopen Tab Copier in the same Chrome browser. Your Pro access starts when activation completes in the extension.\n\nThis confirmation link expires in 24 hours. If you did not request activation, ignore this email. Do not forward the link.\n\nNeed help? Contact ${supportEmail}.`;
    const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Activate Tab Copier Pro</title></head><body style="margin:0;padding:32px 16px;background:#f3f5f9;color:#18243b;font-family:Arial,Helvetica,sans-serif;"><main style="margin:auto;max-width:520px;padding:32px;background:#fff;border:1px solid #dde3ee;border-radius:16px;"><p style="color:#4d61dd;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Tab Copier Pro</p><h1 style="font-size:28px;line-height:1.2;">Activate your website purchase</h1><p style="line-height:1.6;color:#526079;">Confirm that this purchase email belongs to you, then reopen Tab Copier in the same Chrome browser to finish activation.</p><a href="${link}" style="display:inline-block;margin:12px 0;padding:14px 22px;border-radius:8px;background:#4d61dd;color:#fff;text-decoration:none;font-weight:700;">Confirm activation</a><p style="line-height:1.6;color:#526079;">Your Pro access starts when activation completes in the extension.</p><p style="line-height:1.6;color:#526079;">This confirmation link expires in 24 hours.</p><p style="word-break:break-all;font-size:12px;"><a href="${link}">${link}</a></p><p style="font-size:12px;color:#6c788c;">If you did not request activation, ignore this email. Do not forward the link. Need help? <a href="mailto:${supportEmail}">Contact support</a>.</p></main></body></html>`;
    return {html,text};
  }
  const text=`Tab Copier Pro — purchase recovery

You requested to restore Pro on your Chrome extension. Open the recovery page using this link, then select Confirm recovery:
${url}

After confirming, open Tab Copier in the same Chrome browser. Pro will restore automatically when the extension opens. Your plan keeps its original expiration date.

This link expires in 24 hours or when your plan expires, whichever comes first. If you did not request recovery, ignore this email. Do not forward the link.

Need help? Contact ${supportEmail}.`;
  const html=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tab Copier purchase recovery</title></head>
<body style="margin:0;padding:0;background:#f3f5f9;color:#18243b;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f3f5f9;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="560" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #dde3ee;border-radius:16px;">
<tr><td style="padding:30px 36px 22px;border-bottom:1px solid #edf0f5;font-size:16px;font-weight:700;letter-spacing:-.02em;color:#18243b;">Tab Copier <span style="color:#4d61dd;">Pro</span></td></tr>
<tr><td style="padding:34px 36px 12px;">
<p style="margin:0 0 10px;color:#4d61dd;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Purchase recovery</p>
<h1 style="margin:0 0 18px;color:#18243b;font-size:28px;line-height:1.2;letter-spacing:-.03em;">Restore your Pro access</h1>
<p style="margin:0 0 24px;color:#526079;font-size:15px;line-height:1.65;">You requested to restore Pro on your Chrome extension. Open the recovery page, then confirm your request there.</p>
<a href="${link}" style="display:inline-block;padding:14px 22px;border-radius:8px;background:#4d61dd;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Open recovery page &rarr;</a>
<p style="margin:24px 0 0;color:#526079;font-size:14px;line-height:1.65;">After confirming, open Tab Copier in the same Chrome browser. Pro will restore automatically. Your plan keeps its original expiration date.</p>
</td></tr>
<tr><td style="padding:16px 36px 30px;">
<p style="margin:0 0 10px;color:#6c788c;font-size:12px;line-height:1.6;">Button not working? Copy this link into your browser:</p>
<p style="margin:0;word-break:break-all;overflow-wrap:anywhere;font-size:12px;line-height:1.6;"><a href="${link}" style="color:#4256ce;text-decoration:underline;">${link}</a></p>
</td></tr>
<tr><td style="padding:20px 36px 24px;border-top:1px solid #edf0f5;background:#fafbfe;color:#6c788c;font-size:12px;line-height:1.65;">
This link expires in 24 hours or when your plan expires, whichever comes first. If you did not request recovery, ignore this email. Do not forward the link.<br>
Need help? <a href="mailto:${supportEmail}" style="color:#4256ce;">Contact support</a>.
</td></tr></table>
<p style="margin:18px 0 0;color:#8a95a7;font-size:11px;">Tab Copier · Purchase recovery</p>
</td></tr></table></body></html>`;
  return {html,text};
}
