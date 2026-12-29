import { describe, expect, it } from 'vitest';
import { openingScroll, settleTime, turnsPage } from './MobilePager';

describe('turnsPage', () => {
  it('turns after a third of the screen, whatever the speed', () => {
    expect(turnsPage(-140, 0, 390)).toBe(true);
    expect(turnsPage(120, 0, 390)).toBe(false);
  });
  it('turns on a short flick, either way', () => {
    expect(turnsPage(-40, -0.6, 390)).toBe(true);
    expect(turnsPage(40, 0.6, 390)).toBe(true);
    expect(turnsPage(12, 0.6, 390)).toBe(false);
  });
  it('stays when the finger came back before lifting', () => {
    expect(turnsPage(-200, 0.5, 390)).toBe(false);
  });
});

describe('settleTime', () => {
  it('follows the finger, within bounds', () => {
    expect(settleTime(300, 0)).toBe(320);
    expect(settleTime(-150, 0)).toBe(191);
    expect(settleTime(300, 4)).toBe(180);
  });
});

describe('openingScroll', () => {
  it('keeps the position while the header shows', () => {
    expect(openingScroll(0, 68, 900, 2000)).toBe(0);
    expect(openingScroll(40, 68, 900, 2000)).toBe(40);
  });
  it('keeps the header out of sight once it is gone', () => {
    expect(openingScroll(500, 68, undefined, 2000)).toBe(68);
    expect(openingScroll(500, 68, 10, 2000)).toBe(68);
    expect(openingScroll(500, 68, 900, 2000)).toBe(900);
    // Coming back from a page opened just under the header.
    expect(openingScroll(68, 68, 900, 2000)).toBe(900);
  });
  it('never goes past the end of a shorter page', () => {
    expect(openingScroll(500, 68, 900, 300)).toBe(300);
    expect(openingScroll(500, 68, 900, -20)).toBe(0);
  });
});
