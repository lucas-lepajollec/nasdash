import { describe, expect, it } from 'vitest';
import { commonLook, lookProps, readLook, setLook } from './look';
import type { Page, WidgetInstance } from './types';
import { validatePage } from './validation';

const widget = (id: string, settings = {}): WidgetInstance => ({ id, type: 'clock', settings, x: 0, y: 0, w: 6, h: 20 });
const page = (...widgets: WidgetInstance[]): Page => ({ id: 'p', name: 'P', icon: '', revision: 0, widgets });

describe('widget look', () => {
  it('reads only what it knows, within bounds', () => {
    expect(readLook({ look: { opacity: 4, blur: 8, radius: 'x', outline: false, accent: 'red;}', other: 1 } })).toEqual({ opacity: 1, blur: 8, outline: false });
    expect(readLook({ look: ['x'] })).toEqual({});
    expect(readLook(undefined)).toEqual({});
  });

  it('sets nothing on a widget without a look', () => {
    expect(lookProps({})).toEqual({ style: {}, data: {} });
    const { style, data } = lookProps({ opacity: 0.4, blur: 0, softEdges: 6, outline: true, accent: '#112233' });
    expect(style['--nd-card-bg']).toBe('rgba(var(--nd-card-bg-rgb), 0.4)');
    expect(data).toEqual({ 'data-look': '', 'data-look-blur': 'off', 'data-look-soft': 'on', 'data-look-outline': 'on', 'data-look-accent': '' });
  });

  it('changes several widgets at once, and leaves nothing behind when undone', () => {
    const start = page(widget('a', { style: 'digital' }), widget('b'), widget('c'));
    const next = setLook(start, ['a', 'b'], { radius: 12, blur: 4 });
    expect(next.widgets.map(item => readLook(item.settings).radius)).toEqual([12, 12, undefined]);
    expect(next.widgets[2]).toBe(start.widgets[2]);
    expect(setLook(next, ['a'], { radius: 12 })).toBe(next);
    expect(setLook(next, ['a', 'b'], { radius: null, blur: null })).toEqual(start);
    expect(() => validatePage(next)).not.toThrow();
  });

  it('says when several widgets differ', () => {
    const list = [widget('a', { look: { opacity: 0.5 } }), widget('b')];
    expect(commonLook(list, 'opacity')).toEqual({ value: 0.5, mixed: true });
    expect(commonLook(list, 'blur')).toEqual({ value: undefined, mixed: false });
  });
});
