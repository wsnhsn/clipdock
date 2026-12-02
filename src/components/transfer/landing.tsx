import { TransferWorkspace } from './workspace';
import { HowItWorksSection, GoodToKnowSection } from '@/components/how-it-works';
export function TransferLanding({ mode }: { mode: 'send' | 'receive' }) {
  return (
    <div className="transfer-landing">
      <HowItWorksSection />
      <TransferWorkspace mode={mode} />
      <GoodToKnowSection />
    </div>
  );
}
