import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';
import CalmeTailscale from './CalmeTailscale';

export default function TailscaleView({ instance, editMode, showSensitive, isVisible, onUpdateSettings }: WidgetViewProps) {
  return <WidgetContainer><CalmeTailscale widgetId={instance.id} editMode={editMode} showSensitive={showSensitive} isVisible={isVisible} settings={instance.settings} onUpdateSettings={onUpdateSettings} /></WidgetContainer>;
}
