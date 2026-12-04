import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Shorts Flow",
    template: "%s · Shorts Flow",
  },
  description:
    "Turn your long-form videos into YouTube Shorts: clip, caption, schedule and publish from a self-hosted dashboard.",
  applicationName: "Shorts Flow",
  appleWebApp: {
    capable: true,
    title: "Shorts Flow",
    statusBarStyle: "black-translucent",
  },
  icons: {
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
  ],
};

/** Applies the stored theme before the first paint (no flash of the wrong theme). */
const THEME_SCRIPT = `try{var t=localStorage.getItem('sf-theme');var c=document.documentElement.classList;if(t==='light'){c.remove('dark')}else{c.add('dark')}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`dark ${GeistSans.variable} ${GeistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-bg text-fg antialiased">{children}</body>
    </html>
  );
}
