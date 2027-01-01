/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   layout.tsx -- Root Layout */

import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServiceWorkerProvider } from "@/components/service-worker-provider"
import { HanziFontProvider } from "@/components/hanzi-font-provider";
import { ReactQueryProvider } from "@/components/query-provider";
import { GuestProvider } from "@/contexts/guest-context";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://mandarin-journey.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Journey Learning - Belajar Bahasa Mandarin Selangkah Demi Selangkah",
    template: "%s | Journey Learning",
  },
  description: "Platform belajar bahasa Mandarin mandiri dari dasar hingga mahir dalam bahasa Indonesia.",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.svg",
    apple: "/icon-192.png",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: "Journey Learning",
    title: "Journey Learning - Belajar Bahasa Mandarin Selangkah Demi Selangkah",
    description: "Platform belajar bahasa Mandarin mandiri dari dasar hingga mahir dalam bahasa Indonesia.",
    images: [
      {
        url: "/banner_dashboard/banner-dashboard_light.webp",
        alt: "Journey Learning - Belajar Bahasa Mandarin",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Journey Learning - Belajar Bahasa Mandarin Selangkah Demi Selangkah",
    description: "Platform belajar bahasa Mandarin mandiri dari dasar hingga mahir dalam bahasa Indonesia.",
    images: ["/banner_dashboard/banner-dashboard_light.webp"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Journey Learning",
  },
};

import { Toaster } from "@/components/ui/sonner";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Long+Cang&family=Ma+Shan+Zheng&family=Noto+Sans+SC:wght@400;500&family=Noto+Serif+SC:wght@400&family=Poppins:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        className="antialiased min-h-screen bg-background font-sans overflow-x-hidden"
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          disableTransitionOnChange
        >
          <GuestProvider>
            <ReactQueryProvider>
              <HanziFontProvider>
                <TooltipProvider>
                  <ServiceWorkerProvider>
                    {children}
                  </ServiceWorkerProvider>
                </TooltipProvider>
              </HanziFontProvider>
            </ReactQueryProvider>
            <Toaster />
          </GuestProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

