import type { Metadata } from 'next';
import Image from 'next/image';
import rightArtwork from '../../public/assets/kanan.png';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import { headers } from 'next/headers';
import { ThemeProvider } from '@/components/theme-provider';
import { Header, Footer } from '@/components/layout';
import './globals.css';
export const metadata: Metadata = {
  title: { default: 'ClipDock — Copy here. Continue there.', template: '%s · ClipDock' },
  description:
    'Move text, links, and code between devices with a temporary access code. No account needed.',
  robots: { index: false, follow: false },
};
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider nonce={nonce}>
          <a href="#main" className="skip-link">
            Skip to content
          </a>
          <div className="page-artwork" aria-hidden="true">
            <div className="page-artwork-side page-artwork-left">
              <Image
                src="/assets/kiri.png"
                width={1024}
                height={1536}
                alt=""
                sizes="(min-width: 1536px) 32vw, 1px"
              />
            </div>
            <div className="page-artwork-side page-artwork-right">
              <Image
                src={rightArtwork}
                width={1024}
                height={1536}
                alt=""
                sizes="(min-width: 1536px) 36vw, 1px"
              />
            </div>
          </div>
          <div className="site-container">
            <Header />
            <main id="main">{children}</main>
            <Footer />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
