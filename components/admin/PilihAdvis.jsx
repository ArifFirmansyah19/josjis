"use client";

import { useRouter } from "next/navigation";
import { ChevronRight, FileText, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { JENIS_ADVIS, dataAdvis, simpanTitipanAdvis } from "@/lib/advis-titipan";

/** Tombol kecil di tiap baris debitur. */
export function TombolAdvis({ nama, onClick, className = "" }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label={`Buat advis ${nama || "debitur"}`}
      className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${className}`}
    >
      <FileText size={14} />
      Advis
    </button>
  );
}

/**
 * Pilihan jenis advis untuk satu debitur.
 * jenis: daftar pilihan advis; bawaannya milik Admin.
 * data: { nama, norekPinjaman, norekTabungan, tunggakan, bade, badeJuta, mbu }
 */
export default function PilihAdvis({ data, onClose, jenis = JENIS_ADVIS }) {
  const router = useRouter();
  if (!data) return null;

  const isi = dataAdvis(data);
  // Advis EC tidak punya isian manual, jadi datanya harus lengkap
  const { kurang } = isi;

  function pilih(tujuan) {
    simpanTitipanAdvis([isi]);
    onClose();
    router.push(`${tujuan.href}?dari=laporan`);
  }

  return (
    <div className="fixed inset-0 z-[250] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pilih jenis advis"
        onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-zinc-900">Buat advis</h3>
            <p className="mt-0.5 break-words text-sm font-semibold text-zinc-700">{data.nama || "-"}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="-mr-1 rounded-lg p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">
            <X size={18} />
          </button>
        </div>

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 px-4 pt-3 text-xs">
          {[
            ["Rek. pinjaman", isi.norekPinjaman || "-"],
            ["Rek. tabungan", isi.norekTabungan || "-"],
            ["Tunggakan", isi.nominal ? `Rp ${isi.nominal.toLocaleString("id-ID")}` : "-"],
            ["Bade", isi.bade],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-zinc-500">{k}</dt>
              <dd className="break-all text-right font-semibold text-zinc-800">{v}</dd>
            </div>
          ))}
        </dl>

        {kurang.length ? (
          <p className="mx-4 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
            Data belum ada: {kurang.join(", ")}.{" "}
            {jenis.some((j) => j.id === "ec") ? "Advis EC tidak bisa dibuat. Untuk jenis lain, lengkapi" : "Lengkapi"} manual di halaman advis.
          </p>
        ) : null}

        <div className="mt-3 space-y-2 px-4">
          {jenis.map((j) => (
            <button
              key={j.id}
              type="button"
              onClick={() => pilih(j)}
              disabled={j.id === "ec" && kurang.length > 0}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-zinc-200 px-4 py-2.5 text-left hover:border-emerald-400 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-zinc-900">{j.nama}</span>
                <span className="block text-xs text-zinc-500">{j.ket}</span>
              </span>
              <ChevronRight size={18} className="shrink-0 text-zinc-400" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
