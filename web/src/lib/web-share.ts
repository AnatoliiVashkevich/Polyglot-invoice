// The web version (web/, owner 2026-11-29): share text from a browser. The browser's own share window when it has one
// (phones, some computers), otherwise the text is copied. No "@/" imports.

type Nav = { share?: (d: { text?: string; title?: string; url?: string }) => Promise<void>; clipboard?: { writeText(t: string): Promise<void> } };
const nav = (): Nav => ((globalThis as { navigator?: Nav }).navigator ?? {});

/** 'shared' | 'copied' | 'cancelled' | 'failed' */
export async function shareText(text: string, title?: string): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  const n = nav();
  if (n.share) {
    try {
      await n.share({ text, title });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'failed';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await nav().clipboard?.writeText(text);
    return !!nav().clipboard;
  } catch {
    return false;
  }
}
