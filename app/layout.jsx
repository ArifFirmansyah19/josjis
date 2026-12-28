import "./globals.css";

import Providers from "./providers";

export const metadata = {
  title: "JOSJIS",
  description: "Sistem Integrasi Pendataan Mikro Kuamang Kuning",

  manifest: "/manifest.webmanifest",

  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },

  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "JOSJIS",
  },
};

// layar penuh sampai poni dan garis bawah HP; warna bilah status mengikuti hijau JOSJIS
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#174C40",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
