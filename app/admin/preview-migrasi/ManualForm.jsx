"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, btnGhost, btnPrimary } from "../pk/components/ui";
import { POSISI_LABEL, STATUS_AGUNAN } from "./migrasiDocs";

const inputCls =
  "h-10 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100";

const AGUNAN_KOSONG = () => ({
  peran: "UTAMA",
  teks: "",
  tanggal_terbit: "",
  posisi: "CABANG",
  posisi_keterangan: "",
  status: "SIAP_MIGRASI",
  pengikatan: "",
  nomor_apht: "",
});

function Isian({ label, children, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-zinc-600">{label}</span>
      {children}
    </label>
  );
}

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
      (a) => ({ ...AGUNAN_KOSONG(), ...a, tanggal_terbit: a.tanggal_terbit || "", nomor_apht: a.nomor_apht || "" }),
    ),
    unit_id: row?.unit_id || unit?.id,
  };
}

// ubah isian formulir menjadi baris tabel preview_migrasi
export function keBaris(f, unit) {
  const agunan = f.agunan
    .filter((a) => String(a.teks).trim())
    .map((a) => ({
      peran: a.peran,
      teks: String(a.teks).trim().toUpperCase(),
      tanggal_terbit: a.tanggal_terbit || null,
      posisi: a.posisi,
      posisi_keterangan: a.posisi === "LAINNYA" ? a.posisi_keterangan || null : null,
      status: a.status,
      pengikatan: a.pengikatan || null,
      nomor_apht: a.pengikatan === "APHT" ? String(a.nomor_apht || "").trim() || null : null,
    }));
  const gabung = (peran) => agunan.filter((a) => a.peran === peran).map((a) => a.teks).join("; ") || "-";
  const ikat = [...new Set(agunan.map((a) => a.pengikatan).filter(Boolean))].join(" / ") || null;
  const apht = [...new Set(agunan.map((a) => a.nomor_apht).filter(Boolean))].join(" / ") || null;
  const angka = (v) => (String(v ?? "").trim() === "" ? null : Number(String(v).replace(/[^\d.-]/g, "")));
  const kur = f.jenis_kredit === "KUR";
  return {
    sumber: "MANUAL",
    unit_id: f.unit_id || unit.id,
    nama_mks: f.nama_mks.trim() || null,
    nama_debitur: f.nama_debitur.trim().toUpperCase(),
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

export default function ManualForm({ row, unit, onClose, onSave }) {
  const [f, setF] = useState(() => awal(row, unit));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const set = (k) => (e) => setF((cur) => ({ ...cur, [k]: e.target.value }));
  const setAg = (i, k, v) =>
    setF((cur) => ({ ...cur, agunan: cur.agunan.map((a, j) => (j === i ? { ...a, [k]: v } : a)) }));
  const adaIkat = f.agunan.some((a) => a.pengikatan);

  async function simpan(e) {
    e.preventDefault();
    if (!f.nama_debitur.trim()) {
      setErr("Nama debitur wajib diisi.");
      return;
    }
    setSaving(true);
    setErr("");
    try {
      await onSave(keBaris(f, unit));
    } catch (er) {
      setErr(er?.message || "Data gagal disimpan.");
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={row ? "Ubah data manual" : "Tambah data manual"}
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Isian label="Nama debitur *"><input value={f.nama_debitur} onChange={set("nama_debitur")} className={inputCls} /></Isian>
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
              <Isian label="Peran" className="sm:col-span-2">
                <select value={a.peran} onChange={(e) => setAg(i, "peran", e.target.value)} className={inputCls}>
                  <option value="UTAMA">Utama</option>
                  <option value="MORAL">Moral</option>
                </select>
              </Isian>
              <Isian label="Agunan (mis. SHM NO 250 AN AHMADI)" className="sm:col-span-4">
                <input value={a.teks} onChange={(e) => setAg(i, "teks", e.target.value.toUpperCase())} className={inputCls} />
              </Isian>
              <Isian label="Tanggal terbit" className="sm:col-span-2">
                <input type="date" value={a.tanggal_terbit} onChange={(e) => setAg(i, "tanggal_terbit", e.target.value)} className={inputCls} />
              </Isian>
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
                <Isian label="Nomor APHT (boleh kosong)" className="sm:col-span-3">
                  <input placeholder="APHT 0465/2026" value={a.nomor_apht} onChange={(e) => setAg(i, "nomor_apht", e.target.value)} className={inputCls} />
                </Isian>
              ) : (
                <div className="hidden sm:col-span-3 sm:block" />
              )}
              <div className="flex items-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => setF((c) => ({ ...c, agunan: c.agunan.filter((_, j) => j !== i) }))}
                  aria-label="Hapus agunan"
                  className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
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
