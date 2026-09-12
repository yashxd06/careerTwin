import type { Metadata } from "next";
import { Geist, Geist_Mono, Cinzel } from "next/font/google";
import "./globals.css";
import { CurrentUserProvider } from "@/contexts/CurrentUserContext";
import IdentityGate from "@/components/IdentityGate";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Phase 8: quest board display font — CSS variable only, not applied globally.
// Applied exclusively via .quest-board wrapper in QuestsView.
const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Career Digital Twin",
  description: "AI-powered career gap analysis and job recommendations",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${cinzel.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-900">
        <CurrentUserProvider>
          <IdentityGate>{children}</IdentityGate>
        </CurrentUserProvider>
      </body>
    </html>
  );
}
