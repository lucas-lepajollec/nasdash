'use client';

import { useRef, useState } from 'react';
import { ChevronDown, Eye, EyeOff, LogIn, LogOut, Pencil, Settings, User } from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { useConfig } from '@/hooks/useConfig';
import { useI18n } from '@/i18n/I18nProvider';
import { useHidden } from '@/hooks/useHidden';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { useShellControls } from '@/components/layout/ShellControls';
import { useFitWidth } from '@/components/widgets/WidgetFit';
import { CalmeWidget } from '../calme';
import type { WidgetViewProps } from '../types';
import { readAlign } from '../page-menu/HeaderWidgetDialog';
import { resolveButtonsSettings, type ButtonsSettings } from '@/lib/pages/buttons';
import { ButtonsWidgetSettings } from './ButtonsDialog';

/**
 * The dashboard buttons, as a widget: hide sensitive information, the
 * notifications, edit mode and settings (administrators), then the account (or sign in). Required on
 * every page, like the menu, so they can never be lost. The widget is as wide
 * as its buttons, whatever their style (the page fits it to them).
 */
export default function PageActionsView({ instance, editMode, onUpdateSettings }: WidgetViewProps) {
  const { t } = useI18n();
  const { config } = useConfig();
  const align = readAlign(instance.settings, 'end');
  const title = t('widget.page-actions.name');
  const buttons = resolveButtonsSettings(instance.settings, config?.settings?.pageButtons);
  return (
    <CalmeWidget title={title} editMode={editMode} bare hideTitle>
      <div className={`nd-hw nd-hw--${align} nd-hw-actions`}>
        {/* Another style or another name is another row, measured afresh. */}
        <ActionsRow key={`${buttons.style} ${buttons.name}`} buttons={buttons} />
      </div>
      {editMode && <ButtonsWidgetSettings title={title} settings={instance.settings} resolved={buttons} onSave={onUpdateSettings} />}
    </CalmeWidget>
  );
}

function ActionsRow({ buttons }: { buttons: ButtonsSettings }) {
  const { t } = useI18n();
  const { hide } = useHidden();
  const { user, logout } = useConfig();
  const shell = useShellControls();
  const isAdmin = user?.role === 'admin';
  const account = user && !user.isAnonymous ? hide(user.username) : '';
  const { row, shrinking, short } = useFitWidth<HTMLDivElement, HTMLSpanElement>([isAdmin, account, shell.showSensitive, buttons.eye, buttons.bell, t]);
  const [menu, setMenu] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  const eyeLabel = shell.showSensitive ? t('Masquer les infos') : t('Afficher les infos');
  const eyeIcon = shell.showSensitive ? <Eye /> : <EyeOff />;
  const variant = buttons.style === 'bar' ? 'plain' : 'surface';
  const size = buttons.style === 'bar' ? 'm' : 'l';
  const bell = isAdmin && buttons.bell && <NotificationBell variant={variant} size={size} />;

  if (buttons.style === 'menu' && (isAdmin || account)) {
    const label = [t('Menu'), account].filter(Boolean).join(' · ');
    return (
      <div ref={row} className="nd-hw-actions-row">
        {bell}
        <span className="nd-hw-account">
          <Button
            ref={opener} variant="quiet" className={`nd-hw-user ${short ? 'is-short' : ''}`} title={label} aria-label={label}
            aria-haspopup="menu" aria-expanded={menu} data-tour="menu" onClick={() => setMenu(open => !open)}
          >
            <User />
            {buttons.name && account && <span ref={shrinking} className="nd-hw-user-name">{account}</span>}
            <ChevronDown />
          </Button>
        </span>
        {menu && <Menu anchor={opener} title={account || t('Menu')} onClose={() => setMenu(false)} items={[
          ...(buttons.eye ? [{ id: 'eye', label: <>{eyeIcon}{eyeLabel}</>, onSelect: shell.toggleSensitive }] : []),
          ...(isAdmin ? [
            { id: 'edit', label: <><Pencil />{t('Mode édition')}</>, onSelect: shell.toggleEdit },
            { id: 'settings', label: <><Settings />{t('Paramètres globaux')}</>, onSelect: () => shell.openSettings(opener.current ?? undefined) },
          ] : []),
          account
            ? { id: 'logout', label: <><LogOut />{t('Se déconnecter')}</>, onSelect: () => logout() }
            : { id: 'login', label: <><LogIn />{t('Se connecter')}</>, onSelect: () => window.location.assign('/login') },
        ]} />}
      </div>
    );
  }

  return (
    <div ref={row} className={`nd-hw-actions-row nd-hw-actions-row--${buttons.style} ${buttons.style === 'bar' ? 'nd-tabs--surface' : ''} ${account && !buttons.name ? 'is-nameless' : ''}`}>
      {buttons.eye && <IconButton label={eyeLabel} variant={variant} size={size} pressed={!shell.showSensitive} data-tour="privacy" onClick={shell.toggleSensitive}>{eyeIcon}</IconButton>}
      {bell}
      {isAdmin && (
        <>
          <IconButton label={t('Mode édition')} variant={variant} size={size} pressed={shell.editMode} data-tour="edit" onClick={shell.toggleEdit}><Pencil /></IconButton>
          <IconButton
            label={t('Paramètres globaux')}
            variant={variant}
            size={size}
            data-settings-trigger="true"
            data-tour="settings"
            onClick={event => shell.openSettings(event.currentTarget)}
          ><Settings /></IconButton>
        </>
      )}
      {(buttons.eye || isAdmin) && <span className="nd-hw-divider" aria-hidden="true" />}
      {account ? (
        <span className="nd-hw-account">
          {buttons.name && (
            <span className={`${buttons.style === 'separate' ? 'nd-hw-user' : 'nd-hw-who'} ${short ? 'is-short' : ''}`} title={account}>
              <User size={13} aria-hidden="true" />
              <span ref={shrinking} className="nd-hw-user-name">{account}</span>
            </span>
          )}
          <IconButton label={t('Se déconnecter')} title={buttons.name ? undefined : [t('Se déconnecter'), account].join(' · ')} variant={variant} size={size} className="nd-hw-logout" onClick={() => logout()}><LogOut /></IconButton>
        </span>
      ) : (
        <IconButton label={t('Se connecter')} variant={variant} size={size} className="nd-hw-login" href="/login"><LogIn /></IconButton>
      )}
    </div>
  );
}
