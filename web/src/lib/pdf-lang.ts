// 🌐 The PDF's language (owner, 2026-12-14): a line in the PDF window, right above «📤 Send», English unless the user
// picks another: "пусть будет строчка язык PDF. По умолчанию английский выбран", then "в предпросмотре сделать выбор
// языка… меняешь язык перед отправкой… и отправляешь". Papers often have to be in the country's language, and before,
// the client's language (on the client's card) picked it where the user didn't see it. «👁 На моём языке» (the
// client's PDF translated back into the user's language) is gone: the window shows the PDF in any language (the
// server still can, GET …/pdf?check=). The letter that goes with the PDF, the signature window and the reminders
// stay in the client's language.
// No "@/" imports: tested with plain Node.
import type { ClientLang, DocKind } from './client-words.ts';

/** Each time a task opens, its PDF starts in English. */
export const FIRST_PDF_LANG: ClientLang = 'en';

/** The PDF's address query (server: GET /api/entries/{id}/pdf): the document and its language. */
export const pdfQuery = (doc: DocKind, lang: ClientLang): string => `doc=${doc}&lang=${lang}`;

/** The «PDF language» list: every language, the picked one ticked, the client's own language marked under it. */
export function pdfLangChoices(names: Record<ClientLang, string>, picked: ClientLang, client: string | null | undefined, clientMark: string) {
  return (Object.keys(names) as ClientLang[]).map((key) => ({
    key,
    title: names[key],
    on: key === picked,
    ...(key === client ? { sub: clientMark } : {}),
  }));
}
