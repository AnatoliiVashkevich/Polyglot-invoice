// 🧾 Which receipt is a PDF. A saved one ends with ".pdf"; a file picked in the browser is a blob: address with no
// name in it, so the picker remembers the PDFs it handed out (a new PDF showed as an empty picture, 2026-12-13).
// No "@/" imports: tested with plain Node (receipt-file.test.ts).
const pdfs = new Set<string>();

/** The picker got a PDF at this address. */
export function rememberPdf(uri: string) {
  pdfs.add(uri);
}

/** A receipt's file name or address is a PDF. */
export const isPdf = (pathOrUri: string) => pdfs.has(pathOrUri) || /\.pdf$/i.test(pathOrUri);
