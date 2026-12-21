"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText, LockOpen, Search } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { daftarPinjaman, jatuhTempoBerikutnya } from "@/lib/raportmu-lokal";
import DetailPinjaman, { LABEL_UNIT, angka, juta, rupiah, tanggal } from "./DetailPinjaman";
import { gabungLabelUnit, namaUnit } from "@/lib/unit";
import PilihAdvis from "@/components/admin/PilihAdvis";
import ProsesTerpilih from "@/components/admin/ProsesTerpilih";
import { JENIS_ADVIS, JENIS_ADVIS_MKS } from "@/lib/advis-titipan";
import { BukaBlokirProvider, TombolBukaBlokir, useBukaBlokir } from "@/components/admin/BukaBlokir";

// data untuk formulir buka blokir (List Pembukaan Blokir)
const untukBlokir = (b) => ({
  nama: b.nama,
  norekPinjaman: b.rekening,
  norekTabungan: b.rekeningAgf,
  tunggakan: b.tunggakan,
  mks: b.mks,
  unit: b.unit,
  sumber: "Pinjaman Aktif",
});

const PER_HALAMAN = 25;
const selectCls =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";

const hitung = (baris) => ({ noa: baris.length, bade: baris.reduce((t, b) => t + b.bade, 0) });

function Ringkas({ label, data, tebal }) {
  return (
    <div className={`min-w-0 rounded-xl border px-3.5 py-3 ${tebal ? "border-emerald-200 bg-emerald-50" : "border-zinc-200 bg-white"}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-zinc-900">{angka(data.noa)} rekening</p>
      <p className="text-xs text-zinc-600">Bade {juta(data.bade)}</p>
    </div>
  );
}

const PILIHAN_HARI = [
  ["", "Semua tanggal"],
  ["0", "Hari ini"],
  ["3", "3 hari ke depan"],
  ["7", "7 hari ke depan"],
];

/**
 * Daftar pinjaman aktif semua unit (Master Data > Unit) dari file RaportMU.
 * tempo: menambah saringan tanggal jatuh tempo angsuran.
 * pribadi: tampilan akun MKS, tanpa pilihan unit dan SGP. onAdvis: tombol buat advis di detail.
 * Debitur bisa diceklis lalu dibuatkan advis sekaligus (EC, Angsuran, Pelunasan;
 * advis asuransi jiwa dan kebakaran tidak termasuk).
 */

// baris pinjaman → isian advis
const untukAdvis = (b) => ({
  key: b.key,
  nama: b.nama,
  norekPinjaman: b.rekening,
  norekTabungan: b.rekeningAgf,
  tunggakan: b.tunggakan,
  bade: b.bade,
  badeJuta: true,
  mbu: namaUnit(b.unit),
});
export default function DaftarPinjaman(props) {
  // buka blokir hanya untuk Admin; akun MKS memakai menu Request Buka Blokir
  if (props.pribadi) return <IsiDaftarPinjaman {...props} />;
  return (
    <BukaBlokirProvider>
      <IsiDaftarPinjaman {...props} />
    </BukaBlokirProvider>
  );
}

function IsiDaftarPinjaman({ raport, tempo = false, pribadi = false, onAdvis }) {
  const blokir = useBukaBlokir();
  const { activeUnit, units } = useUnit();
  const semua = useMemo(
    () => daftarPinjaman(raport).map((b) => ({ ...b, tempo: jatuhTempoBerikutnya(b.tanggalAngsuran) })),
    [raport],
  );
  const [unit, setUnit] = useState(pribadi ? "" : activeUnit.value);
  const [mks, setMks] = useState("");
  const [produk, setProduk] = useState("");
  const [kol, setKol] = useState("");
  const [cari, setCari] = useState("");
  const [tgl, setTgl] = useState(0); // tanggal angsuran yang dipilih, 0 = semua
  const [hari, setHari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [detail, setDetail] = useState(null);
  const [dipilih, setDipilih] = useState(() => new Set());
  const [advis, setAdvis] = useState(null); // advis satu debitur dari detail (Admin)
  const jenisAdvis = pribadi ? JENIS_ADVIS_MKS : JENIS_ADVIS;
  const bukaAdvis = onAdvis || ((b) => setAdvis(untukAdvis(b)));
  const ubahPilih = (keys, aktif) =>
    setDipilih((lama) => {
      const baru = new Set(lama);
      keys.forEach((k) => (aktif ? baru.add(k) : baru.delete(k)));
      return baru;
    });
  const terpilih = useMemo(() => semua.filter((b) => dipilih.has(b.key)).map(untukAdvis), [semua, dipilih]);

  // mengikuti unit aktif di bar atas
  useEffect(() => {
    if (!pribadi) setUnit(activeUnit.value);
  }, [activeUnit.value, pribadi]);
  useEffect(() => setMks(""), [unit]);
  useEffect(() => setHalaman(1), [unit, mks, produk, kol, cari, tgl, hari]);

  const milikUnit = useMemo(() => semua.filter((b) => !unit || b.unit === unit), [semua, unit]);
  const daftarMks = useMemo(
    () => [...new Set(milikUnit.map((b) => b.mks))].filter(Boolean).sort((a, b) => a.localeCompare(b, "id")),
    [milikUnit],
  );
  const daftarKol = useMemo(() => [...new Set(semua.map((b) => b.kol))].filter(Boolean).sort(), [semua]);

  // sebelum saringan tanggal: dasar angka di kotak tanggal
  const dasar = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return milikUnit.filter(
      (b) =>
        (!mks || b.mks === mks) &&
        (!produk || b.produk === produk) &&
        (!kol || b.kol === kol) &&
        (!kata || [b.nama, b.rekening, b.cif, b.aplikasi, b.mks].some((v) => v.toLowerCase().includes(kata))),
    );
  }, [milikUnit, mks, produk, kol, cari]);

  const tampil = useMemo(() => {
    if (!tempo) return dasar;
    return dasar
      .filter((b) => (!tgl || b.tanggalAngsuran === tgl) && (hari === "" || (b.tempo && b.tempo.sisa <= Number(hari))))
      .sort((a, b) => (a.tempo?.sisa ?? 99) - (b.tempo?.sisa ?? 99) || a.nama.localeCompare(b.nama, "id"));
  }, [tempo, dasar, tgl, hari]);

  const perTanggal = useMemo(() => {
    const n = Array(32).fill(0);
    dasar.forEach((b) => (n[b.tanggalAngsuran] += 1));
    return n;
  }, [dasar]);

  const rekap = useMemo(() => {
    const grup = new Map();
    tampil.forEach((b) => grup.set(b.mks, [...(grup.get(b.mks) || []), b]));
    return [...grup]
      .map(([nama, baris]) => ({
        nama,
        kum: hitung(baris.filter((b) => b.produk === "KUM")),
        kur: hitung(baris.filter((b) => b.produk === "KUR")),
        total: hitung(baris),
      }))
      .sort((a, b) => b.total.noa - a.total.noa);
  }, [tampil]);

  const totalHalaman = Math.max(1, Math.ceil(tampil.length / PER_HALAMAN));
  const potong = tampil.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const judul = tempo ? "Jatuh Tempo" : "Pinjaman Aktif";

  async function unduh() {
    const XLSX = await import("xlsx");
    const isi = tampil.map((b, i) => ({
      "No.": i + 1,
      Unit: LABEL_UNIT[b.unit],
      MKS: b.mks,
      Nama: b.nama,
      "Rekening Pinjaman": b.rekening,
      Produk: b.produk,
      Kol: b.kol,
      "Limit (juta)": b.limit,
      "Bade (juta)": b.bade,
      Angsuran: b.angsuran,
      "Tanggal Angsuran": b.tanggalAngsuran || "",
      Tunggakan: b.tunggakan,
      "Rekening AGF": b.rekeningAgf,
      "Saldo AGF": b.saldoAgf ?? "",
      CIF: b.cif,
      "Tanggal Cair": b.tanggal ? tanggal(b.tanggal) : "",
      "Nomor HP": b.hp,
      Alamat: b.alamat,
    }));
    const sheet = XLSX.utils.json_to_sheet(isi);
    sheet["!cols"] = [6, 8, 26, 30, 18, 8, 6, 12, 12, 13, 16, 13, 18, 14, 14, 13, 16, 40].map((wch) => ({ wch }));
    const buku = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(buku, sheet, judul);
    const bagian = [judul, tgl ? `tanggal ${tgl}` : PILIHAN_HARI.find(([v]) => v && v === hari)?.[1], pribadi ? "" : LABEL_UNIT[unit] || gabungLabelUnit(units), mks, produk, kol && `Kol ${kol}`];
    XLSX.writeFile(buku, `${bagian.filter(Boolean).join(" ")}.xlsx`);
  }

  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-2 gap-2 ${pribadi ? "lg:grid-cols-[9rem_8rem_1fr]" : "lg:grid-cols-[9rem_13rem_9rem_8rem_1fr]"}`}>
        {pribadi ? null : (
          <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Unit" className={selectCls}>
            {units.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
            <option value="">{gabungLabelUnit(units)}</option>
          </select>
        )}
        {pribadi ? null : (
          <select value={mks} onChange={(e) => setMks(e.target.value)} aria-label="SGP/MKS" className={selectCls}>
            <option value="">Semua SGP/MKS</option>
            {daftarMks.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )}
        <select value={produk} onChange={(e) => setProduk(e.target.value)} aria-label="Produk" className={selectCls}>
          <option value="">KUM dan KUR</option>
          <option>KUM</option>
          <option>KUR</option>
        </select>
        <select value={kol} onChange={(e) => setKol(e.target.value)} aria-label="Kol" className={selectCls}>
          <option value="">Semua kol</option>
          {daftarKol.map((k) => (
            <option key={k} value={k}>
              Kol {k}
            </option>
          ))}
        </select>
        <div className="relative col-span-2 lg:col-span-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari nama, rekening, CIF"
            aria-label="Cari pinjaman"
            className={`${selectCls} pl-9`}
          />
        </div>
      </div>

      {tempo ? (
        <section aria-label="Tanggal jatuh tempo" className="rounded-xl border border-zinc-200 bg-white p-3">
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {PILIHAN_HARI.map(([nilai, teks]) => {
              const aktif = !tgl && hari === nilai;
              return (
                <button
                  key={teks}
                  type="button"
                  aria-pressed={aktif}
                  onClick={() => {
                    setHari(nilai);
                    setTgl(0);
                  }}
                  className={`h-11 rounded-lg border px-3 text-sm font-semibold sm:h-10 ${
                    aktif ? "border-[#174C40] bg-[#174C40] text-white" : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                  }`}
                >
                  {teks}
                </button>
              );
            })}
          </div>
          <p className="mb-1.5 mt-3 text-xs text-zinc-500">Rekening per tanggal jatuh tempo angsuran</p>
          <div className="grid grid-cols-7 gap-1 lg:grid-cols-[repeat(16,minmax(0,1fr))]">
            {perTanggal.slice(1).map((n, i) => {
              const t = i + 1;
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tgl === t}
                  aria-label={`Tanggal ${t}, ${n} rekening`}
                  disabled={!n}
                  onClick={() => {
                    setTgl(tgl === t ? 0 : t);
                    setHari("");
                  }}
                  className={`flex h-12 flex-col items-center justify-center rounded-lg border leading-tight disabled:opacity-40 ${
                    tgl === t ? "border-[#174C40] bg-[#174C40] text-white" : "border-zinc-200 text-zinc-900 hover:bg-zinc-50"
                  }`}
                >
                  <span className="text-sm font-bold">{t}</span>
                  <span className={`text-xs tabular-nums ${tgl === t ? "text-emerald-100" : "text-zinc-500"}`}>{n}</span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Ringkas label={tgl ? `Jatuh tempo tanggal ${tgl}` : tempo && hari ? PILIHAN_HARI.find(([v]) => v === hari)[1] : judul} data={hitung(tampil)} tebal />
        </div>
        <Ringkas label="KUM" data={hitung(tampil.filter((b) => b.produk === "KUM"))} />
        <Ringkas label="KUR" data={hitung(tampil.filter((b) => b.produk === "KUR"))} />
      </div>

      {!tampil.length ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
          Tidak ada pinjaman yang cocok. Ganti atau kosongkan saringannya.
        </p>
      ) : (
        <>
          {pribadi ? null : (
            <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <h2 className="border-b border-zinc-200 px-4 py-2.5 text-sm font-bold text-zinc-900">Per SGP/MKS</h2>
              <table className="w-full text-sm tabular-nums">
                <thead className="text-xs text-zinc-500">
                  <tr>
                    <th className="px-4 py-2 text-left font-semibold">SGP/MKS</th>
                    <th className="px-2 py-2 text-right font-semibold">KUM</th>
                    <th className="px-2 py-2 text-right font-semibold">KUR</th>
                    <th className="px-4 py-2 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {rekap.map((r) => (
                    <tr key={r.nama}>
                      <td className="px-4 py-2.5">
                        <span className="break-words font-semibold text-zinc-800">{r.nama || "-"}</span>
                        <span className="block text-xs text-zinc-500">Bade {juta(r.total.bade)}</span>
                      </td>
                      <td className="px-2 py-2.5 text-right text-zinc-700">{r.kum.noa || "-"}</td>
                      <td className="px-2 py-2.5 text-right text-zinc-700">{r.kur.noa || "-"}</td>
                      <td className="px-4 py-2.5 text-right font-bold text-zinc-900">{r.total.noa}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-2.5">
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold text-zinc-900">
                <input
                  type="checkbox"
                  checked={tampil.length > 0 && tampil.every((b) => dipilih.has(b.key))}
                  onChange={(e) => ubahPilih(tampil.map((b) => b.key), e.target.checked)}
                  aria-label="Pilih semua debitur yang tampil"
                  className="size-4 accent-emerald-700"
                />
                Debitur ({angka(tampil.length)})
              </label>
              <button
                type="button"
                onClick={unduh}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#174C40] px-3.5 text-sm font-semibold text-white hover:bg-[#123d33]"
              >
                <Download size={15} /> Unduh Excel
              </button>
            </div>
            <ul className="divide-y divide-zinc-100">
              {potong.map((b) => (
                <li key={b.key} className={`flex items-stretch ${dipilih.has(b.key) ? "bg-emerald-50/60" : ""}`}>
                  <label className="flex w-11 shrink-0 cursor-pointer items-start justify-center pl-2 pt-3.5">
                    <input
                      type="checkbox"
                      checked={dipilih.has(b.key)}
                      onChange={(e) => ubahPilih([b.key], e.target.checked)}
                      aria-label={`Pilih ${b.nama || "debitur"}`}
                      className="size-4 accent-emerald-700"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDetail(b)}
                    className="block min-w-0 flex-1 py-3 pl-1 pr-4 text-left hover:bg-zinc-50 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_9rem_9rem_9rem] lg:items-center lg:gap-4"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-bold text-zinc-900">{b.nama || "-"}</span>
                        <span className="block font-mono text-xs text-zinc-500">{b.rekening}</span>
                      </span>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-900 lg:hidden">{juta(b.bade)}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-600 lg:mt-0">
                      <span className="block break-words">
                        {pribadi ? null : b.mks}
                        {!unit && !pribadi ? ` · ${LABEL_UNIT[b.unit]}` : ""}
                      </span>
                      <span className="block">
                        {b.produk} · Kol {b.kol || "-"}
                      </span>
                    </span>
                    <span className="hidden text-right text-sm font-semibold tabular-nums text-zinc-900 lg:block">{juta(b.bade)}</span>
                    <span className="mt-1 flex justify-between gap-3 text-xs text-zinc-600 lg:mt-0 lg:block lg:text-right">
                      <span className="block">Angsuran {rupiah(b.angsuran)}</span>
                      <span className="block">JT {tempo && b.tempo ? tanggal(b.tempo.iso) : `tiap tanggal ${b.tanggalAngsuran || "-"}`}</span>
                    </span>
                    <span className={`block text-xs lg:text-right ${b.tunggakan ? "mt-0.5 font-semibold text-red-700 lg:mt-0" : "hidden text-zinc-500 lg:block"}`}>
                      {b.tunggakan ? `Tunggakan ${rupiah(b.tunggakan)}` : "Tidak menunggak"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {totalHalaman > 1 ? (
              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-4 py-3">
                {[
                  ["Sebelumnya", -1, halaman <= 1],
                  ["Berikutnya", 1, halaman >= totalHalaman],
                ].map(([teks, geser, mati], i) => (
                  <button
                    key={teks}
                    type="button"
                    onClick={() => setHalaman(halaman + geser)}
                    disabled={mati}
                    className={`h-11 rounded-lg border border-zinc-300 px-4 text-sm font-semibold text-zinc-700 disabled:opacity-40 ${i ? "order-3" : ""}`}
                  >
                    {teks}
                  </button>
                ))}
                <span className="order-2 text-xs font-semibold text-zinc-600">
                  {halaman} / {totalHalaman}
                </span>
              </div>
            ) : null}
          </section>
        </>
      )}

      {detail ? (
        <DetailPinjaman
          b={detail}
          onClose={() => setDetail(null)}
          onAdvis={bukaAdvis}
          aksi={blokir ? <TombolBukaBlokir data={untukBlokir(detail)} className="!h-11 w-full !text-sm" /> : null}
        />
      ) : null}
      {advis ? <PilihAdvis data={advis} jenis={jenisAdvis} onClose={() => setAdvis(null)} /> : null}
      <ProsesTerpilih
        items={terpilih}
        jenisAdvis={jenisAdvis}
        labelTombol={
          <span className="inline-flex items-center gap-1.5">
            <FileText size={15} /> Buat advis
          </span>
        }
        teksHapus=""
        onKosongkan={() => setDipilih(new Set())}
        aksiLain={
          blokir
            ? {
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <LockOpen size={15} /> Blokir
                  </span>
                ),
                judul: "Buka blokir debitur yang dipilih",
                onClick: () => {
                  const pilih = semua.filter((b) => dipilih.has(b.key));
                  const belum = pilih.filter((b) => !blokir.terbuka[String(b.rekening ?? "").trim()]);
                  if (!belum.length) {
                    window.alert("Semua debitur yang dipilih sudah ada di List Pembukaan Blokir.");
                    return;
                  }
                  if (belum.length < pilih.length) {
                    window.alert(`${pilih.length - belum.length} debitur sudah ada di List Pembukaan Blokir dan dilewati.`);
                  }
                  blokir.bukaBanyak(belum.map(untukBlokir));
                },
              }
            : null
        }
      />
    </div>
  );
}
