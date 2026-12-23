import { defineWidget, WIDE_WIDTHS } from '../define';

export default defineWidget({
  type: 'network-topology', group: 'network', icon: 'lucide:Network',
  nameKey: 'widget.networkTopology.name', descriptionKey: 'widget.networkTopology.description',
  maxInstances: 1,
  access: { requirement: { tabs: ['networks'], widgets: ['networkgraph'] } }, settingsTab: 'widget-topology',
  // Widths it can be resized to (columns out of 24), width when added,
  // smallest usable width (px) and typical height (px) before measuring.
  sizes: { formats: WIDE_WIDTHS, default: 18, minPx: 420, h: 760 },
});
