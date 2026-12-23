import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'dockercontainers', group: 'docker', icon: 'lucide:Boxes',
  nameKey: 'widget.dockercontainers.name', descriptionKey: 'widget.dockercontainers.description',
  access: { permission: 'dockercontainers' },
  linkGroup: 'docker',
  // Kept for the pages that have it: it is the Containers widget (docker-container-list), compact.
  internal: true,
  // Every width, compact when narrow (the sizes policy in define.ts); width when added,
  // smallest usable width (px) and typical height (px) before measuring.
  sizes: { formats: ALL_WIDTHS, default: 6, minPx: 150, h: 320 },
});
