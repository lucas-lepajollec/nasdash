import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'ai-note', group: 'ai', icon: 'lucide:MessageSquareText',
  nameKey: 'widget.ai-note.name', descriptionKey: 'widget.ai-note.description',
  // An assistant may write there what it was allowed to see: viewers need their own permission.
  access: { permission: 'ai-note' },
  sizes: { formats: ALL_WIDTHS, default: 8, minPx: 150, h: 220 },
});
