import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Peta Padukuhan Trosari 1",
  description:
    "Peta interaktif Padukuhan Trosari 1, Kalurahan Tepus, Kapanewon Tepus, Kabupaten Gunungkidul.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
