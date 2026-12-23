import { SetupGuide } from '@/components/integrations/SetupGuide';

/** No Docker engine yet: the first step, linking to the Integrations page. */
export function NoHostCallToAction() {
  return <div className="nd-card ndc-box"><SetupGuide kind="docker" /></div>;
}
