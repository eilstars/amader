/** In the browser, the file downloads like any other. */
export async function saveTextFile(name: string, text: string, mimeType: string): Promise<'shared' | 'saved'> {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return 'saved';
}
