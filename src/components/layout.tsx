'use client';
import Image from 'next/image';
import Link from 'next/link';
import { ThemeMenu } from './theme-menu';

export function Header() {
  return (
    <header className="site-header">
      <Link href="/" className="brand-link" aria-label="ClipDock home">
        <Image src="/assets/logo.png" width={192} height={64} priority alt="ClipDock" />
      </Link>
      <nav aria-label="Main navigation">
        <ThemeMenu />
      </nav>
    </header>
  );
}
export function Footer() {
  return (
    <footer className="site-footer">
      <p className="footer-copyright">© {new Date().getFullYear()} ClipDock.</p>
    </footer>
  );
}
export function Intro() {
  return (
    <section className="intro">
      <div>
        <h1>
          Your clipboard,
          <br className="mobile-break" /> across devices.
        </h1>
        <p>Share your clipboard with a code. No account needed.</p>
      </div>
      <Image className="intro-mascot" src="/assets/clipdock.png" width={78} height={78} alt="" />
    </section>
  );
}
