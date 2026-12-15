import DockerWidget from '@/components/widgets/DockerWidget';
import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';

export default function DockerActionsView({ instance, editMode, onUpdateSettings }: WidgetViewProps) {
  return <WidgetContainer><DockerWidget editMode={editMode} settings={instance.settings} onUpdateSettings={onUpdateSettings} /></WidgetContainer>;
}
