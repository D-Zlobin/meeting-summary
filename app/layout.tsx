import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Итоги — резюме встречи за минуту",
  description:
    "Приложение превращает расшифровку встречи в краткое резюме и список задач с явно названными ответственными и сроками."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" data-theme="dark" suppressHydrationWarning>
      <body className="font-sans">{children}</body>
    </html>
  );
}
