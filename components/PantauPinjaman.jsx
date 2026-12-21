"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import DetailPinjaman, { LABEL_UNIT, angka, juta, rupiah, tanggal } from "@/app/admin/raportmu/components/DetailPinjaman";
import Halaman from "@/app/admin/pk/components/Halaman";
import { infoAktif, muatPinjamanAktif, tanggalPanjang } from "@/lib/raportmu-aktif";
import { jatuhTempoBerikutnya } from "@/lib/raportmu-lokal";
import { daftarUnit } from "@/lib/unit";

const PER_HALAMAN = 25;
const inputCls =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";
const tgl = (iso) => (iso ? tanggal(iso) : "-");

// [judul, isi, rata kanan]
const KOLOM = [
  ["Nama debitur", (b) => b.nama],
  ["Bade", (b) => juta(b.bade), true],
  ["Angsuran", (b) => rupiah(b.angsuran), true],
  ["Total tunggakan", (b) => (b.tunggakan ? rupiah(b.tunggakan) : "-"), true],
  ["Jatuh tempo", (b) => tgl(b.tempo?.iso)],
  ["Rekening pinjaman", (b) => b.rekening],
  ["Rekening tabungan", (b) => b.rekeningAgf],
  ["MKS", (b) => b.mks],
  ["Produk", (b) => b.produk],
  ["Kol", (b) => b.kol],
  ["Limit", (b) => juta(b.limit), true],
  ["Tanggal cair / PK", (b) => tgl(b.tanggal)],
  ["Tenor", (b) => (b.tenor ? `${b.tenor} bln` : "")],
  ["App no", (b) => b.aplikasi],
  ["Bayar terakhir", (b) => tgl(b.bayarTerakhir)],
  ["Alamat", (b) => b.alamat],
  ["Nomor HP", (b) => b.hp],
];

function Angka({ label, isi, merah }) {
  return (
    <div className="min-w-0 rounded-xl border border-zinc-200 bg-white px-3.5 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className={`mt-0.5 break-words text-base font-bold sm:text-lg ${merah ? "text-red-700" : "text-zinc-900"}`}>{isi}</p>
    </div>
  );
}

/**
 * Pantau pinjaman per SGP/MKS dari RaportMU terbaru.
 * pribadi: tampilan akun MKS, tanpa pilihan unit dan SGP (datanya sudah dibatasi database).
 * onAdvis: tombol buat advis di detail.
 */
export default function PantauPinjaman({ unitAwal = "", pribadi = false, onAdvis }) {
  const [data, setData] = useState(null); // { info, pinjaman }
  const [galat, setGalat] = useState("");
  const [unit, setUnit] = useState(unitAwal || daftarUnit()[0]?.value || "");
  const [mks, setMks] = useState("");
  const [cari, setCari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [detail, setDetail] = useState(null);
  const versi = useRef("");

  const muat = useCallback(async () => {
    try {
      const hasil = await muatPinjamanAktif();
      versi.current = hasil.info?.diperbarui_at || "";
      setData(hasil);
      setGalat("");
    } catch (err) {
      console.error("Pantau pinjaman:", err);
      setGalat("Data pinjaman gagal dimuat. Periksa koneksi internet, lalu coba lagi.");
    }
  }, []);

  useEffect(() => {
    muat();
    // halaman yang dibiarkan terbuka ikut diperbarui begitu dilihat lagi
    const cek = async () => {
      if (document.visibilityState !== "visible") return;
      const info = await infoAktif().catch(() => null);
      if (info && info.diperbarui_at !== versi.current) muat();
    };
    document.addEventListener("visibilitychange", cek);
    return () => document.removeEventListener("visibilitychange", cek);
  }, [muat]);

  useEffect(() => setUnit(unitAwal || daftarUnit()[0]?.value || ""), [unitAwal]);
  useEffect(() => setMks(""), [unit]);
  useEffect(() => setHalaman(1), [unit, mks, cari]);

  const milikUnit = useMemo(
    () =>
      (data?.pinjaman || [])
        .filter((b) => pribadi || b.unit === unit)
        .map((b) => ({ ...b, tempo: jatuhTempoBerikutnya(b.tanggalAngsuran) })),
    [data, unit, pribadi],
  );
  const daftarMks = useMemo(() => {
    const jumlah = new Map();
    milikUnit.forEach((b) => b.mks && jumlah.set(b.mks, (jumlah.get(b.mks) || 0) + 1));
    return [...jumlah].sort((a, b) => a[0].localeCompare(b[0], "id"));
  }, [milikUnit]);
  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return milikUnit.filter(
      (b) =>
        (!mks || b.mks === mks) &&
        (!kata || [b.nama, b.rekening, b.rekeningAgf, b.aplikasi, b.hp, b.alamat].some((v) => v.toLowerCase().includes(kata))),
    );
  }, [milikUnit, mks, cari]);

  if (galat) {
    return (
      <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        <p>{galat}</p>
        <button type="button" onClick={muat} className="mt-3 h-11 rounded-lg border border-red-300 bg-white px-4 font-semibold">
          Coba lagi
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <p className="flex items-center justify-center gap-2 py-16 text-sm text-zinc-500">
        <Loader2 size={18} className="animate-spin" /> Memuat data pinjaman...
      </p>
    );
  }
  if (!data.info) {
    return (
      <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
        {pribadi ? "Belum ada data. Data muncul setelah Admin mengunggah RaportMU." : "Belum ada data. Unggah RaportMU di menu Unggah Data."}
      </p>
    );
  }

  const total = (kunci) => tampil.reduce((t, b) => t + b[kunci], 0);
  const totalHalaman = Math.max(1, Math.ceil(tampil.length / PER_HALAMAN));
  const potong = tampil.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const asing = pribadi ? [] : data.info.mks_asing || [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-zinc-600">
        Data RaportMU posisi <b className="text-zinc-900">{tanggalPanjang(data.info.posisi)}</b>
      </p>

      {asing.length ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Nama MKS ini tidak ada di Pegawai Unit, jadi debiturnya hanya terlihat oleh Admin: {asing.join(", ")}.
        </p>
      ) : null}

      {pribadi ? null : (
        <div role="group" aria-label="Unit" className="grid grid-cols-2 gap-2 sm:flex">
          {daftarUnit().map((u) => [u.value, u.label]).map(([kode, nama]) => (
            <button
              key={kode}
              type="button"
              aria-pressed={unit === kode}
              onClick={() => setUnit(kode)}
              className={`h-11 rounded-lg border px-6 text-sm font-semibold ${
                unit === kode ? "border-[#174C40] bg-[#174C40] text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
              }`}
            >
              {nama}
            </button>
          ))}
        </div>
      )}

      <div className={`grid gap-2 ${pribadi ? "" : "sm:grid-cols-2"}`}>
        {pribadi ? null : (
          <select value={mks} onChange={(e) => setMks(e.target.value)} aria-label="SGP/MKS" className={inputCls}>
            <option value="">Semua SGP/MKS ({angka(milikUnit.length)})</option>
            {daftarMks.map(([nama, n]) => (
              <option key={nama} value={nama}>
                {nama} ({angka(n)})
              </option>
            ))}
          </select>
        )}
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama, rekening, app no, HP"
            aria-label="Cari pinjaman"
            className={`${inputCls} pl-9`}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Angka label="Rekening" isi={angka(tampil.length)} />
        <Angka label="Total bade" isi={juta(total("bade"))} />
        <div className="col-span-2 sm:col-span-1">
          <Angka label="Total tunggakan" isi={rupiah(total("tunggakan"))} merah={total("tunggakan") > 0} />
        </div>
      </div>

      {!tampil.length ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
          Tidak ada pinjaman yang cocok.
        </p>
      ) : (
        <section aria-label="Daftar pinjaman" className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
          {/* HP dan tablet: kartu, ketuk untuk data lengkap */}
          <ul className="divide-y divide-zinc-100 lg:hidden">
            {potong.map((b) => (
              <li key={b.key}>
                <button type="button" onClick={() => setDetail(b)} className="block w-full px-4 py-3 text-left hover:bg-zinc-50">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 break-words text-sm font-bold text-zinc-900">{b.nama || "-"}</span>
                    <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-900">{juta(b.bade)}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-zinc-600">
                    {b.rekening} · {b.produk} · Kol {b.kol || "-"}
                  </span>
                  {pribadi || mks ? null : <span className="block break-words text-xs text-zinc-500">{b.mks || "-"}</span>}
                  <span className="mt-1 flex flex-wrap justify-between gap-x-3 text-xs text-zinc-600">
                    <span>Angsuran {rupiah(b.angsuran)}</span>
                    <span>JT {tgl(b.tempo?.iso)}</span>
                  </span>
                  {b.tunggakan ? <span className="mt-0.5 block text-xs font-semibold text-red-700">Tunggakan {rupiah(b.tunggakan)}</span> : null}
                  <span className="mt-1 block text-xs font-semibold text-[#174C40]">Lihat data lengkap</span>
                </button>
              </li>
            ))}
          </ul>

          {/* komputer: semua kolom, digeser di dalam tabel */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-zinc-50 text-xs text-zinc-600">
                <tr>
                  {KOLOM.map(([judul, , kanan], i) => (
                    <th
                      key={judul}
                      scope="col"
                      className={`whitespace-nowrap px-3 py-2.5 font-semibold ${kanan ? "text-right" : "text-left"} ${i ? "" : "sticky left-0 bg-zinc-50"}`}
                    >
                      {judul}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {potong.map((b) => (
                  <tr key={b.key}>
                    {KOLOM.map(([judul, isi, kanan], i) => (
                      <td
                        key={judul}
                        className={`px-3 py-2.5 ${kanan ? "text-right" : ""} ${
                          i ? "whitespace-nowrap text-zinc-700" : "sticky left-0 min-w-48 bg-white font-semibold text-zinc-900"
                        } ${judul === "Total tunggakan" && b.tunggakan ? "font-semibold !text-red-700" : ""}`}
                      >
                        {isi(b) || "-"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalHalaman > 1 ? (
            <div className="border-t border-zinc-200 px-4 py-3">
              <Halaman aktif={halaman} total={totalHalaman} onPindah={setHalaman} label="Halaman daftar pinjaman" />
            </div>
          ) : null}
        </section>
      )}

      {detail ? <DetailPinjaman b={detail} onClose={() => setDetail(null)} onAdvis={onAdvis} /> : null}
    </div>
  );
}
