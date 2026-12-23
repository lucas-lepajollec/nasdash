import { ContainersWidget } from '@/components/widgets/docker/ContainersWidget';
import type { WidgetViewProps } from '../types';

/** The former "Docker containers" widget: the Containers widget in its compact style. */
export default function DockerContainersView({ instance, editMode, searchQuery, onUpdateSettings }: WidgetViewProps) {
  return <ContainersWidget compactByDefault editMode={editMode} searchQuery={searchQuery} settings={instance.settings} onUpdateSettings={onUpdateSettings} />;
}
