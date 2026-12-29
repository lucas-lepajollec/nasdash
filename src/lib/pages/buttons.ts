/**
 * Settings of the buttons widget (hide information, notifications, edit mode,
 * settings, account). Like the page menu, the buttons share one set for every
 * page (`settings.pageButtons` in the configuration) unless a widget keeps its
 * own (`ownSettings`). Edit mode, the settings and the account always show:
 * without them a page could lose its way back.
 */
export type ButtonsStyle = 'separate' | 'bar' | 'menu';
export const BUTTONS_STYLES: readonly ButtonsStyle[] = ['separate', 'bar', 'menu'];

export interface ButtonsSettings {
  style: ButtonsStyle;
  /** The eye: hide and show addresses, names and other private information. */
  eye: boolean;
  /** The notifications (administrators). */
  bell: boolean;
  /** The account's name next to its icon. */
  name: boolean;
}

export function resolveButtonsSettings(widget: Record<string, unknown>, shared: unknown): ButtonsSettings {
  const from = widget.ownSettings === true ? widget : typeof shared === 'object' && shared !== null ? shared as Record<string, unknown> : {};
  return {
    style: BUTTONS_STYLES.includes(from.style as ButtonsStyle) ? from.style as ButtonsStyle : 'separate',
    eye: from.eye !== false,
    bell: from.bell !== false,
    name: from.name !== false,
  };
}
