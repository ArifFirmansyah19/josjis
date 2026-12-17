"use client";

import { useMemo } from "react";
import { FormSection } from "./ui";
import { updatePk } from "./pkData";

// Lawan jenis kelamin debitur: debitur laki-laki -> pasangan perempuan (istri, Nyonya), dan sebaliknya.
const lakiDebitur = (ctx) => (/^LAKI/i.test(ctx?.jk || "") ? true : /^PEREMPUAN/i.test(ctx?.jk || "") ? false : null);

const FIELDS = [
  { key: "nama_pasangan", label: "Nama pasangan", span: 2, title: true },
  { key: "nik_pasangan", label: "NIK pasangan", inputMode: "numeric" },
  { key: "tempat_lahir_pasangan", label: "Tempat lahir", title: true },
  { key: "tanggal_lahir_pasangan", label: "Tanggal lahir", type: "date" },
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
      subtitle="Muncul hanya bila status debitur Menikah. Dipakai untuk BAST dan dokumen yang memerlukan data suami atau istri."
      fields={FIELDS}
      source={pk}
      ctx={ctx}
      canEdit={canEdit}
      toast={toast}
      onSave={async (patch) => {
        const row = await updatePk(pk.id, patch);
        onPkChange(row);
        toast("Data pasangan tersimpan.");
      }}
    />
  );
}
