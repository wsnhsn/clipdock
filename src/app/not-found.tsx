import Link from 'next/link';
import { Button } from '@/components/ui/button';
export default function NotFound() {
  return (
    <section className="not-found">
      <h1>Page not found.</h1>
      <p>Open your clipboard to continue.</p>
      <Button asChild>
        <Link href="/send">Open clipboard</Link>
      </Button>
    </section>
  );
}
