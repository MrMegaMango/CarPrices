import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { Providers } from "@/components/providers";
import { EngagementTracker } from "@/components/engagement-tracker";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CarDeals - Crowdsourced Car Price Reports",
  description: "Share and discover real car price reports, MSRP, selling prices, and out-the-door costs from actual buyers.",
  verification: {
    google: "KBj_D2jXBXNKcym9v6b_vIeUM_FXV4FU3CwECxDSITM",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
        suppressHydrationWarning={true}
      >
        <Providers>
          {children}
          <Toaster />
          <Analytics />
          {process.env.VERCEL_ENV === "production" && <EngagementTracker />}
        </Providers>
      </body>
    </html>
  );
}
