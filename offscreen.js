chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || message.type !== 'writeContextClipboard') return false;
  const field = document.createElement('textarea');
  field.value = message.text;
  document.body.append(field);
  field.select();
  try { respond({ ok: document.execCommand('copy') }); }
  catch { respond({ ok: false }); }
  finally { field.remove(); }
  return false;
});
