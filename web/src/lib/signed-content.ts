// WEB VERSION (owner, 2026-12-02): what the client's signature on an estimate covers — the work, the prices, the tax,
// the client (the same rule as server/main.py _signed_content). Changing any of it removes the signature, so the
// app asks first. No "@/" imports: tested with plain Node.

type Line = { text?: string; qty?: number | string; price?: number | string; kind?: string; pct?: number | null };
type Doc = { lines?: Line[]; tax_rate?: number | string; client_id?: string | null };

const key = (d: Doc) =>
  JSON.stringify([
    (d.lines ?? []).map((l) => [String(l.text ?? ''), Number(l.qty ?? 0), Number(l.price ?? 0), l.kind ?? 'work', l.pct ?? null]),
    Number(d.tax_rate ?? 0),
    d.client_id ?? null,
  ]);

/** Would saving `after` change what the client signed in `before`? */
export function changesSigned(before: Doc, after: Doc): boolean {
  return key(before) !== key({ ...before, ...after });
}
