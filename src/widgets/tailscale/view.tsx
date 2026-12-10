import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';
import CalmeTailscale from './CalmeTailscale';

export default function TailscaleView({ instance, editMode, showSensitive, isVisible, onUpdateSettings }: WidgetViewProps) {
  return <WidgetContainer><CalmeTailscale editMode={editMode} showSensitive={showSensitive} isVisible={isVisible} settings={instance.settings} onUpdateSettings={onUpdateSettings} /></WidgetContainer>;
}
