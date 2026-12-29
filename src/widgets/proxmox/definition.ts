import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'proxmox', group: 'proxmox', icon: 'lucide:ServerCog',
  nameKey: 'widget.proxmox.name', descriptionKey: 'widget.proxmox.description',
  // What the server tells about the installation: viewers need its permission, shared by the three Proxmox widgets.
  access: { permission: 'proxmox' },
  sizes: { formats: ALL_WIDTHS, default: 8, minPx: 150, h: 320 },
});
