import type { Metadata, Viewport } from "next";
import { Fredoka, Inter, Nunito, Source_Serif_4 } from "next/font/google";
import Nav from "@/components/Nav";
import AccountGate from "@/components/Account";
import Splash from "@/components/Splash";
import "./globals.css";

// Friendly rounded type: Nunito for reading, Fredoka for headings and big numbers.
const sans = Nunito({ variable: "--font-body", subsets: ["latin"] });
const display = Fredoka({ variable: "--font-display", subsets: ["latin"] });
// Adult accounts swap to these for a more professional look (see globals.css).
const proSans = Inter({ variable: "--font-pro-sans", subsets: ["latin"] });
const proSerif = Source_Serif_4({ variable: "--font-pro-serif", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Word of the Day",
  description: "A new word every day, plus a quiz to make it stick.",
};

// viewportFit "cover" lets the background run under the notch and home bar;
// the header, tab bar and body padding keep content inside the safe area.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${proSans.variable} ${proSerif.variable} h-full antialiased`}
      data-audience="kid"
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col bg-(--page-bg) font-sans text-ink transition-colors">
        <Splash />
        <Nav />
        {/* Extra bottom room on phones for the tab bar. */}
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:pt-10 md:pb-12">
          <AccountGate>{children}</AccountGate>
        </main>
        <footer className="mx-auto hidden w-full max-w-3xl px-4 pt-4 pb-8 text-center text-xs font-semibold text-stone-400 md:block">
          A new word every morning, New York time.
        </footer>
      </body>
    </html>
  );
}
