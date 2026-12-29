import { usePlacedCategories } from '@/hooks/useVisibleCategories';
import type { WidgetViewProps } from '../types';
import CalmeServicePorts from './CalmeServicePorts';

export default function ServicePortsView({ instance, editMode, showSensitive, onUpdateSettings }: WidgetViewProps) {
  const categories = usePlacedCategories();
  return <CalmeServicePorts categories={categories} showSensitive={showSensitive} editMode={editMode} settings={instance.settings} onUpdateSettings={onUpdateSettings} />;
}
