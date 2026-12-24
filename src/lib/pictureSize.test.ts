import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { pictureSize } from './pictureSize';

const file = (...names: string[]) => path.join(process.cwd(), ...names);

describe('picture size', () => {
  it('reads real PNG, JPEG and WebP files, and nothing else', () => {
    expect(pictureSize(file('public/icons/icon-192.png'))).toEqual({ width: 192, height: 192 });
    expect(pictureSize(file('public/logo.svg'))).toBeNull();
    const webp = pictureSize(file('public/wallpapers/scenes/pond/nasdash.webp'))!;
    expect(webp.width).toBeGreaterThan(webp.height);
    expect(pictureSize(file('docs/assets/screenshots/nasdash-demo-docker.jpg'))!.width).toBeGreaterThan(200);
  });
});
