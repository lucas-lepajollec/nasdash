'use client';

import React from 'react';
import { KitWidget } from '@/components/widgets/content/KitWidget';
import type { ProxmoxSummary } from '@/lib/widgetData/contracts';
import { useGuestSelection } from './selection';

type KitProps = Omit<React.ComponentProps<typeof KitWidget<ProxmoxSummary>>, 'follows'>;

/** The shell of every Proxmox widget: it reads the Proxmox chosen on the page, unless it has a connection of its own. */
export function ProxmoxKit(props: KitProps) {
  const { follows } = useGuestSelection(props.settings);
  return <KitWidget<ProxmoxSummary> {...props} follows={follows ?? ''} />;
}
