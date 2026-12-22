import type { Metadata } from "next";
import "katex/dist/katex.min.css";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";

const allowIndexing = process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";

export const metadata: Metadata = {
  title: "Ohmie — Learn Electronics & Engineering",
  description: "Interactive bite-size electronics, embedded systems, robotics, and engineering lessons on desktop.",
  icons: {
    icon: "/brand/app-icon-128.png",
    shortcut: "/brand/app-icon-128.png",
  },
  robots: allowIndexing ? { index: true, follow: true } : { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light">
      <body className="min-h-screen antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
