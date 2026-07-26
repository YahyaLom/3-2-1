import type { Metadata, Viewport } from "next";
import { Anton, Inter } from "next/font/google";
import "./globals.css";

// latin-ext, Türkçe glifleri (ğ ı İ ş ç ö ü) için zorunlu.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

// Anton değişken font değil — ağırlık açıkça verilmeli.
const anton = Anton({
  variable: "--font-anton",
  weight: "400",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TakımBilme — Sesli Futbolcu Tahmin Oyunu",
  description:
    "3-2-1! İki takım çıkar, ikisinde de oynamış futbolcuyu bul. Mikrofona söyle, yapay zekâ Google'da arayıp anında doğrulasın.",
};

export const viewport: Viewport = {
  themeColor: "#070b0a",
  colorScheme: "dark",
  // Oyun ekranı sabit; kazara çift dokunuşla zoom olması can sıkıcı.
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="tr"
      className={`${inter.variable} ${anton.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-full antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
