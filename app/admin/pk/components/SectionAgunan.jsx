"use client";

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { AddButton, Badge, EmptyState, FormSection } from "./ui";
import {
  HUBUNGAN_PEMILIK,
  JENIS_AGUNAN,
  LOKASI_FISIK,
  PERAN_AGUNAN,
  PERAN_UTAMA,
  STATUS_DOKUMEN_AGUNAN,
  STATUS_ORDER_FORM,
  TIPE_AGUNAN,
  deleteAgunan,
  isBangunan,
  jenisAgunanLabel,
  moneyStr,
  moralBoleh,
  numOrZero,
  requiredBinding,
  saveAgunan,
  updatePk,
} from "./pkData";
import {
  flattenAgunan,
  isBpkb,
  isLainnya,
  isSert,
  isiDariPemilik,
  ownerOptions,
  pasanganPemilikOtomatis,
  perluDataPemilik,
  rinci,
  susunSimpanAgunan,
  ttlPemilikOtomatis,
} from "./agunanPemilik";

const autoDari = (fn, kunci) => (v, ctx) => {
  const o = fn(v, ctx);
  const isi = o?.[kunci];
  return isi ? String(isi) : undefined;
};

export function agunanTitle(row, index) {
  const f = flattenAgunan(row);
  const nomor = f.jenis_agunan === "BPKB" ? f.nomor_bpkb : f.jenis_agunan === "LAINNYA" ? f.nomor_identitas : f.nomor_sertifikat;
  return `Agunan ${index + 1} · ${jenisAgunanLabel(f.jenis_agunan, f.jenis_agunan_lainnya)}${nomor ? ` ${nomor}` : ""}`;
}

// Agunan yang dipindah dari Agunan Lunas: tampilkan asal pinjamannya
export function AsalAgunanBanner({ asal }) {
  if (!asal) return null;
  const bagian = [
    asal.nama ? `an. ${asal.nama}` : "",
    asal.rekening ? `rek pinjaman ${asal.rekening}` : "",
    asal.nomor_pk ? `PK ${asal.nomor_pk}` : "",
  ].filter(Boolean);
  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-sm text-blue-900">
      <p className="break-words">
        <span className="font-semibold">Agunan dari pinjaman lama: </span>
        {bagian.join(", ") || "-"}
      </p>
      {asal.uraian ? <p className="mt-0.5 break-words text-xs text-blue-800">{asal.uraian}</p> : null}
    </div>
  );
}

export function CatatanBanner({ text }) {
  if (!String(text || "").trim()) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <p className="min-w-0 whitespace-pre-line break-words">
        <span className="font-semibold">Catatan: </span>
        {text}
      </p>
    </div>
  );
}

function buildFields({ peranOptions, owners }) {
  const sumberOptions = owners.map((o) => ({ value: o.value, label: o.label }));
  return [
    { heading: "Agunan" },
    { key: "jenis_agunan", label: "Jenis agunan", type: "select", options: JENIS_AGUNAN, required: true },
    {
      key: "jenis_agunan_lainnya",
      label: "Jenis agunan (isi sendiri)",
      visible: isLainnya,
      required: isLainnya,
      title: true,
    },
    { key: "peran_agunan", label: "Peran", type: "select", options: peranOptions, required: true },
    {
      label: "Jenis pengikatan",
      visible: (v) => v.peran_agunan === "UTAMA",
      static: (v, ctx) => {
        const b = requiredBinding(ctx.jenisKredit, ctx.limit, v.jenis_agunan, v.peran_agunan);
        return b === "SKMHT" || b === "APHT" ? b : "Tidak ada pengikatan";
      },
      hint: () => "Otomatis dari jenis agunan, jenis kredit, dan limit. Tidak bisa diubah manual.",
    },
    {
      key: "tipe_agunan",
      label: "Tipe agunan",
      type: "combo",
      presets: TIPE_AGUNAN,
      title: true,
      placeholder: "Ketik tipe agunan",
      visible: isSert,
    },
    {
      key: "nilai_agunan",
      label: "Nilai agunan",
      type: "money",
      auto: (v, ctx) => (ctx.limit ? moneyStr(ctx.limit) : undefined),
      resetLabel: "Samakan dengan limit",
      hint: () => "Otomatis sama dengan limit kredit. Bisa diganti bila nilainya berbeda.",
    },
    {
      key: "nilai_bangunan",
      label: "Nilai agunan bangunan",
      type: "money",
      visible: (v) => isSert(v) && isBangunan(v.tipe_agunan),
    },

    {
      heading: (v) => (v.jenis_agunan === "SHM_NIB" ? "Sertifikat (SHM NIB)" : "Sertifikat (SHM)"),
      visible: isSert,
    },
    { key: "nomor_sertifikat", label: "Nomor sertifikat", visible: isSert, required: isSert },
    { key: "tanggal_terbit", label: "Tanggal terbit", type: "date", visible: isSert },
    { key: "luas", label: "Luas tanah", type: "grouped", unit: "m²", visible: isSert },
    { key: "alamat_desa_kelurahan", label: "Desa / Kelurahan", title: true, visible: isSert },
    { key: "alamat_kecamatan", label: "Kecamatan", title: true, visible: isSert },
    { key: "alamat_kabupaten", label: "Kabupaten", title: true, visible: isSert },

    { heading: "Kendaraan (BPKB)", visible: isBpkb },
    { key: "nomor_bpkb", label: "Nomor BPKB", visible: isBpkb, required: isBpkb },
    { key: "nomor_polisi", label: "Nomor polisi", visible: isBpkb },
    { key: "nomor_rangka", label: "Nomor rangka", visible: isBpkb },
    { key: "nomor_mesin", label: "Nomor mesin", visible: isBpkb },
    { key: "merek", label: "Merek", visible: isBpkb },
    { key: "tipe", label: "Tipe", visible: isBpkb },
    { key: "tahun", label: "Tahun", type: "number", visible: isBpkb },

    { heading: "Agunan lainnya", visible: isLainnya },
    { key: "nomor_identitas", label: "Nomor atau keterangan agunan", span: 2, visible: isLainnya },

    { heading: "Pemilik" },
    {
      key: "pemilik_sumber",
      label: "Pemilik diambil dari",
      type: "select",
      options: sumberOptions,
      emptyLabel: "Belum dipilih",
      span: 2,
      hint: () => "Pilih nama pemilik untuk mengisi NIK, hubungan, dan alamat otomatis. Setelah itu masih bisa diubah.",
      onChange: (val, merged, ctx) => {
        const o = (ctx.owners || []).find((x) => x.value === val);
        if (!o || !o.data) return null;
        return isiDariPemilik(o.data, merged);
      },
    },
    { key: "nama_pemilik", label: "Nama pemilik", span: 2, title: true },
    { key: "nomor_ktp_pemilik", label: "NIK pemilik", inputMode: "numeric" },
    {
      key: "tempat_lahir_pemilik",
      label: "Tempat lahir pemilik",
      title: true,
      visible: perluDataPemilik,
      auto: autoDari(ttlPemilikOtomatis, "tempat"),
    },
    {
      key: "tanggal_lahir_pemilik",
      label: "Tanggal lahir pemilik",
      type: "date",
      visible: perluDataPemilik,
      auto: autoDari(ttlPemilikOtomatis, "tanggal"),
    },
    {
      key: "hubungan_dengan_debitur",
      label: "Hubungan dengan debitur",
      type: "combo",
      presets: HUBUNGAN_PEMILIK,
      title: true,
      placeholder: "Pilih atau ketik hubungan",
      hint: () => "Pasangan: Spouse. Ayah atau ibu debitur: Orang Tua. Ayah atau ibu pasangan: Orang Tua Spouse. Lainnya bisa diketik.",
    },
    { heading: "Alamat pemilik", visible: rinci },
    { key: "pemilik_alamat_jalan", label: "Jalan", span: 2, title: true, visible: rinci },
    { key: "pemilik_alamat_rt", label: "RT", inputMode: "numeric", visible: rinci },
    { key: "pemilik_alamat_rw", label: "RW", inputMode: "numeric", visible: rinci },
    { key: "pemilik_alamat_desa", label: "Desa / Kelurahan", title: true, visible: rinci },
    { key: "pemilik_alamat_kecamatan", label: "Kecamatan", title: true, visible: rinci },
    { key: "pemilik_alamat_kabupaten", label: "Kabupaten", title: true, visible: rinci },
    {
      key: "alamat_pemilik",
      label: "Alamat pemilik",
      type: "textarea",
      span: "full",
      visible: (v) => !rinci(v),
      hint: () => "Tulis alamat lengkap. Untuk jual beli atau pemilik lain, alamat tidak diuraikan.",
    },

    {
      heading: "Pasangan pemilik agunan",
      visible: perluDataPemilik,
    },
    {
      key: "nama_pasangan_pemilik",
      label: "Nama pasangan pemilik",
      span: 2,
      title: true,
      visible: perluDataPemilik,
      auto: autoDari(pasanganPemilikOtomatis, "nama"),
      resetLabel: "Isi otomatis",
      hint: () =>
        "Otomatis: pemilik istri/suami debitur berarti pasangannya debitur; pemilik ayah/ibu debitur diambil dari pihak ketiga. Kosongkan bila pemilik tidak menikah.",
    },
    {
      key: "nik_pasangan_pemilik",
      label: "NIK pasangan pemilik",
      inputMode: "numeric",
      visible: perluDataPemilik,
      auto: autoDari(pasanganPemilikOtomatis, "nik"),
    },
    {
      key: "tempat_lahir_pasangan_pemilik",
      label: "Tempat lahir pasangan",
      title: true,
      visible: perluDataPemilik,
      auto: autoDari(pasanganPemilikOtomatis, "tempat"),
    },
    {
      key: "tanggal_lahir_pasangan_pemilik",
      label: "Tanggal lahir pasangan",
      type: "date",
      visible: perluDataPemilik,
      auto: autoDari(pasanganPemilikOtomatis, "tanggal"),
    },
    {
      key: "alamat_pasangan_pemilik",
      label: "Alamat pasangan pemilik",
      type: "textarea",
      span: "full",
      visible: perluDataPemilik,
      auto: autoDari(pasanganPemilikOtomatis, "alamat"),
      hint: () => "Kosongkan bila sama dengan alamat pemilik.",
    },

    { heading: "Posisi dan status" },
    { key: "lokasi_fisik", label: "Posisi agunan", type: "select", options: LOKASI_FISIK },
    {
      key: "lokasi_keterangan",
      label: "Posisi agunan (isi sendiri)",
      visible: (v) => v.lokasi_fisik === "LAINNYA",
      required: (v) => v.lokasi_fisik === "LAINNYA",
      title: true,
    },
    { key: "status_order", label: "Status order", type: "select", options: STATUS_ORDER_FORM },
    { key: "status_dokumen", label: "Status dokumen", type: "select", options: STATUS_DOKUMEN_AGUNAN },
    { key: "catatan", label: "Catatan", type: "textarea", span: "full", hint: () => "Catatan tampil sebagai peringatan di data agunan dan pengikatan." },
  ];
}

export default function SectionAgunan({ pk, rows, related = [], canEdit, toast, reload, onPkChange }) {
  const [drafts, setDrafts] = useState([]);
  const limit = numOrZero(pk.limit_kredit);

  const owners = useMemo(() => ownerOptions(pk, related), [pk, related]);
  const peranOptions = moralBoleh(pk.jenis_pengajuan_kredit, limit) ? PERAN_AGUNAN : PERAN_UTAMA;
  const fields = useMemo(() => buildFields({ peranOptions, owners }), [peranOptions, owners]);
  const ctx = useMemo(
    () => ({ jenisKredit: pk.jenis_pengajuan_kredit, limit, owners, pk, related }),
    [pk, limit, owners, related],
  );
  const adaMoral = rows.some((r) => r.peran_agunan === "MORAL_OBLIGATION");

  async function save(pkAgunan, patch) {
    const { master, pa } = susunSimpanAgunan(patch);
    await saveAgunan(pk.id, pkAgunan?.id, master, pa);
    await reload(["agunan"]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {canEdit ? (
          <AddButton onClick={() => setDrafts((d) => [...d, `n${Date.now()}`])}>Tambah agunan</AddButton>
        ) : null}
      </div>

      {adaMoral ? (
        <FormSection
          title="Nomor BAST Moral Obligasi"
          fields={[{ key: "nomor_bast_moral", label: "Nomor BAST Moral", span: 2 }]}
          source={pk}
          canEdit={canEdit}
          toast={toast}
          onSave={async (patch) => {
            const row = await updatePk(pk.id, patch);
            onPkChange?.(row);
            toast("Nomor BAST Moral tersimpan.");
          }}
        />
      ) : null}

      {rows.length === 0 && drafts.length === 0 ? (
        <EmptyState
          title="Belum ada agunan"
          text={canEdit ? "Tambahkan agunan SHM, SHM NIB, BPKB, atau lainnya untuk PK ini." : "PK ini belum memiliki data agunan."}
        />
      ) : null}

      {rows.map((r, i) => {
        const flat = flattenAgunan(r);
        return (
          <FormSection
            key={r.id}
            title={agunanTitle(r, i)}
            badge={
              <>
                <Badge value={r.peran_agunan === "UTAMA" ? "UTAMA" : "MORAL_OBLIGATION"} tone="bg-zinc-100 text-zinc-700" />
                {r.status_pengikatan === "SKMHT" || r.status_pengikatan === "APHT" ? (
                  <Badge value={r.status_pengikatan} tone="bg-blue-50 text-blue-700" />
                ) : null}
              </>
            }
            banner={
              r.asal_agunan_lunas ? (
                <div className="space-y-2">
                  <AsalAgunanBanner asal={r.asal_agunan_lunas} />
                  <CatatanBanner text={flat.catatan} />
                </div>
              ) : (
                <CatatanBanner text={flat.catatan} />
              )
            }
            fields={fields}
            ctx={ctx}
            source={flat}
            canEdit={canEdit}
            toast={toast}
            onSave={async (patch) => {
              await save(r, patch);
              toast("Data agunan tersimpan.");
            }}
            onDelete={async () => {
              await deleteAgunan(r);
              await reload(["agunan"]);
              toast("Agunan dihapus.");
            }}
            deleteText="Agunan ini beserta data pengikatan dan riwayat migrasinya akan dihapus permanen."
          />
        );
      })}

      {drafts.map((id) => (
        <FormSection
          key={id}
          title="Agunan baru"
          fields={fields}
          ctx={ctx}
          source={{
            jenis_agunan: "SHM",
            peran_agunan: "UTAMA",
            lokasi_fisik: "CABANG",
            status_dokumen: "BELUM_BISA_DIMIGRASI",
            status_order: "PERLU_ORDER",
          }}
          canEdit
          startEditing
          toast={toast}
          onCancelNew={() => setDrafts((d) => d.filter((x) => x !== id))}
          onSave={async (patch) => {
            await save(null, patch);
            setDrafts((d) => d.filter((x) => x !== id));
            toast("Agunan ditambahkan.");
          }}
        />
      ))}
    </div>
  );
}
