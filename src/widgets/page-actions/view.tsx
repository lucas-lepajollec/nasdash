'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { Eye, EyeOff, LogIn, LogOut, Pencil, Settings, User } from 'lucide-react';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useShellControls } from '@/components/layout/ShellControls';
import { useFitWidth } from '@/components/widgets/WidgetFit';
import { CalmeWidget } from '../calme';
import type { WidgetViewProps } from '../types';
import { readAlign } from '../page-menu/HeaderWidgetDialog';

/**
 * The dashboard buttons, as a widget: hide sensitive information, edit mode
 * and settings (administrators), then the account (or sign in). Required on
 * every page, like the menu, so they can never be lost. The widget is as wide
 * as its buttons (the page fits it to them), so it has no settings.
 */
export default function PageActionsView({ instance, editMode }: WidgetViewProps) {
  const { t } = useI18n();
  const { user, logout } = useConfig();
  const shell = useShellControls();
  const align = readAlign(instance.settings, 'end');
  const title = t('widget.page-actions.name');
  const isAdmin = user?.role === 'admin';
  const { row, shrinking } = useFitWidth<HTMLDivElement, HTMLSpanElement>([isAdmin, user?.isAnonymous, user?.username, shell.showSensitive, t]);
  const short = useShortName(shrinking);
  return (
    <CalmeWidget title={title} editMode={editMode} bare hideTitle>
      <div className={`nd-hw nd-hw--${align} nd-hw-actions`}>
        <div ref={row} className="nd-hw-actions-row">
          <button
            type="button"
            data-tour="privacy"
            className={`nd-btn ${!shell.showSensitive ? 'nd-btn-active' : ''}`}
            onClick={shell.toggleSensitive}
            title={shell.showSensitive ? t('Masquer les infos') : t('Afficher les infos')}
            aria-label={shell.showSensitive ? t('Masquer les infos') : t('Afficher les infos')}
            aria-pressed={!shell.showSensitive}
          >
            {shell.showSensitive ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                data-tour="edit"
                className={`nd-btn ${shell.editMode ? 'nd-btn-active' : ''}`}
                onClick={shell.toggleEdit}
                title={t('Mode édition')}
                aria-label={t('Mode édition')}
                aria-pressed={shell.editMode}
              >
                <Pencil size={14} aria-hidden="true" />
              </button>
              <button
                type="button"
                data-settings-trigger="true"
                data-tour="settings"
                className="nd-btn"
                onClick={event => shell.openSettings(event.currentTarget)}
                title={t('Paramètres globaux')}
                aria-label={t('Paramètres globaux')}
              >
                <Settings size={14} aria-hidden="true" />
              </button>
            </>
          )}
          <span className="nd-hw-divider" aria-hidden="true" />
          {user && !user.isAnonymous ? (
            <span className="nd-hw-account">
              <span className={`nd-hw-user ${short ? 'is-short' : ''}`} title={user.username}>
                <User size={13} aria-hidden="true" />
                <span ref={shrinking} className="nd-hw-user-name">{user.username}</span>
              </span>
              <button type="button" className="nd-btn nd-hw-logout" onClick={() => logout()} title={t('Se déconnecter')} aria-label={t('Se déconnecter')}>
                <LogOut size={14} aria-hidden="true" />
              </button>
            </span>
          ) : (
            <a href="/login" className="nd-btn nd-hw-login" title={t('Se connecter')} aria-label={t('Se connecter')}>
              <LogIn size={14} aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </CalmeWidget>
  );
}

/**
 * The account shows its icon alone when its name would not fit whole (a name
 * cut to one letter says nothing); the name comes back as soon as it fits.
 */
function useShortName(name: React.RefObject<HTMLSpanElement | null>): boolean {
  const [short, setShort] = useState(false);
  const shortRef = useRef(short);
  useLayoutEffect(() => {
    const text = name.current;
    const chip = text?.parentElement;
    if (!text || !chip) return;
    const check = () => {
      const style = getComputedStyle(chip);
      const icon = chip.querySelector('svg')?.getBoundingClientRect().width ?? 0;
      const needed = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) + icon + (parseFloat(style.columnGap) || 0) + text.scrollWidth;
      const next = chip.clientWidth + 0.5 < needed;
      if (next !== shortRef.current) { shortRef.current = next; setShort(next); }
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(chip);
    return () => observer.disconnect();
  }, [name]);
  return short;
}
