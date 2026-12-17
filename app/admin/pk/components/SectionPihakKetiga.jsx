"use client";

import { useMemo, useState } from "react";
import { AddButton, EmptyState, FormSection } from "./ui";
import { HUBUNGAN_PIHAK, deleteRelated, saveRelated } from "./pkData";

const SUMBER_ALAMAT = {
  SENDIRI: { value: "SENDIRI", label: "Isi sendiri" },
  DEBITUR: { value: "DEBITUR", label: "Sama dengan alamat debitur" },
  PERTAMA: { value: "PERTAMA", label: "Sama dengan alamat pihak ketiga pertama" },
};

// pihak ketiga pertama hanya boleh memilih "sama dengan debitur"; yang berikutnya punya satu pilihan lagi
function buildFields(isFirst) {
  const sendiri = (v) => v.alamat_sumber === "SENDIRI";
  return [
    { key: "nama", label: "Nama", required: true, span: 2, title: true },
    { key: "nik", label: "NIK", inputMode: "numeric" },
    { key: "tempat_lahir", label: "Tempat lahir", title: true },
    { key: "tanggal_lahir", label: "Tanggal lahir", type: "date" },
    { key: "hubungan", label: "Hubungan", type: "combo", presets: HUBUNGAN_PIHAK, placeholder: "Ketik hubungan" , title: true },
    { key: "phone", label: "Nomor HP", inputMode: "tel" },
    { key: "has_account", label: "Rekening", type: "bool", checkLabel: "Punya rekening Mandiri" },
    { key: "cif", label: "CIF", visible: (v) => v.has_account },
    { key: "savings_account_number", label: "Nomor rekening", inputMode: "numeric", visible: (v) => v.has_account },
    {
      key: "alamat_sumber",
      label: "Alamat",
      type: "select",
      options: isFirst
        ? [SUMBER_ALAMAT.DEBITUR, SUMBER_ALAMAT.SENDIRI]
        : [SUMBER_ALAMAT.DEBITUR, SUMBER_ALAMAT.PERTAMA, SUMBER_ALAMAT.SENDIRI],
      emptyLabel: "Pilih alamat",
      required: true,
      span: 2,
      hint: (v) => (v.alamat_sumber && !sendiri(v) ? "Alamat disalin saat disimpan." : ""),
    },
    { key: "alamat_jalan", label: "Jalan", span: 2, title: true, visible: sendiri },
    { key: "alamat_rt", label: "RT", inputMode: "numeric", visible: sendiri },
    { key: "alamat_rw", label: "RW", inputMode: "numeric", visible: sendiri },
    { key: "alamat_desa_kelurahan", label: "Desa / Kelurahan", title: true, visible: sendiri },
    { key: "alamat_kecamatan", label: "Kecamatan", title: true, visible: sendiri },
    { key: "alamat_kabupaten", label: "Kabupaten", title: true, visible: sendiri },
  ];
}

// kolom alamat lama (street, village, ...) dipakai bila kolom baru masih kosong
export const withFallback = (r) => ({
  ...r,
  alamat_jalan: r.alamat_jalan ?? r.street,
  alamat_rt: r.alamat_rt ?? r.rt,
  alamat_rw: r.alamat_rw ?? r.rw,
  alamat_desa_kelurahan: r.alamat_desa_kelurahan ?? r.village,
  alamat_kecamatan: r.alamat_kecamatan ?? r.district,
  alamat_kabupaten: r.alamat_kabupaten ?? r.regency,
});

const sumberOf = (r) => (r.alamat_sama_debitur ? "DEBITUR" : r.alamat_sama_pihak_pertama ? "PERTAMA" : "SENDIRI");

const ALAMAT_KEYS = [
  "alamat_jalan",
  "alamat_rt",
  "alamat_rw",
  "alamat_desa_kelurahan",
  "alamat_kecamatan",
  "alamat_kabupaten",
];

export default function SectionPihakKetiga({ pk, rows, canEdit, toast, reload }) {
  const [drafts, setDrafts] = useState([]);
  const fieldsFirst = useMemo(() => buildFields(true), []);
  const fieldsNext = useMemo(() => buildFields(false), []);

  // alamat debitur / pihak ketiga pertama disalin supaya dokumen cukup membaca satu tempat
  function withAlamat(patch, isFirstParty) {
    const { alamat_sumber: sumber, ...rest } = patch;
    const out = {
      ...rest,
      alamat_sama_debitur: sumber === "DEBITUR",
      alamat_sama_pihak_pertama: sumber === "PERTAMA" && !isFirstParty,
    };
    if (sumber === "DEBITUR") {
      Object.assign(out, {
        alamat_jalan: pk.alamat_jalan ?? null,
        alamat_rt: pk.rt ?? null,
        alamat_rw: pk.rw ?? null,
        alamat_desa_kelurahan: pk.alamat_desa_kelurahan ?? null,
        alamat_kecamatan: pk.alamat_kecamatan ?? null,
        alamat_kabupaten: pk.alamat_kabupaten ?? null,
      });
    } else if (sumber === "PERTAMA" && !isFirstParty) {
      const first = withFallback(rows[0] || {});
      ALAMAT_KEYS.forEach((k) => {
        out[k] = first[k] ?? null;
      });
    }
    return out;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">Penjamin atau pihak lain yang ikut menandatangani, misalnya orang tua.</p>
        {canEdit ? (
          <AddButton onClick={() => setDrafts((d) => [...d, `n${Date.now()}`])}>Tambah pihak ketiga</AddButton>
        ) : null}
      </div>

      {rows.length === 0 && drafts.length === 0 ? (
        <EmptyState
          title="Belum ada pihak ketiga"
          text={canEdit ? "Tambahkan bila PK ini melibatkan pihak ketiga." : "PK ini tidak memiliki pihak ketiga."}
        />
      ) : null}

      {rows.map((r, i) => (
        <FormSection
          key={r.id}
          title={r.nama ? `Pihak ketiga ${i + 1} · ${r.nama}` : `Pihak ketiga ${i + 1}`}
          fields={i === 0 ? fieldsFirst : fieldsNext}
          source={{ ...withFallback(r), alamat_sumber: i === 0 && r.alamat_sama_pihak_pertama ? "SENDIRI" : sumberOf(r) }}
          canEdit={canEdit}
          toast={toast}
          onSave={async (patch) => {
            await saveRelated(pk.id, r.id, withAlamat(patch, i === 0));
            await reload(["related"]);
            toast("Data pihak ketiga tersimpan.");
          }}
          onDelete={async () => {
            await deleteRelated(r.id);
            await reload(["related"]);
            toast("Pihak ketiga dihapus.");
          }}
          deleteText={`Data ${r.nama || "pihak ketiga"} akan dihapus permanen.`}
        />
      ))}

      {drafts.map((id, di) => (
        <FormSection
          key={id}
          title="Pihak ketiga baru"
          fields={rows.length === 0 && di === 0 ? fieldsFirst : fieldsNext}
          source={{ has_account: false, alamat_sumber: "DEBITUR" }}
          canEdit
          startEditing
          toast={toast}
          onCancelNew={() => setDrafts((d) => d.filter((x) => x !== id))}
          onSave={async (patch) => {
            await saveRelated(pk.id, null, withAlamat(patch, rows.length === 0 && di === 0));
            setDrafts((d) => d.filter((x) => x !== id));
            await reload(["related"]);
            toast("Pihak ketiga ditambahkan.");
          }}
        />
      ))}
    </div>
  );
}
