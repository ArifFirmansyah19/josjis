"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Search, Target } from "lucide-react";
import { useUnit } from "@/components/UnitContext";
import { daftarBooking } from "@/lib/raportmu-lokal";
import DetailPinjaman, { LABEL_UNIT, angka, juta, rupiah, tanggal } from "./DetailPinjaman";
import { AturTarget, Capaian, ambilTarget, persen } from "./TargetBooking";
import { gabungLabelUnit } from "@/lib/unit";

const PER_HALAMAN = 25;
const selectCls =
  "h-11 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-base text-zinc-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 sm:text-sm";

const namaBulan = (bulan) =>
  new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${bulan}-01T00:00:00Z`));

const jumlahkan = (baris) => ({
  noa: baris.length,
  limit: baris.reduce((total, b) => total + b.limit, 0),
});

function Ringkas({ label, data, tebal }) {
  return (
    <div className={`min-w-0 rounded-xl border px-3.5 py-3 ${tebal ? "border-emerald-200 bg-emerald-50" : "border-zinc-200 bg-white"}`}>
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-zinc-900">{juta(data.limit)}</p>
      <p className="text-xs text-zinc-600">{data.noa} debitur</p>
    </div>
  );
}

/**
 * Booking per bulan dari data RaportMU.
 * pribadi: tampilan akun MKS, tanpa pilihan unit dan SGP. unitTetap: akun Pengawas, hanya unitnya sendiri.
 * onAdvis: tombol buat advis di detail. aturTarget: Admin bisa mengatur target booking.
 */
export default function DaftarBooking({ raport, pribadi = false, unitTetap = false, onAdvis, aturTarget = false }) {
  const { activeUnit, units } = useUnit();
  const semua = useMemo(() => daftarBooking(raport), [raport]);
  const bulanTersedia = useMemo(() => [...new Set(semua.map((b) => b.bulan))].sort().reverse(), [semua]);

  const [bulan, setBulan] = useState(() => bulanTersedia[0] || "");
  const [unit, setUnit] = useState(pribadi ? "" : activeUnit?.value || "");
  // mengikuti unit aktif di bar atas
  useEffect(() => {
    if (!pribadi) setUnit(activeUnit.value);
  }, [activeUnit.value, pribadi]);
  const [mks, setMks] = useState("");
  const [produk, setProduk] = useState("");
  const [cari, setCari] = useState("");
  const [halaman, setHalaman] = useState(1);
  const [detail, setDetail] = useState(null);
  const [target, setTarget] = useState({ bulan: "", isi: {} });
  const [atur, setAtur] = useState(false);

  useEffect(() => {
    if (!bulan) return undefined;
    let aktif = true;
    ambilTarget(bulan)
      .then((isi) => aktif && setTarget({ bulan, isi }))
      .catch((err) => console.error("Target booking:", err));
    return () => {
      aktif = false;
    };
  }, [bulan]);

  useEffect(() => {
    setBulan((kini) => (kini === "" || bulanTersedia.includes(kini) ? kini : bulanTersedia[0] || ""));
  }, [bulanTersedia]);

  useEffect(() => {
    setMks("");
  }, [unit]);

  useEffect(() => {
    setHalaman(1);
  }, [bulan, unit, mks, produk, cari]);

  const sebulan = useMemo(
    () => semua.filter((b) => (!bulan || b.bulan === bulan) && (!unit || b.unit === unit)),
    [semua, bulan, unit],
  );
  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase();
    return sebulan.filter(
      (b) =>
        (!mks || b.mks === mks) &&
        (!produk || b.produk === produk) &&
        (!kata || [b.nama, b.rekening, b.cif, b.aplikasi, b.mks].some((v) => v.toLowerCase().includes(kata))),
    );
  }, [sebulan, mks, produk, cari]);

  const daftarMks = useMemo(
    () => [...new Set(semua.filter((b) => !unit || b.unit === unit).map((b) => b.mks))].filter(Boolean).sort((a, b) => a.localeCompare(b, "id")),
    [semua, unit],
  );
  const rekap = useMemo(() => {
    const grup = new Map();
    tampil.forEach((b) => grup.set(b.mks, [...(grup.get(b.mks) || []), b]));
    return [...grup]
      .map(([nama, baris]) => ({
        nama,
        kum: jumlahkan(baris.filter((b) => b.produk === "KUM")),
        kur: jumlahkan(baris.filter((b) => b.produk === "KUR")),
        total: jumlahkan(baris),
      }))
      .sort((a, b) => b.total.limit - a.total.limit);
  }, [tampil]);

  // capaian target dihitung dari semua booking bulan dan unit ini (KUM dan KUR), tidak ikut saringan lain
  const isiTarget = target.bulan === bulan ? target.isi : {};
  const realSgp = useMemo(() => {
    const peta = {};
    sebulan.forEach((b) => (peta[`${b.unit}|${b.mks}`] = (peta[`${b.unit}|${b.mks}`] || 0) + b.limit));
    return peta;
  }, [sebulan]);
  const unitSgp = (nama) => (unit ? unit : sebulan.find((b) => b.mks === nama)?.unit || "");
  const targetSgp = (nama) => isiTarget[`${unitSgp(nama)}|${nama}`];
  const realUnit = jumlahkan(sebulan).limit;
  const targetUnit = pribadi
    ? Object.entries(isiTarget).find(([k]) => !k.endsWith("|"))?.[1]
    : unit
      ? isiTarget[`${unit}|`]
      : units.some((u) => isiTarget[`${u.value}|`] !== undefined)
        ? units.reduce((n, u) => n + (isiTarget[`${u.value}|`] || 0), 0)
        : undefined;
  // SGP yang punya target tetap tampil walau belum ada booking
  const rekapLengkap = useMemo(() => {
    if (!bulan || mks || produk || cari.trim()) return rekap;
    const ada = new Set(rekap.map((r) => r.nama));
    const kosong = { noa: 0, limit: 0 };
    const tambahan = Object.keys(isiTarget)
      .filter((k) => !k.endsWith("|") && (!unit || k.startsWith(`${unit}|`)))
      .map((k) => k.slice(k.indexOf("|") + 1))
      .filter((n) => !ada.has(n))
      .map((nama) => ({ nama, kum: kosong, kur: kosong, total: kosong }));
    return [...rekap, ...tambahan];
  }, [rekap, isiTarget, bulan, mks, produk, cari, unit]);
  const sgpUnit = useMemo(
    () => [...new Set([...semua.filter((b) => b.unit === unit).map((b) => b.mks), ...Object.keys(isiTarget).filter((k) => k.startsWith(`${unit}|`) && !k.endsWith("|")).map((k) => k.slice(unit.length + 1))])]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, "id")),
    [semua, unit, isiTarget],
  );

  const posisi = bulanTersedia.indexOf(bulan);
  const totalHalaman = Math.max(1, Math.ceil(tampil.length / PER_HALAMAN));
  const potong = tampil.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);
  const judulBulan = bulan ? namaBulan(bulan) : "Semua bulan";

  async function unduh() {
    const XLSX = await import("xlsx");
    const isi = tampil.map((b, i) => ({
      "No.": i + 1,
      "Tanggal Cair": tanggal(b.tanggal),
      Unit: LABEL_UNIT[b.unit],
      MKS: b.mks,
      Nama: b.nama,
      "Rekening Pinjaman": b.rekening,
      Produk: b.produk,
      "Limit (juta)": b.limit,
      "Tenor (bulan)": b.tenor,
      Angsuran: b.angsuran,
      "Tanggal Angsuran": b.tanggalAngsuran || "",
      "Rekening AGF": b.rekeningAgf,
      CIF: b.cif,
      "Nomor Aplikasi": b.aplikasi,
      Alamat: b.alamat,
    }));
    const sheet = XLSX.utils.json_to_sheet(isi);
    sheet["!cols"] = [6, 13, 8, 26, 30, 18, 8, 12, 13, 13, 16, 18, 14, 22, 40].map((wch) => ({ wch }));
    const buku = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(buku, sheet, "Booking");
    XLSX.writeFile(buku, ["Booking", judulBulan, pribadi ? "" : LABEL_UNIT[unit] || gabungLabelUnit(units), mks, produk].filter(Boolean).join(" ") + ".xlsx");
  }

  return (
    <div className="space-y-4">
      {/* bulan */}
      <div className="flex items-end gap-2">
        <button
          type="button"
          onClick={() => setBulan(bulanTersedia[posisi + 1])}
          disabled={posisi < 0 || posisi >= bulanTersedia.length - 1}
          aria-label="Bulan sebelumnya"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
        >
          <ChevronLeft size={18} />
        </button>
        <label className="min-w-0 flex-1 sm:max-w-xs">
          <span className="mb-1 block text-xs font-semibold text-zinc-600">Bulan booking</span>
          <select value={bulan} onChange={(event) => setBulan(event.target.value)} className={`${selectCls} font-semibold`}>
            <option value="">Semua bulan</option>
            {bulanTersedia.map((b) => (
              <option key={b} value={b}>
                {namaBulan(b)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => setBulan(bulanTersedia[posisi - 1])}
          disabled={posisi <= 0}
          aria-label="Bulan berikutnya"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* saringan */}
      <div className={`grid grid-cols-2 gap-2 ${pribadi ? "lg:grid-cols-[10rem_1fr]" : unitTetap ? "lg:grid-cols-[14rem_10rem_1fr]" : "lg:grid-cols-[10rem_14rem_10rem_1fr]"}`}>
        {pribadi || unitTetap ? null : (
          <select value={unit} onChange={(event) => setUnit(event.target.value)} aria-label="Unit" className={selectCls}>
            {units.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
            <option value="">{gabungLabelUnit(units)}</option>
          </select>
        )}
        <select value={produk} onChange={(event) => setProduk(event.target.value)} aria-label="Produk" className={`${selectCls} ${pribadi ? "col-span-2 lg:col-span-1" : unitTetap ? "col-span-2 lg:order-3 lg:col-span-1" : "lg:order-3"}`}>
          <option value="">KUM dan KUR</option>
          <option value="KUM">KUM</option>
          <option value="KUR">KUR</option>
        </select>
        {pribadi ? null : (
          <select value={mks} onChange={(event) => setMks(event.target.value)} aria-label="SGP/MKS" className={`${selectCls} col-span-2 lg:order-2 lg:col-span-1`}>
            <option value="">Semua SGP/MKS</option>
            {daftarMks.map((nama) => (
              <option key={nama} value={nama}>
                {nama}
              </option>
            ))}
          </select>
        )}
        <div className="relative col-span-2 lg:order-4 lg:col-span-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={cari}
            onChange={(event) => setCari(event.target.value)}
            placeholder="Cari nama, rekening, CIF, nomor aplikasi"
            aria-label="Cari booking"
            className={`${selectCls} pl-9`}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <Ringkas label={`Booking ${judulBulan}`} data={jumlahkan(tampil)} tebal />
        </div>
        <Ringkas label="KUM" data={jumlahkan(tampil.filter((b) => b.produk === "KUM"))} />
        <Ringkas label="KUR" data={jumlahkan(tampil.filter((b) => b.produk === "KUR"))} />
      </div>

      {bulan ? (
        <section aria-label="Target booking" className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-zinc-900">Target {judulBulan}</h2>
            {aturTarget && unit ? (
              <button
                type="button"
                onClick={() => setAtur(true)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-3.5 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
              >
                <Target size={16} /> Atur target
              </button>
            ) : null}
          </div>
          <Capaian
            label={pribadi ? "Target saya" : unit ? `Target unit ${LABEL_UNIT[unit]}` : `Target ${gabungLabelUnit(units)}`}
            real={realUnit}
            target={targetUnit}
            onAtur={aturTarget && unit ? () => setAtur(true) : undefined}
          />
          {aturTarget && !unit ? <p className="text-xs text-zinc-600">Pilih satu unit untuk mengatur target.</p> : null}
        </section>
      ) : null}

      {bulan && bulan !== bulanTersedia[0] ? (
        <p className="text-xs text-zinc-500">
          Bulan yang sudah lewat hanya memuat pinjaman yang masih ada di file ini. Yang sudah lunas tidak terhitung.
        </p>
      ) : null}

      {!tampil.length ? (
        <p className="rounded-xl border border-dashed border-zinc-300 bg-white px-6 py-12 text-center text-sm text-zinc-500">
          Tidak ada booking yang cocok. Ganti bulan atau kosongkan saringan.
        </p>
      ) : (
        <>
          {pribadi ? null : (
            <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-1.5">
                <h2 className="py-1 text-sm font-bold text-zinc-900">Per SGP/MKS</h2>
                {aturTarget && unit && bulan ? (
                  <button
                    type="button"
                    onClick={() => setAtur(true)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
                  >
                    <Target size={15} /> Target tiap SGP
                  </button>
                ) : null}
              </div>
              <table className="w-full text-sm tabular-nums">
                <thead className="border-y border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
                  <tr>
                    <th className="px-4 py-2 text-left font-semibold">MKS</th>
                    <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">KUM</th>
                    <th className="hidden px-2 py-2 text-right font-semibold sm:table-cell">KUR</th>
                    <th className={`py-2 text-right font-semibold ${bulan ? "px-2" : "px-4"}`}>Total (jt)</th>
                    {bulan ? <th className="px-2 py-2 text-right font-semibold">Target</th> : null}
                    {bulan ? <th className="px-4 py-2 text-right font-semibold">Capaian</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {rekapLengkap.map((r) => (
                    <tr key={r.nama} className="hover:bg-zinc-50/70">
                      <td className="px-4 py-2.5">
                        <span className="break-words font-semibold text-zinc-800">{r.nama || "-"}</span>
                        <span className="block text-xs text-zinc-500">{r.total.noa} debitur</span>
                      </td>
                      <td className="hidden px-2 py-2.5 text-right text-zinc-700 sm:table-cell">{r.kum.noa ? angka(r.kum.limit) : "-"}</td>
                      <td className="hidden px-2 py-2.5 text-right text-zinc-700 sm:table-cell">{r.kur.noa ? angka(r.kur.limit) : "-"}</td>
                      <td className={`py-2.5 text-right font-bold text-zinc-900 ${bulan ? "px-2" : "px-4"}`}>{angka(r.total.limit)}</td>
                      {bulan ? <td className="px-2 py-2.5 text-right text-zinc-700">{targetSgp(r.nama) !== undefined ? angka(targetSgp(r.nama)) : "-"}</td> : null}
                      {bulan ? (
                        <td
                          className={`px-4 py-2.5 text-right font-bold ${
                            targetSgp(r.nama) > 0 ? ((realSgp[`${unitSgp(r.nama)}|${r.nama}`] || 0) >= targetSgp(r.nama) ? "text-emerald-700" : "text-amber-700") : "text-zinc-500"
                          }`}
                        >
                          {persen(realSgp[`${unitSgp(r.nama)}|${r.nama}`] || 0, targetSgp(r.nama))}
                          {targetSgp(r.nama) > 0 ? (
                            <span className="ml-auto mt-1 block h-1.5 w-full max-w-[6rem] overflow-hidden rounded-full bg-zinc-100 sm:ml-auto">
                              <span
                                className={`block h-full rounded-full ${(realSgp[`${unitSgp(r.nama)}|${r.nama}`] || 0) >= targetSgp(r.nama) ? "bg-emerald-600" : "bg-amber-500"}`}
                                style={{ width: `${Math.min(100, ((realSgp[`${unitSgp(r.nama)}|${r.nama}`] || 0) / targetSgp(r.nama)) * 100)}%` }}
                              />
                            </span>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
                {bulan && rekapLengkap.length > 1 ? (
                  <tfoot className="border-t-2 border-zinc-200 bg-zinc-50">
                    {(() => {
                      const totalTarget = rekapLengkap.reduce((n, r) => n + (targetSgp(r.nama) || 0), 0);
                      const totalReal = rekapLengkap.reduce((n, r) => n + (realSgp[`${unitSgp(r.nama)}|${r.nama}`] || 0), 0);
                      return (
                        <tr>
                          <td className="px-4 py-2.5 font-bold text-zinc-900">Jumlah SGP</td>
                          <td className="hidden px-2 py-2.5 text-right font-semibold text-zinc-700 sm:table-cell">{angka(rekapLengkap.reduce((n, r) => n + r.kum.limit, 0))}</td>
                          <td className="hidden px-2 py-2.5 text-right font-semibold text-zinc-700 sm:table-cell">{angka(rekapLengkap.reduce((n, r) => n + r.kur.limit, 0))}</td>
                          <td className="px-2 py-2.5 text-right font-bold text-zinc-900">{angka(rekapLengkap.reduce((n, r) => n + r.total.limit, 0))}</td>
                          <td className="px-2 py-2.5 text-right font-semibold text-zinc-700">{totalTarget ? angka(totalTarget) : "-"}</td>
                          <td className={`px-4 py-2.5 text-right font-bold ${totalTarget ? (totalReal >= totalTarget ? "text-emerald-700" : "text-amber-700") : "text-zinc-500"}`}>
                            {persen(totalReal, totalTarget)}
                          </td>
                        </tr>
                      );
                    })()}
                  </tfoot>
                ) : null}
              </table>
              {bulan && !Object.keys(isiTarget).some((k) => !k.endsWith("|")) ? (
                <p className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-600">
                  Target tiap SGP belum diatur{aturTarget && unit ? ". Tekan Target tiap SGP untuk mengisinya." : "."}
                </p>
              ) : null}
              {bulan && (produk || cari.trim()) ? (
                <p className="border-t border-zinc-100 px-4 py-2 text-xs text-zinc-600">Capaian dihitung dari semua booking KUM dan KUR bulan ini, tidak ikut saringan.</p>
              ) : null}
            </section>
          )}

          <section className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-2.5">
              <h2 className="text-sm font-bold text-zinc-900">Debitur ({tampil.length})</h2>
              <button
                type="button"
                onClick={unduh}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-800 px-3.5 text-sm font-semibold text-white hover:bg-emerald-900"
              >
                <Download size={15} /> Unduh Excel
              </button>
            </div>

            <table className="hidden w-full table-fixed text-sm lg:table">
              <thead className="bg-zinc-50 text-left text-xs font-semibold text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5">Debitur</th>
                  <th className="w-32 px-2 py-2.5">Tanggal cair</th>
                  <th className="w-20 px-2 py-2.5">Produk</th>
                  <th className="w-[22%] px-2 py-2.5">MKS</th>
                  <th className="w-28 px-2 py-2.5 text-right">Limit</th>
                  <th className="w-36 px-4 py-2.5 text-right">Angsuran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {potong.map((b) => (
                  <tr key={b.key} onClick={() => setDetail(b)} className="cursor-pointer hover:bg-zinc-50" title="Klik untuk melihat detail">
                    <td className="px-4 py-2.5">
                      <button type="button" onClick={(e) => { e.stopPropagation(); setDetail(b); }} className="block min-h-0 break-words text-left font-semibold text-zinc-900 hover:text-emerald-800 hover:underline">
                        {b.nama || "-"}
                      </button>
                      <span className="block font-mono text-xs text-zinc-500">{b.rekening}</span>
                    </td>
                    <td className="px-2 py-2.5 tabular-nums text-zinc-700">{tanggal(b.tanggal)}</td>
                    <td className="px-2 py-2.5">
                      <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700">{b.produk}</span>
                    </td>
                    <td className="break-words px-2 py-2.5 text-xs text-zinc-700">
                      {b.mks}
                      {!unit && !pribadi ? <span className="block text-zinc-500">{LABEL_UNIT[b.unit]}</span> : null}
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold tabular-nums text-zinc-900">{juta(b.limit)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-zinc-700">{rupiah(b.angsuran)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <ul className="divide-y divide-zinc-100 lg:hidden">
              {potong.map((b) => (
                <li key={b.key}>
                  <button type="button" onClick={() => setDetail(b)} className="block w-full px-4 py-3 text-left active:bg-zinc-50">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-words text-sm font-bold text-zinc-900">{b.nama || "-"}</span>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-900">{juta(b.limit)}</span>
                    </span>
                    <span className="mt-0.5 block text-xs text-zinc-600">
                      {tanggal(b.tanggal)} · {b.produk} · {b.mks}
                      {!unit && !pribadi ? ` · ${LABEL_UNIT[b.unit]}` : ""}
                    </span>
                    <span className="block font-mono text-xs text-zinc-500">{b.rekening}</span>
                  </button>
                </li>
              ))}
            </ul>

            {totalHalaman > 1 ? (
              <div className="flex items-center justify-between gap-3 border-t border-zinc-200 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setHalaman(halaman - 1)}
                  disabled={halaman <= 1}
                  className="h-11 rounded-lg border border-zinc-300 px-4 text-sm font-semibold text-zinc-700 disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <span className="text-xs font-semibold text-zinc-600">
                  {halaman} / {totalHalaman}
                </span>
                <button
                  type="button"
                  onClick={() => setHalaman(halaman + 1)}
                  disabled={halaman >= totalHalaman}
                  className="h-11 rounded-lg border border-zinc-300 px-4 text-sm font-semibold text-zinc-700 disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            ) : null}
          </section>
        </>
      )}

      {atur ? (
        <AturTarget
          bulan={bulan}
          judulBulan={judulBulan}
          unit={unit}
          daftarSgp={sgpUnit}
          target={isiTarget}
          onClose={() => setAtur(false)}
          onTersimpan={(isi) => {
            setTarget({ bulan, isi });
            setAtur(false);
          }}
        />
      ) : null}

      {detail ? <DetailPinjaman b={detail} onClose={() => setDetail(null)} onAdvis={onAdvis} /> : null}
    </div>
  );
}
