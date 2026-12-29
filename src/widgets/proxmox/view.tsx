import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';
import CalmeProxmox from './CalmeProxmox';

export default function ProxmoxClusterView({ instance, editMode, isVisible, showSensitive, onUpdateSettings }: WidgetViewProps) {
  return <WidgetContainer><CalmeProxmox widgetId={instance.id} settings={instance.settings} editMode={editMode} isVisible={isVisible} showSensitive={showSensitive} onUpdateSettings={onUpdateSettings} /></WidgetContainer>;
}
