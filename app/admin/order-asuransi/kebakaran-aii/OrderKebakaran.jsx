"use client";

import { useMemo, useState } from "react";
import { Database, Download, Loader2, RotateCcw } from "lucide-react";
import PkPickerModal from "@/components/admin/assesoir-pk/menus/PkPickerModal";
import { useUnit } from "@/components/UnitContext";
import { UNIT_UUID } from "@/app/admin/pk/constants/pkConstants";
import { titleCase } from "@/app/admin/pk/components/pkData";
import { ALAMAT_KOSONG, OKUPASI, buatExcelKebakaran, namaFileKebakaran, periodeAkhir, susunAlamat } from "./kebakaranDocs";

// kop template; jarang berubah, tetapi tetap bisa diganti
const KANTOR = { unitMikro: "KCP KUAMANG KUNING", kodeUnit: "11081", telepon: "082398283128" };
const KOSONG = {
  nama: "",
  aplikasi: "",
  alamat: ALAMAT_KOSONG,
  lokasi: ALAMAT_KOSONG,
  awal: "",
  tenor: "",
  okupasi: OKUPASI[0],
  nilai: "",
};

// hanya PK yang agunannya berbangunan, sama dengan aturan premi kebakaran di Data PK
const BERBANGUNAN = ["rumah", "bangunan", "ruko"].map((kata) => `tipe_agunan.ilike.%${kata}%`).join(",");
const KOLOM_PK =
  "id, unit_id, nama_debitur, nomor_ktp, nomor_aplikasi, alamat_jalan, rt, rw, alamat_desa_kelurahan, alamat_kecamatan, " +
  "alamat_kabupaten, nomor_pk, tanggal_pk, jangka_waktu, limit_kredit, jenis_pengajuan_kredit, addendum_ke, " +
  "agunan:pk_agunan!inner(id, peran_agunan, alamat_agunan, created_at, master:agunan_id!inner(tipe_agunan, nomor_sertifikat, " +
  "alamat_desa_kelurahan, alamat_kecamatan, alamat_kabupaten))";
const saringBangunan = (query) => query.or(BERBANGUNAN, { referencedTable: "agunan.master" });

// agunan Utama didahulukan
const urutAgunan = (pk) =>
  [...(pk.agunan || [])].sort(
    (a, b) => (a.peran_agunan === "UTAMA" ? 0 : 1) - (b.peran_agunan === "UTAMA" ? 0 : 1) || String(a.created_at).localeCompare(String(b.created_at)),
  );
const namaAgunan = (a) =>
  [a.peran_agunan === "UTAMA" ? "Utama" : "Moral Obligasi", a.master.tipe_agunan, a.master.nomor_sertifikat && `SHM ${a.master.nomor_sertifikat}`, a.master.alamat_desa_kelurahan]
    .filter(Boolean)
    .join(", ");
const lokasiAgunan = (a) => ({
  ...ALAMAT_KOSONG,
  jalan: a.alamat_agunan || "",
  desa: titleCase(a.master.alamat_desa_kelurahan),
  kecamatan: titleCase(a.master.alamat_kecamatan),
  kabupaten: titleCase(a.master.alamat_kabupaten),
});

// lebar kolom pratinjau di komputer
const LEBAR = { "No. Aplikasi Pinjaman": "w-[14%]", "Alamat Debitur (Sesuai KTP)": "w-[17%]", "Alamat Lokasi Agunan": "w-[14%]", "Nilai Pertanggungan": "w-[11%]", Rate: "w-12" };

const angka = (v) => String(v ?? "").replace(/\D/g, "");
// 2026-09-28 -> 28/09/2026, sama dengan format tanggal di Excel
const tanggal = (iso) => String(iso).slice(0, 10).split("-").reverse().join("/");
const ribuan = (v) => (angka(v) ? Number(angka(v)).toLocaleString("id-ID") : "");
const inputCls =
  "h-11 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 text-base text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 [&:is(input):read-only]:bg-zinc-50 [&:is(input):read-only]:text-zinc-600 sm:text-sm";

function Isian({ label, lebar, ...props }) {
  return (
    <label className={`block min-w-0 ${lebar ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium text-zinc-600">{label}</span>
      <input {...props} className={inputCls} />
    </label>
  );
}

function Bagian({ judul, children, aksi }) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-zinc-900">{judul}</h2>
        {aksi}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function IsiAlamat({ nilai, onUbah }) {
  const bidang = (kunci, label, props) => (
    <Isian label={label} value={nilai[kunci]} onChange={(e) => onUbah({ ...nilai, [kunci]: e.target.value })} {...props} />
  );
  return (
    <>
      {bidang("jalan", "Jalan (boleh kosong)", { lebar: true })}
      <div className="grid grid-cols-2 gap-3">
        {bidang("rt", "RT", { inputMode: "numeric" })}
        {bidang("rw", "RW", { inputMode: "numeric" })}
      </div>
      {bidang("desa", "Desa")}
      {bidang("kecamatan", "Kecamatan")}
      {bidang("kabupaten", "Kabupaten")}
      {bidang("provinsi", "Provinsi (boleh kosong)")}
    </>
  );
}

/** mksId: diisi untuk akun MKS, hanya debitur miliknya yang bisa dipilih. */
export default function OrderKebakaran({ mksId = null }) {
  const { activeUnit } = useUnit();
  const [kantor, setKantor] = useState(KANTOR);
  const [f, setF] = useState(KOSONG);
  const [agunan, setAgunan] = useState([]); // agunan berbangunan milik PK yang dipilih
  const [agunanId, setAgunanId] = useState("");
  const [pilih, setPilih] = useState(false);
  const [pesan, setPesan] = useState({ teks: "", galat: false });
  const [proses, setProses] = useState(false);

  const ubah = (kunci, nilai) => {
    setF((lama) => ({ ...lama, [kunci]: nilai }));
    setPesan({ teks: "", galat: false });
  };
  const akhir = periodeAkhir(f.awal, f.tenor);
  const alamat = useMemo(() => susunAlamat(f.alamat), [f.alamat]);
  const lokasi = useMemo(() => susunAlamat(f.lokasi), [f.lokasi]);

  function pakaiPk(pk) {
    const daftar = urutAgunan(pk);
    setPilih(false);
    setAgunan(daftar);
    setAgunanId(daftar[0]?.id || "");
    setF({
      nama: String(pk.nama_debitur || "").toUpperCase(),
      aplikasi: String(pk.nomor_aplikasi || "").toUpperCase(),
      alamat: {
        ...ALAMAT_KOSONG,
        jalan: pk.alamat_jalan || "",
        rt: pk.rt || "",
        rw: pk.rw || "",
        desa: pk.alamat_desa_kelurahan || "",
        kecamatan: pk.alamat_kecamatan || "",
        kabupaten: pk.alamat_kabupaten || "",
      },
      lokasi: daftar[0] ? lokasiAgunan(daftar[0]) : ALAMAT_KOSONG,
      awal: pk.tanggal_pk || "",
      tenor: pk.jangka_waktu ? String(pk.jangka_waktu) : "",
      okupasi: OKUPASI[0],
      nilai: pk.limit_kredit ? String(Math.round(pk.limit_kredit)) : "",
    });
    setPesan({ teks: `Data ${pk.nama_debitur} terisi. Periksa pratinjaunya sebelum diunduh.`, galat: false });
  }

  function kosongkan() {
    setF(KOSONG);
    setAgunan([]);
    setAgunanId("");
    setPesan({ teks: "", galat: false });
  }

  const kurang = [
    [f.nama.trim(), "nama debitur"],
    [f.aplikasi.trim(), "nomor aplikasi"],
    [alamat, "alamat debitur"],
    [lokasi, "alamat lokasi agunan"],
    [f.awal, "tanggal PK"],
    [akhir, "tenor"],
    [Number(f.nilai) > 0, "nilai pertanggungan"],
  ].flatMap(([ada, nama]) => (ada ? [] : [nama]));

  async function unduh() {
    if (kurang.length) {
      setPesan({ teks: `Belum diisi: ${kurang.join(", ")}.`, galat: true });
      return;
    }
    setProses(true);
    try {
      const blob = await buatExcelKebakaran({ ...kantor, ...f, alamat, lokasi, akhir });
      const { saveAs } = await import("file-saver");
      const nama = namaFileKebakaran(f.nama);
      saveAs(blob, nama);
      setPesan({ teks: `${nama} diunduh.`, galat: false });
    } catch (err) {
      console.error("Excel kebakaran:", err);
      setPesan({ teks: err?.message || "Excel gagal dibuat.", galat: true });
    } finally {
      setProses(false);
    }
  }

  // judul kolom sama dengan template
  const pratinjau = [
    ["Nama Debitur", f.nama.toUpperCase()],
    ["No. Aplikasi Pinjaman", f.aplikasi.toUpperCase()],
    ["Alamat Debitur (Sesuai KTP)", alamat],
    ["Alamat Lokasi Agunan", lokasi],
    ["Periode awal", f.awal ? tanggal(f.awal) : ""],
    ["Periode akhir", akhir ? tanggal(akhir) : ""],
    ["Jenis Okupasi", f.okupasi],
    ["Nilai Pertanggungan", ribuan(f.nilai)],
    ["Rate", ""],
    ["Premi dibayar", ""],
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">Order Asuransi Kebakaran (AII)</h1>

      <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-emerald-950">
          <b className="block">Isi cepat dari Data PK</b>
          Hanya PK dengan agunan rumah atau bangunan. Bisa juga diisi manual di bawah.
        </p>
        <button
          type="button"
          onClick={() => setPilih(true)}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#174C40] px-4 text-sm font-semibold text-white hover:bg-[#123d33]"
        >
          <Database size={16} /> Ambil dari database
        </button>
      </div>

      <Bagian
        judul="Debitur dan pertanggungan"
        aksi={
          <button type="button" onClick={kosongkan} className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-zinc-600 hover:bg-zinc-100">
            <RotateCcw size={15} /> Kosongkan
          </button>
        }
      >
        <Isian label="Nama debitur" value={f.nama} onChange={(e) => ubah("nama", e.target.value.toUpperCase())} />
        <Isian label="No. aplikasi pinjaman" value={f.aplikasi} onChange={(e) => ubah("aplikasi", e.target.value.toUpperCase())} />
        <Isian label="Tanggal PK (periode awal)" type="date" value={f.awal} onChange={(e) => ubah("awal", e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Isian label="Tenor (bulan)" inputMode="numeric" value={f.tenor} onChange={(e) => ubah("tenor", angka(e.target.value))} />
          <Isian label="Periode akhir" value={akhir ? tanggal(akhir) : ""} placeholder="Otomatis" readOnly />
        </div>
        <Isian label="Nilai pertanggungan = limit kredit (Rp)" inputMode="numeric" value={ribuan(f.nilai)} onChange={(e) => ubah("nilai", angka(e.target.value))} />
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-zinc-600">Jenis okupasi</span>
          <select value={f.okupasi} onChange={(e) => ubah("okupasi", e.target.value)} className={inputCls}>
            {OKUPASI.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      </Bagian>

      <Bagian judul="Alamat debitur (sesuai KTP)">
        <IsiAlamat nilai={f.alamat} onUbah={(v) => ubah("alamat", v)} />
      </Bagian>

      <Bagian
        judul="Alamat lokasi agunan"
        aksi={
          <button type="button" onClick={() => ubah("lokasi", f.alamat)} className="h-11 rounded-lg px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">
            Samakan dengan alamat debitur
          </button>
        }
      >
        {agunan.length > 1 ? (
          <label className="block min-w-0 sm:col-span-2">
            <span className="mb-1 block text-xs font-medium text-zinc-600">Agunan yang diasuransikan</span>
            <select
              value={agunanId}
              onChange={(e) => {
                setAgunanId(e.target.value);
                ubah("lokasi", lokasiAgunan(agunan.find((a) => a.id === e.target.value)));
              }}
              className={inputCls}
            >
              {agunan.map((a) => (
                <option key={a.id} value={a.id}>
                  {namaAgunan(a)}
                </option>
              ))}
            </select>
          </label>
        ) : agunan.length ? (
          <p className="text-xs text-zinc-600 sm:col-span-2">Agunan: {namaAgunan(agunan[0])}</p>
        ) : null}
        <IsiAlamat nilai={f.lokasi} onUbah={(v) => ubah("lokasi", v)} />
      </Bagian>

      <Bagian judul="Kop formulir">
        <Isian label="PT. Bank Mandiri Unit Mikro" value={kantor.unitMikro} onChange={(e) => setKantor({ ...kantor, unitMikro: e.target.value })} />
        <Isian label="Kode unit" value={kantor.kodeUnit} onChange={(e) => setKantor({ ...kantor, kodeUnit: e.target.value })} />
        <Isian label="No. telepon kantor" inputMode="tel" value={kantor.telepon} onChange={(e) => setKantor({ ...kantor, telepon: e.target.value })} />
      </Bagian>

      <section aria-label="Pratinjau" className="rounded-xl border border-zinc-200 bg-white p-4 sm:p-5">
        <h2 className="text-sm font-bold text-zinc-900">Pratinjau sheet KEBAKARAN</h2>
        <div className="mt-3 text-center text-sm font-semibold leading-6 text-zinc-900">
          <p>PT. MANDIRI AXA GENERAL INSURANCE</p>
          <p>FORM PENUTUPAN ASURANSI KEBAKARAN</p>
        </div>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {[
            ["Unit Mikro", kantor.unitMikro],
            ["Kode unit", kantor.kodeUnit],
            ["No. tlp kantor", kantor.telepon],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-zinc-500">{k}</dt>
              <dd className="min-w-0 break-words font-medium text-zinc-900">{v || "-"}</dd>
            </div>
          ))}
        </dl>

        {/* HP: daftar ke bawah */}
        <dl className="mt-3 divide-y divide-zinc-100 rounded-lg border border-zinc-200 lg:hidden">
          {pratinjau.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[8.5rem_1fr] gap-3 px-3 py-2.5 text-sm">
              <dt className="text-zinc-500">{k}</dt>
              <dd className="min-w-0 break-words font-medium text-zinc-900">{v || "-"}</dd>
            </div>
          ))}
        </dl>
        {/* komputer: seperti di Excel */}
        <table className="mt-3 hidden w-full table-fixed border-collapse text-xs lg:table">
          <thead>
            <tr>
              {pratinjau.map(([k]) => (
                <th key={k} className={`border border-zinc-300 bg-zinc-50 px-2 py-2 text-left font-semibold text-zinc-700 ${LEBAR[k] || ""}`}>
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="align-top">
              {pratinjau.map(([k, v]) => (
                <td key={k} className="break-words border border-zinc-300 px-2 py-2 text-zinc-900">
                  {v}
                </td>
              ))}
            </tr>
          </tbody>
        </table>

        {pesan.teks ? (
          <p role={pesan.galat ? "alert" : "status"} className={`mt-4 rounded-lg px-3 py-2 text-sm ${pesan.galat ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`}>
            {pesan.teks}
          </p>
        ) : null}
        <button
          type="button"
          onClick={unduh}
          disabled={proses}
          className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#174C40] px-5 text-sm font-semibold text-white hover:bg-[#123d33] disabled:opacity-60 sm:w-auto"
        >
          {proses ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          {proses ? "Membuat Excel..." : "Unduh Excel"}
        </button>
      </section>

      {pilih ? (
        <PkPickerModal
          unitUuid={UNIT_UUID[activeUnit?.value]}
          mksId={mksId}
          judul="Pilih debitur untuk Order Kebakaran"
          catatan="Hanya yang agunannya rumah atau bangunan."
          kolom={KOLOM_PK}
          terapkanFilter={saringBangunan}
          infoBaris={(pk) => urutAgunan(pk).map(namaAgunan).join(" | ")}
          onPick={pakaiPk}
          onClose={() => setPilih(false)}
        />
      ) : null}
    </div>
  );
}
