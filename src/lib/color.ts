/** Colour arithmetic for custom themes: hex in, hex out; lightness and hue in OKLCH, contrast as WCAG measures it. */
export type Rgb = [number, number, number];

export const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
export const hexToRgb = (hex: string): Rgb => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16)) as Rgb;
export const rgbToHex = (rgb: readonly number[]) => `#${rgb.map(part => Math.round(Math.min(255, Math.max(0, part))).toString(16).padStart(2, '0')).join('')}`;

/** `share` (0–1) of `a` over `b`. */
export function mix(a: string, b: string, share: number): string {
  const [x, y] = [hexToRgb(a), hexToRgb(b)];
  return rgbToHex(x.map((part, index) => part * share + y[index] * (1 - share)));
}

const toLinear = (part: number) => { const value = part / 255; return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4; };
const fromLinear = (value: number) => 255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export interface Oklch { l: number; c: number; h: number }

export function toOklch(hex: string): Oklch {
  const [r, g, b] = hexToRgb(hex).map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(x, y), h: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360 };
}

/** The closest colour a screen can show: too vivid, it is made greyer, its hue and lightness kept. */
export function fromOklch({ l, c, h }: Oklch): string {
  const angle = h * Math.PI / 180;
  const linear = (chroma: number) => {
    const x = chroma * Math.cos(angle), y = chroma * Math.sin(angle);
    const a = (l + 0.3963377774 * x + 0.2158037573 * y) ** 3;
    const b = (l - 0.1055613458 * x - 0.0638541728 * y) ** 3;
    const d = (l - 0.0894841775 * x - 1.291485548 * y) ** 3;
    return [4.0767416621 * a - 3.3077115913 * b + 0.2309699292 * d, -1.2684380046 * a + 2.6097574011 * b - 0.3413193965 * d, -0.0041960863 * a - 0.7034186147 * b + 1.707614701 * d];
  };
  let chroma = c;
  for (let step = 0; step < 24 && linear(chroma).some(part => part < -0.0005 || part > 1.0005); step += 1) chroma *= 0.9;
  return rgbToHex(linear(chroma).map(part => fromLinear(Math.min(1, Math.max(0, part)))));
}

/** `color` made lighter or darker, its hue kept, until it reads at `ratio` on `ground`. */
export function readableOn(color: string, ground: string, ratio: number): string {
  if (contrast(color, ground) >= ratio) return color;
  const base = toOklch(color);
  const up = luminance(ground) < 0.18;
  for (let l = base.l; l >= 0 && l <= 1; l += up ? 0.02 : -0.02) {
    const next = fromOklch({ ...base, l });
    if (contrast(next, ground) >= ratio) return next;
  }
  return up ? '#ffffff' : '#000000';
}
