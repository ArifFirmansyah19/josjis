/* Service worker JOSJIS: membuka halaman yang pernah dikunjungi saat tidak ada jaringan.
   Data (Supabase) disimpan terpisah oleh aplikasi di IndexedDB, bukan di sini. */
const VERSI = "v1";
const STATIS = `josjis-statis-${VERSI}`;
const HALAMAN = `josjis-halaman-${VERSI}`;
const BERKAS = `josjis-berkas-${VERSI}`;
const AWAL = [
  "/offline.html",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/logo-js.png",
  "/images/mandiri-logo.png",
  "/mandiri-logo.png",
  "/pdf.worker.mjs",
  "/fonts/Carlito-Regular.ttf",
  "/fonts/Carlito-Bold.ttf",
  "/templates/migrasi/lampiran-bast.xlsx",
  "/templates/migrasi/database-migrasi.xlsx",
  "/templates/migrasi/bast-migrasi.docx",
  "/templates/surat/surat-lunas.docx",
  "/templates/surat/beda-ttd.docx",
  "/templates/surat/bast-user.docx",
  "/templates/surat/bast-ambil-agunan.docx",
  "/templates/aii-kebakaran/form-penutupan.xlsx",
  "/templates/agunan-lunas/agunan-lunas-bulanan.xlsx",
  "/templates/pending-notaris/pending-notaris.xlsx",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(BERKAS)
      .then((c) => Promise.all(AWAL.map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith("josjis-") && !k.endsWith(VERSI)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  // aplikasi minta halaman yang sedang dibuka disimpan untuk offline
  if (event.data?.tipe === "simpan-halaman" && typeof event.data.path === "string" && event.data.path.startsWith("/admin")) {
    const url = new URL(event.data.path, self.location.origin);
    event.waitUntil(
      fetch(url.href, { credentials: "same-origin", headers: { Accept: "text/html" } })
        .then(async (res) => {
          if (res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html")) {
            await (await caches.open(HALAMAN)).put(kunciHalaman(url), res);
          }
        })
        .catch(() => null),
    );
    return;
  }
  if (event.data === "hapus-semua") {
    event.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("josjis-")).map((k) => caches.delete(k)))));
  }
});

const kunciHalaman = (url) => new Request(`${url.origin}${url.pathname}`);

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/webpack-hmr") || url.pathname.startsWith("/__nextjs")) return;

  // berkas build Next: tidak pernah berubah isinya
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIS).then(async (c) => {
        const ada = await c.match(req);
        if (ada) return ada;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // data pindah halaman Next (RSC) tidak disimpan: saat offline Next membuka ulang halaman
  // secara penuh, dan halaman penuhnya diambil dari simpanan di bawah ini.
  if (req.headers.get("RSC") === "1" || url.searchParams.has("_rsc")) return;

  // halaman Admin yang dibuka langsung
  if (req.mode === "navigate") {
    if (!url.pathname.startsWith("/admin")) return;
    event.respondWith(
      (async () => {
        const c = await caches.open(HALAMAN);
        const kunci = kunciHalaman(url);
        try {
          const res = await fetch(req);
          if (res.ok && !res.redirected) c.put(kunci, res.clone());
          return res;
        } catch {
          const ada = await c.match(kunci, { ignoreVary: true });
          if (ada) return ada;
          return (await caches.match("/offline.html")) || Response.error();
        }
      })(),
    );
    return;
  }

  // berkas lain (template, ikon, font, gambar): pakai yang tersimpan, perbarui di belakang
  event.respondWith(
    caches.open(BERKAS).then(async (c) => {
      const ada = await c.match(req, { ignoreSearch: true });
      const baru = fetch(req)
        .then((res) => {
          if (res.ok && res.type === "basic") c.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (ada) {
        event.waitUntil(baru);
        return ada;
      }
      return (await baru) || Response.error();
    }),
  );
});
