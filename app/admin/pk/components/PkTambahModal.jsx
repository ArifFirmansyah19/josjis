"use client";

import { useState } from "react";
import { Dialog, FieldInput, btnGhost, btnPrimary } from "./ui";
import { JENIS_KREDIT, JENIS_PINJAMAN, createPk, friendlyError, fromForm } from "./pkData";

const FIELDS = [
  { key: "jenis_pengajuan_kredit", label: "Jenis kredit", type: "select", options: JENIS_KREDIT, required: true },
  { key: "jenis_pinjaman", label: "Jenis pinjaman", type: "combo", presets: JENIS_PINJAMAN, placeholder: "Ketik jenis pinjaman" },
  { key: "nama_debitur", label: "Nama debitur", required: true, upper: true },
  { key: "mks_id", label: "MKS", type: "select", options: [], emptyLabel: "Belum dipilih" },
  { key: "nomor_aplikasi", label: "Nomor aplikasi", upper: true, noSpace: true, placeholder: "KUM11081A16102001" },
  { key: "tanggal_aplikasi", label: "Tanggal aplikasi", type: "date" },
  { key: "limit_kredit", label: "Limit kredit", type: "money" },
];

export default function PkTambahModal({ unit, mksOptions, mksId = null, onClose, onCreated, toast }) {
  const [values, setValues] = useState({ jenis_pengajuan_kredit: "KUR", jenis_pinjaman: "Baru" });
  const [saving, setSaving] = useState(false);
  // MKS tidak memilih MKS: PK otomatis atas namanya sendiri.
  const fields = FIELDS.filter((f) => !(mksId && f.key === "mks_id")).map((f) =>
    f.key === "mks_id" ? { ...f, options: mksOptions } : f,
  );

  async function submit(e) {
    e.preventDefault();
    if (!String(values.nama_debitur || "").trim()) {
      toast("Nama debitur wajib diisi.", "error");
      return;
    }
    setSaving(true);
    try {
      const row = await createPk({ ...fromForm(values, fields), unit_id: unit.id, ...(mksId ? { mks_id: mksId } : {}) });
      toast("PK ditambahkan. Lengkapi datanya di tab yang tersedia.");
      onCreated(row);
    } catch (err) {
      toast(friendlyError(err, "PK gagal ditambahkan."), "error");
      setSaving(false);
    }
  }

  return (
    <Dialog
      title="Tambah PK"
      subtitle="Isi data pokok dulu. Data lainnya dilengkapi setelah PK dibuat."
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={saving} className={btnGhost}>
            Batal
          </button>
          <button type="submit" form="form-tambah-pk" disabled={saving} className={btnPrimary}>
            {saving ? "Menyimpan..." : "Simpan PK"}
          </button>
        </>
      }
    >
      <form id="form-tambah-pk" onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key} className={f.key === "nama_debitur" ? "sm:col-span-2" : ""}>
            <label htmlFor={`tp-${f.key}`} className="mb-1 block text-xs font-medium text-zinc-500">
              {f.label}
              {f.required ? <span className="text-red-600"> *</span> : null}
            </label>
            <FieldInput
              field={f}
              id={`tp-${f.key}`}
              value={values[f.key]}
              onChange={(v) => setValues((cur) => ({ ...cur, [f.key]: v }))}
            />
          </div>
        ))}
      </form>
    </Dialog>
  );
}
