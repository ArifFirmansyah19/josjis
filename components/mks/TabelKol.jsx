"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { muatPinjamanAktif, tanggalPanjang } from "@/lib/raportmu-aktif";
import { KOL_LEBIH_1 } from "@/lib/raportmu-lokal";

const angka = (n) => (Number(n) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const KOLOM = ["No", "Nama Debitur", "Tunggakan (Rp)", "Kol", "Hari Tunggak", "Bade (juta)", "Produk", "Rekening Pinjaman", "Rekening Tabungan"];
const TUNGGAKAN = 2; // didekatkan ke nama supaya terlihat di HP tanpa digeser
const rata = (i) => ([2, 4, 5].includes(i) ? "text-right" : [0, 3, 6].includes(i) ? "text-center" : "text-left");

/** Debitur Kol > 1 milik MKS yang login (dibatasi RLS), hanya untuk dilihat. Kol terburuk di atas. */
export default function TabelKol() {
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(false);

  useEffect(() => {
    let aktif = true;
    muatPinjamanAktif()
      .then(({ info, pinjaman }) => {
        if (!aktif) return;
        const baris = pinjaman
          .filter((b) => KOL_LEBIH_1.includes(b.kol))
          .sort((a, b) => KOL_LEBIH_1.indexOf(b.kol) - KOL_LEBIH_1.indexOf(a.kol) || b.tunggakan - a.tunggakan);
        setData({ info, baris });
      })
      .catch((err) => {
        console.error("Kol > 1 MKS:", err);
        if (aktif) setGalat(true);
      });
    return () => {
      aktif = false;
    };
  }, []);

  if (galat) return <p className="text-sm text-red-700">Data Kol &gt; 1 gagal dimuat. Periksa koneksi internet, lalu muat ulang halaman.</p>;
  if (!data) {
    return (
      <p className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600">
        <Loader2 size={17} className="animate-spin" /> Memuat data...
      </p>
    );
  }
  const { info, baris } = data;
  if (!info) return <p className="text-sm text-slate-600">Belum ada data. Data muncul setelah Admin mengunggah RaportMU.</p>;
  if (!baris.length) return <p className="text-sm text-slate-600">Tidak ada debitur Kol &gt; 1 per {tanggalPanjang(info.posisi)}.</p>;

  return (
    <>
      <p className="mb-2 text-sm text-slate-600">
        {baris.length} debitur, data {tanggalPanjang(info.posisi)}. Angka <b className="text-red-700">merah</b> adalah nominal tunggakan.
      </p>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabel Kol lebih dari 1, geser ke samping">
        <table className="w-full min-w-[760px] border-collapse text-[13px] tabular-nums text-slate-900">
          <thead>
            <tr>
              {KOLOM.map((k, i) => (
                <th key={k} className={`border border-slate-300 bg-slate-100 px-2 py-1.5 font-semibold ${rata(i)}`}>
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baris.map((b, n) => (
              <tr key={b.key}>
                {[n + 1, b.nama || "-", angka(Math.round(b.tunggakan)), b.kol, b.hariTunggak || "-", angka(b.bade), b.produk || "-", b.rekening, b.rekeningAgf || "-"].map((isi, i) => (
                  <td key={KOLOM[i]} className={`border border-slate-300 px-2 py-1.5 ${rata(i)} ${i === TUNGGAKAN ? "font-bold text-red-700" : ""}`}>
                    {isi}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={2} className="border border-slate-300 px-2 py-1.5 text-right">
                Total
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right text-red-700">{angka(Math.round(baris.reduce((t, b) => t + b.tunggakan, 0)))}</td>
              <td colSpan={2} className="border border-slate-300" />
              <td className="border border-slate-300 px-2 py-1.5 text-right">{angka(baris.reduce((t, b) => t + b.bade, 0))}</td>
              <td colSpan={3} className="border border-slate-300" />
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
