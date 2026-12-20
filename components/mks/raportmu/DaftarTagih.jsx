"use client";

import { useMemo, useState } from "react";
import { FileText, Search } from "lucide-react";
import DetailPinjaman, { angka, juta, rupiah } from "@/app/admin/raportmu/components/DetailPinjaman";
import { useRaportMks } from "./RaportMks";

/**
 * Daftar debitur menunggak: pilih beberapa untuk dibuatkan advis, atau ketuk untuk data lengkap.
 * lihatSaja: akun Pengawas, tanpa pilihan advis dan dengan saringan SGP.
 */
export default function DaftarTagih({ daftar, kosong, lihatSaja = false }) {
  const { buatAdvis, buatAdvisBanyak } = useRaportMks();
  const [cari, setCari] = useState("");
  const [kol, setKol] = useState("");
  const [sgp, setSgp] = useState("");
  const [dipilih, setDipilih] = useState(() => new Set());
  const [detail, setDetail] = useState(null);

  const daftarKol = useMemo(() => [...new Set(daftar.map((b) => b.kol))].filter(Boolean).sort(), [daftar]);
  const daftarSgp = useMemo(() => [...new Set(daftar.map((b) => b.mks))].filter(Boolean).sort((a, b) => a.localeCompare(b, "id")), [daftar]);
  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return daftar.filter(
      (b) => (!kol || b.kol === kol) && (!sgp || b.mks === sgp) && (!kata || [b.nama, b.rekening, b.rekeningAgf, b.hp].some((v) => v.toLowerCase().includes(kata))),
    );
  }, [daftar, kol, sgp, cari]);
  const terpilih = tampil.filter((b) => dipilih.has(b.key));
  const semua = tampil.length > 0 && terpilih.length === tampil.length;

  const ubah = (keys, pilih) =>
    setDipilih((cur) => {
      const baru = new Set(cur);
      keys.forEach((k) => (pilih ? baru.add(k) : baru.delete(k)));
      return baru;
    });

  if (!daftar.length) {
    return <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">{kosong}</p>;
  }

  const inputCls =
    "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
          <p className="text-xs text-zinc-500">Debitur</p>
          <p className="text-lg font-bold text-zinc-900">{angka(tampil.length)}</p>
        </div>
        <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
          <p className="text-xs text-zinc-500">Total tunggakan</p>
          <p className="break-words text-lg font-bold text-red-700">{rupiah(tampil.reduce((t, b) => t + b.tunggakan, 0))}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        {lihatSaja ? (
          <select value={sgp} onChange={(e) => setSgp(e.target.value)} aria-label="Saring SGP" className={`${inputCls} sm:w-60`}>
            <option value="">Semua SGP</option>
            {daftarSgp.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        ) : null}
        {daftarKol.length > 1 ? (
          <select value={kol} onChange={(e) => setKol(e.target.value)} aria-label="Kol" className={`${inputCls} sm:w-40`}>
            <option value="">Semua kol</option>
            {daftarKol.map((k) => (
              <option key={k} value={k}>
                Kol {k}
              </option>
            ))}
          </select>
        ) : null}
        <div className="relative min-w-0 flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama, rekening, HP"
            aria-label="Cari debitur"
            className={`${inputCls} pl-9`}
          />
        </div>
      </div>

      <section aria-label="Daftar debitur" className="rounded-xl border border-zinc-200 bg-white">
        {lihatSaja ? null : (
        <div className="sticky top-16 z-10 flex items-center justify-between gap-3 rounded-t-xl border-b border-zinc-200 bg-white px-4 py-2">
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-zinc-800">
            <input
              type="checkbox"
              checked={semua}
              onChange={() => ubah(tampil.map((b) => b.key), !semua)}
              className="h-5 w-5 accent-[#174C40]"
            />
            Pilih semua
          </label>
          <button
            type="button"
            onClick={() => buatAdvisBanyak(terpilih)}
            disabled={!terpilih.length}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-50"
          >
            <FileText size={16} /> Buat advis{terpilih.length ? ` (${terpilih.length})` : ""}
          </button>
        </div>
        )}
        {tampil.length ? (
          <ul className="divide-y divide-zinc-100">
            {tampil.map((b) => (
              <li key={b.key} className="flex items-stretch">
                {lihatSaja ? null : (
                <label className="flex w-12 shrink-0 cursor-pointer items-center justify-center pl-2">
                  <input
                    type="checkbox"
                    checked={dipilih.has(b.key)}
                    onChange={(e) => ubah([b.key], e.target.checked)}
                    aria-label={`Pilih ${b.nama}`}
                    className="h-5 w-5 accent-[#174C40]"
                  />
                </label>
                )}
                <button type="button" onClick={() => setDetail(b)} className={`block min-w-0 flex-1 py-3 pr-4 text-left hover:bg-zinc-50 ${lihatSaja ? "pl-4" : "pl-2"}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 break-words text-sm font-bold text-zinc-900">{b.nama || "-"}</span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-red-700">{rupiah(b.tunggakan)}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-600">
                    {b.rekening} · {b.produk || "-"} · Kol {b.kol || "-"}
                    {b.hariTunggak ? ` · ${b.hariTunggak} hari` : ""}
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-600">
                    Tabungan {b.rekeningAgf || "-"} · Bade {juta(b.bade)}
                    {b.saldoAgf === null ? "" : ` · Saldo ${rupiah(b.saldoAgf)}`}
                  </span>
                  {lihatSaja ? <span className="mt-0.5 block text-xs text-zinc-600">SGP {b.mks || "-"}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-6 py-12 text-center text-sm text-zinc-500">Tidak ada debitur yang cocok.</p>
        )}
      </section>

      {detail ? <DetailPinjaman b={detail} onClose={() => setDetail(null)} onAdvis={lihatSaja ? undefined : buatAdvis} /> : null}
    </div>
  );
}
