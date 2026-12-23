import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'metric-load', group: 'system', icon: 'lucide:ChartNoAxesColumn',
  nameKey: 'widget.metricLoad.name', descriptionKey: 'widget.metricLoad.description',
  access: { permission: 'devices' },
  // Every width, compact when narrow (the sizes policy in define.ts); width when added,
  // smallest usable width (px) and typical height (px) before measuring.
  sizes: { formats: ALL_WIDTHS, default: 6, minPx: 150, h: 220 },
});
