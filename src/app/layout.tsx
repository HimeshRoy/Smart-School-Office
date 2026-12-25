import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

function resolveAppUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "") ||
    "http://localhost:3000";

  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withScheme.replace(/\/+$/, "");
}

const APP_URL = resolveAppUrl();

export const viewport: Viewport = {
  themeColor: "#016563",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Smart School Office · School Operations & ERP Suite",
    template: "%s · Smart School Office",
  },
  description:
    "Multi-tenant school ERP for Indian K–12 schools: attendance register scanning & 1-tap faculty roll call, fee ledger & dual-copy PDF receipts, exam report cards, transfer certificates, and parent WhatsApp broadcasts.",
  applicationName: "Smart School Office",
  keywords: [
    "School ERP",
    "School Management System",
    "Smart School Office",
    "Student Attendance Management",
    "School Fee Receipt PDF",
    "Transfer Certificate Generator",
    "Report Card Generator",
    "K-12 School Software India",
  ],
  authors: [{ name: "Smart School Office" }],
  creator: "Smart School Office",
  publisher: "Smart School Office",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: APP_URL,
    siteName: "Smart School Office",
    title: "Smart School Office · Unified School Operations & ERP Suite",
    description:
      "Attendance scanning, manual roll call, fee ledger with dual-copy PDF receipts, report cards, official circulars, and transfer certificates in one workspace.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Smart School Office · School Operations & ERP Suite",
    description:
      "Unified school ERP for Principals, Front-Office Admins, and Faculty Teachers with instant PDF generation and WhatsApp dispatch.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  category: "education",
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Smart School Office",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  url: APP_URL,
  description:
    "Multi-tenant school management ERP covering attendance, fee receipts, exam report cards, academic years, teacher management, circulars, and transfer certificates.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="font-sans antialiased bg-[#EFF3F3] text-[#101A1A] selection:bg-[#016563]/15 selection:text-[#016563]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            className: "font-sans rounded-xl border border-[#DCE4E4] shadow-lg",
          }}
        />
      </body>
    </html>
  );
}
