import type { Metadata, Viewport } from "next";
import { Andika, Fredoka, Inter, Newsreader } from "next/font/google";
import "./globals.css";

// Inter: controls. Newsreader: titles and her words on screen. Andika and Fredoka: the book's own
// fonts (style guide section 3), used wherever a page is shown the way it prints.
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const newsreader = Newsreader({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-newsreader", display: "swap" });
const andika = Andika({ subsets: ["latin"], weight: ["400", "700"], style: ["normal", "italic"], variable: "--font-andika", display: "swap" });
const fredoka = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka", display: "swap" });

export const metadata: Metadata = {
  title: "Miss Marilyn HQ",
  description: "Clara's control panel",
  appleWebApp: { capable: true, title: "Miss Marilyn", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f97316" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable} ${andika.variable} ${fredoka.variable}`}>
      <body>{children}</body>
    </html>
  );
}
