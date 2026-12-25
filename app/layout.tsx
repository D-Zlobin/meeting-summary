import { Manrope } from "next/font/google";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin", "cyrillic"],
  variable: "--font-manrope",
  display: "swap"
});

export const metadata: Metadata = {
  title: "Суммаризатор — резюме встречи за минуту",
  description:
    "Приложение превращает расшифровку встречи в краткое резюме и список задач с явно названными ответственными и сроками."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" data-theme="light" className={manrope.variable} suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
