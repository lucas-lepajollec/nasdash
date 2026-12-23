/**
 * What the tops of the rows say of a list: how many columns it has, and how tall
 * its first `lines` lines are (null when it has no more than that).
 */
export function listShape(tops: readonly number[], lines: number): { height: number | null; columns: number } {
  const rows = [...new Set(tops)].sort((a, b) => a - b);
  return {
    height: rows.length > lines ? rows[lines] - rows[0] : null,
    columns: Math.max(1, tops.filter(top => top === rows[0]).length),
  };
}
