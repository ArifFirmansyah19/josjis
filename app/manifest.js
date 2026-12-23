export default function manifest() {
  return {
    id: "/",

    name: "JOSJIS Sistem Integrasi Pendataan Mikro Kuamang Kuning",
    short_name: "JOSJIS",

    description: "Sistem Integrasi Pendataan Mikro Kuamang Kuning",

    start_url: "/",
    scope: "/",

    display: "standalone",
    orientation: "portrait-primary",

    background_color: "#f7f7f5",
    theme_color: "#174C40",

    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
