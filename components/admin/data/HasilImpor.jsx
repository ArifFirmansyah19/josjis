"use client";

import { AlertTriangle, CheckCircle2, ChevronDown } from "lucide-react";
import { useState } from "react";

const labelTabel = (t) => t.replace(/_/g, " ");

/** Ringkasan pemeriksaan/penyimpanan import: per tabel, jumlah siap dan masalahnya. */
export default function HasilImpor({ hasil, sudahSimpan }) {
  const [buka, setBuka] = useState(null);
  if (!hasil) return null;
  const aman = hasil.totalMasalah === 0;
  return (
    <section className="space-y-2">
      <div className={`flex items-start gap-3 rounded-xl p-3 ${aman ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>
        {aman ? <CheckCircle2 size={20} className="mt-0.5 shrink-0" /> : <AlertTriangle size={20} className="mt-0.5 shrink-0" />}
        <div className="text-sm">
          <p className="font-bold">
            {sudahSimpan
              ? `${hasil.totalTersimpan.toLocaleString("id-ID")} baris tersimpan`
              : `${hasil.totalSiap.toLocaleString("id-ID")} baris siap disimpan`}
            {hasil.totalMasalah ? `, ${hasil.totalMasalah} masalah` : ""}
          </p>
          <p className="mt-0.5 text-xs">
            {sudahSimpan
              ? "Data dengan id yang sama diperbarui, sisanya ditambahkan. Tidak ada data yang dihapus."
              : aman
                ? "Tidak ada masalah. Tekan Simpan untuk memasukkan data."
                : "Baris yang bermasalah tidak akan disimpan. Perbaiki di Excel lalu unggah ulang, atau simpan baris yang sudah benar saja."}
          </p>
        </div>
      </div>

      <ul className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 bg-white">
        {hasil.laporan.map((l) => (
          <li key={l.tabel}>
            <button
              type="button"
              onClick={() => setBuka((v) => (v === l.tabel ? null : l.tabel))}
              disabled={!l.masalah.length}
              className="flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm"
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${l.masalah.length ? "bg-amber-500" : "bg-emerald-500"}`} aria-hidden />
              <span className="min-w-0 flex-1 truncate font-medium text-zinc-800">{labelTabel(l.tabel)}</span>
              <span className="shrink-0 tabular-nums text-zinc-500">
                {sudahSimpan ? `${l.tersimpan}/${l.jumlah}` : `${l.siap}/${l.jumlah}`}
              </span>
              {l.masalah.length ? <ChevronDown size={15} className={`shrink-0 text-zinc-400 transition ${buka === l.tabel ? "rotate-180" : ""}`} /> : null}
            </button>
            {buka === l.tabel ? (
              <ul className="space-y-1 px-3 pb-3 pl-7 text-xs text-amber-800">
                {l.masalah.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
      {hasil.tidakDikenal?.length ? <p className="text-xs text-zinc-500">Sheet tidak dikenali dan dilewati: {hasil.tidakDikenal.join(", ")}</p> : null}
      {hasil.dilewati?.length ? <p className="text-xs text-zinc-500">Data akun tidak ikut di-restore: {hasil.dilewati.join(", ")}</p> : null}
    </section>
  );
}
