"use client";

import { useMemo } from "react";
import { FormSection } from "./ui";
import { PEKERJAAN, updatePk } from "./pkData";

// Lawan jenis kelamin debitur: debitur laki-laki -> pasangan perempuan (istri, Nyonya), dan sebaliknya.
const lakiDebitur = (ctx) => (/^LAKI/i.test(ctx?.jk || "") ? true : /^PEREMPUAN/i.test(ctx?.jk || "") ? false : null);

const PUNYA_REKENING = [
  { value: false, label: "Tidak" },
  { value: true, label: "Ya" },
];

const FIELDS = [
  { key: "nama_pasangan", label: "Nama pasangan", span: 2, title: true },
  { key: "nik_pasangan", label: "NIK pasangan", inputMode: "numeric" },
  { key: "tempat_lahir_pasangan", label: "Tempat lahir", title: true },
  { key: "tanggal_lahir_pasangan", label: "Tanggal lahir", type: "date" },
  { key: "profesi_pasangan", label: "Pekerjaan", type: "combo", presets: PEKERJAAN, title: true, placeholder: "Ketik pekerjaan" },
  {
    key: "status_pasangan",
    label: "Status",
    locked: true,
    auto: (v, ctx) => {
      const l = lakiDebitur(ctx);
      return l === null ? undefined : l ? "Istri" : "Suami";
    },
    hint: (v) =>
      v.status_pasangan
        ? "Otomatis: debitur laki-laki berarti istri, debitur perempuan berarti suami."
        : "Isi jenis kelamin debitur di tab Debitur supaya status terisi.",
  },
  {
    key: "jenis_kelamin_pasangan",
    label: "Jenis kelamin pasangan",
    locked: true,
    auto: (v, ctx) => {
      const l = lakiDebitur(ctx);
      return l === null ? undefined : l ? "PEREMPUAN" : "LAKI-LAKI";
    },
  },
  {
    key: "penyebutan_pasangan",
    label: "Sapaan",
    locked: true,
    auto: (v, ctx) => {
      const l = lakiDebitur(ctx);
      return l === null ? undefined : l ? "Nyonya" : "Tuan";
    },
    hint: () => "Otomatis: Tuan untuk pasangan laki-laki, Nyonya untuk pasangan perempuan.",
  },
  { key: "nomor_handphone_pasangan", label: "Nomor HP", inputMode: "tel" },
  { heading: "Rekening Mandiri pasangan" },
  {
    key: "pasangan_punya_rekening",
    label: "Apakah pasangan punya rekening Mandiri?",
    type: "boolselect",
    boolOptions: PUNYA_REKENING,
    hint: () => "Dipakai juga untuk mengisi Update JAPS.",
  },
  {
    key: "cif_pasangan",
    label: "CIF pasangan",
    inputMode: "numeric",
    noSpace: true,
    // boleh kosong, kecuali nomor rekeningnya diisi
    required: (v) => String(v.rekening_tabungan_pasangan || "").trim() !== "",
    hint: () => "Boleh dikosongkan. Wajib bila nomor rekening diisi.",
    visible: (v) => Boolean(v.pasangan_punya_rekening),
  },
  {
    key: "rekening_tabungan_pasangan",
    label: "Nomor rekening tabungan pasangan",
    inputMode: "numeric",
    noSpace: true,
    hint: () => "Boleh dikosongkan.",
    visible: (v) => Boolean(v.pasangan_punya_rekening),
  },
  { heading: "Alamat pasangan" },
  {
    key: "alamat_pasangan_sama_debitur",
    label: "Alamat",
    type: "bool",
    checkLabel: "Sama dengan alamat debitur",
    span: "full",
  },
  { key: "alamat_pasangan_jalan", label: "Jalan", span: 2, title: true, visible: (v) => !v.alamat_pasangan_sama_debitur },
  { key: "alamat_pasangan_rt", label: "RT", inputMode: "numeric", visible: (v) => !v.alamat_pasangan_sama_debitur },
  { key: "alamat_pasangan_rw", label: "RW", inputMode: "numeric", visible: (v) => !v.alamat_pasangan_sama_debitur },
  { key: "alamat_pasangan_desa_kelurahan", label: "Desa / Kelurahan", title: true, visible: (v) => !v.alamat_pasangan_sama_debitur },
  { key: "alamat_pasangan_kecamatan", label: "Kecamatan", title: true, visible: (v) => !v.alamat_pasangan_sama_debitur },
  { key: "alamat_pasangan_kabupaten", label: "Kabupaten", title: true, visible: (v) => !v.alamat_pasangan_sama_debitur },
];

export default function SectionPasangan({ pk, canEdit, toast, onPkChange }) {
  const ctx = useMemo(() => ({ jk: pk.jenis_kelamin }), [pk.jenis_kelamin]);

  return (
    <FormSection
      title="Data pasangan"
      fields={FIELDS}
      source={pk}
      ctx={ctx}
      canEdit={canEdit}
      toast={toast}
      onSave={async (patch) => {
        for (const [kunci, label] of [["cif_pasangan", "CIF pasangan"], ["rekening_tabungan_pasangan", "Nomor rekening pasangan"]]) {
          if (patch[kunci] && !/^\d+$/.test(patch[kunci])) throw new Error(`${label} hanya boleh angka.`);
        }
        if (patch.rekening_tabungan_pasangan && !patch.cif_pasangan)
          throw new Error("CIF pasangan wajib diisi bila nomor rekening diisi.");
        const row = await updatePk(pk.id, patch);
        onPkChange(row);
        toast("Data pasangan tersimpan.");
      }}
    />
  );
}
