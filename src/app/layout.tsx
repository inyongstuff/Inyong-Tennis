import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "KasBulan Tennis — Inventory & Business Management",
  description:
    "Kelola katalog, stok, penjualan, pembayaran, dan laporan bisnis KasBulan Tennis.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('kasbulan_theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
