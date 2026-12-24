'use client';

import React from 'react';
import { Emoji } from './Emoji';

/** An imported logo (or a picture address) rather than an emoji or a symbol. */
export const isPictureIcon = (icon: string) => /^(\/api\/(logos|wallpapers)\/|https?:\/\/)/.test(icon);

/**
 * An icon chosen in the icon window: an emoji, a `lucide:` symbol (drawn in
 * the dashboard's icon style) or an imported logo, at a given size.
 */
export function IconGlyph({ icon, size, className = '' }: { icon: string; size: number; className?: string }) {
  if (isPictureIcon(icon)) {
    // eslint-disable-next-line @next/next/no-img-element -- imported logos are served as they are.
    return <img src={icon} alt="" width={size} height={size} className={`nd-icon-glyph ${className}`} style={{ objectFit: 'contain' }} />;
  }
  return (
    <span className={`nd-icon-glyph ${className}`} style={{ width: size, height: size, fontSize: size * 0.84 }} aria-hidden="true">
      <Emoji emoji={icon} />
    </span>
  );
}
