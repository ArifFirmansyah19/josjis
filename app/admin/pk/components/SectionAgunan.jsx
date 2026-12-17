"use client";

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { AddButton, Badge, EmptyState, FormSection } from "./ui";
import {
  HUBUNGAN_ALAMAT_RINCI,
  HUBUNGAN_PEMILIK,
  JENIS_AGUNAN,
  LOKASI_FISIK,
  PERAN_AGUNAN,
  PERAN_UTAMA,
  STATUS_DOKUMEN_AGUNAN,
  STATUS_ORDER_FORM,
  TIPE_AGUNAN,
  deleteAgunan,
  hubunganPemilik,
  isBangunan,
  jenisAgunanLabel,
  moneyStr,
  moralBoleh,
  numOrZero,
  requiredBinding,
  saveAgunan,
  titleCase,
  updatePk,
} from "./pkData";
import { withFallback } from "./SectionPihakKetiga";

const isSert = (v) => v.jenis_agunan === "SHM" || v.jenis_agunan === "SHM_NIB";
const isBpkb = (v) => v.jenis_agunan === "BPKB";
const isLainnya = (v) => v.jenis_agunan === "LAINNYA";
const rinci = (v) =>
  HUBUNGAN_ALAMAT_RINCI.some((h) => h.toLowerCase() === String(v.hubungan_dengan_debitur || "").trim().toLowerCase());

const MASTER_KEYS = [
  "jenis_agunan", "jenis_agunan_lainnya", "nomor_sertifikat", "nomor_bpkb", "nomor_polisi", "nomor_rangka",
  "nomor_mesin", "merek", "tipe", "tahun", "tanggal_terbit", "luas", "alamat_desa_kelurahan",
  "alamat_kecamatan", "alamat_kabupaten", "nilai_agunan", "lokasi_fisik", "catatan", "tipe_agunan", "nilai_bangunan",
];
const PK_KEYS = [
  "peran_agunan", "nama_pemilik", "nomor_ktp_pemilik", "hubungan_dengan_debitur", "alamat_pemilik",
  "pemilik_sumber", "pemilik_alamat_jalan", "pemilik_alamat_rt", "pemilik_alamat_rw", "pemilik_alamat_desa",
  "pemilik_alamat_kecamatan", "pemilik_alamat_kabupaten", "lokasi_keterangan", "status_dokumen", "status_order",
  "tempat_lahir_pemilik", "tanggal_lahir_pemilik", "nama_pasangan_pemilik", "nik_pasangan_pemilik",
  "tempat_lahir_pasangan_pemilik", "tanggal_lahir_pasangan_pemilik", "alamat_pasangan_pemilik",
];
const KEY_TANGGAL = ["tanggal_lahir_pemilik", "tanggal_lahir_pasangan_pemilik"];

// agunan utama yang pemiliknya bukan debitur sendiri (orang tua, pasangan, pihak lain):
// butuh TTL pemilik dan data pasangan pemilik untuk Surat Pernyataan Pemilik Agunan
const bukanDebitur = (v) =>
  String(v.pemilik_sumber || "").toUpperCase() !== "DEBITUR" && String(v.hubungan_dengan_debitur || "").trim().toLowerCase() !== "debitur";
const perluDataPemilik = (v) => v.peran_agunan === "UTAMA" && bukanDebitur(v);

/* ---------- isi otomatis TTL pemilik & pasangan pemilik ---------- */

const norm = (t) => String(t || "").trim().toLowerCase();
const ortuAyah = (h) => /^(ayah|bapak)\b/.test(norm(h));
const ortuIbu = (h) => /^ibu\b/.test(norm(h));
// orang tua dari pihak pasangan debitur (mertua)
const sisiPasangan = (h) => /(pasangan|spouse|suami|istri|mertua)/.test(norm(h));
const isSpouse = (h) => /^(spouse|suami|istri|pasangan)$/.test(norm(h));

function alamatOrang(r, pk) {
  const w = withFallback(r);
  const src = r.alamat_sama_debitur
    ? { jalan: pk.alamat_jalan, rt: pk.rt, rw: pk.rw, desa: pk.alamat_desa_kelurahan, kec: pk.alamat_kecamatan, kab: pk.alamat_kabupaten }
    : { jalan: w.alamat_jalan, rt: w.alamat_rt, rw: w.alamat_rw, desa: w.alamat_desa_kelurahan, kec: w.alamat_kecamatan, kab: w.alamat_kabupaten };
  return composeAlamat(src);
}

// pihak ketiga yang menjadi pemilik agunan (dari pilihan "Pemilik diambil dari" atau kecocokan nama)
function pihakPemilik(v, ctx) {
  const related = ctx?.related || [];
  const sumber = String(v.pemilik_sumber || "");
  if (sumber.startsWith("PIHAK:")) {
    const r = related.find((x) => `PIHAK:${x.id}` === sumber);
    if (r) return r;
  }
  const nama = norm(v.nama_pemilik);
  return nama ? related.find((x) => norm(x.nama) === nama) || null : null;
}

// data pasangan pemilik agunan yang bisa diisi otomatis:
// - pemilik pasangan debitur (istri/suami)  -> pasangannya debitur
// - pemilik ayah debitur -> ibu debitur dari pihak ketiga (dan sebaliknya), begitu juga orang tua pasangan
export function pasanganPemilikOtomatis(v, ctx) {
  const pk = ctx?.pk;
  if (!pk || !perluDataPemilik(v)) return null;
  if (String(v.pemilik_sumber || "").toUpperCase() === "PASANGAN" || isSpouse(v.hubungan_dengan_debitur)) {
    return {
      nama: titleCase(pk.nama_debitur),
      nik: pk.nomor_ktp,
      tempat: pk.tempat_lahir,
      tanggal: pk.tanggal_lahir,
      alamat: composeAlamat({
        jalan: pk.alamat_jalan, rt: pk.rt, rw: pk.rw, desa: pk.alamat_desa_kelurahan, kec: pk.alamat_kecamatan, kab: pk.alamat_kabupaten,
      }),
    };
  }
  const pemilik = pihakPemilik(v, ctx);
  const h = pemilik?.hubungan || v.hubungan_dengan_debitur;
  const cariAyah = ortuIbu(h);
  const cariIbu = ortuAyah(h);
  if (!cariAyah && !cariIbu) return null;
  const sisi = sisiPasangan(h);
  const pas = (ctx.related || []).find(
    (x) => (!pemilik || x.id !== pemilik.id) && (cariAyah ? ortuAyah(x.hubungan) : ortuIbu(x.hubungan)) && sisiPasangan(x.hubungan) === sisi,
  );
  if (!pas) return null;
  return { nama: pas.nama, nik: pas.nik, tempat: pas.tempat_lahir, tanggal: pas.tanggal_lahir, alamat: alamatOrang(pas, pk) };
}

// TTL pemilik: debitur, pasangan debitur (data pasangan di PK), atau pihak ketiga
export function ttlPemilikOtomatis(v, ctx) {
  const pk = ctx?.pk;
  if (!pk || !perluDataPemilik(v)) return null;
  if (String(v.pemilik_sumber || "").toUpperCase() === "PASANGAN" || isSpouse(v.hubungan_dengan_debitur)) {
    return { tempat: pk.tempat_lahir_pasangan, tanggal: pk.tanggal_lahir_pasangan };
  }
  const r = pihakPemilik(v, ctx);
  return r ? { tempat: r.tempat_lahir, tanggal: r.tanggal_lahir } : null;
}

const autoDari = (fn, kunci) => (v, ctx) => {
  const o = fn(v, ctx);
  const isi = o?.[kunci];
  return isi ? String(isi) : undefined;
};

// "Jalan Lintas, RT/RW 01/02, Desa Ampelu Mudo, Kec. Batanghari, Kab. Muaro Jambi"
// tanpa jalan: "Desa Ampelu Mudo, RT/RW 01/02, Kec. Batanghari, Kab. Muaro Jambi"
export function composeAlamat({ jalan, rt, rw, desa, kec, kab }) {
  const out = [];
  const j = String(jalan || "").trim();
  const d = String(desa || "").trim();
  const desaTeks = d ? (/^(desa|kel|kelurahan)\b/i.test(d) ? d : `Desa ${d}`) : "";
  const rtrw = rt || rw ? `RT/RW ${rt || "-"}/${rw || "-"}` : "";
  if (j) {
    out.push(/^(jalan|jl\b)/i.test(j) ? j : `Jalan ${j}`);
    if (rtrw) out.push(rtrw);
    if (desaTeks) out.push(desaTeks);
  } else {
    if (desaTeks) out.push(desaTeks);
    if (rtrw) out.push(rtrw);
  }
  const k = String(kec || "").trim();
  if (k) out.push(/^kec/i.test(k) ? k : `Kec. ${k}`);
  const b = String(kab || "").trim();
  if (b) out.push(/^(kab|kota)/i.test(b) ? b : `Kab. ${b}`);
  return out.join(", ");
}

// gabungkan data agunan master dan data agunan di PK menjadi satu bentuk formulir
export function flattenAgunan(row) {
  const m = row.master || {};
  const alamatRinci = {
    pemilik_alamat_jalan: row.pemilik_alamat_jalan,
    pemilik_alamat_rt: row.pemilik_alamat_rt,
    pemilik_alamat_rw: row.pemilik_alamat_rw,
    pemilik_alamat_desa: row.pemilik_alamat_desa,
    pemilik_alamat_kecamatan: row.pemilik_alamat_kecamatan,
    pemilik_alamat_kabupaten: row.pemilik_alamat_kabupaten,
  };
  // data lama menyimpan alamat sebagai satu teks: tampilkan di kolom jalan
  const kosong = Object.values(alamatRinci).every((x) => !x);
  if (kosong && row.alamat_pemilik) alamatRinci.pemilik_alamat_jalan = row.alamat_pemilik;
  return {
    peran_agunan: row.peran_agunan,
    nama_pemilik: row.nama_pemilik,
    nomor_ktp_pemilik: row.nomor_ktp_pemilik,
    hubungan_dengan_debitur: row.hubungan_dengan_debitur,
    alamat_pemilik: row.alamat_pemilik,
    pemilik_sumber: row.pemilik_sumber,
    tempat_lahir_pemilik: row.tempat_lahir_pemilik,
    tanggal_lahir_pemilik: row.tanggal_lahir_pemilik,
    nama_pasangan_pemilik: row.nama_pasangan_pemilik,
    nik_pasangan_pemilik: row.nik_pasangan_pemilik,
    tempat_lahir_pasangan_pemilik: row.tempat_lahir_pasangan_pemilik,
    tanggal_lahir_pasangan_pemilik: row.tanggal_lahir_pasangan_pemilik,
    alamat_pasangan_pemilik: row.alamat_pasangan_pemilik,
    ...alamatRinci,
    lokasi_keterangan: row.lokasi_keterangan,
    status_dokumen: row.status_dokumen,
    status_order: row.status_order,
    jenis_agunan: m.jenis_agunan ?? row.jenis_agunan,
    jenis_agunan_lainnya: m.jenis_agunan_lainnya,
    nomor_identitas: m.nomor_identitas,
    nomor_sertifikat: m.nomor_sertifikat ?? row.nomor_sertifikat,
    nomor_bpkb: m.nomor_bpkb ?? row.nomor_bpkb,
    nomor_polisi: m.nomor_polisi ?? row.nomor_polisi,
    nomor_rangka: m.nomor_rangka ?? row.nomor_rangka,
    nomor_mesin: m.nomor_mesin ?? row.nomor_mesin,
    merek: m.merek ?? row.merk_kendaraan,
    tipe: m.tipe ?? row.tipe_kendaraan,
    tahun: m.tahun ?? row.tahun_kendaraan,
    tanggal_terbit: m.tanggal_terbit ?? row.tanggal_terbit_sertifikat,
    luas: m.luas ?? row.luas_tanah,
    alamat_desa_kelurahan: m.alamat_desa_kelurahan ?? row.desa_kelurahan,
    alamat_kecamatan: m.alamat_kecamatan ?? row.kecamatan,
    alamat_kabupaten: m.alamat_kabupaten ?? row.kabupaten,
    nilai_agunan: m.nilai_agunan ?? row.nilai_agunan,
    lokasi_fisik: m.lokasi_fisik ?? row.lokasi_fisik,
    catatan: m.catatan,
    tipe_agunan: m.tipe_agunan,
    nilai_bangunan: m.nilai_bangunan,
  };
}

export function agunanTitle(row, index) {
  const f = flattenAgunan(row);
  const nomor = f.jenis_agunan === "BPKB" ? f.nomor_bpkb : f.jenis_agunan === "LAINNYA" ? f.nomor_identitas : f.nomor_sertifikat;
  return `Agunan ${index + 1} · ${jenisAgunanLabel(f.jenis_agunan, f.jenis_agunan_lainnya)}${nomor ? ` ${nomor}` : ""}`;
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

/* ---------- pemilik: pilih dari debitur, pasangan, atau pihak ketiga ---------- */

function alamatDari(src) {
  return {
    pemilik_alamat_jalan: src.jalan || "",
    pemilik_alamat_rt: src.rt || "",
    pemilik_alamat_rw: src.rw || "",
    pemilik_alamat_desa: src.desa || "",
    pemilik_alamat_kecamatan: src.kec || "",
    pemilik_alamat_kabupaten: src.kab || "",
  };
}

function ownerOptions(pk, related) {
  const debitur = {
    jalan: pk.alamat_jalan, rt: pk.rt, rw: pk.rw, desa: pk.alamat_desa_kelurahan,
    kec: pk.alamat_kecamatan, kab: pk.alamat_kabupaten,
  };
  const list = [
    {
      value: "DEBITUR",
      label: titleCase(pk.nama_debitur),
      data: {
        nama: titleCase(pk.nama_debitur),
        nik: pk.nomor_ktp,
        hubungan: "Debitur",
        alamat: debitur,
        tempatLahir: pk.tempat_lahir,
        tanggalLahir: pk.tanggal_lahir,
      },
    },
  ];
  if (/menikah/i.test(pk.status_debitur || "") && pk.nama_pasangan) {
    const laki = /^LAKI/i.test(pk.jenis_kelamin || "");
    const sama = pk.alamat_pasangan_sama_debitur;
    list.push({
      value: "PASANGAN",
      label: pk.nama_pasangan,
      data: {
        nama: pk.nama_pasangan,
        nik: pk.nik_pasangan,
        hubungan: "Spouse",
        tempatLahir: pk.tempat_lahir_pasangan,
        tanggalLahir: pk.tanggal_lahir_pasangan,
        // pasangan dari pemilik (pasangan debitur) adalah debitur sendiri
        pasangan: {
          nama: titleCase(pk.nama_debitur),
          nik: pk.nomor_ktp,
          tempatLahir: pk.tempat_lahir,
          tanggalLahir: pk.tanggal_lahir,
          alamat: composeAlamat(debitur),
        },
        alamat: sama
          ? debitur
          : {
              jalan: pk.alamat_pasangan_jalan, rt: pk.alamat_pasangan_rt, rw: pk.alamat_pasangan_rw,
              desa: pk.alamat_pasangan_desa_kelurahan, kec: pk.alamat_pasangan_kecamatan, kab: pk.alamat_pasangan_kabupaten,
            },
      },
    });
  }
  related.forEach((r) => {
    const w = withFallback(r);
    list.push({
      value: `PIHAK:${r.id}`,
      label: r.nama,
      data: {
        nama: r.nama,
        nik: r.nik,
        hubungan: hubunganPemilik(r.hubungan),
        tempatLahir: r.tempat_lahir,
        tanggalLahir: r.tanggal_lahir,
        alamat: r.alamat_sama_debitur
          ? debitur
          : { jalan: w.alamat_jalan, rt: w.alamat_rt, rw: w.alamat_rw, desa: w.alamat_desa_kelurahan, kec: w.alamat_kecamatan, kab: w.alamat_kabupaten },
      },
    });
  });
  list.push({ value: "SENDIRI", label: "Isi sendiri", data: null });
  // nama kembar diberi keterangan supaya tidak tertukar
  const hitung = new Map();
  list.forEach((o) => hitung.set(o.label, (hitung.get(o.label) || 0) + 1));
  return list.map((o) =>
    hitung.get(o.label) > 1 && o.data
      ? { ...o, label: `${o.label} (${o.value === "DEBITUR" ? "debitur" : o.value === "PASANGAN" ? "pasangan" : "pihak ketiga"})` }
      : o,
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
        const d = o.data;
        const hasil = {
          nama_pemilik: d.nama || "",
          nomor_ktp_pemilik: d.nik || "",
          hubungan_dengan_debitur: d.hubungan || "",
          alamat_pemilik: composeAlamat(d.alamat),
          ...alamatDari(d.alamat),
          tempat_lahir_pemilik: d.tempatLahir || merged.tempat_lahir_pemilik || "",
          tanggal_lahir_pemilik: d.tanggalLahir || merged.tanggal_lahir_pemilik || "",
        };
        if (d.pasangan) {
          Object.assign(hasil, {
            nama_pasangan_pemilik: d.pasangan.nama || "",
            nik_pasangan_pemilik: d.pasangan.nik || "",
            tempat_lahir_pasangan_pemilik: d.pasangan.tempatLahir || "",
            tanggal_lahir_pasangan_pemilik: d.pasangan.tanggalLahir || "",
            alamat_pasangan_pemilik: d.pasangan.alamat || "",
          });
        }
        return hasil;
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
    const master = {};
    MASTER_KEYS.forEach((k) => {
      master[k] = patch[k] ?? null;
    });
    master.nomor_identitas = patch.nomor_identitas || master.nomor_sertifikat || master.nomor_bpkb || null;
    const pa = {};
    PK_KEYS.forEach((k) => {
      pa[k] = patch[k] ?? null;
    });
    KEY_TANGGAL.forEach((k) => {
      if (!pa[k]) pa[k] = null;
    });
    if (rinci(pa)) {
      pa.alamat_pemilik =
        composeAlamat({
          jalan: pa.pemilik_alamat_jalan,
          rt: pa.pemilik_alamat_rt,
          rw: pa.pemilik_alamat_rw,
          desa: pa.pemilik_alamat_desa,
          kec: pa.pemilik_alamat_kecamatan,
          kab: pa.pemilik_alamat_kabupaten,
        }) || null;
    }
    await saveAgunan(pk.id, pkAgunan?.id, master, pa);
    await reload(["agunan"]);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">
          Urutan agunan: Utama lebih dulu, lalu Moral Obligasi, sesuai urutan input. Jenis pengikatan dihitung otomatis dari
          jenis agunan, jenis kredit, dan limit.
        </p>
        {canEdit ? (
          <AddButton onClick={() => setDrafts((d) => [...d, `n${Date.now()}`])}>Tambah agunan</AddButton>
        ) : null}
      </div>

      {adaMoral ? (
        <FormSection
          title="Nomor BAST Moral Obligasi"
          subtitle="Dipakai untuk BAST moral agunan pada proses assesoir PK."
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
            banner={<CatatanBanner text={flat.catatan} />}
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
