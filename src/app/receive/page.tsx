import { TransferLanding } from '@/components/transfer/landing';
export const metadata = { title: 'Receive clipboard', robots: { index: false, follow: false } };
export default function ReceivePage() {
  return <TransferLanding mode="receive" />;
}
