export async function copyText(text: string, clipboard: Pick<Clipboard, 'writeText'> | null | undefined = navigator.clipboard, doc: Document = document): Promise<boolean> {
  try { if (clipboard) { await clipboard.writeText(text); return true; } }
  catch { /* Some browsers deny the async clipboard even after a user click. */ }
  let field: HTMLTextAreaElement | undefined;
  try {
    field = doc.createElement('textarea');
    field.value = text;
    field.style.position = 'fixed';
    field.style.opacity = '0';
    doc.body.append(field);
    field.select();
    return doc.execCommand('copy');
  }
  catch { return false; }
  finally { field?.remove(); }
}
