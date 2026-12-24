import type { Metadata } from 'next';
import { Poppins, Fraunces } from 'next/font/google';
import Script from 'next/script';
import './globals.css';
import { Navbar } from '@/components/layout/navigation/Navbar';
import { Providers } from './providers';
import { DEFAULT_SEO_DATA } from '@/static/seo';
import ChatbotWidget  from '@/components/chatbot/ChatbotWidget';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-poppins',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '900'],
  variable: '--font-fraunces',
  display: 'swap',
});

const BASE_URL =
  process.env.NEXT_PUBLIC_BASE_URL || 'http://trails.buildfornepal.org';

// Google Analytics 4. Public by design: it ships in every page's HTML.
const GA_MEASUREMENT_ID = 'G-WZ039JBK00';

export const metadata: Metadata = {
  title: 'Trails Nepal',
  description: 'Discover and plan treks in Nepal',
  icons: {
    icon: [
      {
        url: '/icons/logo.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: [{ url: 'icons/logo.png' }],
  },
  keywords: DEFAULT_SEO_DATA.META_KEYWORDS,
  verification: {
    google: '9W6kMoVwPj6efsYbvoh993QmwQRtLKU0XIQeiYRB-0M',
  },
  openGraph: {
    title: 'Trails Nepal',
    description: 'Discover and plan treks in Nepal',
    url: `${BASE_URL}/`,
    siteName: 'Trails Nepal',
    images: [
      {
        url: `${BASE_URL}/ogimgs/og-siteimage.png`,
        width: 1200,
        height: 630,
        alt: 'Trails Nepal Image',
      },
    ],
    locale: 'en_US',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Trails Nepal',
    description: 'Discover and plan treks in Nepal',
    images: [`${BASE_URL}/ogimgs/og-siteimage.png`],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${poppins.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
         <Navbar />
           {children}
         <ChatbotWidget />
        {/* Production builds only, so local `next dev` visits are not counted. */}
        {process.env.NODE_ENV === 'production' && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', '${GA_MEASUREMENT_ID}');`}
            </Script>
          </>
        )}
      </body>
    </html>
  );
}
