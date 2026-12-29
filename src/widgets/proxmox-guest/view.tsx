import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';
import CalmeProxmoxGuest from './CalmeProxmoxGuest';

export default function ProxmoxGuestView({ instance, editMode, isVisible, showSensitive, onUpdateSettings }: WidgetViewProps) {
  return <WidgetContainer><CalmeProxmoxGuest widgetId={instance.id} settings={instance.settings} editMode={editMode} isVisible={isVisible} showSensitive={showSensitive} onUpdateSettings={onUpdateSettings} /></WidgetContainer>;
}
