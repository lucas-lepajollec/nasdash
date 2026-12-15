'use client';

import React, { useState, useEffect } from 'react';
import { useConfig } from '@/hooks/useConfig';
import { User, Plus, Trash2, Eye, EyeOff, Pencil, X } from 'lucide-react';
import { permissionSelection, savedPermissions } from '@/lib/permissions';
import { ACCESS_PERMISSIONS } from '@/lib/accessPermissions';
import { CalmeCheckRow } from '@/components/shared/CalmeDialog';
import { matches, SettingsSearch } from '../shared/SettingsSearch';
import ConfirmModal from '@/components/modals/ConfirmModal';
import { CalmeHeading, CalmeRow, CalmeSegmented } from '../shared/CalmeControls';
import { Emoji } from '../../../shared/Emoji';
import { useI18n } from '@/i18n/I18nProvider';
import { usePages } from '@/providers/PagesProvider';

interface LocalUser {
  username: string;
  role: 'admin' | 'viewer';
  allowedTabs?: string[];
  allowedWidgets?: string[];
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function SecurityTab() {
  const { t } = useI18n();
  const { config, updateConfig, user: currentUser, logout } = useConfig();
  const [users, setUsers] = useState<LocalUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  // Every page of the dashboard, in the menu's order, with its icon.
  const { pages } = usePages();
  const order = config?.settings?.tabOrder ?? [];
  const pageOptions = [...pages]
    .sort((a, b) => (order.indexOf(a.id) === -1 ? 999 : order.indexOf(a.id)) - (order.indexOf(b.id) === -1 ? 999 : order.indexOf(b.id)))
    .map(page => ({ id: page.id, name: page.name, icon: config?.settings?.tabIcons?.[page.id] ?? page.icon }));
  const pageIds = pageOptions.map(page => page.id);
  const permissionIds = ACCESS_PERMISSIONS.map(permission => permission.id);
  
  // Formulaire d'ajout / modification
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'viewer'>('viewer');
  const [selectedTabs, setSelectedTabs] = useState<string[]>([]);
  const [selectedWidgets, setSelectedWidgets] = useState<string[]>([]);
  
  const [showPassword, setShowPassword] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [addingUser, setAddingUser] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  // Modal de confirmation de suppression
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<string | null>(null);


  // Charger les utilisateurs et les onglets personnalisés au montage
  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      const res = await fetch('/api/auth/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data);
      }
    } catch (e) {
      console.error("User loading failed:", e);
    } finally {
      setLoadingUsers(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const securityMode = config?.settings?.securityMode || 'public';
  const demoMode = config?.demoMode === true;

  const handleModeChange = async (mode: 'public' | 'private') => {
    try {
      setActionSuccess(null);
      setActionError(null);
      if (!await updateConfig({ securityMode: mode })) throw new Error(t('Impossible d’enregistrer la configuration.'));
      setActionSuccess(`Mode de sécurité mis à jour : ${mode === 'private' ? 'Privé strict' : 'Public'}`);
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, 'Erreur lors du changement de mode.'));
    }
  };

  const handleSwitchToViewer = async () => {
    try {
      setActionError(null);
      setActionSuccess(null);
      const res = await fetch('/api/auth/switch-to-viewer', { method: 'POST' });
      if (res.ok) {
        // A full reload clears every admin-only client cache after the role switch.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign('/');
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Erreur lors du basculement');
      }
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, 'Erreur de basculement.'));
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = users.some(u => u.username.toLowerCase() === username.toLowerCase());
    const changesCurrentPassword = isEdit
      && password.length > 0
      && currentUser?.username.toLowerCase() === username.toLowerCase();
    
    if (!username || (!password && !isEdit)) {
      setActionError('Le nom d\'utilisateur et le mot de passe sont obligatoires.');
      return;
    }

    setActionError(null);
    setActionSuccess(null);
    setAddingUser(true);

    try {
      const res = await fetch('/api/auth/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          username, 
          password: password || undefined, 
          role,
          // Everything ticked is saved as "everything", which then includes the pages and widgets added later.
          allowedTabs: savedPermissions(selectedTabs, pageIds),
          allowedWidgets: savedPermissions(selectedWidgets, permissionIds)
        })
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la configuration de l\'utilisateur');
      }

      if (changesCurrentPassword) {
        await logout({ reason: 'password-changed' });
        return;
      }

      setActionSuccess(`Utilisateur ${username} enregistré avec succès.`);
      setUsername('');
      setPassword('');
      setRole('viewer');
      setSelectedTabs([]);
      setSelectedWidgets([]);
      setEditorOpen(false);
      fetchUsers();
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, 'Une erreur est survenue.'));
    } finally {
      setAddingUser(false);
    }
  };

  const handleDeleteUser = (userToDelete: string) => {
    setDeleteConfirmUser(userToDelete);
  };

  const confirmDeleteUser = async (userToDelete: string) => {
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch(`/api/auth/users?username=${encodeURIComponent(userToDelete)}`, {
        method: 'DELETE'
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la suppression');
      }

      setActionSuccess(`Utilisateur ${userToDelete} supprimé.`);
      fetchUsers();
    } catch (error: unknown) {
      setActionError(getErrorMessage(error, 'Une erreur est survenue.'));
    }
  };

  const isDefaultAccount = username.toLowerCase() === 'admin' || username.toLowerCase() === 'viewer';

  const resetForm = () => {
    setUsername(''); setPassword(''); setRole('viewer'); setSelectedTabs([]); setSelectedWidgets([]);
    setActionError(null); setActionSuccess(null);
  };
  const deleteDialog = (
    <ConfirmModal
      isOpen={deleteConfirmUser !== null}
      onClose={() => setDeleteConfirmUser(null)}
      onConfirm={() => { if (deleteConfirmUser) confirmDeleteUser(deleteConfirmUser); }}
      title={t("Supprimer l'utilisateur")}
      description={t('confirm.userDelete', { name: deleteConfirmUser || '' })}
    />
  );
  const editing = users.some(u => u.username.toLowerCase() === username.toLowerCase()) && !!username;
  return (
    <div className="ndc-set-page">
      <section className="ndc-set-block">
        <CalmeHeading info={demoMode ? t("Les changements de mode ci-dessous sont simulés dans votre session temporaire. Ils ne verrouillent pas cette démo publique et ne modifient aucun compte réel.") : undefined}>{t('settings.calme.access')}</CalmeHeading>
        <CalmeRow label={t("Mode de sécurité global")} info={[t("Le tableau de bord est ouvert à tout le réseau en lecture seule. Les actions Docker et la modification de configuration nécessitent une session d’administration."), t("Rien ne s’affiche sans connexion préalable. Tout visiteur non authentifié est immédiatement redirigé vers l’écran de connexion.")].join(" / ")}>
          <CalmeSegmented
            label={t("Mode de sécurité global")}
            value={securityMode === 'private' ? 'private' : 'public'}
            options={[{ value: 'public', label: t('settings.calme.public') }, { value: 'private', label: t('settings.calme.private') }]}
            onChange={value => handleModeChange(value)}
          />
        </CalmeRow>
      </section>

      {(actionError || actionSuccess) && (
        <div role="status" className={`ndc-set-note ${actionError ? 'is-error' : 'is-ok'}`}>{actionError || actionSuccess}</div>
      )}

      <section className="ndc-set-block">
        <CalmeHeading
          info={demoMode ? t("Une installation NasDash complète permet de créer des administrateurs et observateurs, puis de limiter leurs onglets et widgets. La création de comptes, les mots de passe, la suppression et le test d&apos;une session viewer sont désactivés ici afin de ne jamais recueillir de véritables identifiants.") : undefined}
          action={!demoMode && !editorOpen && (
            <button type="button" className="ndc-text-button" onClick={() => { resetForm(); setEditorOpen(true); }}><Plus size={12} /> {t('settings.calme.addUser')}</button>
          )}
        >{t('settings.calme.users')}</CalmeHeading>
        {!demoMode && (loadingUsers ? <div className="ndc-set-empty">{t("Chargement…")}</div> : users.map(u => {
          const isCurrent = currentUser?.username.toLowerCase() === u.username.toLowerCase();
          const isSystemUser = u.username.toLowerCase() === 'admin' || u.username.toLowerCase() === 'viewer';
          return (
            <div key={u.username} className="ndc-lib-row ndc-lib-row--actions">
              <span className="ndc-lib-icon"><User size={15} /></span>
              <span className="ndc-lib-name" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                <span>{u.username}{isCurrent && <span className="ndc-tag" style={{ marginLeft: 8 }}>{t('settings.calme.you')}</span>}</span>
                <span className="ndc-set-list-sub">{u.role === 'admin' ? t('settings.calme.admin') : t('settings.calme.viewer')}</span>
              </span>
              {u.username.toLowerCase() === 'viewer' && currentUser?.role === 'admin' ? (
                <button type="button" className="nd-btn" onClick={handleSwitchToViewer} title={t("Se connecter en tant que spectateur")}>{t("Tester")}</button>
              ) : <span />}
              <span style={{ display: 'flex', gap: 2 }}>
                <button
                  type="button"
                  className="ndc-icon-button"
                  title={t('security.editUserPermissions', { name: u.username })}
                  aria-label={t('security.editUserPermissions', { name: u.username })}
                  onClick={() => { setUsername(u.username); setRole(u.role); setPassword(''); setSelectedTabs(permissionSelection(u.allowedTabs, pageIds)); setSelectedWidgets(permissionSelection(u.allowedWidgets, permissionIds)); setActionError(null); setActionSuccess(null); setEditorOpen(true); }}
                ><Pencil size={13} /></button>
                <button type="button" className="ndc-icon-button" disabled={isCurrent || isSystemUser} onClick={() => handleDeleteUser(u.username)} title={t("Supprimer l'utilisateur")} aria-label={t("Supprimer l'utilisateur")}><Trash2 size={13} /></button>
              </span>
            </div>
          );
        }))}
      </section>

      {!demoMode && editorOpen && (
        <form className="ndc-set-block" onSubmit={async event => { await handleAddUser(event); }}>
          <CalmeHeading action={<button type="button" className="ndc-icon-button" aria-label={t("Annuler")} onClick={() => { resetForm(); setEditorOpen(false); }}><X size={14} /></button>}>
            {editing ? t('security.editAccess', { name: username }).replace(/^[^\p{L}]+/u, '') : t('settings.calme.newUser')}
          </CalmeHeading>
          <CalmeRow label={t("Nom d'utilisateur")}>
            <input id="security-username" aria-label={t("Nom d'utilisateur")} type="text" className="nd-input" style={{ width: 240 }} value={username} disabled={isDefaultAccount} onChange={e => setUsername(e.target.value)} placeholder={t("Ex: lucas")} />
          </CalmeRow>
          <CalmeRow label={t("Mot de passe")} info={isDefaultAccount || editing ? t("Laisser vide si inchangé") : undefined}>
            <span className="ndc-password" style={{ width: 240 }}>
              <input id="security-password" aria-label={t("Mot de passe")} type={showPassword ? 'text' : 'password'} className="nd-input" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" />
              <button type="button" className="ndc-icon-button" onClick={() => setShowPassword(!showPassword)} aria-label={t("settings.calme.showPassword")}>{showPassword ? <EyeOff size={14} /> : <Eye size={14} />}</button>
            </span>
          </CalmeRow>
          <CalmeRow label={t("Rôle")}>
            <CalmeSegmented
              label={t("Rôle")}
              value={role}
              options={[{ value: 'viewer', label: t('settings.calme.viewer') }, { value: 'admin', label: t('settings.calme.admin') }]}
              onChange={value => { if (!isDefaultAccount) setRole(value); }}
            />
          </CalmeRow>
          {role === 'viewer' && (
            <>
              <AccessList
                title={t('access.pages')}
                selected={selectedTabs}
                onChange={setSelectedTabs}
                options={pageOptions.map(page => ({ id: page.id, label: t(page.name), icon: page.icon }))}
              />
              <AccessList
                title={t('access.widgets')}
                info={t('access.widgetsHint')}
                selected={selectedWidgets}
                onChange={setSelectedWidgets}
                searchable
                options={ACCESS_PERMISSIONS.map(permission => ({
                  id: permission.id,
                  group: t(`pages.library.group.${permission.group}`),
                  label: permission.widgets.length === 1 ? t(permission.widgets[0].nameKey) : t(`access.permission.${permission.id}`),
                  detail: permission.widgets.length > 1 ? permission.widgets.map(widget => t(widget.nameKey)).join(', ') : undefined,
                }))}
              />
              <p className="ndc-dialog-hint">{t('access.allHint')}</p>
            </>
          )}
          <div className="ndc-form-actions">
            <button type="button" className="nd-btn" onClick={() => { resetForm(); setEditorOpen(false); }}>{t("Annuler")}</button>
            <button type="submit" className="nd-btn nd-btn-accent" disabled={addingUser}>{addingUser ? '…' : t("Sauvegarder")}</button>
          </div>
        </form>
      )}
      {deleteDialog}
    </div>
  );
}

/**
 * A list of things a viewer may see, ticked one by one: a count, All and
 * None, and for long lists a search and headings by kind (no wall of bubbles).
 */
function AccessList({ title, info, options, selected, onChange, searchable = false }: {
  title: string;
  info?: string;
  options: Array<{ id: string; label: string; detail?: string; group?: string; icon?: string }>;
  selected: string[];
  onChange: (next: string[]) => void;
  searchable?: boolean;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const shown = options.filter(option => matches(query, option.label, option.detail, option.group));
  const count = options.filter(option => selected.includes(option.id)).length;
  const toggle = (id: string) => onChange(selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id]);
  // A heading before the first entry of each kind.
  const headed = shown.map((option, index) => ({ option, heading: option.group && option.group !== shown[index - 1]?.group ? option.group : null }));
  return (
    <div className="ndc-access">
      <CalmeHeading
        info={info}
        action={(
          <span className="ndc-chip-actions">
            <button type="button" className="ndc-text-button" onClick={() => onChange(options.map(option => option.id))}>{t('settings.calme.all')}</button>
            <button type="button" className="ndc-text-button" onClick={() => onChange([])}>{t('settings.calme.none')}</button>
          </span>
        )}
      >{title} <span className="ndc-access-count">{t('access.count', { count, total: options.length })}</span></CalmeHeading>
      {searchable && <SettingsSearch sticky={false} value={query} onChange={setQuery} label={t('access.search')} placeholder={t('access.search')} />}
      <div className="ndc-access-list" role="group" aria-label={title}>
        {shown.length === 0 && <p className="ndc-set-empty">{t('access.noMatch')}</p>}
        {headed.map(({ option, heading }) => {
          return (
            <React.Fragment key={option.id}>
              {heading && <p className="ndc-access-group">{heading}</p>}
              <CalmeCheckRow checked={selected.includes(option.id)} onChange={() => toggle(option.id)}>
                {option.icon && <span className="ndc-access-icon"><Emoji emoji={option.icon} /></span>}
                <span className="ndc-access-text">
                  <span>{option.label}</span>
                  {option.detail && <span className="ndc-access-detail">{option.detail}</span>}
                </span>
              </CalmeCheckRow>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
