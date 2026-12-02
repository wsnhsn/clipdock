'use client';
import { Button } from '@/components/ui/button';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="not-found">
      <h1>Something went wrong.</h1>
      <p>Reloading may lose what you have written. ClipDock cannot bring back a lost draft.</p>
      <Button onClick={reset}>Try loading the page again</Button>
    </section>
  );
}
