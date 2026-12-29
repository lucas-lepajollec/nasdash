import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'proxmox-backups', group: 'proxmox', icon: 'lucide:DatabaseBackup',
  nameKey: 'widget.proxmox-backups.name', descriptionKey: 'widget.proxmox-backups.description',
  access: { permission: 'proxmox' },
  sizes: { formats: ALL_WIDTHS, default: 8, minPx: 150, h: 320 },
});
