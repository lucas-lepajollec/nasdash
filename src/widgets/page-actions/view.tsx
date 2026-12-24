'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { Eye, EyeOff, LogIn, LogOut, Pencil, Settings, User } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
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
          <IconButton label={shell.showSensitive ? t('Masquer les infos') : t('Afficher les infos')} variant="surface" size="l" pressed={!shell.showSensitive} data-tour="privacy" onClick={shell.toggleSensitive}>{shell.showSensitive ? <Eye /> : <EyeOff />}</IconButton>
          {isAdmin && (
            <>
              <IconButton label={t('Mode édition')} variant="surface" size="l" pressed={shell.editMode} data-tour="edit" onClick={shell.toggleEdit}><Pencil /></IconButton>
              <IconButton
                label={t('Paramètres globaux')}
                variant="surface"
                size="l"
                data-settings-trigger="true"
                data-tour="settings"
                onClick={event => shell.openSettings(event.currentTarget)}
              ><Settings /></IconButton>
            </>
          )}
          <span className="nd-hw-divider" aria-hidden="true" />
          {user && !user.isAnonymous ? (
            <span className="nd-hw-account">
              <span className={`nd-hw-user ${short ? 'is-short' : ''}`} title={user.username}>
                <User size={13} aria-hidden="true" />
                <span ref={shrinking} className="nd-hw-user-name">{user.username}</span>
              </span>
              <IconButton label={t('Se déconnecter')} variant="surface" size="l" className="nd-hw-logout" onClick={() => logout()}><LogOut /></IconButton>
            </span>
          ) : (
            <IconButton label={t('Se connecter')} variant="surface" size="l" className="nd-hw-login" href="/login"><LogIn /></IconButton>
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
      if (!chip.clientWidth) return;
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
