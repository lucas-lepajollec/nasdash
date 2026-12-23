import { ContainersWidget } from '@/components/widgets/docker/ContainersWidget';
import type { WidgetViewProps } from '../types';

export default function DockerContainerListView({ instance, editMode, searchQuery, onUpdateSettings }: WidgetViewProps) {
  return <ContainersWidget editMode={editMode} searchQuery={searchQuery} settings={instance.settings} onUpdateSettings={onUpdateSettings} />;
}
