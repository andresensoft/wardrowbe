import type { Metadata, Viewport } from 'next';
import { Bodoni_Moda, Figtree, Instrument_Sans, Inter, Lora, Manrope, Marcellus, Newsreader, Outfit, Playfair_Display } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';
import { cookies } from 'next/headers';
import { getLocale, getMessages } from 'next-intl/server';
import './globals.css';
import './themes.css';
import './layouts.css';
import { Providers } from './providers';
import { APPEARANCE_COOKIE, appearanceAttributes, parseAppearance } from '@/lib/themes';
import { LOCALE_METADATA, type SupportedLocale } from '@/lib/i18n/locales';

export const dynamic = 'force-dynamic';

const inter = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-inter', display: 'swap' });
// Heading fonts of the optional themes: not preloaded, so only a page that uses one downloads it.
const lora = Lora({ subsets: ['latin', 'latin-ext'], variable: '--font-lora', display: 'swap', preload: false });
const manrope = Manrope({ subsets: ['latin', 'latin-ext'], variable: '--font-manrope', display: 'swap', preload: false });
const playfair = Playfair_Display({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-playfair',
  display: 'swap',
  preload: false,
});
const bodoni = Bodoni_Moda({
  subsets: ['latin', 'latin-ext'],
  axes: ['opsz'],
  style: ['normal', 'italic'],
  variable: '--font-bodoni',
  display: 'swap',
  preload: false,
});
const figtree = Figtree({ subsets: ['latin', 'latin-ext'], variable: '--font-figtree', display: 'swap', preload: false });
const marcellus = Marcellus({
  subsets: ['latin', 'latin-ext'],
  weight: '400',
  variable: '--font-marcellus',
  display: 'swap',
  preload: false,
});
const outfit = Outfit({ subsets: ['latin', 'latin-ext'], variable: '--font-outfit', display: 'swap', preload: false });
const newsreader = Newsreader({
  subsets: ['latin', 'latin-ext'],
  axes: ['opsz'],
  variable: '--font-newsreader',
  display: 'swap',
  preload: false,
});
const instrument = Instrument_Sans({
  subsets: ['latin', 'latin-ext'],
  axes: ['wdth'],
  variable: '--font-instrument',
  display: 'swap',
  preload: false,
});
// On <html> because themes.css resolves the fonts there.
const fontVariables = [inter, lora, manrope, playfair, bodoni, marcellus, outfit, newsreader, instrument, figtree]
  .map((font) => font.variable)
  .join(' ');

export const metadata: Metadata = {
  title: 'Wardrowbe',
  description: 'AI-powered wardrobe management and outfit recommendations',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const messages = await getMessages();
  // Rendered by the server so that the page does not flash the default theme first.
  const appearance = appearanceAttributes(parseAppearance(cookies().get(APPEARANCE_COOKIE)?.value));

  return (
    <html
      lang={locale}
      dir={LOCALE_METADATA[locale as SupportedLocale]?.dir ?? 'ltr'}
      className={fontVariables}
      {...appearance.attributes}
      style={appearance.style}
      suppressHydrationWarning
    >
      <body className="font-sans">
        <NextIntlClientProvider messages={messages} locale={locale}>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
