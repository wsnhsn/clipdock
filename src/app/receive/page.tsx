import { TransferLanding } from '@/components/transfer/landing';
export const metadata = { robots: { index: false, follow: false } };
export default function ReceivePage() {
  return <TransferLanding mode="receive" />;
}
