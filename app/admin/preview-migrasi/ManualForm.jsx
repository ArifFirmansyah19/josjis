"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, btnGhost, btnPrimary } from "../pk/components/ui";
import { POSISI_LABEL, STATUS_AGUNAN, daftarApht } from "./migrasiDocs";
import { JENIS_AGUNAN } from "../pk/components/pkData";
import { pecahTeks, teksAgunan } from "@/lib/agunan-teks";
import { daftarUnit } from "@/lib/unit";
import { konfirmasiHapus } from "@/lib/konfirmasi";

const kapitalAwal = (s) => String(s ?? "").replace(/(^|\s)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());

export { teksAgunan };

const inputCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

const AGUNAN_KOSONG = () => ({
  peran: "UTAMA",
  jenis: "SHM",
  jenis_lainnya: "",
  nomor: "",
  atas_nama: "",
  luas: "",
  desa: "",
  teks: "",
  tanggal_terbit: "",
  posisi: "CABANG",
  posisi_keterangan: "",
  status: "SIAP_MIGRASI",
  pengikatan: "",
  nomor_apht: "",
});

function Isian({ label, children, className = "", hint = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs font-medium text-amber-700">{hint}</span> : null}
    </label>
  );
}

const rapi = (v) => String(v ?? "").trim().replace(/\s+/g, " ");

function awal(row, unit) {
  return {
    nama_mks: row?.nama_mks || "",
    nama_debitur: row?.nama_debitur || "",
    rekening_kredit: row?.rekening_kredit || "",
    cif: row?.cif || "",
    tanggal_aplikasi: row?.tanggal_aplikasi || "",
    tanggal_pk: row?.tanggal_pk || "",
    nomor_pk: row?.nomor_pk || "",
    nomor_aplikasi: row?.nomor_aplikasi || "",
    jenis_kredit: row?.jenis_kredit || "KUR",
    limit_kredit: row?.limit_kredit ?? "",
    tenor: row?.tenor ?? "",
    jenis_penggunaan: row?.jenis_penggunaan || "",
    asuradur_penjaminan: row?.asuradur_penjaminan || "",
    nomor_polis_penjaminan: row?.nomor_polis_penjaminan || "",
    notaris: row?.notaris || "",
    nomor_covernote: row?.nomor_covernote || "",
    agunan: (Array.isArray(row?.agunan_detail) && row.agunan_detail.length ? row.agunan_detail : [AGUNAN_KOSONG()]).map(
      (a) => ({
        ...AGUNAN_KOSONG(),
        ...(a.jenis ? {} : pecahTeks(a.teks)),
        ...a,
        tanggal_terbit: a.tanggal_terbit || "",
        nomor_apht: a.nomor_apht || "",
        luas: a.luas ?? "",
        desa: a.desa || "",
      }),
    ),
    unit_id: row?.unit_id || unit?.id,
  };
}

// ubah isian formulir menjadi baris tabel preview_migrasi
export function keBaris(f, unit) {
  const agunan = f.agunan
    .map((a) => ({ ...a, teks: teksAgunan(a) }))
    // agunan disimpan bila ada satu saja isiannya; kolom lain boleh kosong
    .filter(
      (a) =>
        rapi(a.nomor) ||
        rapi(a.atas_nama) ||
        (a.jenis === "LAINNYA" && rapi(a.jenis_lainnya)) ||
        a.tanggal_terbit ||
        rapi(a.luas) ||
        rapi(a.desa) ||
        rapi(a.nomor_apht),
    )
    .map((a) => ({
      // data tambahan dari PK (pk_agunan_id, tanggal APHT, dst.) tetap dibawa
      ...Object.fromEntries(Object.entries(a).filter(([k]) => !(k in AGUNAN_KOSONG()))),
      peran: a.peran,
      jenis: a.jenis,
      jenis_lainnya: a.jenis === "LAINNYA" ? rapi(a.jenis_lainnya).toUpperCase() : "",
      nomor: rapi(a.nomor).toUpperCase(),
      atas_nama: rapi(a.atas_nama).toUpperCase(),
      luas: rapi(a.luas),
      desa: rapi(a.desa),
      teks: a.teks,
      tanggal_terbit: a.tanggal_terbit || null,
      posisi: a.posisi,
      posisi_keterangan: a.posisi === "LAINNYA" ? a.posisi_keterangan || null : null,
      status: a.status,
      pengikatan: a.pengikatan || null,
      nomor_apht: a.pengikatan === "APHT" ? String(a.nomor_apht || "").trim() || null : null,
    }));
  const gabung = (peran) => agunan.filter((a) => a.peran === peran).map((a) => a.teks).join("; ") || "-";
  const ikat = [...new Set(agunan.map((a) => a.pengikatan).filter(Boolean))].join(" / ") || null;
  const apht = [...new Set(agunan.flatMap((a) => daftarApht(a.nomor_apht)))].join(", ") || null;
  const angka = (v) => {
    if (String(v ?? "").trim() === "") return null;
    const n = Number(String(v).replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  const kur = f.jenis_kredit === "KUR";
  return {
    sumber: "MANUAL",
    unit_id: f.unit_id || unit.id,
    nama_mks: f.nama_mks.trim() || null,
    nama_debitur: f.nama_debitur.trim().toUpperCase() || null,
    rekening_kredit: f.rekening_kredit.trim() || null,
    cif: f.cif.trim() || null,
    tanggal_aplikasi: f.tanggal_aplikasi || null,
    tanggal_pk: f.tanggal_pk || null,
    nomor_pk: f.nomor_pk.trim() || null,
    nomor_aplikasi: f.nomor_aplikasi.trim() || null,
    jenis_kredit: f.jenis_kredit || null,
    limit_kredit: angka(f.limit_kredit),
    tenor: angka(f.tenor),
    jenis_penggunaan: f.jenis_penggunaan || null,
    asuradur_penjaminan: kur ? f.asuradur_penjaminan || null : null,
    nomor_polis_penjaminan: kur ? f.nomor_polis_penjaminan.trim() || null : null,
    agunan_utama: gabung("UTAMA"),
    agunan_moral: gabung("MORAL"),
    agunan_detail: agunan,
    jenis_pengikatan: ikat,
    notaris: ikat ? f.notaris.trim() || null : null,
    nomor_covernote: ikat ? f.nomor_covernote.trim() || null : null,
    nomor_apht: apht,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Kolom yang diubah dibanding data awal baris (untuk data dari PK: disimpan sebagai isian manual,
 * kolom lain tetap mengikuti data PK).
 */
export function kolomBerubah(row, f, unit) {
  const lama = keBaris(awal(row, unit), unit);
  const baru = keBaris(f, unit);
  const beda = {};
  Object.keys(baru).forEach((k) => {
    if (["sumber", "unit_id", "updated_at"].includes(k)) return;
    if (JSON.stringify(baru[k] ?? null) !== JSON.stringify(lama[k] ?? null)) beda[k] = baru[k];
  });
  return beda;
}

export default function ManualForm({ row, unit, onClose, onSave, onKembalikan }) {
  const dariPk = row?.sumber === "PK";
  const adaIsianManual = dariPk && row?.isian_manual && Object.keys(row.isian_manual).length > 0;
  const [kembali, setKembali] = useState(false);
  const [f, setF] = useState(() => awal(row, unit));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  // huruf awal tiap kata jadi kapital, kecuali nomor PK dan nama di sertifikat (ditulis apa adanya)
  const set = (k) => (e) => {
    const v = k === "nomor_pk" || k === "unit_id" ? e.target.value : kapitalAwal(e.target.value);
    setF((cur) => ({ ...cur, [k]: v }));
  };
  const setAg = (i, k, v0) => {
    const v = k === "atas_nama" ? v0 : kapitalAwal(v0);
    setF((cur) => ({ ...cur, agunan: cur.agunan.map((a, j) => (j === i ? { ...a, [k]: v } : a)) }));
  };
  const adaIkat = f.agunan.some((a) => a.pengikatan);

  async function simpan(e) {
    e.preventDefault();
    // kolom boleh kosong; hanya formulir yang benar-benar kosong yang ditolak
    const adaIsi =
      [f.nama_debitur, f.rekening_kredit, f.cif, f.nomor_pk, f.nomor_aplikasi].some((v) => String(v || "").trim()) ||
      f.agunan.some((a) => String(a.nomor || a.atas_nama || a.jenis_lainnya || "").trim());
    if (!dariPk && !adaIsi) {
      setErr("Isi minimal satu data, misalnya nama debitur atau nomor rekening.");
      return;
    }
    setSaving(true);
    setErr("");
    try {
      await onSave(dariPk ? { beda: kolomBerubah(row, f, unit) } : keBaris(f, unit));
    } catch (er) {
      setErr(er?.message || "Data gagal disimpan.");
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={dariPk ? "Isi data manual" : row?.id ? "Ubah data manual" : "Tambah data manual"}
      subtitle={unit ? `Unit ${unit.kode_unit}` : ""}
      onClose={onClose}
      busy={saving}
      width="sm:max-w-3xl"
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={btnGhost}>
            Batal
          </button>
          <button type="submit" form="form-manual-migrasi" disabled={saving} className={btnPrimary}>
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </>
      }
    >
      <form id="form-manual-migrasi" onSubmit={simpan} className="space-y-5">
        {err ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p> : null}
        <p className="rounded-lg bg-zinc-50 px-3 py-2 text-xs leading-relaxed text-zinc-600">
          Kolom yang belum diketahui boleh dikosongkan dan bisa dilengkapi nanti. Untuk proses migrasi ke Siatomic, nama debitur,
          nomor rekening pinjaman, dan jenis kredit perlu sudah terisi.
        </p>
        {row?.dari_agunan_aktif ? (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-900">
            Terisi dari Agunan Aktif untuk migrasi ulang. Periksa dan lengkapi dulu, lalu Simpan.
          </p>
        ) : null}
        {dariPk ? (
          <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2.5 text-xs leading-relaxed text-sky-900">
            Data ini dari Data PK. Isian yang Anda ubah di sini disimpan sebagai isian manual dan tetap dipakai walau data PK
            berubah. Kolom yang tidak diubah tetap mengikuti Data PK.
            {adaIsianManual ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="font-semibold">Sudah ada isian manual: {Object.keys(row.isian_manual).length} kolom.</span>
                <button
                  type="button"
                  disabled={saving || kembali}
                  onClick={async () => {
                    setKembali(true);
                    setErr("");
                    try {
                      await onKembalikan(row);
                    } catch (er) {
                      setErr(er?.message || "Data gagal dikembalikan.");
                      setKembali(false);
                    }
                  }}
                  className={`${btnGhost} !h-9 !px-3 !text-xs`}
                >
                  {kembali ? "Mengembalikan..." : "Kembalikan ke data PK"}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {!dariPk ? (
            <Isian label="Unit" hint={f.unit_id && f.unit_id !== unit?.id ? "Data ini akan pindah ke unit yang dipilih." : ""}>
              <select value={f.unit_id || unit?.id || ""} onChange={set("unit_id")} className={inputCls}>
                {[...daftarUnit(), ...(unit && !daftarUnit().some((u) => u.id === unit.id) ? [{ id: unit.id, label: unit.kode_unit, name: unit.nama_unit }] : [])].map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label} · {u.shortName || u.name}
                  </option>
                ))}
              </select>
            </Isian>
          ) : null}
          <Isian label="Nama debitur"><input value={f.nama_debitur} onChange={set("nama_debitur")} className={inputCls} /></Isian>
          <Isian label="Nama MKS"><input value={f.nama_mks} onChange={set("nama_mks")} className={inputCls} /></Isian>
          <Isian label="No. rekening pinjaman"><input value={f.rekening_kredit} onChange={set("rekening_kredit")} inputMode="numeric" className={inputCls} /></Isian>
          <Isian label="CIF"><input value={f.cif} onChange={set("cif")} inputMode="numeric" className={inputCls} /></Isian>
          <Isian label="Tanggal aplikasi"><input type="date" value={f.tanggal_aplikasi} onChange={set("tanggal_aplikasi")} className={inputCls} /></Isian>
          <Isian label="Tanggal PK"><input type="date" value={f.tanggal_pk} onChange={set("tanggal_pk")} className={inputCls} /></Isian>
          <Isian label="Nomor PK"><input value={f.nomor_pk} onChange={set("nomor_pk")} className={inputCls} /></Isian>
          <Isian label="Nomor aplikasi"><input value={f.nomor_aplikasi} onChange={set("nomor_aplikasi")} placeholder="KUR11081B..." className={inputCls} /></Isian>
          <Isian label="Jenis kredit">
            <select value={f.jenis_kredit} onChange={set("jenis_kredit")} className={inputCls}>
              {["KUR", "KUM", "KPP", "KSM"].map((o) => <option key={o}>{o}</option>)}
            </select>
          </Isian>
          <Isian label="Jenis penggunaan">
            <select value={f.jenis_penggunaan} onChange={set("jenis_penggunaan")} className={inputCls}>
              <option value="">Pilih...</option>
              <option>KI</option>
              <option>KMK</option>
            </select>
          </Isian>
          <Isian label="Limit (Rp)"><input value={f.limit_kredit} onChange={set("limit_kredit")} inputMode="numeric" className={inputCls} /></Isian>
          <Isian label="Tenor (bulan)"><input value={f.tenor} onChange={set("tenor")} inputMode="numeric" className={inputCls} /></Isian>
          {f.jenis_kredit === "KUR" ? (
            <>
              <Isian label="Asuradur penjaminan">
                <select value={f.asuradur_penjaminan} onChange={set("asuradur_penjaminan")} className={inputCls}>
                  <option value="">Pilih...</option>
                  <option>ASKRINDO</option>
                  <option>JAMKRINDO</option>
                </select>
              </Isian>
              <Isian label="No. polis penjaminan"><input value={f.nomor_polis_penjaminan} onChange={set("nomor_polis_penjaminan")} className={inputCls} /></Isian>
            </>
          ) : null}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-zinc-800">Agunan</h4>
            <button type="button" onClick={() => setF((c) => ({ ...c, agunan: [...c.agunan, AGUNAN_KOSONG()] }))} className={`${btnGhost} !h-8 !px-3 !text-xs`}>
              <Plus size={14} />
              Tambah agunan
            </button>
          </div>
          {f.agunan.map((a, i) => (
            <div key={i} className="grid gap-3 rounded-xl border border-zinc-200 p-3 sm:grid-cols-6">
              <div className="flex items-center justify-between gap-2 sm:col-span-6">
                <p className="min-w-0 text-xs font-bold text-zinc-700">
                  Agunan {i + 1}
                  <span className="ml-2 break-words font-mono font-normal text-zinc-500">{teksAgunan(a)}</span>
                </p>
                <button
                  type="button"
                  onClick={async (klik) => { if (!(await konfirmasiHapus("agunan ini"))) return; (() => setF((c) => ({ ...c, agunan: c.agunan.filter((_, j) => j !== i) })))(klik); }}
                  aria-label={`Hapus agunan ${i + 1}`}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <Isian label="Peran" className="sm:col-span-2">
                <select value={a.peran} onChange={(e) => setAg(i, "peran", e.target.value)} className={inputCls}>
                  <option value="UTAMA">Utama</option>
                  <option value="MORAL">Moral</option>
                </select>
              </Isian>
              <Isian label="Jenis agunan" className="sm:col-span-2">
                <select value={a.jenis} onChange={(e) => setAg(i, "jenis", e.target.value)} className={inputCls}>
                  {JENIS_AGUNAN.map((j) => (
                    <option key={j.value} value={j.value}>
                      {j.label}
                    </option>
                  ))}
                </select>
              </Isian>
              {a.jenis === "LAINNYA" ? (
                <Isian label="Nama jenis agunan" className="sm:col-span-2">
                  <input value={a.jenis_lainnya} onChange={(e) => setAg(i, "jenis_lainnya", e.target.value.toUpperCase())} placeholder="mis. AJB" className={inputCls} />
                </Isian>
              ) : (
                <div className="hidden sm:col-span-2 sm:block" />
              )}
              <Isian label={a.jenis === "BPKB" ? "Nomor BPKB" : "Nomor sertifikat"} className="sm:col-span-2">
                <input value={a.nomor} onChange={(e) => setAg(i, "nomor", e.target.value.toUpperCase())} placeholder="mis. 250" className={inputCls} />
              </Isian>
              <Isian label="Atas nama" className="sm:col-span-4">
                <input value={a.atas_nama} onChange={(e) => setAg(i, "atas_nama", e.target.value.toUpperCase())} placeholder="mis. AHMADI" className={inputCls} />
              </Isian>
              <Isian label="Tanggal pembukuan / terbit" className="sm:col-span-2">
                <input type="date" value={a.tanggal_terbit} onChange={(e) => setAg(i, "tanggal_terbit", e.target.value)} className={inputCls} />
              </Isian>
              {a.jenis === "BPKB" ? (
                <div className="hidden sm:col-span-4 sm:block" />
              ) : (
                <>
                  <Isian label="Luas (m²)" className="sm:col-span-2">
                    <input inputMode="decimal" value={a.luas} onChange={(e) => setAg(i, "luas", e.target.value)} placeholder="mis. 9.648" className={inputCls} />
                  </Isian>
                  <Isian label="Desa / kelurahan" className="sm:col-span-2">
                    <input value={a.desa} onChange={(e) => setAg(i, "desa", e.target.value)} className={inputCls} />
                  </Isian>
                </>
              )}
              <Isian label="Posisi agunan" className="sm:col-span-2">
                <select value={a.posisi} onChange={(e) => setAg(i, "posisi", e.target.value)} className={inputCls}>
                  {Object.entries(POSISI_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Isian>
              <Isian label="Status" className="sm:col-span-2">
                <select value={a.status} onChange={(e) => setAg(i, "status", e.target.value)} className={inputCls}>
                  {Object.entries(STATUS_AGUNAN).map(([v, s]) => <option key={v} value={v}>{s.label}</option>)}
                </select>
              </Isian>
              {a.posisi === "LAINNYA" ? (
                <Isian label="Keterangan posisi" className="sm:col-span-6">
                  <input value={a.posisi_keterangan} onChange={(e) => setAg(i, "posisi_keterangan", e.target.value)} className={inputCls} />
                </Isian>
              ) : null}
              <Isian label="Pengikatan" className="sm:col-span-2">
                <select value={a.pengikatan} onChange={(e) => setAg(i, "pengikatan", e.target.value)} className={inputCls}>
                  <option value="">Tidak ada</option>
                  <option>SKMHT</option>
                  <option>APHT</option>
                </select>
              </Isian>
              {a.pengikatan === "APHT" ? (
                <Isian label="Nomor APHT (boleh kosong)" className="sm:col-span-4">
                  <input placeholder="APHT 0465/2026" value={a.nomor_apht} onChange={(e) => setAg(i, "nomor_apht", e.target.value)} className={inputCls} />
                </Isian>
              ) : null}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setF((c) => ({ ...c, agunan: [...c.agunan, AGUNAN_KOSONG()] }))}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            <Plus size={16} />
            Tambah agunan lagi
          </button>
        </div>

        {adaIkat ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Isian label="Notaris"><input value={f.notaris} onChange={set("notaris")} className={inputCls} /></Isian>
            <Isian label="No. CN / cover note"><input value={f.nomor_covernote} onChange={set("nomor_covernote")} placeholder="CN NO 1753/NOT-AN.27/IX/2026" className={inputCls} /></Isian>
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}
