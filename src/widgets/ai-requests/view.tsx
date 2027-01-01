import { WidgetContainer } from '@/components/widgets/WidgetContainer';
import type { WidgetViewProps } from '../types';
import CalmeAiRequests from './CalmeAiRequests';

export default function AiRequestsView({ editMode, isVisible }: WidgetViewProps) {
  return <WidgetContainer><CalmeAiRequests editMode={editMode} isVisible={isVisible} /></WidgetContainer>;
}
