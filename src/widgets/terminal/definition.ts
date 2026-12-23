import { defineWidget } from '../define';

/** From a third of the page: narrower, a shell is too cramped to use. */
const TERMINAL_WIDTHS = Array.from({ length: 17 }, (_, index) => index + 8);

export default defineWidget({
  type: 'terminal', group: 'system', icon: 'lucide:SquareTerminal',
  nameKey: 'widget.terminal.name', descriptionKey: 'widget.terminal.description',
  // A shell on the machines: administrators only, whatever the viewers may see.
  access: { adminOnly: true },
  sizes: { formats: TERMINAL_WIDTHS, default: 12, minPx: 340, h: 380 },
});
