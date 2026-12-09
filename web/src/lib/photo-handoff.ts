// A receipt photo picked on the Expenses screen goes to the expense form without the address bar (a photo can be a
// long data: address). The form takes it once. No "@/" imports.
let picked: string | null = null;

export function handOffPhoto(uri: string) {
  picked = uri;
}

export function takePhoto(): string | null {
  const uri = picked;
  picked = null;
  return uri;
}
