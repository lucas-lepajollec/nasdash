import { ALL_WIDTHS, defineWidget } from '../define';

export default defineWidget({
  type: 'ai-requests', group: 'ai', icon: 'lucide:MessageCircleQuestionMark',
  nameKey: 'widget.ai-requests.name', descriptionKey: 'widget.ai-requests.description',
  // Agreeing is for administrators, whatever the viewers may see.
  access: { adminOnly: true },
  sizes: { formats: ALL_WIDTHS, default: 8, minPx: 150, h: 160 },
});
