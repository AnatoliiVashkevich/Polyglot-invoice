// Choosing a language from a long list (owner, 2026-11-21: "any language"): "Your languages" on top, then all of
// them A–Z, with a search by the English name, the language's own name or its code ("fr", "Fran", "Français").
// No "@/" imports: tested with plain Node (language-list.test.ts).

export type LanguageInfo = { code: string; name: string; native: string; pdf: boolean };

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function matchesLanguage(l: LanguageInfo, query: string): boolean {
  const q = fold(query.trim());
  if (!q) return true;
  return fold(l.name).includes(q) || fold(l.native).includes(q) || l.code === q;
}

/** mine = the user's languages in order (Settings, recently used); they come first, without repeating below. */
export function languageSections(all: LanguageInfo[], mine: string[], query: string): { top: LanguageInfo[]; rest: LanguageInfo[] } {
  const seen = new Set<string>();
  const top: LanguageInfo[] = [];
  for (const code of mine) {
    const l = all.find((x) => x.code === code);
    if (l && !seen.has(code) && matchesLanguage(l, query)) {
      top.push(l);
      seen.add(code);
    }
  }
  const rest = all.filter((l) => !seen.has(l.code) && matchesLanguage(l, query)).sort((a, b) => a.name.localeCompare(b.name));
  return { top, rest };
}
