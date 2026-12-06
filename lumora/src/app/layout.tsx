import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import { headers } from "next/headers";
import { isAdmin } from "@/lib/auth";
import { siteName, siteUrl } from "@/lib/env";
import { getSiteSettings } from "@/lib/site";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Outfit({ subsets: ["latin"], variable: "--font-display", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${siteName} — Discover movies, series & anime`, template: `%s · ${siteName}` },
  description: "Explore trending movies, TV series and anime. Build your watchlist, track what you watch and get personal recommendations.",
  openGraph: { type: "website", siteName, title: siteName, description: "Discover movies, TV series and anime." },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
};
export const viewport: Viewport = { themeColor: "#07070b", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const site = await getSiteSettings();
  const path = (await headers()).get("x-pathname") ?? "/";
  const exempt = ["/login", "/admin", "/auth", "/api", "/forgot-password", "/reset-password"].some((p) => path === p || path.startsWith(p + "/"));
  const blocked = site.maintenance && !exempt && !(await isAdmin());
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen flex flex-col">
        {blocked ? (
          <main className="grid flex-1 place-items-center px-6 text-center">
            <div><p className="text-gradient font-display text-5xl font-bold">{site.name}</p><h1 className="mt-4 text-2xl font-semibold">We&apos;ll be right back</h1><p className="mt-2 text-muted">Scheduled maintenance is in progress. Please check again shortly.</p></div>
          </main>
        ) : (
          <>
            <Header />
            <main className="flex-1">{children}</main>
            <Footer tagline={site.tagline} />
          </>
        )}
      </body>
    </html>
  );
}
