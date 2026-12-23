import { NetworkSidebar } from '@/components/tabs/networks/NetworkSidebar';
import type { WidgetViewProps } from '../types';

export default function NetworkToolsView({ instance, editMode, showSensitive, onUpdateSettings }: WidgetViewProps) {
  return <div className="nd-page-network-tools"><NetworkSidebar showSensitive={showSensitive} editMode={editMode} settings={instance.settings} onUpdateSettings={onUpdateSettings} /></div>;
}
