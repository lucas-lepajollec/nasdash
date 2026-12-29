'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useConfig } from '@/hooks/useConfig';
import { usePages } from '@/providers/PagesProvider';
import { inSameLanguage, useI18n } from '@/i18n/I18nProvider';
import { UI_LANGUAGES, type UiLanguage } from '@/i18n/messages';
import { demoFetch } from '@/lib/demoTransport';
import { BUNDLED_WALLPAPERS, isBundledWallpaper, resolveWallpaper } from '@/lib/wallpapers';
import { ALWAYS, connectedFamilies, familyWidgetConnected, PRESELECTED, SUGGESTIONS } from '@/lib/welcome/guideFamilies';
import { insertWidget, newWidgetInstance } from '@/lib/pages/operations';
import type { Page } from '@/lib/pages/types';
import { getWidgetCatalogEntry } from '@/lib/widgets/catalog';
import CustomSelect from '@/components/shared/CustomSelect';
import { IntegrationsTab } from '@/components/modals/settings/tabs/IntegrationsTab';
import { CalmeHeading, CalmeRow } from '@/components/modals/settings/shared/CalmeControls';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { WelcomeShell, WelcomeTitle } from './WelcomeShell';
import { Choices, OptionCard, Segmented, moveChoice } from '@/components/ui/Choices';
import { WallpaperPreview } from '@/components/modals/ThemePreview';
import { WidgetIcon } from '@/components/shared/WidgetIcon';

type Step = 'account' | 'appearance' | 'integrations' | 'widgets' | 'access';
const STEPS: readonly Step[] = ['account', 'appearance', 'integrations', 'widgets', 'access'];

interface GuideNav { busy: boolean; onBack: () => void; onSkip: () => void }
/** Back, skip (possible once the account is secured) and the step's own main action: the settings' buttons. */
function GuideFooter({ nav, primary, note }: { nav?: GuideNav; primary: React.ReactNode; note?: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <footer className="ndw-guide-actions">
      {nav && <Button onClick={nav.onBack} disabled={nav.busy}>{t('welcome.back')}</Button>}
      <span className="ndw-spacer">{note}</span>
      {nav && <Button variant="link" onClick={nav.onSkip} disabled={nav.busy}>{t('welcome.skip')}</Button>}
      {primary}
    </footer>
  );
}
function Primary({ busy, onClick, children, disabled, submit, form }: { busy: boolean; onClick?: () => void; children: React.ReactNode; disabled?: boolean; submit?: boolean; form?: string }) {
  return (
    <Button variant="primary" busy={busy} type={submit ? 'submit' : 'button'} form={form} onClick={onClick} disabled={busy || disabled}>{children}</Button>
  );
}
/** The settings' heading: where you are, a large title, what the step is for. */
function StepHead({ index, step }: { index: number; step: Step }) {
  const { t } = useI18n();
  return (
    <div className="ndc-settings-head">
      <span className="ndc-settings-crumb">{t('welcome.guide.position', { current: index + 1, total: STEPS.length })}</span>
      <h1 className="ndc-settings-title">{t(`welcome.${step}.title`)}</h1>
      <p className="ndc-settings-desc">{t(`welcome.${step}.lead`)}</p>
    </div>
  );
}

export function FirstRunGuide({ wallpaper: initialWallpaper, demo = false }: { wallpaper: string; /** Played in the public demo: no password is asked for real, nor sent. */ demo?: boolean }) {
  const { t, language, setLanguage } = useI18n();
  const { config, updateConfig } = useConfig();
  const [step, setStep] = useState<Step>('account');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wallpaper, setWallpaper] = useState(isBundledWallpaper(config?.settings?.backgroundImage) ? config!.settings.backgroundImage! : initialWallpaper);
  const index = STEPS.indexOf(step);
  // The browser's language, spoken since the first screen, becomes the installation's.
  const kept = useRef(false);
  useEffect(() => {
    if (!config || kept.current) return;
    kept.current = true;
    if ((config.settings?.uiLanguage ?? 'en') !== language) void updateConfig({ uiLanguage: language });
  }, [config, language, updateConfig]);

  const finish = async () => {
    setBusy(true); setError(null);
    try {
      const response = await demoFetch('/api/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'complete' }) });
      if (!response.ok) throw new Error(t('welcome.error.save'));
      window.location.href = inSameLanguage('/?tour');
    } catch (cause) { setError(cause instanceof Error ? cause.message : t('welcome.error.save')); setBusy(false); }
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await action(); } catch (cause) { setError(cause instanceof Error ? cause.message : t('welcome.error.save')); } finally { setBusy(false); }
  };
  const next = () => setStep(STEPS[Math.min(STEPS.length - 1, index + 1)]);
  const back = () => setStep(STEPS[Math.max(0, index - 1)]);
  const nav: GuideNav = { busy, onBack: back, onSkip: () => void finish() };

  const mode = config?.settings?.mode === 'light' ? 'light' : 'dark';
  const look = useMemo(() => ({ ...config?.settings, backgroundImage: wallpaper }), [config?.settings, wallpaper]);
  return (
    <WelcomeShell look={look}>
      <div className="ndw-guide">
        <nav className="ndw-guide-nav" aria-label={t('welcome.guide.steps')}>
          <div className="ndw-guide-name"><WelcomeTitle>NasDash</WelcomeTitle></div>
          <ol className="ndw-steps">
            {STEPS.map((item, position) => (
              <li key={item} className={`ndw-step ${position < index ? 'is-done' : position === index ? 'is-now' : ''}`} aria-current={position === index ? 'step' : undefined}>
                <span className="ndw-step-name">{t(`welcome.step.${item}`)}</span>
                {position < index && <Check size={14} aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </nav>
        <section className="ndw-guide-body">
          {step === 'account' && <AccountStep demo={demo} index={index} busy={busy} error={error} run={run} onDone={next} />}
          {step === 'appearance' && (
            <AppearanceStep index={index} error={error} nav={nav} onNext={next} wallpaper={wallpaper} language={language} mode={mode}
              onLanguage={value => { setLanguage(value); void run(async () => { await updateConfig({ uiLanguage: value }); }); }}
              onMode={value => void run(async () => { await updateConfig({ mode: value }); })}
              onWallpaper={value => { setWallpaper(value); void run(async () => { await updateConfig({ backgroundImage: value }); }); }} />
          )}
          {step === 'integrations' && <IntegrationsStep index={index} error={error} nav={nav} onNext={next} />}
          {step === 'widgets' && <WidgetsStep index={index} error={error} nav={nav} busy={busy} run={run} onDone={next} />}
          {step === 'access' && <AccessStep index={index} error={error} nav={nav} busy={busy} run={run} onDone={() => void finish()} />}
        </section>
      </div>
    </WelcomeShell>
  );
}

/** One step: its scrolling content under the settings' heading, then the footer, always visible. */
function StepFrame({ index, step, error, children, footer }: { index: number; step: Step; error: string | null; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <>
      <div className="ndw-guide-scroll">
        <StepHead index={index} step={step} />
        <div className="ndw-guide-content">
          {error && <p className="ndw-alert is-error" role="alert">{error}</p>}
          {children}
        </div>
      </div>
      {footer}
    </>
  );
}

function AccountStep({ demo, index, busy, error, run, onDone }: { demo: boolean; index: number; busy: boolean; error: string | null; run: (action: () => Promise<void>) => Promise<void>; onDone: () => void }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (demo) { onDone(); return; }
    if (password.length < 12) return setProblem(t('welcome.account.tooShort'));
    if (password !== confirm) return setProblem(t('welcome.account.mismatch'));
    setProblem(null);
    void run(async () => {
      const saved = await demoFetch('/api/auth/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', role: 'admin', password }) });
      if (!saved.ok) throw new Error(t('welcome.error.save'));
      // A new password ends the sessions of the account, this one too: sign in again with it, then carry on.
      const signedIn = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password }) });
      if (!signedIn.ok) throw new Error(t('login.authFailed'));
      onDone();
    });
  };
  return (
    <StepFrame index={index} step="account" error={error ?? problem} footer={<GuideFooter primary={<Primary busy={busy} submit form="setup-account">{t('welcome.continue')}</Primary>} />}>
      <form id="setup-account" className="ndw-guide-fields" onSubmit={submit} noValidate>
        <CalmeField label={t('welcome.signIn.username')} htmlFor="setup-user">
          <input id="setup-user" className="nd-input" value={demo ? 'demo' : 'admin'} readOnly autoComplete="username" />
        </CalmeField>
        <CalmeField label={t('welcome.account.password')} htmlFor="setup-password">
          <input id="setup-password" type="password" className="nd-input" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" autoFocus disabled={busy} />
        </CalmeField>
        <CalmeField label={t('welcome.account.confirm')} htmlFor="setup-confirm">
          <input id="setup-confirm" type="password" className="nd-input" value={confirm} onChange={event => setConfirm(event.target.value)} autoComplete="new-password" disabled={busy} />
        </CalmeField>
        <p className="ndw-small">{t(demo ? 'welcome.account.demo' : 'welcome.account.hint')}</p>
      </form>
    </StepFrame>
  );
}

function AppearanceStep({ index, error, nav, onNext, wallpaper, language, mode, onLanguage, onMode, onWallpaper }: {
  index: number; error: string | null; nav: GuideNav; onNext: () => void; wallpaper: string; language: UiLanguage; mode: 'light' | 'dark'; onLanguage: (value: UiLanguage) => void; onMode: (value: 'light' | 'dark') => void; onWallpaper: (value: string) => void;
}) {
  const { t } = useI18n();
  // The wallpaper that follows the theme shows the picture of NasDash's own theme, light or dark as chosen here.
  const tileTheme = 'nasdash', tileLight = mode === 'light';
  return (
    <StepFrame index={index} step="appearance" error={error} footer={<GuideFooter nav={nav} primary={<Primary busy={nav.busy} onClick={onNext}>{t('welcome.continue')}</Primary>} />}>
      <section className="ndc-set-block">
        <CalmeHeading>{t('welcome.appearance.display')}</CalmeHeading>
        <CalmeRow label={t('welcome.appearance.language')}>
          <div style={{ width: 200 }}>
            <CustomSelect ariaLabel={t('welcome.appearance.language')} value={language} onChange={value => onLanguage(value as UiLanguage)} options={UI_LANGUAGES.map(item => ({ value: item.id, label: item.label }))} />
          </div>
        </CalmeRow>
        <CalmeRow label={t('welcome.appearance.mode')}>
          <Segmented label={t('welcome.appearance.mode')} value={mode}
            options={[{ value: 'dark', label: t('welcome.appearance.dark') }, { value: 'light', label: t('welcome.appearance.light') }]}
            onChange={value => onMode(value)} />
        </CalmeRow>
      </section>
      <section className="ndc-set-block">
        <CalmeHeading info={t('welcome.appearance.wallpaperHint')}>{t('welcome.appearance.wallpaper')}</CalmeHeading>
        {/* The tiles of Settings → Appearance → Wallpaper. */}
        <Choices
          label={t('welcome.appearance.wallpaper')}
          frame="picture"
          min={150}
          className="ndc-wallpapers"
          value={wallpaper}
          onChange={onWallpaper}
          options={BUNDLED_WALLPAPERS.map(item => ({ value: item.src, label: t(`wallpaper.${item.id}`), preview: <WallpaperPreview url={resolveWallpaper(item.src, tileTheme, false, tileLight)} /> }))}
        />
      </section>
    </StepFrame>
  );
}

/** Settings → Integrations itself: everything NasDash connects to is there, whatever is added later. */
function IntegrationsStep({ index, error, nav, onNext }: { index: number; error: string | null; nav: GuideNav; onNext: () => void }) {
  const { t } = useI18n();
  return (
    <StepFrame index={index} step="integrations" error={error} footer={<GuideFooter nav={nav} primary={<Primary busy={nav.busy} onClick={onNext}>{t('welcome.continue')}</Primary>} />}>
      <IntegrationsTab guide onOpenTab={() => {}} />
    </StepFrame>
  );
}

function WidgetsStep({ index, error, nav, busy, run, onDone }: { index: number; error: string | null; nav: GuideNav; busy: boolean; run: (action: () => Promise<void>) => Promise<void>; onDone: () => void }) {
  const { t } = useI18n();
  const { config } = useConfig();
  const home = usePages().pages[0];
  const connectedTypes = useMemo(() => new Set((config?.integrations ?? []).map(instance => instance.type)), [config?.integrations]);
  const families = useMemo(
    () => connectedFamilies(connectedTypes, (config?.devices ?? []).length > 0, (config?.dockerHosts ?? []).length > 0),
    [config?.devices, config?.dockerHosts, connectedTypes],
  );
  const offered = SUGGESTIONS.filter(item => families.has(item.family)).flatMap(item => item.widgets).filter(widget => familyWidgetConnected(widget, connectedTypes) && getWidgetCatalogEntry(widget));
  const always = ALWAYS.filter(widget => getWidgetCatalogEntry(widget));
  // Home already holds the clock and the weather: they start ticked, like the main widgets of what is connected.
  const onHome = useMemo(() => new Set((home?.widgets ?? []).map(widget => widget.type)), [home]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set([...offered, ...always].filter(widget => PRESELECTED.has(widget) || onHome.has(widget))));
  const toggle = (widget: string) => setChosen(current => { const nextSet = new Set(current); if (nextSet.has(widget)) nextSet.delete(widget); else nextSet.add(widget); return nextSet; });

  const save = () => void run(async () => {
    const response = await demoFetch('/api/pages', { cache: 'no-store' });
    const document = await response.json() as { pages?: Page[] };
    const current = document.pages?.[0];
    if (!current) throw new Error(t('welcome.error.save'));
    const listed = new Set([...offered, ...always]);
    // Unticked widgets of the list leave Home; ticked ones not there yet arrive, in the order shown, each in the first free place.
    const kept = current.widgets.filter(widget => !listed.has(widget.type) || chosen.has(widget.type));
    const present = new Set(kept.map(widget => widget.type));
    const page = [...offered, ...always].filter(widget => chosen.has(widget) && !present.has(widget))
      .reduce((draft, widget) => insertWidget(draft, newWidgetInstance(widget, {}, draft)), { ...current, widgets: kept });
    const saved = await demoFetch('/api/pages', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ page }) });
    if (!saved.ok) throw new Error(t('welcome.error.save'));
    onDone();
  });

  // The cards of the widget library.
  const card = (widget: string) => {
    const entry = getWidgetCatalogEntry(widget)!;
    const picked = chosen.has(widget);
    return (
      <OptionCard key={widget} icon={<WidgetIcon type={entry.type} />} title={t(entry.nameKey)} detail={t(entry.descriptionKey)} picked={picked} onClick={() => toggle(widget)} />
    );
  };
  return (
    <StepFrame index={index} step="widgets" error={error} footer={
      <GuideFooter nav={nav} note={t('welcome.widgets.count', { count: chosen.size })}
        primary={<Primary busy={busy} onClick={save}>{t('welcome.continue')}</Primary>} />
    }>
      {offered.length > 0 && (
        <section className="ndc-set-block">
          <CalmeHeading>{t('welcome.widgets.fromIntegrations')}</CalmeHeading>
          <div className="nd-option-cards">{offered.map(card)}</div>
        </section>
      )}
      <section className="ndc-set-block">
        <CalmeHeading>{t('welcome.widgets.always')}</CalmeHeading>
        <div className="nd-option-cards">{always.map(card)}</div>
      </section>
    </StepFrame>
  );
}

function AccessStep({ index, error, nav, busy, run, onDone }: { index: number; error: string | null; nav: GuideNav; busy: boolean; run: (action: () => Promise<void>) => Promise<void>; onDone: () => void }) {
  const { t } = useI18n();
  const { updateConfig } = useConfig();
  const [mode, setMode] = useState<'private' | 'public'>('private');
  const save = () => void run(async () => {
    if (mode === 'public' && !await updateConfig({ securityMode: 'public' })) throw new Error(t('welcome.error.save'));
    onDone();
  });
  return (
    <StepFrame index={index} step="access" error={error} footer={<GuideFooter nav={{ ...nav, onSkip: onDone }} primary={<Primary busy={busy} onClick={save}>{t('welcome.access.finish')}</Primary>} />}>
      {/* The cards of the widget library, one choice at a time. */}
      <div className="nd-option-cards" role="radiogroup" aria-label={t('welcome.access.title')} onKeyDown={event => moveChoice(event)}>
        {(['private', 'public'] as const).map(value => (
          <OptionCard key={value} radio icon={value === 'private' ? <Lock /> : <Globe />} title={t(`welcome.access.${value}`)} detail={t(`welcome.access.${value}.hint`)} picked={mode === value} onClick={() => setMode(value)} />
        ))}
      </div>
    </StepFrame>
  );
}
