// The web version (web/, owner 2026-11-30): files from the server (reports, invoice PDFs) are downloaded by the
// browser, instead of the iPhone's file folder + share sheet. No "@/" imports.

/** GET a file from the server with the login token → its content. Throws the server's message on an error. */
export async function fetchFile(url: string, token: string): Promise<Blob> {
  return (await fetchFileWith(url, token)).blob;
}

/** The same, with the answer's headers (the PDF's file name, "not translated"). */
export async function fetchFileWith(url: string, token: string): Promise<{ blob: Blob; headers: Headers }> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    let message = 'Something went wrong.';
    try {
      const body = (await res.json()) as { detail?: unknown };
      if (typeof body.detail === 'string') message = body.detail;
    } catch {
      // not JSON: keep the plain message
    }
    throw new Error(message);
  }
  return { blob: await res.blob(), headers: res.headers };
}

/** The file name the server gave (Content-Disposition: inline; filename="EST-0001-EN.pdf"), else the fallback. */
export function fileNameOf(disposition: string | null | undefined, fallback: string): string {
  const m = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition ?? '');
  return m ? decodeURIComponent(m[1].trim()) : fallback;
}

/** The browser saves the file (Downloads on a computer; a preview with Share on a phone). */
export function saveFile(blob: Blob, name: string): void {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc) return;
  const href = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = href;
  a.download = name;
  a.rel = 'noopener';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** A browser recording's file name for the server / the AI, by its type: "voice.webm", "voice.mp4", "voice.ogg"… */
export function audioFileName(mime: string): string {
  const type = (mime || '').split(';')[0].trim().toLowerCase();
  const ext = { 'audio/webm': 'webm', 'audio/mp4': 'mp4', 'audio/x-m4a': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/mpeg': 'mp3' }[type];
  return `voice.${ext ?? 'webm'}`;
}
