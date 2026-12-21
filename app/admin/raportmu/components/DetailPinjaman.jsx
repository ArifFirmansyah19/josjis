"use client";

import { FileText, X } from "lucide-react";
import { LapisKembali } from "@/lib/kembali";
import { labelUnit } from "@/lib/unit";

// "JKK1" → "JKK 1" (label dari Master Data > Unit)
export const LABEL_UNIT = new Proxy({}, { get: (_, kode) => (kode ? labelUnit(kode) : undefined) });
export const angka = (n) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });
export const juta = (n) => `Rp ${angka(n)} jt`;
export const rupiah = (n) => `Rp ${angka(Math.round(n))}`;
export const tanggal = (iso) => iso.split("-").reverse().join("/");

/** onAdvis(b): bila diisi, tombol Buat advis tampil di bawah data. aksi: tombol tambahan (mis. Buka blokir). */
export default function DetailPinjaman({ b, onClose, onAdvis, aksi = null }) {
  return (
    <div className="fixed inset-0 z-[200] flex items-end justify-center bg-zinc-950/50 sm:items-center sm:p-4" onMouseDown={onClose}>
      <LapisKembali tutup={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detail ${b.nama}`}
        onMouseDown={(event) => event.stopPropagation()}
        className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-lg sm:rounded-2xl"
      >
        <div className="sticky top-0 flex items-start justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3.5">
          <div className="min-w-0">
            <h3 className="break-words text-base font-bold text-zinc-900">{b.nama || "-"}</h3>
            <p className="mt-0.5 text-xs text-zinc-500">
              {LABEL_UNIT[b.unit]} · {b.mks || "-"}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="-mr-1 rounded-lg p-2 text-zinc-500 hover:bg-zinc-100">
            <X size={18} />
          </button>
        </div>
        <dl className="divide-y divide-zinc-100">
          {[
            ["Tanggal cair", b.tanggal ? tanggal(b.tanggal) : ""],
            ["Produk", b.produk],
            ["Limit", juta(b.limit)],
            ["Bade saat ini", juta(b.bade)],
            ["Kolektibilitas", b.kol],
            ["Tenor", b.tenor ? `${b.tenor} bulan` : ""],
            ["Angsuran", rupiah(b.angsuran)],
            ["Jatuh tempo angsuran", b.tanggalAngsuran ? `Tiap tanggal ${b.tanggalAngsuran}` : ""],
            ["Tunggakan", b.tunggakan ? `${rupiah(b.tunggakan)}${b.hariTunggak ? ` (${b.hariTunggak} hari)` : ""}` : "Tidak ada"],
            ["Bayar terakhir", b.bayarTerakhir ? tanggal(b.bayarTerakhir) : ""],
            ["Rekening pinjaman", b.rekening],
            ["Rekening tabungan (AGF)", b.rekeningAgf],
            ["Saldo AGF", b.saldoAgf === null ? "" : `${rupiah(b.saldoAgf)}${b.kecukupan ? ` (${b.kecukupan})` : ""}`],
            ["CIF", b.cif],
            ["Nomor aplikasi", b.aplikasi],
            ["Nomor HP", b.hp],
            ["Alamat", b.alamat],
          ].map(([label, isi]) => (
            <div key={label} className="grid grid-cols-[9rem_1fr] gap-3 px-4 py-2.5">
              <dt className="text-xs text-zinc-500">{label}</dt>
              <dd className="min-w-0 break-words text-sm font-medium text-zinc-900">{isi || "-"}</dd>
            </div>
          ))}
        </dl>
        {onAdvis || aksi ? (
          <div className={`sticky bottom-0 grid gap-2 border-t border-zinc-200 bg-white px-4 py-3 ${onAdvis && aksi ? "grid-cols-2" : ""}`}>
            {onAdvis ? (
              <button
                type="button"
                onClick={() => onAdvis(b)}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] text-sm font-semibold text-white hover:bg-[#123d33]"
              >
                <FileText size={16} /> Buat advis
              </button>
            ) : null}
            {aksi}
          </div>
        ) : null}
      </div>
    </div>
  );
}
