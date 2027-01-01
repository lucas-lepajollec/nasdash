'use client';

import { useConfig } from '@/hooks/useConfig';
import type { IntegrationSection } from '@/integrations/sections';

/**
 * Opens the settings on a tab (and a section of it), from a widget, a dialog
 * or another tab: the links of the first steps ("connect a source", "add
 * your machines") all go through here.
 */
export function useOpenSettings() {
  const { setSettingsModal, setDeviceModal } = useConfig();
  return {
    openIntegrations: (section?: IntegrationSection) => {
      setDeviceModal({ open: false });
      setSettingsModal({ open: true, targetTab: 'integrations', targetSection: section });
    },
    /** To connect something of this family: straight to the catalogue, whatever is connected already. */
    addIntegration: (section: IntegrationSection) => {
      setDeviceModal({ open: false });
      setSettingsModal({ open: true, targetTab: 'integrations', targetSection: section, adding: true });
    },
    /** A widget type's shared settings (Settings → Widgets → its tab). */
    openWidgetSettings: (tab: string) => {
      setDeviceModal({ open: false });
      setSettingsModal({ open: true, targetTab: tab });
    },
    /** Where assistants are let in. */
    openAiAccess: () => {
      setDeviceModal({ open: false });
      setSettingsModal({ open: true, targetTab: 'ai-access' });
    },
    openMachines: () => {
      setDeviceModal({ open: false });
      setSettingsModal({ open: true, targetTab: 'widget-devices' });
    },
  };
}
