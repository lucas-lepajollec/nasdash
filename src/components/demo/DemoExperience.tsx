'use client';

import { resetDemoTransport } from '@/lib/demoTransport';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CircleHelp, RotateCcw } from 'lucide-react';
import { useI18n } from '@/i18n/I18nProvider';
import { useConfig } from '@/hooks/useConfig';
import { LIGHT_THEMES } from '@/lib/themes';
import { requestProductTour } from '@/components/welcome/ProductTour';
import '../../app/demo.css';

const INTRO_KEY = 'lh-demo-intro-seen';
/**
 * Ambiance examples, as on the site: a theme, one of the bundled scenes and a
 * corner radius each. Applying one sets those three Appearance settings.
 */
const DEMO_LOOKS = [
  { id: 'nasdash', name: 'NasDash', theme: 'nasdash', scene: 'pond', radius: 12 },
  { id: 'dracula', name: 'Dracula', theme: 'dracula', scene: 'grotto', radius: 18 },
  { id: 'everforest', name: 'Everforest', theme: 'everforest-light', scene: 'valley', radius: 10 },
  { id: 'tokyo', name: 'Tokyo Night', theme: 'tokyo-night', scene: 'bridge', radius: 4 },
  { id: 'latte', name: 'Latte', theme: 'catppuccin-latte', scene: 'pond', radius: 22 },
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
        <button type="button" onClick={() => setGuideOpen(true)} className="nd-demo-chip-open" aria-label={t('demo.info')}>
          <span>{t('demo.chip')}</span>
          <CircleHelp size={14} aria-hidden="true" />
        </button>
        <span className="nd-demo-chip-sep" aria-hidden="true" />
        <button type="button" onClick={() => { void resetDemo(); }} className="nd-demo-chip-reset" aria-label={t('demo.resetAria')} title={t('demo.reset')}>
          <RotateCcw size={14} aria-hidden="true" />
        </button>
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
            <div className="nd-demo-look-list" role="radiogroup" aria-labelledby="nd-demo-looks-title" aria-describedby="nd-demo-looks-note">
              {DEMO_LOOKS.map(look => (
                <button key={look.id} type="button" role="radio" aria-checked={currentLook?.id === look.id} className="nd-demo-look" onClick={() => tryLook(look)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small static thumbnail */}
                  <img src={`/demo/looks/${look.id}.webp`} alt="" width={120} height={75} style={{ borderRadius: Math.min(look.radius, 14) }} />
                  <span>{look.name}</span>
                </button>
              ))}
            </div>
            <p id="nd-demo-looks-note" className="nd-demo-note">{t('demo.looksNote')}</p>
          </section>

          <div className="nd-demo-footer">
            <nav className="nd-demo-links" aria-label={t('demo.public')}>
              <a className="ndc-text-button" href={`${LINKS.site}${language === 'en' ? '' : `/${language}`}`} target="_blank" rel="noreferrer">{t('demo.site')}</a>
              <a className="ndc-text-button" href={`${LINKS.docs}/${language}/docs`} target="_blank" rel="noreferrer">{t('demo.docs')}</a>
              <a className="ndc-text-button" href={LINKS.source} target="_blank" rel="noreferrer">{t('demo.source')}</a>
            </nav>
            <div className="nd-demo-actions">
              <button type="button" className="nd-btn" onClick={closeGuide}>{t('demo.explore')}</button>
              <button type="button" className="nd-btn nd-btn-accent" onClick={startTour}>{t('demo.tour')}</button>
            </div>
          </div>
        </div>
      </dialog>
    </>,
    document.body,
  );
}
