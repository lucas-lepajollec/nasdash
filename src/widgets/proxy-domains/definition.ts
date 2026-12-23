import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'proxy-domains', group: 'network', icon: 'lucide:Globe',
  nameKey: 'widget.proxy-domains.name', descriptionKey: 'widget.proxy-domains.description',
  // The names and addresses of the installation: viewers need their own permission.
  access: { permission: 'proxy-domains' },
  // Every width, compact when narrow (the sizes policy in define.ts).
  sizes: { formats: ALL_WIDTHS, default: 8, minPx: 150, h: 300 },
});
