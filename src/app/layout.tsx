import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans, DM_Mono } from "next/font/google";
import "./globals.css";
import { SITE } from "@/lib/site";

/**
 * Display: Bricolage Grotesque. Chosen for its optical-size axis — the
 * typeface literally re-proportions itself between little and big settings,
 * which is the whole brand argument.
 */
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz", "wdth"],
});

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  display: "swap",
});

/** The measured voice: specs, prices, order numbers, stock counts. */
const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — ${SITE.descriptor}`,
    template: `%s — ${SITE.name}`,
  },
  description: SITE.description,
  applicationName: SITE.name,
  keywords: [
    "backpacks Pakistan",
    "school bags Pakistan",
    "lunch boxes Pakistan",
    "water bottles Pakistan",
    "laptop bags Pakistan",
    "travel bags Pakistan",
  ],
  openGraph: {
    type: "website",
    siteName: SITE.name,
    locale: "en_PK",
    url: SITE.url,
    title: `${SITE.name} — ${SITE.descriptor}`,
    description: SITE.description,
  },
  twitter: {
    card: "summary_large_image",
    title: `${SITE.name} — ${SITE.descriptor}`,
    description: SITE.description,
  },
  robots: { index: true, follow: true },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#17120b",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-PK"
      data-scroll-behavior="smooth"
      className={`${bricolage.variable} ${instrumentSans.variable} ${dmMono.variable} h-full antialiased`}
    >
      <head>
        {/*
          Paint the chosen audience theme before first paint.

          The cookie is read here rather than in a server component so that
          statically-rendered pages (every product page) still arrive correctly
          themed. Without this, a toddler shopper would see the neutral theme
          for one frame on every navigation.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var m=document.cookie.match(/(?:^|; )lb_audience=([^;]+)/);if(m&&/^[a-z-]{3,12}$/.test(m[1]))document.documentElement.setAttribute('data-audience',m[1]);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
