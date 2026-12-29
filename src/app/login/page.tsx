'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Copy, Check } from 'lucide-react';
import { inSameLanguage, useI18n } from '@/i18n/I18nProvider';
import { CalmeField } from '@/components/shared/CalmeDialog';
import { normalizeSetupCode, WelcomeShell, WelcomeTitle, useSetupStatus, useWelcomeLanguage } from '@/components/welcome/WelcomeShell';
import { DEMO_PASSWORD, DEMO_SETUP_CODE, DEMO_USERS } from '@/lib/demoAccounts';
import '../welcome.css';
import { Button, IconButton } from '@/components/ui/Button';

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginFallback() {
  const { t } = useI18n();
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--nd-bg)' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 36, height: 36, borderRadius: '50%', border: '3px solid var(--nd-card-border)', borderTopColor: 'var(--nd-accent)', animation: 'spin 0.8s linear infinite' }} />
        <span style={{ font: 'var(--nd-type-note)', color: 'var(--nd-text-muted)' }}>{t('Chargement…')}</span>
      </div>
    </div>
  );
}

// The documented offline recovery: NasDash stopped, so its account cache cannot overwrite the new password.
const RESET_COMMAND = 'docker compose stop nasdash && docker compose run --rm --no-deps --entrypoint node nasdash scripts/reset-password.mjs admin && docker compose up -d nasdash';
const SETUP_COMMAND = 'docker compose logs nasdash | grep "Setup code"';

function LoginForm() {
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [forgotten, setForgotten] = useState(false);
  const setup = useSetupStatus();
  useWelcomeLanguage(setup);
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedRedirect = searchParams.get('redirect');
  const notice = searchParams.get('reason') === 'password-changed'
    ? t('login.passwordChanged')
    : null;
  const redirectTo = requestedRedirect && /^\/(?!\/)/.test(requestedRedirect) && !requestedRedirect.includes('\\')
    ? requestedRedirect
    : '/';

  // Already signed in: straight to the requested page.
  useEffect(() => {
    async function checkSession() {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = await res.json();
        // Already signed in, one may still ask to see the demo's first start.
        if (data.user && !data.user.isAnonymous && !searchParams.has('setup')) {
          router.replace(redirectTo);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setCheckingSession(false);
      }
    }
    checkSession();
  }, [router, redirectTo, searchParams]);

  const signIn = async (name: string, secret: string) => fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: name, password: secret }),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstStart = setup?.pending === true;
    // The demo's first start is played, not checked.
    if (firstStart && setup.demo) { await signIn(DEMO_USERS[0].username, DEMO_PASSWORD); window.location.href = inSameLanguage('/setup'); return; }
    if ((!firstStart && !username) || !password) {
      setError(t('Veuillez remplir tous les champs.'));
      return;
    }

    setError(null);
    setLoading(true);

    try {
      let res: Response;
      if (firstStart) {
        // The setup code is the administrator's first password. A password chosen through NASDASH_ADMIN_PASSWORD is
        // tried as typed; a code is also tried in its canonical form (upper case, with dashes).
        res = await signIn('admin', password.trim());
        const code = normalizeSetupCode(password);
        if (res.status === 401 && code !== password.trim()) res = await signIn('admin', code);
      } else {
        res = await signIn(username, password);
      }
      const data = await res.json();

      if (!res.ok) {
        throw new Error(firstStart && res.status === 401 ? t('welcome.code.wrong') : data.error ? t(data.error) : t('login.authFailed'));
      }

      // A full reload lets the providers pick the session up.
      window.location.href = firstStart ? '/setup' : setup?.demo ? inSameLanguage('/') : redirectTo;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t('login.unexpectedError'));
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession || !setup) return <LoginFallback />;
  const alert = error && <p className="ndw-alert is-error" role="alert">{error}</p>;

  if (setup.pending) {
    return (
      <WelcomeShell look={setup.look}>
        <SignInWindow title={t('welcome.code.title')} subtitle={t('welcome.code.lead')} width={460} onSubmit={handleSubmit}
          action={<Button variant="primary" busy={loading} type="submit">{t('welcome.continue')}</Button>}>
          {alert}
          <CalmeField label={t('welcome.code.label')} htmlFor="setup-code">
            <input id="setup-code" className="nd-input is-code" value={password} onChange={event => setPassword(event.target.value)}
              placeholder={t('welcome.code.placeholder')} autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} disabled={loading} autoFocus />
          </CalmeField>
          <div className="ndc-callout">
            <span className="ndc-callout-title">{t('welcome.code.where')}</span>
            <CopyCommand command={SETUP_COMMAND} />
            <span className="ndc-callout-text">{t('welcome.code.whereHint')}</span>
          </div>
          {setup.demo && <p className="ndw-alert">{t('welcome.code.demo', { code: DEMO_SETUP_CODE })}</p>}
        </SignInWindow>
      </WelcomeShell>
    );
  }

  return (
    <WelcomeShell look={setup.look} clock>
      <SignInWindow title={t('welcome.signIn.title')} width={forgotten ? 460 : 380} onSubmit={handleSubmit}
        start={<Button variant="link" aria-expanded={forgotten} onClick={() => setForgotten(open => !open)}>{t('welcome.signIn.forgotten')}</Button>}
        action={<Button variant="primary" busy={loading} type="submit">{t('Se connecter')}</Button>}>
        {notice && <p className="ndw-alert" role="status">{notice}</p>}
        {alert}
        {setup.demo && <p className="ndw-alert">{t('welcome.signIn.demo', { password: DEMO_PASSWORD })}</p>}
        <CalmeField label={t('welcome.signIn.username')} htmlFor="login-username">
          <input id="login-username" className="nd-input" value={username} onChange={e => setUsername(e.target.value)}
            autoComplete="username" autoCapitalize="none" spellCheck={false} disabled={loading} autoFocus />
        </CalmeField>
        <CalmeField label={t('Mot de passe')} htmlFor="login-password">
          <input id="login-password" type="password" className="nd-input" value={password} onChange={e => setPassword(e.target.value)}
            autoComplete="current-password" disabled={loading} />
        </CalmeField>
        {forgotten && (
          <div className="ndc-callout">
            <span className="ndc-callout-title">{t('welcome.signIn.resetTitle')}</span>
            <CopyCommand command={RESET_COMMAND} />
            <span className="ndc-callout-text">{t('welcome.signIn.resetHint')}</span>
          </div>
        )}
      </SignInWindow>
    </WelcomeShell>
  );
}

/** One of NasDash's dialogs (`CalmeDialog`), standing on its own page: a title, the fields, the action in the footer. */
function SignInWindow({ title, subtitle, width, start, action, onSubmit, children }: { title: string; subtitle?: string; width: number; start?: React.ReactNode; action: React.ReactNode; onSubmit: (event: React.FormEvent) => void; children: React.ReactNode }) {
  return (
    <form className="nd-modal ndc-dialog ndw-window" style={{ maxWidth: width }} onSubmit={onSubmit} noValidate>
      <header className="ndc-dialog-head"><div><h1><WelcomeTitle>{title}</WelcomeTitle></h1>{subtitle && <p>{subtitle}</p>}</div></header>
      <div className="ndc-dialog-body">{children}</div>
      <footer className="ndc-dialog-foot">{start ?? <span />}<div className="ndc-dialog-actions">{action}</div></footer>
    </form>
  );
}

function CopyCommand({ command }: { command: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(command); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* The command stays selectable. */ }
  };
  return (
    <div className="ndw-command">
      <code>{command}</code>
      <IconButton label={t('welcome.copyCommand')} size="m" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}</IconButton>
    </div>
  );
}
