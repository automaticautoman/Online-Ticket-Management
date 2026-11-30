import type { Metadata } from "next";
import { Saira } from "next/font/google";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import "./globals.css";

const saira = Saira({ variable: "--font-saira", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Ticket Wala+ | Online Event Tickets in Pakistan", template: "%s | Ticket Wala+" },
  description: "Concerts, comedy, theatre, festivals and workshops across Pakistan, with automatic refunds.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${saira.variable} min-h-screen font-sans antialiased`}>
        <SiteHeader />
        <main className="mx-auto max-w-6xl space-y-6 px-4 sm:px-6">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
