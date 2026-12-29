import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'proxmox-guests', group: 'proxmox', icon: 'lucide:MonitorCog',
  nameKey: 'widget.proxmox-guests.name', descriptionKey: 'widget.proxmox-guests.description',
  access: { permission: 'proxmox' },
  sizes: { formats: ALL_WIDTHS, default: 12, minPx: 150, h: 380 },
});
