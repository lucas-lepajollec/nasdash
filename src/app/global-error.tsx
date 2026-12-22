'use client';

import { messages } from '@/i18n/messages';

/** The last resort: the page's own frame failed, so nothing of the interface (providers, styles) can be used. */
export default function GlobalError({ error }: { error: Error }) {
  const language = typeof navigator === 'undefined' ? 'en' : navigator.language.slice(0, 2);
  const text = messages[language as keyof typeof messages] ?? messages.en;
  return (
    <html lang={language in messages ? language : 'en'}>
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeContent: 'center', gap: 12, padding: 24, background: '#111318', color: '#e2e4e9', fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>{text['errors.app.title']}</h1>
        <p style={{ margin: 0, maxWidth: 440, lineHeight: 1.5 }}>{text['errors.app.text']}</p>
        <code style={{ fontSize: 12, opacity: 0.7, overflowWrap: 'anywhere' }}>{error.message}</code>
        <button type="button" style={{ justifySelf: 'start', height: 36, padding: '0 14px', border: 0, borderRadius: 6, background: '#5fd3e6', color: '#0b1518', font: 'inherit', fontWeight: 500 }} onClick={() => window.location.reload()}>{text['errors.app.reload']}</button>
      </body>
    </html>
  );
}
