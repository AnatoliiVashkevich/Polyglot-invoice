// A receipt photo picked on the Expenses screen goes to the expense form without the address bar (a photo can be a
// long data: address). The form reads it while it is drawn, and lets it go once it is on the screen: React can draw a
// screen twice before showing it, and a photo taken away by the first drawing was lost (the form opened empty).
// No "@/" imports.
let picked: string | null = null;

export function handOffPhoto(uri: string) {
  picked = uri;
}

/** The photo handed over; it stays until letGoPhoto(). */
export function handedPhoto(): string | null {
  return picked;
}

/** The form shows the photo: it is not handed over again. */
export function letGoPhoto() {
  picked = null;
}
