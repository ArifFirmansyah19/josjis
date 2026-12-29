"use client";

import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, Trash2 } from "lucide-react";

/**
 * Modal konfirmasi pengganti window.confirm.
 *
 *   if (!(await konfirmasi("Hapus memo ini?"))) return;
 *   if (!(await konfirmasi({ judul: "Hapus data?", pesan: "...", tombol: "Ya, hapus" }))) return;
 *
 * Kalau teksnya berisi kata hapus/buang/kosongkan/batalkan, modal tampil merah dengan
 * tombol "Ya, hapus". Hasil: true bila dikonfirmasi, false bila batal (Esc / klik luar / Batal).
 */

const KATA_HAPUS = /\b(hapus|dihapus|buang|kosongkan|batalkan|reset|keluarkan)\b/i;

let akar = null;
let wadah = null;
let antre = Promise.resolve();

export function konfirmasi(opsi) {
  const o = typeof opsi === "string" ? { pesan: opsi } : { ...(opsi || {}) };
  if (typeof window === "undefined") return Promise.resolve(false);

  // satu modal pada satu waktu
  const hasil = antre.then(
    () =>
      new Promise((selesai) => {
        if (!wadah) {
          wadah = document.createElement("div");
          wadah.id = "josjis-konfirmasi";
          document.body.appendChild(wadah);
          akar = createRoot(wadah);
        }
        const tutup = (ya) => {
          akar.render(null);
          selesai(ya);
        };
        akar.render(<ModalKonfirmasi {...o} onJawab={tutup} />);
      }),
  );
  antre = hasil.then(() => undefined);
  return hasil;
}

/** Konfirmasi khusus hapus data. `nama` = apa yang dihapus, mis. "memo SUTINAH". */
export function konfirmasiHapus(nama, catatan) {
  return konfirmasi({
    bahaya: true,
    judul: "Hapus data?",
    pesan: `Apakah Anda yakin akan menghapus ${nama || "data ini"}?${catatan ? `\n\n${catatan}` : ""}`,
    tombol: "Ya, hapus",
  });
}

function ModalKonfirmasi({ judul, pesan = "", tombol, batal = "Batal", bahaya, onJawab }) {
  const merah = bahaya ?? KATA_HAPUS.test(`${judul || ""} ${pesan}`);
  const teksJudul = judul || (merah ? "Hapus data?" : "Konfirmasi");
  const teksTombol = tombol || (merah ? "Ya, hapus" : "Ya, lanjutkan");
  const batalRef = useRef(null);

  useEffect(() => {
    batalRef.current?.focus();
    const tekan = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onJawab(false);
      }
    };
    window.addEventListener("keydown", tekan, true);
    return () => window.removeEventListener("keydown", tekan, true);
  }, [onJawab]);

  const Ikon = merah ? Trash2 : AlertTriangle;

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-zinc-950/50 p-3 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onJawab(false)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="konfirmasi-judul"
        aria-describedby="konfirmasi-pesan"
        className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${merah ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"}`}
          >
            <Ikon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id="konfirmasi-judul" className="text-base font-semibold text-zinc-900">
              {teksJudul}
            </h2>
            <p id="konfirmasi-pesan" className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-zinc-600">
              {pesan}
            </p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            ref={batalRef}
            type="button"
            onClick={() => onJawab(false)}
            className="h-11 rounded-xl border border-zinc-300 bg-white text-sm font-semibold text-zinc-700 hover:bg-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            {batal}
          </button>
          <button
            type="button"
            onClick={() => onJawab(true)}
            className={`h-11 rounded-xl text-sm font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${merah ? "bg-red-600 hover:bg-red-700 focus-visible:ring-red-500" : "bg-[#174C40] hover:bg-[#123d33] focus-visible:ring-emerald-600"}`}
          >
            {teksTombol}
          </button>
        </div>
      </div>
    </div>
  );
}
