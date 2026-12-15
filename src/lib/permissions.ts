/** Empty historical lists remain unrestricted; this reserved ID explicitly denies all. */
export const NO_ACCESS = '__nasdash_none__';
export function permissionSelection(values: string[] | undefined, options: string[]): string[] {
  if (!values?.length) return [...options];
  return values.filter(value => value !== NO_ACCESS && options.includes(value));
}
/**
 * What is stored for a selection: nothing ticked denies all; everything
 * ticked (when the options are given) is saved as no restriction, so the
 * pages and widgets added later are open too.
 */
export function savedPermissions(values: string[], options?: readonly string[]): string[] {
  if (!values.length) return [NO_ACCESS];
  if (options?.length && options.every(option => values.includes(option))) return [];
  return [...new Set(values)];
}
