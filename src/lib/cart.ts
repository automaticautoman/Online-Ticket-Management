// Cart travels in the URL as items=<category_id>:<qty>,<category_id>:<qty>
export const MAX_PER_CATEGORY = 10;

export type CartLine = { categoryId: number; quantity: number };

export function parseItems(raw: unknown): CartLine[] | null {
  if (typeof raw !== "string" || !raw) return null;
  const lines: CartLine[] = [];
  const seen = new Set<number>();
  for (const part of raw.split(",")) {
    const m = /^(\d{1,9}):(\d{1,3})$/.exec(part);
    if (!m) return null;
    const categoryId = Number(m[1]);
    const quantity = Number(m[2]);
    if (quantity < 1 || quantity > MAX_PER_CATEGORY || seen.has(categoryId)) return null;
    seen.add(categoryId);
    lines.push({ categoryId, quantity });
  }
  return lines.length ? lines : null;
}
