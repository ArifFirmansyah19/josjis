"use client";

import { useMemo } from "react";
import { FormSection } from "./ui";
import { JENIS_KELAMIN, PEKERJAAN, STATUS_DEBITUR, hitungUmur, updatePk } from "./pkData";

// umur hari ini, ditambah umur saat tanggal PK bila berbeda
function teksUmur(v, ctx) {
  const sekarang = hitungUmur(v.tanggal_lahir);
  if (sekarang === null) return "";
  const tglPk = ctx?.tanggalPk;
  const saatPk = tglPk ? hitungUmur(v.tanggal_lahir, new Date(`${tglPk}T12:00:00`)) : null;
  return saatPk !== null && saatPk !== sekarang ? `${sekarang} tahun (saat PK ${saatPk} tahun)` : `${sekarang} tahun`;
}

const FIELDS = [
  { heading: "Identitas" },
  { key: "nama_debitur", label: "Nama debitur", required: true, span: 2, upper: true },
  { key: "cif", label: "CIF" },
  { key: "nomor_ktp", label: "Nomor KTP", inputMode: "numeric" },
  { label: "KTP berlaku sampai", static: "Seumur Hidup" },
  { key: "tempat_lahir", label: "Tempat lahir", title: true },
  { key: "tanggal_lahir", label: "Tanggal lahir", type: "date" },
  { label: "Umur", static: teksUmur, hint: () => "Terhitung otomatis dari tanggal lahir." },
  { key: "jenis_kelamin", label: "Jenis kelamin", type: "select", options: JENIS_KELAMIN },
  {
    key: "penyebutan_debitur",
    label: "Penyebutan",
    locked: true,
    auto: (v) => (v.jenis_kelamin === "LAKI-LAKI" ? "Tuan" : v.jenis_kelamin === "PEREMPUAN" ? "Nyonya" : undefined),
    hint: () => "Terisi otomatis dari jenis kelamin: Tuan atau Nyonya.",
  },
  { key: "status_debitur", label: "Status debitur", type: "select", options: STATUS_DEBITUR },
  {
    key: "profesi",
    label: "Pekerjaan",
    type: "combo",
    presets: PEKERJAAN,
    title: true,
    placeholder: "Ketik pekerjaan",
    auto: () => "Petani",
    resetLabel: "Pakai default",
  },
  { key: "nomor_handphone", label: "Nomor HP", inputMode: "tel" },
  { key: "rekening_tabungan", label: "Rekening tabungan", inputMode: "numeric" },
  { heading: "Alamat" },
  { key: "alamat_jalan", label: "Jalan", span: 2, title: true },
  { key: "rt", label: "RT", inputMode: "numeric" },
  { key: "rw", label: "RW", inputMode: "numeric" },
  { key: "alamat_desa_kelurahan", label: "Desa / Kelurahan", title: true },
  { key: "alamat_kecamatan", label: "Kecamatan", title: true },
  { key: "alamat_kabupaten", label: "Kabupaten", title: true },
  { heading: "Petugas" },
  { key: "mks_id", label: "MKS", type: "select", options: [], emptyLabel: "Belum dipilih" },
];

export default function SectionDebitur({ pk, refs, canEdit, toast, onPkChange }) {
  // MKS penanggung jawab hanya bisa diubah Admin
  const fields = FIELDS.map((f) => (f.key === "mks_id" ? { ...f, options: refs.mks, readOnly: !refs.isAdmin } : f));
  const ctx = useMemo(() => ({ tanggalPk: pk.tanggal_pk || "" }), [pk.tanggal_pk]);

  return (
    <FormSection
      title="Data debitur"
      fields={fields}
      source={pk}
      ctx={ctx}
      canEdit={canEdit}
      toast={toast}
      onSave={async (patch) => {
        const row = await updatePk(pk.id, patch);
        onPkChange(row);
        toast("Data debitur tersimpan.");
      }}
    />
  );
}
