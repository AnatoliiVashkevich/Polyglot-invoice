// WEB VERSION (owner, 2026-12-01): the browser's "choose a file" window (on an iPhone it opens Files), read as text.
// Used by "📇 From a contact file".

/** The text of the file the person picked, or null when they closed the window. */
export function pickTextFile(accept: string): Promise<string | null> {
  const doc = (globalThis as { document?: Document }).document;
  if (!doc) return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    const done = (text: string | null) => {
      input.remove();
      resolve(text);
    };
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return done(null);
      file.text().then(done, () => done(null));
    });
    input.addEventListener('cancel', () => done(null));
    doc.body.appendChild(input);
    input.click();
  });
}

/** Contact files: .vcf (vCard), as the iPhone, Android, iCloud and Google save them. */
export const CONTACT_FILE = '.vcf,text/vcard,text/x-vcard';
