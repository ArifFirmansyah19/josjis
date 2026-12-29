"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CloudOff, CloudUpload, Download, Loader2, RefreshCw, RotateCcw, Trash2, TriangleAlert, Wifi, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { hitung, semua } from "@/lib/offline/db";
import { PERISTIWA } from "@/lib/offline/fetch";
import { buang, cobaLagi, kirimAntrean } from "@/lib/offline/sinkron";
import { bottomMenus, mainMenus, menuSections } from "@/components/Sidebar";
import { konfirmasi } from "@/lib/konfirmasi";

export const BUKA_OFFLINE = "josjis:buka-offline";

const waktu = (v) => new Date(v).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// pustaka pembuat dokumen dimuat sekali supaya cetak tetap jalan saat offline
const PUSTAKA = [
  () => import("jspdf"),
  () => import("jspdf-autotable"),
  () => import("jszip"),
  () => import("file-saver"),
  () => import("pdf-lib"),
  () => import("xlsx"),
  () => import("docx"),
  () => import("exceljs/dist/exceljs.min.js"),
  () => import("html2canvas-pro"),
];

/**
 * Status offline Admin: tanda di layar saat offline / ada perubahan menunggu,
 * panel antrean (kirim, coba lagi, buang), dan "Siapkan offline" untuk menyimpan semua halaman.
 */
export default function ModeOffline() {
  const pathname = usePathname();
  const [online, setOnline] = useState(true);
  const [antrean, setAntrean] = useState(0);
  const [gagal, setGagal] = useState(0);
  const [sinkron, setSinkron] = useState(false);
  const [panel, setPanel] = useState(false);
  const [kabar, setKabar] = useState("");
  const [bingkai, setBingkai] = useState(false);

  const perbarui = useCallback(async () => {
    try {
      setAntrean(await hitung("antrean"));
      setGagal(await hitung("gagal"));
    } catch {
      // IndexedDB tidak tersedia
    }
  }, []);

  // daftarkan service worker (hanya versi produksi supaya tidak mengganggu npm run dev)
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
  }, []);

  useEffect(() => {
    setBingkai(window.self !== window.top);
    setOnline(navigator.onLine);
    perbarui();
    const naik = async () => {
      setOnline(true);
      const h = await kirimAntrean();
      if (h.terkirim) setKabar(`${h.terkirim} perubahan offline terkirim.`);
      if (h.perluLogin) setKabar("Login ulang untuk mengirim perubahan offline.");
    };
    const turun = () => setOnline(false);
    const peristiwa = (e) => {
      if (typeof e.detail?.sinkron === "boolean") setSinkron(e.detail.sinkron);
      perbarui();
    };
    const buka = () => setPanel(true);
    window.addEventListener("online", naik);
    window.addEventListener("offline", turun);
    window.addEventListener(PERISTIWA, peristiwa);
    window.addEventListener(BUKA_OFFLINE, buka);
    if (navigator.onLine) naik();
    const t = window.setInterval(() => navigator.onLine && kirimAntrean(), 30_000);
    return () => {
      window.removeEventListener("online", naik);
      window.removeEventListener("offline", turun);
      window.removeEventListener(PERISTIWA, peristiwa);
      window.removeEventListener(BUKA_OFFLINE, buka);
      window.clearInterval(t);
    };
  }, [perbarui]);

  // halaman yang sedang dibuka ikut disimpan untuk offline
  useEffect(() => {
    if (!online || window.self !== window.top) return;
    navigator.serviceWorker?.controller?.postMessage({ tipe: "simpan-halaman", path: pathname });
  }, [pathname, online]);

  useEffect(() => {
    if (!kabar) return undefined;
    const t = window.setTimeout(() => setKabar(""), 4000);
    return () => window.clearTimeout(t);
  }, [kabar]);

  if (bingkai) return null; // di dalam bingkai "Siapkan offline"

  const tampil = !online || antrean > 0 || gagal > 0 || sinkron;

  return (
    <>
      {tampil ? (
        <button
          type="button"
          onClick={() => setPanel(true)}
          className={`fixed left-1/2 top-[calc(4.5rem+env(safe-area-inset-top))] z-40 inline-flex min-h-9 -translate-x-1/2 items-center gap-2 rounded-full px-4 text-xs font-bold shadow-lg ${
            gagal ? "bg-red-600 text-white" : !online ? "bg-amber-500 text-amber-950" : "bg-zinc-900 text-white"
          }`}
        >
          {sinkron ? <Loader2 size={14} className="animate-spin" /> : gagal ? <TriangleAlert size={14} /> : !online ? <CloudOff size={14} /> : <CloudUpload size={14} />}
          {sinkron
            ? "Mengirim perubahan..."
            : gagal
              ? `${gagal} perubahan gagal terkirim`
              : !online
                ? `Offline${antrean ? ` · ${antrean} menunggu` : ""}`
                : `${antrean} perubahan menunggu dikirim`}
        </button>
      ) : null}

      {kabar ? (
        <div role="status" className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[120] mx-auto max-w-md rounded-xl bg-zinc-900 px-4 py-3 text-sm font-medium text-white shadow-xl lg:bottom-6">
          {kabar}
        </div>
      ) : null}

      {panel ? <PanelOffline online={online} sinkron={sinkron} onClose={() => setPanel(false)} onKabar={setKabar} perbarui={perbarui} /> : null}
    </>
  );
}

function PanelOffline({ online, sinkron, onClose, onKabar, perbarui }) {
  const [antrean, setAntrean] = useState([]);
  const [gagal, setGagal] = useState([]);
  const [siap, setSiap] = useState(null); // { ke, dari, nama } | null
  const batal = useRef(false);

  const muat = useCallback(async () => {
    setAntrean((await semua("antrean")).sort((a, b) => a.id - b.id));
    setGagal((await semua("gagal")).sort((a, b) => b.waktuGagal - a.waktuGagal));
  }, []);

  useEffect(() => {
    muat();
    const ubah = () => muat();
    window.addEventListener(PERISTIWA, ubah);
    return () => window.removeEventListener(PERISTIWA, ubah);
  }, [muat]);

  async function siapkan() {
    batal.current = false;
    const daftar = [
      ...new Set([...mainMenus, ...menuSections.flatMap((s) => s.items), ...bottomMenus].map((m) => m.href)),
    ];
    setSiap({ ke: 0, dari: daftar.length + 1, nama: "Pustaka dokumen" });
    for (const muatPustaka of PUSTAKA) await muatPustaka().catch(() => null);
    for (let i = 0; i < daftar.length; i += 1) {
      if (batal.current || !navigator.onLine) break;
      setSiap({ ke: i + 1, dari: daftar.length + 1, nama: daftar[i] });
      await new Promise((selesai) => {
        const f = document.createElement("iframe");
        f.style.cssText = "position:fixed;width:400px;height:800px;left:-9999px;top:0;opacity:0;pointer-events:none";
        f.setAttribute("aria-hidden", "true");
        f.src = daftar[i];
        const habis = window.setTimeout(() => {
          f.remove();
          selesai();
        }, 12000);
        f.onload = () =>
          window.setTimeout(() => {
            window.clearTimeout(habis);
            f.remove();
            selesai();
          }, 3500);
        document.body.appendChild(f);
      });
    }
    const ok = !batal.current && navigator.onLine;
    setSiap(null);
    onKabar(ok ? "JOSJIS siap dipakai offline. Data yang tersimpan adalah data saat ini." : "Persiapan offline dihentikan.");
  }

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-zinc-950/50 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !siap) onClose();
      }}
    >
      <LapisKembali tutup={() => !siap && onClose()} />
      <div className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-center gap-3 border-b border-zinc-100 py-3 pl-5 pr-3">
          <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${online ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"}`}>
            {online ? <Wifi size={19} /> : <CloudOff size={19} />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-zinc-900">Mode offline</p>
            <p className="text-xs text-zinc-500">{online ? "Terhubung ke jaringan" : "Tidak ada jaringan, perubahan disimpan di perangkat ini"}</p>
          </div>
          <button type="button" onClick={onClose} disabled={Boolean(siap)} aria-label="Tutup" className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100">
            <X size={19} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <section className="rounded-2xl border border-zinc-200 p-4">
            <h3 className="font-bold text-zinc-900">Siapkan offline</h3>
            <p className="mt-1 text-sm text-zinc-600">
              Simpan semua halaman Admin dan datanya di perangkat ini, supaya tetap bisa dibuka saat lampu mati atau tidak ada sinyal. Ulangi sesekali
              agar data offline tidak ketinggalan.
            </p>
            {siap ? (
              <div className="mt-3">
                <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                  <div className="h-full bg-teal-600 transition-all" style={{ width: `${Math.round((siap.ke / siap.dari) * 100)}%` }} />
                </div>
                <p className="mt-1.5 truncate text-xs text-zinc-500">
                  {siap.ke}/{siap.dari} · {siap.nama}
                </p>
                <button type="button" onClick={() => (batal.current = true)} className="mt-2 min-h-10 text-sm font-semibold text-red-700">
                  Hentikan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={siapkan}
                disabled={!online}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800 disabled:bg-zinc-300"
              >
                <Download size={16} /> Siapkan sekarang (sekitar 3–5 menit)
              </button>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-zinc-900">Menunggu dikirim ({antrean.length})</h3>
              <button
                type="button"
                onClick={async () => {
                  const h = await kirimAntrean();
                  await perbarui();
                  onKabar(h.perluLogin ? "Login ulang dulu untuk mengirim." : h.terkirim ? `${h.terkirim} perubahan terkirim.` : "Belum ada yang terkirim.");
                }}
                disabled={!online || sinkron || !antrean.length}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 disabled:opacity-50"
              >
                {sinkron ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Kirim sekarang
              </button>
            </div>
            {!antrean.length ? (
              <p className="rounded-xl bg-zinc-50 p-3 text-sm text-zinc-500">Tidak ada perubahan yang menunggu.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
                {antrean.map((a) => (
                  <li key={a.id} className="px-3 py-2">
                    <p className="text-sm text-zinc-800">{a.ringkas}</p>
                    <p className="text-xs text-zinc-500">{waktu(a.waktu)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {gagal.length ? (
            <section>
              <h3 className="mb-2 text-sm font-bold text-red-700">Gagal terkirim ({gagal.length})</h3>
              <p className="mb-2 text-xs text-zinc-600">Biasanya karena data sudah diubah orang lain atau isinya tidak lengkap. Periksa halamannya, lalu coba lagi atau buang.</p>
              <ul className="divide-y divide-zinc-100 rounded-xl border border-red-200">
                {gagal.map((g) => (
                  <li key={g.id} className="px-3 py-2">
                    <p className="text-sm font-medium text-zinc-800">{g.ringkas}</p>
                    <p className="break-words text-xs text-red-700">{g.pesan || `Ditolak (${g.status})`}</p>
                    <div className="mt-1.5 flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await cobaLagi(g);
                          muat();
                        }}
                        disabled={!online}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-700 disabled:opacity-50"
                      >
                        <RotateCcw size={13} /> Coba lagi
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!await konfirmasi("Buang perubahan ini? Isinya tidak akan dikirim.")) return;
                          await buang(g);
                          muat();
                        }}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-red-700"
                      >
                        <Trash2 size={13} /> Buang
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="rounded-xl bg-zinc-50 p-3 text-xs leading-5 text-zinc-600">
            <p className="font-semibold text-zinc-800">Yang perlu diketahui</p>
            <ul className="mt-1 list-disc pl-4">
              <li>Data offline adalah data terakhir saat halaman dibuka online.</li>
              <li>Nomor surat dan nomor PK baru dibuat saat perubahan terkirim.</li>
              <li>Unggah RaportMU, backup, export, kirim WA, dan login butuh jaringan.</li>
              <li>Bila data yang sama diubah orang lain, perubahan yang terkirim terakhir yang dipakai.</li>
              <li>Data offline terhapus saat Anda keluar (logout).</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
