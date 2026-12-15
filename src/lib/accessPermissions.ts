import { WIDGET_CATALOG, WIDGET_GROUP_ORDER, type WidgetCatalogEntry } from '@/lib/widgets/catalog';

/**
 * What a viewer can be allowed to see, widget side: one entry per permission
 * named by widget definitions (`access.permission`), with every widget it
 * opens, filed under the kind of its first widget. Built from the catalog, so
 * a new widget shows up here by itself.
 */
export const ACCESS_PERMISSIONS: ReadonlyArray<{ id: string; group: WidgetCatalogEntry['group']; widgets: WidgetCatalogEntry[] }> = (() => {
  const byId = new Map<string, WidgetCatalogEntry[]>();
  for (const entry of WIDGET_CATALOG) {
    if (!entry.access || !('permission' in entry.access)) continue;
    const list = byId.get(entry.access.permission) ?? [];
    list.push(entry);
    byId.set(entry.access.permission, list);
  }
  return [...byId].map(([id, widgets]) => ({ id, group: widgets[0].group, widgets }))
    .sort((a, b) => WIDGET_GROUP_ORDER.indexOf(a.group) - WIDGET_GROUP_ORDER.indexOf(b.group));
})();
