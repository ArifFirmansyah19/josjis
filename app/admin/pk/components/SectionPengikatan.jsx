"use client";

import { useMemo } from "react";
import { Badge, EmptyState, FormSection } from "./ui";
import {
  BIAYA_SKMHT_DEFAULT,
  STATUS_PENGIKATAN,
  moneyStr,
  nilaiPengikatan,
  numOrZero,
  alokasiNomorOrderNotaris,
  savePengikatan,
  updatePkAgunan,
} from "./pkData";
import { CatatanBanner, agunanTitle } from "./SectionAgunan";
import { flattenAgunan } from "./agunanPemilik";

// hanya agunan Utama yang pengikatannya SKMHT atau APHT
const perluPengikatan = (r) =>
  r.peran_agunan === "UTAMA" && (r.status_pengikatan === "SKMHT" || r.status_pengikatan === "APHT");

function buildFields(notaris) {
  return [
    { heading: "Sertifikat" },
    { key: "jenis_pengikatan", label: "Jenis pengikatan", readOnly: true },
    { key: "nomor_sertifikat", label: "Nomor sertifikat", readOnly: true },
    { key: "nama_pemilik", label: "Pemilik", readOnly: true },
    { key: "luas", label: "Luas tanah", type: "grouped", unit: "m²", readOnly: true },
    { key: "tanggal_terbit", label: "Tanggal terbit", type: "date", readOnly: true },

    { heading: "Order notaris" },
    { key: "status", label: "Status proses", type: "select", options: STATUS_PENGIKATAN },
    { key: "notaris_id", label: "Notaris", type: "select", options: notaris, emptyLabel: "Belum dipilih", span: 2 },
    {
      key: "rekening_notaris",
      label: "Rekening notaris",
      locked: true,
      inputMode: "numeric",
      auto: (v, ctx) => {
        const n = ctx.notaris.find((x) => x.value === v.notaris_id);
        return n ? n.rekening || "" : "";
      },
      hint: () => "Otomatis dari notaris yang dipilih.",
    },
    {
      key: "nomor_pengikatan",
      label: "Nomor order notaris",
      inputMode: "numeric",
      placeholder: "Otomatis",
      hint: () =>
        "Otomatis dari Register Surat Keluar saat disimpan (keterangan: jenis pengikatan + nama debitur, tujuan: notaris). Isi angka bila ingin memakai nomor tertentu.",
    },
    {
      key: "tanggal_order_notaris",
      label: "Tanggal order notaris",
      type: "date",
      locked: true,
      auto: (v, ctx) => ctx.tanggalPk || "",
      hint: () => "Otomatis mengikuti tanggal PK di tab Pinjaman.",
    },
    { key: "covernote", label: "Covernote" },
    {
      key: "tanggal_sertifikat_diserahkan",
      label: "Sertifikat diserahkan ke notaris",
      type: "date",
      clearable: true,
      clearLabel: "Reset tanggal",
      hint: () => "Boleh dikosongkan dulu. Dipakai untuk BAST notaris.",
    },

    { heading: "APHT (setelah selesai dari notaris)", visible: (v) => v.jenis_pengikatan === "APHT" },
    {
      key: "nomor_apht",
      label: "Nomor APHT",
      placeholder: "APHT 0465/2026",
      upper: true,
      visible: (v) => v.jenis_pengikatan === "APHT",
      hint: () => "Diisi setelah pengikatan APHT selesai dari notaris. Boleh dikosongkan dulu.",
    },
    { key: "tanggal_apht", label: "Tanggal APHT", type: "date", dmy: true, clearable: true, visible: (v) => v.jenis_pengikatan === "APHT" },
    {
      key: "peringkat_apht",
      label: "Peringkat APHT",
      type: "select",
      options: ["1", "2", "3", "4", "5"].map((x) => ({ value: x, label: `Peringkat ${x}` })),
      emptyLabel: "Belum dipilih",
      visible: (v) => v.jenis_pengikatan === "APHT",
    },

    { heading: "Biaya dan nilai" },
    {
      key: "biaya",
      label: "Biaya pengikatan",
      type: "money",
      auto: (v, ctx) => (ctx.jenis === "SKMHT" ? moneyStr(BIAYA_SKMHT_DEFAULT) : undefined),
      resetLabel: "Pakai default",
      hint: (v) => (v.jenis_pengikatan === "SKMHT" ? "Default SKMHT Rp350.000, bisa diganti." : "Biaya APHT diisi sendiri."),
    },
    {
      key: "nilai_pengikatan",
      label: "Nilai pengikatan",
      type: "money",
      locked: true,
      auto: (v, ctx) => (ctx.nilai ? moneyStr(ctx.nilai) : ""),
      hint: () => "Otomatis 125% dari limit kredit, dibulatkan ke rupiah.",
    },
    { key: "catatan", label: "Catatan pengikatan", type: "textarea", span: "full" },
  ];
}

function PengikatanCard({ pk, row, index, notaris, fields, canEdit, toast, reload }) {
  const flat = flattenAgunan(row);
  const ikat = row.pengikatan || {};
  const ctx = useMemo(
    () => ({
      notaris,
      jenis: row.status_pengikatan,
      tanggalPk: pk.tanggal_pk || "",
      nilai: nilaiPengikatan(numOrZero(pk.limit_kredit)),
    }),
    [notaris, row.status_pengikatan, pk.tanggal_pk, pk.limit_kredit],
  );

  const source = {
    ...ikat,
    jenis_pengikatan: row.status_pengikatan,
    peringkat_apht: ikat.peringkat_apht ? String(ikat.peringkat_apht) : "",
    nomor_sertifikat: flat.nomor_sertifikat,
    nama_pemilik: flat.nama_pemilik,
    luas: flat.luas,
    tanggal_terbit: flat.tanggal_terbit,
  };

  return (
    <FormSection
      title={agunanTitle(row, index)}
      subtitle={flat.nama_pemilik ? `Pemilik: ${flat.nama_pemilik}` : undefined}
      badge={
        <>
          <Badge value={row.status_pengikatan} tone="bg-blue-50 text-blue-700" />
          <Badge value={ikat.status || "BELUM_DIPROSES"} />
        </>
      }
      banner={<CatatanBanner text={flat.catatan} />}
      fields={fields}
      source={source}
      ctx={ctx}
      canEdit={canEdit}
      toast={toast}
      onSave={async (patch) => {
        const jenis = row.status_pengikatan;
        const record = {
          status: patch.status || "BELUM_DIPROSES",
          notaris_id: patch.notaris_id ?? null,
          rekening_notaris: patch.rekening_notaris ?? null,
          nomor_pengikatan: patch.nomor_pengikatan ?? null,
          tanggal_order_notaris: patch.tanggal_order_notaris ?? null,
          covernote: patch.covernote ?? null,
          tanggal_sertifikat_diserahkan: patch.tanggal_sertifikat_diserahkan ?? null,
          biaya: patch.biaya ?? null,
          nilai_pengikatan: patch.nilai_pengikatan ?? null,
          catatan: patch.catatan ?? null,
          nomor_apht: jenis === "APHT" ? String(patch.nomor_apht ?? "").trim() || null : null,
          tanggal_apht: jenis === "APHT" ? patch.tanggal_apht ?? null : null,
          peringkat_apht: jenis === "APHT" && patch.peringkat_apht ? Number(patch.peringkat_apht) : null,
          required_type: jenis,
          actual_type: jenis,
        };
        const saved = await savePengikatan(row.id, ikat.id, record);
        // nomor order notaris dari Register Surat Keluar (butuh notaris)
        let nomorInfo = "";
        const isiBaru = String(patch.nomor_pengikatan ?? "").trim();
        const berubah = isiBaru !== String(ikat.nomor_pengikatan ?? "").trim();
        // nomor lama yang diketik manual (belum tercatat di surat keluar) dibiarkan apa adanya
        const nomorLamaManual = !ikat.nomor_surat_keluar_id && !berubah && isiBaru !== "";
        if (record.notaris_id && !nomorLamaManual) {
          const angka = parseInt(isiBaru.replace(/\D/g, ""), 10);
          const pakai = berubah && Number.isInteger(angka) && angka > 0 ? angka : null;
          const res = await alokasiNomorOrderNotaris(saved?.id || ikat.id, record.tanggal_order_notaris, pakai);
          record.nomor_pengikatan = res?.nomor || record.nomor_pengikatan;
          nomorInfo = res?.nomor ? ` Nomor order notaris: ${res.nomor}/${res.tahun}.` : "";
        }
        // salin ringkasan ke data agunan agar halaman lain tetap konsisten
        await updatePkAgunan(row.id, {
          nomor_pengikatan: record.nomor_pengikatan,
          tanggal_pengikatan: record.tanggal_order_notaris,
          nilai_pengikatan: record.nilai_pengikatan,
        });
        await reload(["agunan"]);
        toast(`Data pengikatan tersimpan.${nomorInfo}`);
      }}
    />
  );
}

export default function SectionPengikatan({ pk, rows, refs, canEdit, toast, reload }) {
  const fields = useMemo(() => buildFields(refs.notaris), [refs.notaris]);
  const items = rows.map((r, index) => ({ r, index })).filter(({ r }) => perluPengikatan(r));

  if (rows.length === 0) {
    return (
      <EmptyState
        title="Belum ada agunan"
        text="Tambahkan agunan di tab Agunan, lalu data pengikatannya bisa diisi di sini."
      />
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="Tidak ada pengikatan"
        text="Pengikatan muncul bila ada agunan Utama dengan pengikatan SKMHT atau APHT. Jenisnya ditentukan otomatis dari jenis agunan, jenis kredit, dan limit di tab Agunan."
      />
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">
        Jenis pengikatan tidak bisa diubah di sini. Ubah jenis agunan di tab Agunan bila perlu.
      </p>
      {items.map(({ r, index }) => (
        <PengikatanCard
          key={r.id}
          pk={pk}
          row={r}
          index={index}
          notaris={refs.notaris}
          fields={fields}
          canEdit={canEdit}
          toast={toast}
          reload={reload}
        />
      ))}
    </div>
  );
}
