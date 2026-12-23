import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'proxy-certificates', group: 'network', icon: 'lucide:BadgeCheck',
  nameKey: 'widget.proxy-certificates.name', descriptionKey: 'widget.proxy-certificates.description',
  // The same names as the Domains widget: the same permission.
  access: { permission: 'proxy-domains' },
  // Every width, compact when narrow (the sizes policy in define.ts).
  sizes: { formats: ALL_WIDTHS, default: 6, minPx: 150, h: 240 },
});
