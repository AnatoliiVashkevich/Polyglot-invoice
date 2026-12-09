// WEB VERSION (from the old app, owner 2026-12-01): the browser's "choose a file" window. On an iPhone, pictures offer
// Photo Library / Take Photo / Choose File, and other files open Files. Used by "Fill in from…" on the client screen.
// Call it straight from a tap: browsers open the window only right after the person touched the screen.

/** The file the person picked, or null when they closed the window. */
export function pickFile(accept: string): Promise<File | null> {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc) return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    const done = (file: File | null) => {
      input.remove();
      resolve(file);
    };
    input.addEventListener('change', () => done(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => done(null));
    doc.body.appendChild(input);
    input.click();
  });
}

/** Contact files: .vcf (vCard), as the iPhone, Android, iCloud and Google save them. */
export const CONTACT_FILE = '.vcf,text/vcard,text/x-vcard';
/** A photo, a screenshot or any picture. */
export const PICTURE_FILE = 'image/*';
export const PDF_FILE = 'application/pdf,.pdf';

export const isPdfFile = (f: { type: string; name: string }) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
