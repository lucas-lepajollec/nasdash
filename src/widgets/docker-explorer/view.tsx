import { DockerExplorerWidget } from '@/components/widgets/docker/DockerPageWidgets';
import type { WidgetViewProps } from '../types';

export default function DockerExplorerView({ instance, editMode, showSensitive, isVisible, onUpdateSettings }: WidgetViewProps) {
  return <DockerExplorerWidget editMode={editMode} showSensitive={showSensitive} isVisible={isVisible} settings={instance.settings} onUpdateSettings={onUpdateSettings} />;
}
