/* Aturan data agunan dan pemiliknya, dipakai formulir agunan serta import dan export Excel. */

import { HUBUNGAN_ALAMAT_RINCI, hubunganPemilik, titleCase } from "./pkData";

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

export const isSert = (v) => v.jenis_agunan === "SHM" || v.jenis_agunan === "SHM_NIB";
export const isBpkb = (v) => v.jenis_agunan === "BPKB";
export const isLainnya = (v) => v.jenis_agunan === "LAINNYA";
export const rinci = (v) =>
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
export const perluDataPemilik = (v) => v.peran_agunan === "UTAMA" && bukanDebitur(v);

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

export function ownerOptions(pk, related) {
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

/** Isian pemilik dari pilihan ownerOptions (debitur, pasangan, atau pihak ketiga). */
export function isiDariPemilik(d, merged = {}) {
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
}

/** Pisahkan isian agunan menjadi data master (tabel agunan) dan data di PK (tabel pk_agunan). */
export function susunSimpanAgunan(patch) {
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
  return { master, pa };
}
