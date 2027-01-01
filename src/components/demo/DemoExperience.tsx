'use client';

import { resetDemoTransport } from '@/lib/demoTransport';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, RotateCcw } from 'lucide-react';
import { inSameLanguage, useI18n } from '@/i18n/I18nProvider';
import { useConfig } from '@/hooks/useConfig';
import { LIGHT_THEMES } from '@/lib/themes';
import { requestProductTour } from '@/components/welcome/ProductTour';
import '../../app/demo.css';
import { Button, IconButton } from '@/components/ui/Button';
import { Choices } from '@/components/ui/Choices';

const INTRO_KEY = 'lh-demo-intro-seen';
/**
 * Ambiance examples, as on the site: a theme, one of the bundled scenes and a
 * corner radius each. Applying one sets those three Appearance settings.
 */
const DEMO_LOOKS = [
  { id: 'nasdash', name: 'NasDash', theme: 'nasdash', scene: 'pond', radius: 12 },
  { id: 'rose-pine', name: 'Rosé Pine', theme: 'rose-pine-dark', scene: 'valley', radius: 18 },
  { id: 'ocean', name: 'Ocean', theme: 'ocean', scene: 'bridge', radius: 14 },
  { id: 'matrix', name: 'Matrix', theme: 'matrix-cyber', scene: 'grotto', radius: 4 },
  { id: 'gruvbox-light', name: 'Gruvbox Light', theme: 'gruvbox-light', scene: 'pond', radius: 10 },
] as const;
type DemoLook = (typeof DEMO_LOOKS)[number];
const sceneOf = (look: DemoLook) => `/wallpapers/scenes/${look.scene}/`;
const LINKS = {
  site: 'https://nasdash.lucas-homelab.fr',
  docs: 'https://docs.nasdash.lucas-homelab.fr',
  source: 'https://github.com/lucas-lepajollec/nasdash',
};

function readIntroSeen() {
  try {
    return sessionStorage.getItem(INTRO_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * The public demo's welcome: what NasDash is, what is safe to try, a theme to
 * try, then the dashboard tour or free exploration. A small chip reopens it.
 */
export default function DemoExperience() {
  const { t, language } = useI18n();
  const { config, updateConfig } = useConfig();
  const settings = config?.settings;
  const currentLook = DEMO_LOOKS.find(look => (settings?.theme || 'nasdash') === look.theme && (settings?.backgroundImage || sceneOf(DEMO_LOOKS[0])) === sceneOf(look));
  const tryLook = (look: DemoLook) => {
    void updateConfig({ theme: look.theme, mode: LIGHT_THEMES.includes(look.theme) ? 'light' : 'dark', backgroundImage: sceneOf(look), borderRadius: look.radius });
  };
  const [mounted, setMounted] = useState(false);
  const [isGuideOpen, setGuideOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setMounted(true);
    setGuideOpen(!readIntroSeen());
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isGuideOpen && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus({ preventScroll: true });
      dialog.scrollTop = 0;
    }
    if (!isGuideOpen && dialog.open) dialog.close();
  }, [isGuideOpen]);

  const closeGuide = () => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {
      /* ignore */
    }
    setGuideOpen(false);
  };

  const startTour = () => {
    closeGuide();
    window.setTimeout(requestProductTour, 250);
  };

  const resetDemo = async () => {
    try {
      sessionStorage.removeItem(INTRO_KEY);
    } catch {
      /* ignore */
    }
    setAnnouncement(t('demo.resetting'));
    await resetDemoTransport();
    await fetch('/api/demo/reset', { method: 'POST' });
    window.location.reload();
  };

  // Phones reach the welcome and the reset from the menu sheet instead of the chip.
  const resetRef = useRef(resetDemo);
  useEffect(() => { resetRef.current = resetDemo; });
  useEffect(() => {
    const listen = (event: Event) => {
      const action = (event as CustomEvent<string>).detail;
      if (action === 'about') setGuideOpen(true);
      if (action === 'reset') void resetRef.current();
    };
    window.addEventListener('nasdash:demo', listen);
    return () => window.removeEventListener('nasdash:demo', listen);
  }, []);

  const points = [t('demo.point.edit'), t('demo.point.safe'), t('demo.point.reset')];

  if (!mounted) return null;

  return createPortal(
    <>
      <div className={`nd-demo-chip${isGuideOpen ? ' is-hidden' : ''}`}>
        <Button variant="quiet" size="s" onClick={() => setGuideOpen(true)} aria-label={t('demo.info')}>{t('demo.chip')}<CircleHelp /></Button>
        <span className="nd-demo-chip-sep" aria-hidden="true" />
        <IconButton label={t('demo.resetAria')} title={t('demo.reset')} size="m" round onClick={() => { void resetDemo(); }}><RotateCcw /></IconButton>
      </div>

      <p className="sr-only" aria-live="polite">{announcement}</p>

      <dialog
        ref={dialogRef}
        onClick={(event) => {
          if (event.target === dialogRef.current) closeGuide();
        }}
        onCancel={(event) => {
          event.preventDefault();
          closeGuide();
        }}
        onClose={closeGuide}
        aria-labelledby="nd-demo-title"
        aria-describedby="nd-demo-body"
        className="nd-demo-dialog"
      >
        <div className="nd-demo-inner">
          <div className="nd-demo-brand">
            {/* eslint-disable-next-line @next/next/no-img-element -- a small static SVG */}
            <img src="/logo.svg" alt="" width={16} height={16} />
            NasDash
            <span className="nd-demo-badge">{t('demo.public')}</span>
          </div>

          <h2 ref={titleRef} id="nd-demo-title" tabIndex={-1} className="nd-demo-title">{t('demo.welcome.title')}</h2>
          <p id="nd-demo-body" className="nd-demo-lead">{t('demo.welcome.lead')}</p>

          <ul className="nd-demo-points">
            {points.map(text => <li key={text}>{text}</li>)}
          </ul>

          <section className="nd-demo-looks" aria-labelledby="nd-demo-looks-title">
            <h3 id="nd-demo-looks-title" className="nd-demo-label">{t('demo.looks')}</h3>
            <Choices
              label={t('demo.looks')}
              frame="picture"
              min={90}
              className="nd-demo-look-list"
              value={currentLook?.id}
              onChange={id => { const look = DEMO_LOOKS.find(item => item.id === id); if (look) tryLook(look); }}
              options={DEMO_LOOKS.map(look => ({
                value: look.id,
                name: look.name,
                radius: Math.min(look.radius, 14),
                // eslint-disable-next-line @next/next/no-img-element -- a small static thumbnail
                preview: <img src={`/demo/looks/${look.id}.webp`} alt="" width={120} height={75} />,
              }))}
            />
            <p id="nd-demo-looks-note" className="nd-demo-note">{t('demo.looksNote')}</p>
          </section>

          <div className="nd-demo-footer">
            <nav className="nd-demo-links" aria-label={t('demo.public')}>
              <Button variant="link" href={`${LINKS.site}${language === 'en' ? '' : `/${language}`}`} target="_blank" rel="noreferrer">{t('demo.site')}</Button>
              <Button variant="link" href={`${LINKS.docs}/${language}/docs`} target="_blank" rel="noreferrer">{t('demo.docs')}</Button>
              <Button variant="link" href={inSameLanguage('/login?setup')}>{t('demo.firstStart')}</Button>
              <Button variant="link" href={LINKS.source} target="_blank" rel="noreferrer">{t('demo.source')}</Button>
            </nav>
            <div className="nd-demo-actions">
              <Button onClick={closeGuide}>{t('demo.explore')}</Button>
              <Button variant="primary" onClick={startTour}>{t('demo.tour')}</Button>
            </div>
          </div>
        </div>
      </dialog>
    </>,
    document.body,
  );
}
