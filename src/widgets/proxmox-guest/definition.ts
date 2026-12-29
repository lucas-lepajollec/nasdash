import { defineWidget } from '../define';

/** From a third of the page: narrower, its terminal and logs are too cramped to read. */
const DETAIL_WIDTHS = Array.from({ length: 17 }, (_, index) => index + 8);

export default defineWidget({
  type: 'proxmox-guest', group: 'proxmox', icon: 'lucide:AppWindow',
  nameKey: 'widget.proxmox-guest.name', descriptionKey: 'widget.proxmox-guest.description',
  access: { permission: 'proxmox' },
  sizes: { formats: DETAIL_WIDTHS, default: 16, minPx: 340, h: 560 },
});
