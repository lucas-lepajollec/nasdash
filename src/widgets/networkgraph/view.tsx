import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';
import CalmeNetworkGraph from './CalmeNetworkGraph';

export default function NetworkGraphView({ instance, editMode, isVisible, onUpdateSettings }: WidgetViewProps) {
  return <WidgetContainer><CalmeNetworkGraph editMode={editMode} isVisible={isVisible} settings={instance.settings} onUpdateSettings={onUpdateSettings} /></WidgetContainer>;
}
