// 📎 The photos and PDFs of a task (owner, 2026-12-10). The task shows the saved ones, minus those marked to remove,
// then the ones picked now. "Save entry" sends the picked ones and removes the marked ones: nothing changes before it,
// like every other field of the task. Private: never on the estimate or the invoice. No "@/" imports.

export type FileKind = 'photo' | 'pdf';
/** A file kept on the server: its name there, what it is, and the file's own name. */
export type SavedFile = { name: string; kind: FileKind; title: string; size?: number };
/** A file picked now, waiting for "Save entry" (a blob: or data: address in the browser). */
export type PickedFile = { key: string; uri: string; kind: FileKind; title: string };
/** One list for the screen: a saved file (its name on the server) or a picked one (its address). */
export type ShownFile = { key: string; kind: FileKind; title: string; saved?: string; uri?: string };

/** The server keeps up to 20 MB a file. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export function shownFiles(saved: SavedFile[], removed: string[], picked: PickedFile[]): ShownFile[] {
  const kept = saved.filter((f) => !removed.includes(f.name)).map((f) => ({ key: `saved:${f.name}`, kind: f.kind, title: f.title, saved: f.name }));
  return [...kept, ...picked.map((p) => ({ key: p.key, kind: p.kind, title: p.title, uri: p.uri }))];
}

/** "Save entry" has files to send or to remove. */
export const filesChanged = (removed: string[], picked: PickedFile[]) => removed.length > 0 || picked.length > 0;

/** What a picked file is: a photo or a PDF; anything else is not taken (null). */
export function kindOf(file: { type: string; name: string }): FileKind | null {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return 'pdf';
  if (/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return 'photo';
  return null;
}

/** A photo goes up as a JPEG: "IMG_1234.HEIC" → "IMG_1234.jpg". */
export const jpegName = (name: string) => `${name.replace(/\.[^./\\]*$/, '') || 'photo'}.jpg`;
