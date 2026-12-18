"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  Database,
  Eye,
  FileDown,
  FolderOpen,
  Loader2,
  PencilLine,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  X,
} from "lucide-react";

import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { UNIT_UUID } from "@/app/admin/pk/constants/pkConstants";

import PkPickerModal, { PK_KOLOM_PICKER } from "./PkPickerModal";

/* ------------------------------------------------------------
 * BAST MORAL — mengikuti template Word
 * "Berita Acara Serah Terima Dokumen Tambahan" (A4, Arial 10 pt,
 * margin 1 inci). Pihak Pertama bisa 1 s.d. 4 penandatangan.
 * Isian manual atau dari Database PK (agunan Moral Obligation).
 * ------------------------------------------------------------ */

const PAPER_PX = 794; // lebar A4 (210 mm) pada 96 dpi
const PAGE_PX = 1122.5; // tinggi A4 (297 mm) pada 96 dpi
const PAD_PX = 96; // margin kertas 1 inci, sama seperti template Word
const NOMOR_PREFIX = "NRF.R02.JBI.UM.JKK/";
const MAKS_PIHAK = 4;

const STATUS_PILIHAN = [
  { value: "istri", label: "Istri", tanda: "Pasangan" },
  { value: "suami", label: "Suami", tanda: "Pasangan" },
  { value: "istri/suami", label: "Istri / Suami", tanda: "Pasangan" },
  { value: "anak", label: "Anak", tanda: "Anak" },
  { value: "menantu", label: "Menantu", tanda: "Menantu" },
  { value: "orang tua", label: "Orang Tua", tanda: "Orang Tua" },
  { value: "debitur", label: "Debitur", tanda: "Debitur", tanpaSufiks: true },
  {
    value: "pasangan debitur",
    label: "Pasangan Debitur",
    tanda: "Pasangan Debitur",
    tanpaSufiks: true,
  },
  { value: "lainnya", label: "Lainnya (isi sendiri)", tanda: "" },
];

/* ---------------------------- pembantu ---------------------------- */

const uid = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const cx = (...kelas) => kelas.filter(Boolean).join(" ");

const todayLocal = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 10);
};

const titleCase = (value = "") =>
  String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])(\p{L})/gu,
      (_, pemisah, huruf) => `${pemisah}${huruf.toLocaleUpperCase("id-ID")}`,
    );

const upper = (value = "") => String(value || "").toLocaleUpperCase("id-ID");

const normal = (value = "") =>
  String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(/\s+/g, " ")
    .trim();

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function pecahTanggal(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return { y, m, d, date: new Date(y, m - 1, d) };
}

/* "Rabu, tanggal 7 Oktober 2026" */
function formatHariTanggal(value) {
  const t = pecahTanggal(value);
  if (!t) return "........, tanggal .... ........ ......";
  return `${HARI[t.date.getDay()]}, tanggal ${t.d} ${BULAN[t.m - 1]} ${t.y}`;
}

/* "7 Oktober 2026" */
function formatTanggalPanjang(value) {
  const t = pecahTanggal(value);
  return t ? `${t.d} ${BULAN[t.m - 1]} ${t.y}` : "........";
}

/* "13/07/1990" */
function formatTanggalPendek(value) {
  const t = pecahTanggal(value);
  return t
    ? `${String(t.d).padStart(2, "0")}/${String(t.m).padStart(2, "0")}/${t.y}`
    : "";
}

const padNomor = (value) => {
  const v = String(value ?? "").trim();
  return /^\d+$/.test(v) && v.length < 4 ? v.padStart(4, "0") : v;
};

/* Jalan ..., RT/RW 009/002, Desa ..., Kec. ..., Kab. ...
 * Bila jalan kosong, dimulai dari Desa. */
function alamatText(p = {}) {
  const jalan = String(p.jalan || "")
    .replace(/^\s*(jalan|jln\.?|jl\.?)\s+/i, "")
    .trim();
  const rt = String(p.rt || "").trim();
  const rw = String(p.rw || "").trim();
  const rtRw = rt || rw ? `RT/RW ${rt || "-"}/${rw || "-"}` : "";
  const bagian = [
    jalan ? `Jalan ${jalan}` : "",
    rtRw,
    String(p.desa || "").trim() ? `Desa ${String(p.desa).trim()}` : "",
    String(p.kecamatan || "").trim() ? `Kec. ${String(p.kecamatan).trim()}` : "",
    String(p.kabupaten || "").trim() ? `Kab. ${String(p.kabupaten).trim()}` : "",
  ].filter(Boolean);
  return bagian.length ? bagian.join(", ") : "-";
}

const alamatKosong = () => ({
  jalan: "",
  rt: "",
  rw: "",
  desa: "",
  kecamatan: "",
  kabupaten: "",
});

const pihakBaru = (status = "pemilik") => ({
  id: uid(),
  status, // "pemilik" untuk Pihak Pertama utama; lainnya = persetujuan
  statusCustom: "",
  nama: "",
  nik: "",
  ...alamatKosong(),
});

const dokumenBaru = () => ({
  id: uid(),
  jenis: "SHM",
  noDokumen: "",
  tanggalTerbit: "",
  namaKepemilikan: "",
  objek: "Tanah Kebun",
  hubungan: "",
});

const statusKalimat = (p) =>
  p.status === "lainnya"
    ? normal(p.statusCustom) || "pihak terkait"
    : p.status;

const statusTanda = (p) => {
  if (p.status === "lainnya") return titleCase(p.statusCustom) || "Pihak Terkait";
  return STATUS_PILIHAN.find((s) => s.value === p.status)?.tanda || "Pihak Terkait";
};

/* Tulisan di atas nama penandatangan: "Pasangan PIHAK PERTAMA", tetapi
 * debitur dan pasangan debitur tetap ditulis apa adanya. */
const labelTtd = (p) => {
  const pilihan = STATUS_PILIHAN.find((s) => s.value === p.status);
  return pilihan?.tanpaSufiks
    ? pilihan.tanda
    : `${statusTanda(p)} PIHAK PERTAMA`;
};

/* "istri, debitur, dan pasangan debitur" */
function gabungStatus(daftar) {
  const kata = daftar.map(statusKalimat);
  if (kata.length <= 1) return kata[0] || "";
  if (kata.length === 2) return `${kata[0]} dan ${kata[1]}`;
  return `${kata.slice(0, -1).join(", ")}, dan ${kata[kata.length - 1]}`;
}

/* Pasangan Pihak Pertama: "istri" bila Pihak Pertama laki-laki, "suami"
 * bila perempuan, "istri/suami" bila belum diketahui. */
const statusPasangan = (jk) =>
  jk === "L" ? "istri" : jk === "P" ? "suami" : "istri/suami";

const adalahOrangTua = (teks) =>
  /orang tua|ayah|ibu|bapak|mertua|papa|mama/i.test(String(teks || ""));

function jkDariHubungan(teks) {
  const v = String(teks || "").toLowerCase();
  if (/ayah|bapak|papa|suami|laki/.test(v)) return "L";
  if (/ibu|mama|istri|perempuan|wanita/.test(v)) return "P";
  return "";
}

/* Urutan tanda tangan: pemilik, istri/suami, debitur, pasangan debitur,
 * lainnya. Urutan di dalam kelompok yang sama tidak berubah. */
const peringkatPihak = (p) => {
  if (p.status === "pemilik") return 0;
  if (["istri", "suami", "istri/suami"].includes(p.status)) return 1;
  if (p.status === "debitur") return 2;
  if (p.status === "pasangan debitur") return 3;
  return 4;
};
const urutkanPihak = (daftar) =>
  [...daftar].sort((a, b) => peringkatPihak(a) - peringkatPihak(b));

const namaUnitKerja = (kode) =>
  kode === "JKK1"
    ? "Jambi Kuamang Kuning unit 1"
    : kode === "JKK2"
      ? "Jambi Kuamang Kuning unit 2"
      : "Jambi Kuamang Kuning";

function namaBerkas(namaDebitur) {
  const bersih = titleCase(namaDebitur || "")
    .replace(/[^\p{L}\p{N} ._-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return bersih ? `BAST Moral (${bersih}).pdf` : "BAST Moral.pdf";
}

/* --------------------- data dari Database PK --------------------- */

const MORAL_KOLOM = `
  ${PK_KOLOM_PICKER},
  nomor_bast_moral, jenis_kelamin,
  pk_agunan!inner (
    id, jenis_agunan, nama_pemilik, nomor_ktp_pemilik, hubungan_dengan_debitur,
    nomor_sertifikat, nomor_bpkb, tanggal_terbit_sertifikat, peran_agunan,
    pemilik_alamat_jalan, pemilik_alamat_rt, pemilik_alamat_rw,
    pemilik_alamat_desa, pemilik_alamat_kecamatan, pemilik_alamat_kabupaten,
    agunan:agunan_id (tipe_agunan)
  )
`;

const moralDari = (pk) =>
  (pk?.pk_agunan || []).filter((a) => a?.peran_agunan === "MORAL_OBLIGATION");

const filterMoral = (query) =>
  query.eq("pk_agunan.peran_agunan", "MORAL_OBLIGATION");

function infoMoral(pk) {
  const daftar = moralDari(pk);
  const pertama = daftar[0];
  return `Moral: ${titleCase(pertama?.nama_pemilik || "-")} (${titleCase(
    pertama?.hubungan_dengan_debitur || "-",
  )})${daftar.length > 1 ? ` + ${daftar.length - 1} agunan lain` : ""}`;
}

function hubunganDari(text) {
  const v = String(text || "").toLowerCase();
  if (/^(istri|suami|pasangan|spouse)$/.test(v.trim())) return "PASANGAN";
  if (/mertua|(orang tua|ayah|ibu|bapak).*(pasangan|istri|suami|spouse)/.test(v))
    return "ORANG_TUA_PASANGAN";
  if (/orang tua|ayah|ibu|bapak/.test(v)) return "ORANG_TUA";
  return "LAINNYA";
}

function jenisDokumenDari(jenis) {
  if (jenis === "SHM_NIB") return "SHM NIB";
  if (jenis === "BPKB") return "BPKB";
  if (jenis === "LAINNYA") return "Lainnya";
  return "SHM";
}

function formDariPk(pk) {
  const moral = moralDari(pk);
  const pertama = moral[0] || {};
  const hubungan = hubunganDari(pertama.hubungan_dengan_debitur);
  const milik = moral.filter(
    (a) => normal(a.nama_pemilik) === normal(pertama.nama_pemilik),
  );
  const pemilikLain = new Set(
    moral
      .map((a) => normal(a.nama_pemilik))
      .filter((n) => n && n !== normal(pertama.nama_pemilik)),
  ).size;

  const alamatDebitur = {
    jalan: titleCase(pk.alamat_jalan),
    rt: String(pk.rt || "").trim(),
    rw: String(pk.rw || "").trim(),
    desa: titleCase(pk.alamat_desa_kelurahan),
    kecamatan: titleCase(pk.alamat_kecamatan),
    kabupaten: titleCase(pk.alamat_kabupaten),
  };

  const alamatPasangan = pk.alamat_pasangan_sama_debitur
    ? alamatDebitur
    : {
        jalan: titleCase(pk.alamat_pasangan_jalan),
        rt: String(pk.alamat_pasangan_rt || "").trim(),
        rw: String(pk.alamat_pasangan_rw || "").trim(),
        desa: titleCase(pk.alamat_pasangan_desa_kelurahan),
        kecamatan: titleCase(pk.alamat_pasangan_kecamatan),
        kabupaten: titleCase(pk.alamat_pasangan_kabupaten),
      };

  const alamatPemilik = {
    jalan: titleCase(pertama.pemilik_alamat_jalan),
    rt: String(pertama.pemilik_alamat_rt || "").trim(),
    rw: String(pertama.pemilik_alamat_rw || "").trim(),
    desa: titleCase(pertama.pemilik_alamat_desa),
    kecamatan: titleCase(pertama.pemilik_alamat_kecamatan),
    kabupaten: titleCase(pertama.pemilik_alamat_kabupaten),
  };
  const pemilikAdaAlamat = Object.values(alamatPemilik).some(Boolean);

  const debitur = {
    nama: upper(pk.nama_debitur),
    nik: String(pk.nomor_ktp || ""),
    alamat: alamatDebitur,
  };
  const pasangan = pk.nama_pasangan
    ? {
        nama: upper(pk.nama_pasangan),
        nik: String(pk.nik_pasangan || ""),
        alamat: alamatPasangan,
      }
    : null;

  const pemilikSendiri = hubungan === "PASANGAN";
  const pemilik = {
    ...pihakBaru("pemilik"),
    nama: upper(pertama.nama_pemilik || (pemilikSendiri ? pasangan?.nama : "")),
    nik: String(
      pertama.nomor_ktp_pemilik || (pemilikSendiri ? pasangan?.nik : "") || "",
    ),
    ...(pemilikAdaAlamat
      ? alamatPemilik
      : pemilikSendiri
        ? alamatDebitur
        : alamatKosong()),
  };

  const orang = (status, data) => ({
    ...pihakBaru(status),
    nama: data.nama,
    nik: data.nik,
    ...data.alamat,
  });

  const jkDebitur = !pk.jenis_kelamin
    ? ""
    : /perempuan|wanita|^p$/i.test(String(pk.jenis_kelamin))
      ? "P"
      : "L";
  const jkPemilik =
    jkDariHubungan(pertama.hubungan_dengan_debitur) ||
    (hubungan === "PASANGAN" && jkDebitur ? (jkDebitur === "L" ? "P" : "L") : "");

  const persetujuan = [];
  if (hubungan === "PASANGAN") {
    persetujuan.push(orang(statusPasangan(jkPemilik), debitur));
  } else if (hubungan === "ORANG_TUA" || hubungan === "ORANG_TUA_PASANGAN") {
    // Debitur tetap debitur, pasangan debitur tetap pasangan debitur.
    persetujuan.push(orang("debitur", debitur));
    if (pasangan) persetujuan.push(orang("pasangan debitur", pasangan));
  }

  const dokumen = (milik.length ? milik : moral).map((a) => ({
    id: uid(),
    jenis: jenisDokumenDari(a.jenis_agunan),
    noDokumen:
      (a.jenis_agunan === "BPKB" ? a.nomor_bpkb : a.nomor_sertifikat) || "",
    tanggalTerbit: a.tanggal_terbit_sertifikat || "",
    namaKepemilikan: upper(a.nama_pemilik),
    objek: a.agunan?.tipe_agunan || "",
    hubungan: upper(a.hubungan_dengan_debitur),
  }));

  return {
    hubungan,
    hubunganTeks: String(pertama.hubungan_dengan_debitur || ""),
    jkPemilik,
    pihak: urutkanPihak([pemilik, ...persetujuan]).slice(0, MAKS_PIHAK),
    dokumen: dokumen.length ? dokumen : [dokumenBaru()],
    kredit: {
      nama: upper(pk.nama_debitur),
      nomorPk: pk.nomor_pk || "",
      tanggalPk: pk.tanggal_pk || "",
    },
    nomorBastMoral: pk.nomor_bast_moral || "",
    tanggal: pk.tanggal_pk || "",
    pemilikLain,
  };
}

/* ---------- orang terkait di PK: bisa dipilih jadi penandatangan ---------- */

const alamatDebiturDari = (pk) => ({
  jalan: titleCase(pk.alamat_jalan),
  rt: String(pk.rt || "").trim(),
  rw: String(pk.rw || "").trim(),
  desa: titleCase(pk.alamat_desa_kelurahan),
  kecamatan: titleCase(pk.alamat_kecamatan),
  kabupaten: titleCase(pk.alamat_kabupaten),
});

const alamatPasanganDari = (pk) =>
  pk.alamat_pasangan_sama_debitur
    ? alamatDebiturDari(pk)
    : {
        jalan: titleCase(pk.alamat_pasangan_jalan),
        rt: String(pk.alamat_pasangan_rt || "").trim(),
        rw: String(pk.alamat_pasangan_rw || "").trim(),
        desa: titleCase(pk.alamat_pasangan_desa_kelurahan),
        kecamatan: titleCase(pk.alamat_pasangan_kecamatan),
        kabupaten: titleCase(pk.alamat_pasangan_kabupaten),
      };

const adaIsi = (alamat) => Object.values(alamat).some(Boolean);

const KANDIDAT_KOLOM = `
  id, nama_debitur, nomor_ktp, alamat_jalan, rt, rw, alamat_desa_kelurahan,
  alamat_kecamatan, alamat_kabupaten, nama_pasangan, nik_pasangan,
  jenis_kelamin, jenis_kelamin_pasangan, alamat_pasangan_sama_debitur, alamat_pasangan_jalan, alamat_pasangan_rt,
  alamat_pasangan_rw, alamat_pasangan_desa_kelurahan,
  alamat_pasangan_kecamatan, alamat_pasangan_kabupaten,
  pk_agunan (
    id, nama_pemilik, nomor_ktp_pemilik, hubungan_dengan_debitur,
    pemilik_alamat_jalan, pemilik_alamat_rt, pemilik_alamat_rw,
    pemilik_alamat_desa, pemilik_alamat_kecamatan, pemilik_alamat_kabupaten
  ),
  pk_related_party (
    id, nama, nik, hubungan, alamat_sama_debitur,
    alamat_jalan, alamat_rt, alamat_rw, alamat_desa_kelurahan,
    alamat_kecamatan, alamat_kabupaten,
    street, rt, rw, village, district, regency
  )
`;

/* Debitur, pasangan, pemilik agunan, dan pihak ketiga dari satu PK.
 * Orang yang sama (nama sama) digabung menjadi satu pilihan. */
function kandidatDari(pk) {
  if (!pk) return [];
  const daftar = [];
  const debitur = alamatDebiturDari(pk);
  const pasangan = alamatPasanganDari(pk);

  const jkDari = (v) =>
    !v ? "" : /perempuan|wanita|^p$/i.test(String(v)) ? "P" : "L";
  const jkDebitur = jkDari(pk.jenis_kelamin);
  const jkPasangan =
    jkDari(pk.jenis_kelamin_pasangan) ||
    (jkDebitur ? (jkDebitur === "L" ? "P" : "L") : "");

  const tambah = (tipe, label, hub, nama, nik, alamat, jk = "") => {
    const n = normal(nama);
    if (!n) return;
    const ada = daftar.find((c) => normal(c.nama) === n);
    if (ada) {
      if (!ada.label.includes(label)) ada.label += ` · ${label}`;
      if (!ada.tipe.includes(tipe)) ada.tipe.push(tipe);
      if (!ada.nik && nik) ada.nik = String(nik);
      if (!ada.hub && hub) ada.hub = hub;
      if (!ada.jk && jk) ada.jk = jk;
      if (!adaIsi(ada.alamat) && adaIsi(alamat)) ada.alamat = alamat;
      return;
    }
    daftar.push({
      key: uid(),
      tipe: [tipe],
      label,
      hub: hub || "",
      nama: upper(nama),
      nik: String(nik || ""),
      alamat,
      jk: jk || jkDariHubungan(hub),
    });
  };

  tambah("debitur", "Debitur", "", pk.nama_debitur, pk.nomor_ktp, debitur, jkDebitur);
  tambah(
    "pasangan",
    "Pasangan debitur",
    "",
    pk.nama_pasangan,
    pk.nik_pasangan,
    pasangan,
    jkPasangan,
  );

  (pk.pk_agunan || []).forEach((a) => {
    const pemilik = {
      jalan: titleCase(a.pemilik_alamat_jalan),
      rt: String(a.pemilik_alamat_rt || "").trim(),
      rw: String(a.pemilik_alamat_rw || "").trim(),
      desa: titleCase(a.pemilik_alamat_desa),
      kecamatan: titleCase(a.pemilik_alamat_kecamatan),
      kabupaten: titleCase(a.pemilik_alamat_kabupaten),
    };
    const alamat =
      adaIsi(pemilik) || hubunganDari(a.hubungan_dengan_debitur) !== "PASANGAN"
        ? pemilik
        : pasangan;
    tambah(
      "pemilik",
      `Pemilik agunan${
        a.hubungan_dengan_debitur
          ? ` (${titleCase(a.hubungan_dengan_debitur)})`
          : ""
      }`,
      a.hubungan_dengan_debitur,
      a.nama_pemilik,
      a.nomor_ktp_pemilik,
      alamat,
    );
  });

  (pk.pk_related_party || []).forEach((r) => {
    const sendiri = {
      jalan: titleCase(r.alamat_jalan || r.street),
      rt: String(r.alamat_rt || r.rt || "").trim(),
      rw: String(r.alamat_rw || r.rw || "").trim(),
      desa: titleCase(r.alamat_desa_kelurahan || r.village),
      kecamatan: titleCase(r.alamat_kecamatan || r.district),
      kabupaten: titleCase(r.alamat_kabupaten || r.regency),
    };
    tambah(
      "pihak3",
      `Pihak ketiga${r.hubungan ? ` (${titleCase(r.hubungan)})` : ""}`,
      r.hubungan,
      r.nama,
      r.nik,
      r.alamat_sama_debitur && !adaIsi(sendiri) ? debitur : sendiri,
    );
  });

  return daftar;
}

/* Perkiraan hubungan terhadap Pihak Pertama (pemilik dokumen). Bisa diubah.
 * info = { hubungan, teks, jk } milik Pihak Pertama. */
function tebakStatus(c, info) {
  if (c.tipe.includes("debitur")) {
    // Pemilik = pasangan debitur: debitur adalah pasangan Pihak Pertama.
    if (info.hubungan === "PASANGAN") return { status: statusPasangan(info.jk) };
    return { status: "debitur" };
  }
  if (c.tipe.includes("pasangan")) return { status: "pasangan debitur" };
  // Sesama orang tua (ayah dan ibu, mertua, dst.): pasangan Pihak Pertama.
  if (adalahOrangTua(c.hub) && adalahOrangTua(info.teks))
    return { status: statusPasangan(info.jk) };
  return { status: "lainnya", statusCustom: titleCase(c.hub) || "Pihak Terkait" };
}

/* ------------------------- dokumen (kertas) ------------------------- */

const BastMoralDocument = memo(function BastMoralDocument({ data }) {
  const { nomorSurat, tanggal, pihak, pihak2, dokumen, kredit } = data;
  const utama = pihak[0];
  const lain = pihak.slice(1);
  /* Susunan tanda tangan: tiap kolom = satu pasangan (orang di atas,
   * pasangannya di bawah). Kolom 1 = Pihak Pertama + pasangannya, kolom 2 =
   * debitur + pasangan debitur, sisanya berpasangan dua-dua. */
  const kolomPihak = (() => {
    const pakai = new Set();
    const hasil = [];
    const ambil = (p) => {
      if (p && !pakai.has(p.id)) {
        pakai.add(p.id);
        return p;
      }
      return null;
    };
    const tambah = (...arr) => {
      const k = arr.filter(Boolean);
      if (k.length) hasil.push(k);
    };
    const utama = ambil(pihak[0]);
    tambah(
      utama,
      ambil(
        pihak.find(
          (p) =>
            !pakai.has(p.id) &&
            ["istri", "suami", "istri/suami"].includes(p.status)
        )
      )
    );
    tambah(
      ambil(pihak.find((p) => !pakai.has(p.id) && p.status === "debitur")),
      ambil(
        pihak.find((p) => !pakai.has(p.id) && p.status === "pasangan debitur")
      )
    );
    const sisa = pihak.filter((p) => !pakai.has(p.id));
    for (let i = 0; i < sisa.length; i += 2) tambah(sisa[i], sisa[i + 1]);
    return hasil;
  })();
  const kolomTtd = Math.max(1, kolomPihak.length);

  const identitas = ({ nama, nilai2, label2, alamat }) => (
    <table className="bm-id">
      <tbody>
        <tr>
          <td>Nama</td>
          <td>:</td>
          <td>
            <b>{nama || "........"}</b>
          </td>
        </tr>
        <tr>
          <td>{label2}</td>
          <td>:</td>
          <td>{nilai2 || "........"}</td>
        </tr>
        <tr>
          <td>Alamat</td>
          <td>:</td>
          <td>{alamat}</td>
        </tr>
      </tbody>
    </table>
  );

  return (
    <article className="bm-document">
      <div className="bm-blok bm-judul">
        <h1>BERITA ACARA SERAH TERIMA DOKUMEN TAMBAHAN</h1>
        <p>{nomorSurat}</p>
      </div>

      <div className="bm-blok" data-ikut="1">
        Pada hari ini {formatHariTanggal(tanggal)} telah dilakukan serah
        terima Dokumen dari:
      </div>

      {pihak.map((p, i) => {
        const terakhir = i === pihak.length - 1;
        return (
          <div className="bm-blok bm-kecil" key={p.id}>
            {i === 1 && (
              <p className="bm-lead">
                Dalam hal ini telah memperoleh persetujuan dari{" "}
                {gabungStatus(lain)}, yaitu:
              </p>
            )}
            {identitas({
              nama: upper(p.nama),
              nilai2: p.nik,
              label2: "Nomor KTP",
              alamat: alamatText(p),
            })}
            {terakhir && (
              <p className="bm-lead">
                untuk selanjutnya disebut sebagai <b>PIHAK PERTAMA</b>
              </p>
            )}
          </div>
        );
      })}

      <div className="bm-blok bm-kecil">
        <p className="bm-lead">Kepada</p>
        <table className="bm-id">
          <tbody>
            <tr>
              <td>Nama</td>
              <td>:</td>
              <td>
                <b>{upper(pihak2.nama) || "........"}</b>
              </td>
            </tr>
            <tr>
              <td>NIP</td>
              <td>:</td>
              <td>{pihak2.nip || "........"}</td>
            </tr>
            <tr>
              <td>Jabatan</td>
              <td>:</td>
              <td>{pihak2.jabatan || "........"}</td>
            </tr>
            <tr>
              <td>Unit Kerja</td>
              <td>:</td>
              <td>{pihak2.unitKerja}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="bm-blok bm-rata" data-ikut="1">
        dalam hal ini bertindak untuk dan atas nama PT Bank Mandiri (Persero)
        Tbk, untuk selanjutnya disebut sebagai <b>PIHAK KEDUA.</b> Dokumen
        tersebut adalah sebagai berikut:
      </div>

      <table className="bm-tabel">
        <colgroup>
          <col style={{ width: "12%" }} />
          <col style={{ width: "13%" }} />
          <col style={{ width: "15%" }} />
          <col style={{ width: "22%" }} />
          <col style={{ width: "17%" }} />
          <col style={{ width: "21%" }} />
        </colgroup>
        <thead>
          <tr>
            <th>Jenis Dokumen</th>
            <th>No Dokumen</th>
            <th>Tanggal Terbit</th>
            <th>Nama Kepemilikan</th>
            <th>Objek Dokumen</th>
            <th>Hubungan Pemilik Dengan Debitur</th>
          </tr>
        </thead>
        <tbody>
          {dokumen.map((d) => (
            <tr key={d.id}>
              <td>{upper(d.jenis)}</td>
              <td>{d.noDokumen}</td>
              <td>{formatTanggalPendek(d.tanggalTerbit)}</td>
              <td>{upper(d.namaKepemilikan)}</td>
              <td>{d.objek}</td>
              <td>{upper(d.hubungan)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="bm-blok bm-rata" data-ikut="1">
        Sehubungan dengan serah terima Dokumen PIHAK PERTAMA dan PIHAK KEDUA
        menyatakan tunduk dan setuju terhadap ketentuan dibawah ini:
      </div>

      {[
        "Bahwa PIHAK PERTAMA merupakan pemilik yang sah dari objek sesuai Dokumen yang tercantum di atas.",
        `Bahwa penyerahan Dokumen ini dilakukan sehubungan dengan fasilitas kredit yang diterima oleh ${
          upper(kredit.nama) || "........"
        } sesuai Perjanjian Kredit No: ${
          kredit.nomorPk || "........"
        } tanggal ${formatTanggalPanjang(kredit.tanggalPk)} dari Bank Mandiri.`,
        "Bahwa sehubungan dengan penyerahan Dokumen tersebut, PIHAK PERTAMA dengan ini memberikan kuasa dan kewenangan sepenuhnya kepada PIHAK KEDUA untuk dan atas nama PIHAK PERTAMA melakukan tindakan yang diperlukan oleh PIHAK KEDUA untuk mengamankan kepentingan PIHAK KEDUA sehubungan dengan pemenuhan kewajiban pelunasan fasilitas kredit yang diterima oleh Debitur.",
        "Bahwa PIHAK PERTAMA dengan ini membebaskan PIHAK KEDUA dari segala risiko ataupun kerugian yang timbul akibat dari tuntutan pihak ketiga lainnya sehubungan dengan pemberian kuasa dan kewenangan dari PIHAK PERTAMA kepada PIHAK KEDUA.",
        "Bahwa pemberian kuasa sesuai butir 3 di atas diberikan dengan Hak Substitusi dan tidak dapat ditarik kembali, diubah, dan/atau tidak akan berakhir dikarenakan sebab-sebab yang tercantum dalam pasal 1813, 1814, dan 1816 Kitab Undang-Undang Hukum Perdata atau dikarenakan sebab apapun juga tanpa persetujuan tertulis terlebih dahulu dari PIHAK KEDUA.",
        "Bahwa PIHAK PERTAMA telah mengetahui dan memahami atas segala risiko yang akan terjadi terkait dengan penyerahan objek sesuai Dokumen tersebut diatas dan dokumen ini tidak akan ditarik oleh PIHAK PERTAMA sampai dengan fasilitas kredit yang diterima oleh Debitur sesuai Perjanjian Kredit telah lunas atau dinyatakan lunas oleh PIHAK KEDUA.",
      ].map((teks, i) => (
        <div className="bm-blok bm-butir" key={i}>
          <span>{i + 1}.</span>
          <span>{teks}</span>
        </div>
      ))}

      <div className="bm-blok bm-akhir">
        <p className="bm-rata">
          Demikian Berita Acara Serah Terima Dokumen ini dibuat dengan
          sebenarnya dan akan berakhir setelah adanya pemberitahuan dari PIHAK
          KEDUA yang menyatakan bahwa seluruh kewajiban Debitur sehubungan
          dengan Perjanjian Kredit tersebut di atas berakhir/dinyatakan
          selesai/lunas.
        </p>

        <div
          className="bm-ttd"
          style={{
            gridTemplateColumns:
              kolomTtd >= 3 ? "450px 1fr" : kolomTtd === 2 ? "400px 1fr" : "300px 1fr",
          }}
        >
          <div
            className="bm-ttd-kiri"
            style={{ gridTemplateColumns: `repeat(${kolomTtd}, 1fr)` }}
          >
            {kolomPihak.map((kol, c) =>
              kol.map((p, r) => (
                <div
                  className="bm-ttd-sel"
                  key={p.id}
                  style={{ gridColumn: c + 1, gridRow: r + 1 }}
                >
                  <div className="bm-ttd-kepala">
                    {p === pihak[0] ? (
                      <b>PIHAK PERTAMA</b>
                    ) : (
                      <>
                        <span>Menyetujui</span>
                        <b>{labelTtd(p)}</b>
                      </>
                    )}
                  </div>
                  <div className="bm-ttd-ruang" />
                  <b className="bm-ttd-nama">{upper(p.nama) || "........"}</b>
                </div>
              ))
            )}
          </div>

          <div className="bm-ttd-sel">
            <div className="bm-ttd-kepala">
              <b>PIHAK KEDUA</b>
            </div>
            <div className="bm-ttd-ruang" />
            <b className="bm-ttd-nama bm-garis">
              {upper(pihak2.nama) || "........"}
            </b>
            <span>{pihak2.jabatan}</span>
          </div>
        </div>
      </div>
    </article>
  );
});

/* ---------------- pembagian halaman (preview & PDF) ---------------- */

/* Mengukur kertas satu-alur lalu membaginya menjadi halaman A4 dengan
 * margin 1 inci. Blok (paragraf, identitas, baris tabel, tanda tangan)
 * tidak dipotong di tengah; blok yang tidak muat pindah utuh ke halaman
 * berikutnya. Blok bertanda data-ikut menempel dengan blok sesudahnya.
 * Halaman kosong tidak dibuat. */
function hitungPotongan(kertas, skala = 1) {
  const atas = kertas.getBoundingClientRect().top;
  const blok = [...kertas.querySelectorAll(".bm-blok, .bm-tabel tbody tr")].map(
    (el) => {
      const r = el.getBoundingClientRect();
      const kepala =
        el.tagName === "TR" && el.parentElement.firstElementChild === el
          ? el.closest("table")?.querySelector("thead")
          : null;
      const top = kepala ? kepala.getBoundingClientRect().top : r.top;
      return {
        top: (top - atas) / skala,
        bottom: (r.bottom - atas) / skala,
        ikut: el.hasAttribute("data-ikut"),
      };
    },
  );

  for (let i = blok.length - 2; i >= 0; i -= 1) {
    if (blok[i].ikut) blok[i].bottom = Math.max(blok[i].bottom, blok[i + 1].bottom);
  }

  const dasar = blok.reduce((m, b) => Math.max(m, b.bottom), 0);
  const halaman = [];
  let y0 = 0;

  while (y0 < dasar - 1 && halaman.length < 30) {
    const pertama = halaman.length === 0;
    const kapasitas = pertama ? PAGE_PX - PAD_PX : PAGE_PX - 2 * PAD_PX;
    let y1 = y0 + kapasitas;

    if (y1 >= dasar) {
      y1 = dasar;
    } else {
      const menabrak = blok.filter(
        (b) => b.top < y1 && b.bottom > y1 && b.top > y0 + 40,
      );
      if (menabrak.length) y1 = Math.min(...menabrak.map((b) => b.top));
    }

    halaman.push({ y0, y1, tujuan: pertama ? 0 : PAD_PX });
    y0 = y1;
  }

  return halaman.length ? halaman : [{ y0: 0, y1: PAGE_PX, tujuan: 0 }];
}

async function buatPdf(kertas, namaFile) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas-pro"),
    import("jspdf"),
  ]);

  if (document.fonts?.ready) await document.fonts.ready;

  const potongan = hitungPotongan(kertas);
  const canvas = await html2canvas(kertas, {
    scale: 3,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    scrollX: 0,
    scrollY: 0,
    windowWidth: PAPER_PX,
    windowHeight: 1123,
  });

  const f = canvas.width / kertas.getBoundingClientRect().width;
  const lebar = canvas.width;
  const tinggi = Math.round((lebar * 297) / 210);
  const pdf = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: "portrait",
    compress: true,
  });

  potongan.forEach((p, index) => {
    const halaman = document.createElement("canvas");
    halaman.width = lebar;
    halaman.height = tinggi;
    const ctx = halaman.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, lebar, tinggi);
    const sy = Math.round(p.y0 * f);
    const sh = Math.max(1, Math.round((p.y1 - p.y0) * f));
    ctx.drawImage(
      canvas,
      0,
      sy,
      lebar,
      sh,
      0,
      Math.round(p.tujuan * f),
      lebar,
      sh,
    );
    if (index > 0) pdf.addPage("a4", "portrait");
    pdf.addImage(
      halaman.toDataURL("image/jpeg", 0.95),
      "JPEG",
      0,
      0,
      210,
      297,
      undefined,
      "FAST",
    );
  });

  pdf.save(namaFile);
}

/* ------------------------------ preview ------------------------------ */

function Preview({ data, ukurRef }) {
  const hostRef = useRef(null);
  const [lebarHost, setLebarHost] = useState(0);
  const [pas, setPas] = useState(true);
  const [potongan, setPotongan] = useState([{ y0: 0, y1: PAGE_PX, tujuan: 0 }]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setLebarHost(el.clientWidth);
    const pengamat = new ResizeObserver(([e]) =>
      setLebarHost(e.contentRect.width),
    );
    pengamat.observe(el);
    return () => pengamat.disconnect();
  }, []);

  // Ukur salinan dokumen di luar layar, lalu bagi menjadi halaman.
  useEffect(() => {
    const wadah = ukurRef.current;
    if (!wadah) return;
    const hitung = () => {
      const kertas = wadah.querySelector(".bm-document");
      if (kertas) setPotongan(hitungPotongan(kertas, 1));
    };
    hitung();
    if (typeof ResizeObserver === "undefined") return;
    const pengamat = new ResizeObserver(hitung);
    pengamat.observe(wadah);
    return () => pengamat.disconnect();
  }, [data, ukurRef]);

  const skala = pas
    ? Math.min(1, Math.max(0.3, (lebarHost || PAPER_PX) / PAPER_PX))
    : 1;
  const tinggiTotal = potongan.length * 1123 + (potongan.length - 1) * 14;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-zinc-900">
            <Eye size={16} className="text-blue-700" />
            Preview BAST Moral
          </h2>
          <p className="mt-0.5 truncate text-xs text-zinc-500">
            {data.nomorSurat} • {potongan.length} halaman A4
          </p>
        </div>
        <div className="inline-flex shrink-0 overflow-hidden rounded-lg border border-zinc-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setPas(true)}
            className={cx(
              "px-2.5 py-1.5",
              pas ? "bg-blue-700 text-white" : "bg-white text-zinc-600",
            )}
          >
            Pas layar
          </button>
          <button
            type="button"
            onClick={() => setPas(false)}
            className={cx(
              "px-2.5 py-1.5",
              !pas ? "bg-blue-700 text-white" : "bg-white text-zinc-600",
            )}
          >
            Ukuran asli
          </button>
        </div>
      </div>

      <div
        ref={hostRef}
        className="max-h-[75dvh] overflow-auto rounded-xl bg-zinc-200 p-2"
      >
        <div
          style={{
            width: PAPER_PX * skala,
            height: tinggiTotal * skala,
            margin: "0 auto",
          }}
        >
          <div
            style={{
              width: PAPER_PX,
              transform: `scale(${skala})`,
              transformOrigin: "top left",
            }}
          >
            {potongan.map((p, i) => (
              <div key={i} className="bm-halaman">
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    top: p.tujuan,
                    width: PAPER_PX,
                    height: p.y1 - p.y0,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: -p.y0,
                      width: PAPER_PX,
                    }}
                  >
                    <BastMoralDocument data={data} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------- komponen form ----------------------------- */

const inputClass =
  "w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-800 outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 read-only:bg-zinc-100 read-only:text-zinc-500";

function Field({ label, children, className = "", hint }) {
  return (
    <label className={cx("block min-w-0", className)}>
      <span className="mb-1.5 block text-xs font-semibold text-zinc-600">
        {label}
      </span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-zinc-400">{hint}</span> : null}
    </label>
  );
}

function Teks({ label, value, onChange, className, hint, ...rest }) {
  return (
    <Field label={label} className={className} hint={hint}>
      <input
        className={inputClass}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    </Field>
  );
}

function Section({ icon: Icon, title, description, action, children }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center gap-3 border-b border-zinc-100 px-4 py-3.5 sm:px-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-zinc-900">{title}</h2>
          {description ? (
            <p className="mt-0.5 text-xs text-zinc-500">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  );
}

function AlamatFields({ value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
      <Teks
        label="Jalan (boleh kosong)"
        className="col-span-2 sm:col-span-6"
        value={value.jalan}
        onChange={(v) => onChange("jalan", titleCase(v))}
        placeholder="Contoh: Sungai Mengkuang"
      />
      <Teks
        label="RT"
        className="sm:col-span-1"
        value={value.rt}
        onChange={(v) => onChange("rt", v.replace(/\D/g, "").slice(0, 3))}
        inputMode="numeric"
      />
      <Teks
        label="RW"
        className="sm:col-span-1"
        value={value.rw}
        onChange={(v) => onChange("rw", v.replace(/\D/g, "").slice(0, 3))}
        inputMode="numeric"
      />
      <Teks
        label="Desa"
        className="col-span-2 sm:col-span-4"
        value={value.desa}
        onChange={(v) => onChange("desa", titleCase(v))}
      />
      <Teks
        label="Kecamatan"
        className="col-span-2 sm:col-span-3"
        value={value.kecamatan}
        onChange={(v) => onChange("kecamatan", titleCase(v))}
      />
      <Teks
        label="Kabupaten"
        className="col-span-2 sm:col-span-3"
        value={value.kabupaten}
        onChange={(v) => onChange("kabupaten", titleCase(v))}
      />
    </div>
  );
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(onClose, 4200);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  const ok = toast.type === "success";

  return (
    <div className="fixed inset-x-3 top-3 z-[80] mx-auto max-w-sm sm:left-auto sm:right-4 sm:mx-0">
      <div
        className={cx(
          "flex items-start gap-3 rounded-xl border bg-white p-3 shadow-lg",
          ok ? "border-emerald-200" : "border-red-200",
        )}
      >
        {ok ? (
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
        ) : (
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
        )}
        <p className="min-w-0 flex-1 text-sm text-zinc-700">{toast.text}</p>
        <button type="button" onClick={onClose} aria-label="Tutup">
          <X size={16} className="text-zinc-400" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------ halaman ------------------------------ */

// mksId: diisi hanya untuk akun MKS agar hanya debitur miliknya yang muncul.
export default function BastMoral({ onBack, mksId = null }) {
  const { activeUnit } = useUnit();

  const [unitCode, setUnitCode] = useState(activeUnit?.value || "JKK1");
  const [metode, setMetode] = useState("manual");
  const [showPicker, setShowPicker] = useState(false);
  const [selectedPk, setSelectedPk] = useState(null);
  // isian manual mengikuti unit aktif di bar atas
  useEffect(() => {
    if (!selectedPk && activeUnit?.value) setUnitCode(activeUnit.value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUnit?.value]);
  const [kandidat, setKandidat] = useState([]);
  const [infoPemilik, setInfoPemilik] = useState({
    hubungan: "LAINNYA",
    teks: "",
    jk: "",
  });
  const [nomorDariPk, setNomorDariPk] = useState(false);
  const kandidatToken = useRef(0);

  // Nomor surat = template + nomor surat keluar. Otomatis atau isi sendiri.
  const [nomorManual, setNomorManual] = useState(false);
  const [nomorUrut, setNomorUrut] = useState("");
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const [tanggal, setTanggal] = useState(todayLocal);

  const [pihak, setPihak] = useState(() => [pihakBaru("pemilik")]);
  const [dokumen, setDokumen] = useState(() => [dokumenBaru()]);
  const [kredit, setKredit] = useState({ nama: "", nomorPk: "", tanggalPk: "" });

  const [unitInfo, setUnitInfo] = useState(null);
  const [pengawasList, setPengawasList] = useState([]);
  const [pengawasMsg, setPengawasMsg] = useState("");
  const [pihak2, setPihak2] = useState({ nama: "", nip: "", jabatan: "" });

  const [toast, setToast] = useState(null);
  const [membuat, setMembuat] = useState(false);
  const ukurRef = useRef(null);

  const unitUuid = UNIT_UUID[unitCode] || UNIT_UUID[activeUnit?.value];
  const tutupToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (activeUnit?.value) setUnitCode(activeUnit.value);
  }, [activeUnit?.value]);

  /* Pengawas (Pihak Kedua) mengikuti unit. */
  useEffect(() => {
    let batal = false;

    (async () => {
      setPengawasMsg("");
      try {
        const { data: unit, error: e1 } = await supabase
          .from("unit")
          .select("id,nama_unit,kode_unit")
          .eq("kode_unit", unitCode)
          .maybeSingle();
        if (e1) throw e1;
        if (!unit?.id) throw new Error(`Data unit ${unitCode} tidak ditemukan.`);

        const { data: pegawai, error: e2 } = await supabase
          .from("pegawai")
          .select("id,nama,nip,jabatan")
          .eq("unit_id", unit.id)
          .eq("jenis_pegawai", "PENGAWAS")
          .eq("aktif", true)
          .order("nama", { ascending: true });
        if (e2) throw e2;
        if (batal) return;

        const rows = pegawai || [];
        setUnitInfo(unit);
        setPengawasList(rows);
        setPihak2(
          rows[0]
            ? {
                nama: rows[0].nama || "",
                nip: rows[0].nip || "",
                jabatan: rows[0].jabatan || "",
              }
            : { nama: "", nip: "", jabatan: "" },
        );
        if (!rows.length) {
          setPengawasMsg(
            `Belum ada pegawai aktif berjenis PENGAWAS di ${unit.nama_unit}. Isi manual di bawah.`,
          );
        }
      } catch (err) {
        if (!batal) {
          setPengawasMsg(err?.message || "Gagal mengambil data pengawas.");
        }
      }
    })();

    return () => {
      batal = true;
    };
  }, [unitCode]);

  /* Saran nomor urut surat keluar berikutnya. */
  useEffect(() => {
    if (nomorManual || !unitInfo?.kode_unit) return undefined;
    if (!/^\d{4}$/.test(tahun)) return undefined;
    let hidup = true;
    supabase
      .rpc("peek_next_nomor_surat", {
        p_kode_unit: unitInfo.kode_unit,
        p_tahun: Number(tahun),
      })
      .then(({ data, error }) => {
        if (hidup && !error && data) setNomorUrut(padNomor(data));
      });
    return () => {
      hidup = false;
    };
  }, [unitInfo?.kode_unit, tahun, nomorManual]);

  const nomorSurat = `${NOMOR_PREFIX}${nomorUrut || "........"}/${
    tahun || "........"
  }`;

  const docData = useMemo(
    () => ({
      nomorSurat,
      tanggal,
      pihak,
      pihak2: { ...pihak2, unitKerja: namaUnitKerja(unitCode) },
      dokumen,
      kredit,
    }),
    [nomorSurat, tanggal, pihak, pihak2, dokumen, kredit, unitCode],
  );

  /* ------------------------------ aksi ------------------------------ */

  const ubahPihak = (id, kolom, nilai) =>
    setPihak((lama) => {
      const baru = lama.map((p) => (p.id === id ? { ...p, [kolom]: nilai } : p));
      return kolom === "status" ? urutkanPihak(baru) : baru;
    });

  const tambahPihak = () =>
    setPihak((lama) =>
      lama.length >= MAKS_PIHAK ? lama : [...lama, pihakBaru("istri/suami")],
    );

  const hapusPihak = (id) =>
    setPihak((lama) => (lama.length > 1 ? lama.filter((p) => p.id !== id) : lama));

  const samakanAlamat = (id) =>
    setPihak((lama) => {
      const utama = lama[0];
      return lama.map((p) =>
        p.id === id
          ? {
              ...p,
              jalan: utama.jalan,
              rt: utama.rt,
              rw: utama.rw,
              desa: utama.desa,
              kecamatan: utama.kecamatan,
              kabupaten: utama.kabupaten,
            }
          : p,
      );
    });

  const ubahDokumen = (id, kolom, nilai) =>
    setDokumen((lama) =>
      lama.map((d) => (d.id === id ? { ...d, [kolom]: nilai } : d)),
    );

  const tambahDokumen = () => setDokumen((lama) => [...lama, dokumenBaru()]);

  const hapusDokumen = (id) =>
    setDokumen((lama) =>
      lama.length > 1 ? lama.filter((d) => d.id !== id) : lama,
    );

  const adaDiPihak = (c) => pihak.some((p) => normal(p.nama) === normal(c.nama));

  const tambahDariKandidat = (c) =>
    setPihak((lama) => {
      if (lama.length >= MAKS_PIHAK) return lama;
      if (lama.some((p) => normal(p.nama) === normal(c.nama))) return lama;
      const tebak = tebakStatus(c, infoPemilik);
      return urutkanPihak([
        ...lama,
        {
          ...pihakBaru(tebak.status),
          statusCustom: tebak.statusCustom || "",
          nama: c.nama,
          nik: c.nik,
          ...c.alamat,
        },
      ]);
    });

  const isiDariKandidat = (id, key) => {
    const c = kandidat.find((x) => x.key === key);
    if (!c) return;

    const kartu = pihak.find((p) => p.id === id);
    const gantiPemilik = kartu?.status === "pemilik";

    // Pihak Pertama baru: hubungan dan jenis kelaminnya menentukan sebutan
    // istri/suami bagi yang lain.
    const info = gantiPemilik
      ? {
          hubungan: c.tipe.includes("pasangan")
            ? "PASANGAN"
            : hubunganDari(c.hub),
          teks: c.hub,
          jk: c.jk || jkDariHubungan(c.hub),
        }
      : infoPemilik;
    if (gantiPemilik) setInfoPemilik(info);

    const cari = (nama) => kandidat.find((x) => normal(x.nama) === normal(nama));

    setPihak((lama) => {
      const pemilikLama = lama.find((p) => p.status === "pemilik");
      let daftar = lama.map((p) => {
        if (p.id === id) {
          const dasar = { ...p, nama: c.nama, nik: c.nik, ...c.alamat };
          if (gantiPemilik) return dasar;
          const tebak = tebakStatus(c, info);
          return {
            ...dasar,
            status: tebak.status,
            statusCustom: tebak.statusCustom || "",
          };
        }
        // Orang yang dipilih sudah ada di kartu lain: kartu itu diisi
        // Pihak Pertama yang lama (tukar tempat), bukan dobel.
        if (gantiPemilik && normal(p.nama) === normal(c.nama) && pemilikLama) {
          return {
            ...p,
            nama: pemilikLama.nama,
            nik: pemilikLama.nik,
            jalan: pemilikLama.jalan,
            rt: pemilikLama.rt,
            rw: pemilikLama.rw,
            desa: pemilikLama.desa,
            kecamatan: pemilikLama.kecamatan,
            kabupaten: pemilikLama.kabupaten,
          };
        }
        return p;
      });

      if (gantiPemilik) {
        daftar = daftar.map((p) => {
          if (p.status === "pemilik") return p;
          const orang = cari(p.nama);
          if (orang) {
            const tebak = tebakStatus(orang, info);
            return {
              ...p,
              status: tebak.status,
              statusCustom: tebak.statusCustom || "",
            };
          }
          return ["istri", "suami", "istri/suami"].includes(p.status)
            ? { ...p, status: statusPasangan(info.jk) }
            : p;
        });
      }

      return urutkanPihak(daftar);
    });
  };

  async function muatKandidat(pk) {
    const token = ++kandidatToken.current;
    setKandidat(kandidatDari(pk));
    try {
      const { data, error } = await supabase
        .from("pk")
        .select(KANDIDAT_KOLOM)
        .eq("id", pk.id)
        .maybeSingle();
      if (error || !data || token !== kandidatToken.current) return;
      setKandidat(kandidatDari(data));
    } catch {
      /* daftar dasar dari data PK yang dipilih tetap dipakai */
    }
  }

  const pilihPengawas = (nama) => {
    const p = pengawasList.find((x) => x.nama === nama);
    if (p) setPihak2({ nama: p.nama || "", nip: p.nip || "", jabatan: p.jabatan || "" });
  };

  function pilihPk(pk) {
    const hasil = formDariPk(pk);
    const kodeUnit =
      Object.entries(UNIT_UUID).find(([, uuid]) => uuid === pk.unit_id)?.[0] ||
      "";

    setSelectedPk(pk);
    setMetode("database");
    setShowPicker(false);
    if (kodeUnit && kodeUnit !== unitCode) setUnitCode(kodeUnit);

    setInfoPemilik({
      hubungan: hasil.hubungan,
      teks: hasil.hubunganTeks,
      jk: hasil.jkPemilik,
    });
    muatKandidat(pk);
    setPihak(hasil.pihak);
    setDokumen(hasil.dokumen);
    setKredit(hasil.kredit);
    if (hasil.tanggal) setTanggal(hasil.tanggal);

    // Nomor surat mengikuti nomor BAST Moral di database PK; template NRF
    // dan tahun (dari tanggal PK) tinggal ditambahkan.
    const nomorDb = String(hasil.nomorBastMoral || "").trim();
    if (nomorDb) {
      const lengkap = nomorDb.match(/\/(\d+)\/(\d{4})\s*$/);
      setNomorManual(true);
      setNomorDariPk(true);
      setNomorUrut(lengkap ? lengkap[1] : nomorDb.replace(/\D/g, "").slice(0, 6));
      setTahun(lengkap ? lengkap[2] : (hasil.tanggal || "").slice(0, 4) || tahun);
    } else {
      setNomorManual(false);
      setNomorDariPk(false);
    }

    setToast({
      type: "success",
      text: hasil.pemilikLain
        ? `Data ${titleCase(pk.nama_debitur)} terisi. Ada ${hasil.pemilikLain} pemilik moral lain pada PK ini; buat BAST terpisah untuk mereka.`
        : `Data ${titleCase(pk.nama_debitur)} terisi dari Database PK.`,
    });
  }

  function reset() {
    setMetode("manual");
    setSelectedPk(null);
    kandidatToken.current += 1;
    setKandidat([]);
    setPihak([pihakBaru("pemilik")]);
    setDokumen([dokumenBaru()]);
    setKredit({ nama: "", nomorPk: "", tanggalPk: "" });
    setTanggal(todayLocal());
    setNomorManual(false);
    setNomorDariPk(false);
    setToast({ type: "success", text: "Isian dikembalikan seperti awal." });
  }

  function periksa() {
    const masalah = [];
    if (!pihak[0].nama.trim()) masalah.push("Nama Pihak Pertama");
    if (!kredit.nama.trim()) masalah.push("Nama debitur");
    if (!kredit.nomorPk.trim()) masalah.push("Nomor Perjanjian Kredit");
    if (!pihak2.nama.trim()) masalah.push("Pihak Kedua (pengawas unit)");
    if (!dokumen.some((d) => d.noDokumen.trim()))
      masalah.push("Minimal satu nomor dokumen");
    return masalah;
  }

  async function unduh() {
    const masalah = periksa();
    if (masalah.length) {
      setToast({
        type: "error",
        text: `Lengkapi dulu: ${masalah.join(", ")}.`,
      });
      return;
    }

    const kertas = ukurRef.current?.querySelector(".bm-document");
    if (!kertas) {
      setToast({ type: "error", text: "Dokumen belum siap, coba lagi." });
      return;
    }

    setMembuat(true);
    try {
      await buatPdf(kertas, namaBerkas(kredit.nama));
      setToast({ type: "success", text: "PDF BAST Moral berhasil diunduh." });
    } catch (err) {
      console.error("Gagal membuat PDF BAST Moral:", err);
      setToast({
        type: "error",
        text: "PDF gagal dibuat. Periksa data lalu coba lagi.",
      });
    } finally {
      setMembuat(false);
    }
  }

  /* ----------------------------- tampilan ----------------------------- */

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 pb-10">
      <Toast toast={toast} onClose={tutupToast} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <FolderOpen size={16} />
            <span>Administrasi</span>
            <ChevronRight size={14} />
            {onBack ? (
              <button type="button" onClick={onBack}>
                Assesoir PK
              </button>
            ) : (
              <span>BAST</span>
            )}
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">
            BAST Moral Obligasi
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Berita Acara Serah Terima Dokumen Tambahan untuk agunan Moral
            Obligation. Pihak Pertama bisa sampai 4 penandatangan.
          </p>
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm">
          <Building2 size={16} className="text-zinc-500" />
          <span className="font-medium">{namaUnitKerja(unitCode)}</span>
        </div>
      </div>

      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft size={17} />
          Kembali ke menu
        </button>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)] xl:items-start">
        {/* ============ FORM ============ */}
        <div className="min-w-0 space-y-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex w-full rounded-xl bg-zinc-100 p-1 sm:w-auto">
                {[
                  ["manual", "Manual", PencilLine],
                  ["database", "Database PK", Database],
                ].map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={metode === key}
                    onClick={() => {
                      if (key === "database") {
                        setShowPicker(true);
                      } else {
                        setMetode("manual");
                        setSelectedPk(null);
                        kandidatToken.current += 1;
                        setKandidat([]);
                      }
                    }}
                    className={cx(
                      "inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition sm:flex-none",
                      metode === key
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-zinc-600 hover:text-zinc-900",
                    )}
                  >
                    <Icon size={16} />
                    {label}
                  </button>
                ))}
              </div>

              <div className="min-w-0 text-sm text-zinc-500">
                {selectedPk ? (
                  <button
                    type="button"
                    onClick={() => setShowPicker(true)}
                    className="max-w-full truncate text-left font-medium text-blue-700 hover:underline"
                  >
                    {titleCase(selectedPk.nama_debitur)} ·{" "}
                    {selectedPk.jenis_pengajuan_kredit} · ganti debitur
                  </button>
                ) : (
                  "Isi sendiri, atau ambil dari Database PK (agunan Moral Obligation)."
                )}
              </div>
            </div>
          </div>

          <Section
            icon={PencilLine}
            title="Nomor dan tanggal"
            description="Nomor surat mengikuti template BAST; angka nomornya dari surat keluar."
          >
            <div className="inline-flex w-full rounded-xl bg-zinc-100 p-1 sm:w-auto">
              {[
                [false, "Otomatis (Surat Keluar)"],
                [true, "Isi sendiri"],
              ].map(([nilai, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={nomorManual === nilai}
                  onClick={() => {
                    setNomorManual(nilai);
                    setNomorDariPk(false);
                  }}
                  className={cx(
                    "min-h-10 flex-1 rounded-lg px-3 text-sm font-medium transition sm:flex-none",
                    nomorManual === nilai
                      ? "bg-white text-zinc-900 shadow-sm"
                      : "text-zinc-600 hover:text-zinc-900",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Teks
                label="Nomor surat keluar"
                value={nomorUrut}
                onChange={(v) => setNomorUrut(v.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                readOnly={!nomorManual}
                placeholder={nomorManual ? "Contoh: 463" : "Mengambil nomor…"}
                hint={
                  nomorDariPk
                    ? `Mengikuti nomor BAST Moral di database PK. Tercetak: ${NOMOR_PREFIX}${nomorUrut || "…"}/${tahun}`
                    : nomorManual
                      ? `Akan tercetak: ${NOMOR_PREFIX}${nomorUrut || "…"}/${tahun}`
                      : "Nomor surat keluar berikutnya untuk unit ini."
                }
              />
              <Teks
                label="Tahun surat"
                value={tahun}
                onChange={(v) => setTahun(v.replace(/\D/g, "").slice(0, 4))}
                inputMode="numeric"
              />
              <Field label="Tanggal serah terima" className="sm:col-span-2">
                <input
                  type="date"
                  className={inputClass}
                  value={tanggal}
                  onChange={(e) => setTanggal(e.target.value)}
                />
              </Field>
            </div>
          </Section>

          <Section
            icon={Users}
            title="Pihak Pertama"
            description={`Pemilik dokumen dan yang memberi persetujuan. Maksimal ${MAKS_PIHAK} penandatangan.`}
            action={
              pihak.length < MAKS_PIHAK ? (
                <button
                  type="button"
                  onClick={tambahPihak}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  <Plus size={14} />
                  Tambah penandatangan
                </button>
              ) : null
            }
          >
            {pihak.length < MAKS_PIHAK &&
              (kandidat.length > 0 ? (
                kandidat.some((c) => !adaDiPihak(c)) && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3">
                    <p className="mb-2 text-xs font-semibold text-blue-900">
                      Tambah dari data PK — klik nama untuk menjadikannya
                      penandatangan
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {kandidat
                        .filter((c) => !adaDiPihak(c))
                        .map((c) => (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => tambahDariKandidat(c)}
                            className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-left text-xs text-zinc-700 hover:bg-blue-50"
                          >
                            <Plus size={13} className="shrink-0 text-blue-700" />
                            <span className="min-w-0">
                              <span className="font-semibold">
                                {titleCase(c.nama)}
                              </span>
                              <span className="text-zinc-500"> · {c.label}</span>
                            </span>
                          </button>
                        ))}
                    </div>
                  </div>
                )
              ) : (
                <p className="text-xs text-zinc-500">
                  Pilih debitur dari Database PK agar pasangan, pemilik agunan,
                  dan pihak ketiga bisa dipilih langsung di sini.
                </p>
              ))}

            {pihak.map((p, i) => (
              <div
                key={p.id}
                className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 sm:p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-800">
                    {i === 0
                      ? "Pihak Pertama (pemilik dokumen)"
                      : `Persetujuan ${i}`}
                  </h3>
                  <div className="flex items-center gap-2">
                    {i > 0 && (
                      <button
                        type="button"
                        onClick={() => samakanAlamat(p.id)}
                        className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        Alamat sama dengan pemilik
                      </button>
                    )}
                    {i > 0 && (
                      <button
                        type="button"
                        onClick={() => hapusPihak(p.id)}
                        aria-label="Hapus penandatangan"
                        className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {i > 0 && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Field label="Persetujuan dari (hubungan)">
                      <select
                        className={inputClass}
                        value={p.status}
                        onChange={(e) => ubahPihak(p.id, "status", e.target.value)}
                      >
                        {STATUS_PILIHAN.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {p.status === "lainnya" && (
                      <Teks
                        label="Hubungan"
                        value={p.statusCustom}
                        onChange={(v) => ubahPihak(p.id, "statusCustom", v)}
                        placeholder="Contoh: Ibu Kandung"
                      />
                    )}
                  </div>
                )}

                {kandidat.length > 0 && (
                  <Field label="Isi dari data PK">
                    <select
                      className={inputClass}
                      value=""
                      onChange={(e) => {
                        if (e.target.value) isiDariKandidat(p.id, e.target.value);
                      }}
                    >
                      <option value="">Pilih orang dari PK…</option>
                      {kandidat.map((c) => (
                        <option
                          key={c.key}
                          value={c.key}
                          disabled={pihak.some(
                            (x) =>
                              x.id !== p.id && normal(x.nama) === normal(c.nama),
                          )}
                        >
                          {titleCase(c.nama)} — {c.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Teks
                    label="Nama"
                    value={p.nama}
                    onChange={(v) => ubahPihak(p.id, "nama", upper(v))}
                  />
                  <Teks
                    label="Nomor KTP"
                    value={p.nik}
                    onChange={(v) =>
                      ubahPihak(p.id, "nik", v.replace(/\D/g, "").slice(0, 16))
                    }
                    inputMode="numeric"
                    placeholder="16 digit"
                  />
                </div>

                <AlamatFields
                  value={p}
                  onChange={(kolom, nilai) => ubahPihak(p.id, kolom, nilai)}
                />
              </div>
            ))}
          </Section>

          <Section
            icon={Building2}
            title="Pihak Kedua"
            description="Pengawas unit yang bertanda tangan atas nama Bank Mandiri."
          >
            {pengawasMsg ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {pengawasMsg}
              </p>
            ) : null}

            {pengawasList.length > 1 && (
              <Field label="Pilih pengawas">
                <select
                  className={inputClass}
                  value={pihak2.nama}
                  onChange={(e) => pilihPengawas(e.target.value)}
                >
                  {pengawasList.map((x) => (
                    <option key={x.id} value={x.nama}>
                      {x.nama}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Teks
                label="Nama"
                value={pihak2.nama}
                onChange={(v) => setPihak2((o) => ({ ...o, nama: upper(v) }))}
              />
              <Teks
                label="NIP"
                value={pihak2.nip}
                onChange={(v) => setPihak2((o) => ({ ...o, nip: v }))}
              />
              <Teks
                label="Jabatan"
                value={pihak2.jabatan}
                onChange={(v) => setPihak2((o) => ({ ...o, jabatan: v }))}
              />
            </div>
          </Section>

          <Section
            icon={FolderOpen}
            title="Dokumen yang diserahkan"
            action={
              <button
                type="button"
                onClick={tambahDokumen}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Plus size={14} />
                Tambah dokumen
              </button>
            }
          >
            {dokumen.map((d, i) => (
              <div
                key={d.id}
                className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 sm:p-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-zinc-800">
                    Dokumen {i + 1}
                  </h3>
                  {dokumen.length > 1 && (
                    <button
                      type="button"
                      onClick={() => hapusDokumen(d.id)}
                      aria-label="Hapus dokumen"
                      className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="Jenis dokumen">
                    <select
                      className={inputClass}
                      value={["SHM", "SHM NIB", "BPKB"].includes(d.jenis) ? d.jenis : "Lainnya"}
                      onChange={(e) => ubahDokumen(d.id, "jenis", e.target.value)}
                    >
                      <option value="SHM">SHM</option>
                      <option value="SHM NIB">SHM NIB</option>
                      <option value="BPKB">BPKB</option>
                      <option value="Lainnya">Lainnya</option>
                    </select>
                  </Field>
                  <Teks
                    label="No dokumen"
                    value={d.noDokumen}
                    onChange={(v) => ubahDokumen(d.id, "noDokumen", v)}
                  />
                  <Field label="Tanggal terbit">
                    <input
                      type="date"
                      className={inputClass}
                      value={d.tanggalTerbit}
                      onChange={(e) =>
                        ubahDokumen(d.id, "tanggalTerbit", e.target.value)
                      }
                    />
                  </Field>
                  <Teks
                    label="Nama kepemilikan"
                    value={d.namaKepemilikan}
                    onChange={(v) => ubahDokumen(d.id, "namaKepemilikan", upper(v))}
                  />
                  <Teks
                    label="Objek dokumen"
                    value={d.objek}
                    onChange={(v) => ubahDokumen(d.id, "objek", titleCase(v))}
                    placeholder="Contoh: Tanah Kebun"
                  />
                  <Teks
                    label="Hubungan pemilik dengan debitur"
                    value={d.hubungan}
                    onChange={(v) => ubahDokumen(d.id, "hubungan", upper(v))}
                    placeholder="Contoh: ISTRI"
                  />
                </div>
              </div>
            ))}
          </Section>

          <Section
            icon={FileDown}
            title="Perjanjian Kredit"
            description="Dipakai pada butir 2 berita acara."
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Teks
                label="Nama debitur"
                value={kredit.nama}
                onChange={(v) => setKredit((o) => ({ ...o, nama: upper(v) }))}
              />
              <Teks
                label="Nomor Perjanjian Kredit"
                value={kredit.nomorPk}
                onChange={(v) => setKredit((o) => ({ ...o, nomorPk: v }))}
                placeholder="R02.Um.JKK/0161/KUR/2026.A00"
              />
              <Field label="Tanggal Perjanjian Kredit">
                <input
                  type="date"
                  className={inputClass}
                  value={kredit.tanggalPk}
                  onChange={(e) =>
                    setKredit((o) => ({ ...o, tanggalPk: e.target.value }))
                  }
                />
              </Field>
            </div>
          </Section>
        </div>

        {/* ============ UNDUH + PREVIEW ============ */}
        <aside className="min-w-0 space-y-3 xl:sticky xl:top-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="min-w-0">
              <div className="font-semibold text-zinc-900">BAST Moral</div>
              <p className="mt-0.5 text-xs text-zinc-500">
                Periksa preview di bawah, lalu unduh PDF.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <RotateCcw size={16} />
                Reset
              </button>
              <button
                type="button"
                onClick={unduh}
                disabled={membuat}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 text-sm font-semibold text-white hover:bg-zinc-700 disabled:opacity-60 sm:flex-none"
              >
                {membuat ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <FileDown size={17} />
                )}
                Unduh PDF
              </button>
            </div>
          </div>

          <Preview data={docData} ukurRef={ukurRef} />
        </aside>
      </div>

      {/* Salinan di luar layar: untuk mengukur halaman dan membuat PDF. */}
      <div className="bm-ukur" ref={ukurRef} aria-hidden="true">
        <BastMoralDocument data={docData} />
      </div>

      {showPicker && (
        <PkPickerModal
          unitUuid={unitUuid}
          mksId={mksId}
          judul="Pilih debitur dengan agunan Moral Obligation"
          catatan="Hanya PK yang memiliki agunan Moral Obligation yang tampil."
          kolom={MORAL_KOLOM}
          terapkanFilter={filterMoral}
          saringBaris={(pk) => moralDari(pk).length > 0}
          infoBaris={infoMoral}
          onPick={pilihPk}
          onClose={() => setShowPicker(false)}
        />
      )}

      <style jsx global>{`
        .bm-document {
          position: relative;
          box-sizing: border-box;
          width: 794px;
          min-height: 1123px;
          margin: 0 auto;
          padding: 96px;
          background: #fff;
          color: #000;
          font-family: Arial, "Liberation Sans", Helvetica, sans-serif;
          font-size: 13.333px;
          line-height: 1.15;
        }
        .bm-document p {
          margin: 0;
        }

        /* Lembar kertas pada preview: satu lembar = satu halaman A4. */
        .bm-halaman {
          position: relative;
          width: 794px;
          height: 1123px;
          overflow: hidden;
          background: #fff;
          box-shadow: 0 1px 6px rgba(0, 0, 0, 0.22);
        }
        .bm-halaman + .bm-halaman {
          margin-top: 14px;
        }
        .bm-ukur {
          position: fixed;
          left: -20000px;
          top: 0;
          width: 794px;
          background: #fff;
          pointer-events: none;
          z-index: -1;
        }

        .bm-document .bm-blok {
          margin-top: 10px;
        }
        .bm-document .bm-blok.bm-judul {
          margin-top: 0;
          text-align: center;
          font-weight: bold;
        }
        .bm-judul h1 {
          margin: 0;
          font-size: 13.333px;
          font-weight: bold;
          line-height: 1.15;
          text-decoration: underline;
        }
        .bm-rata {
          text-align: justify;
        }
        .bm-lead {
          margin-top: 0;
        }
        .bm-kecil .bm-id {
          margin-top: 2px;
        }
        .bm-kecil .bm-lead + .bm-id {
          margin-top: 2px;
        }
        .bm-kecil .bm-id + .bm-lead {
          margin-top: 6px;
        }

        .bm-id {
          width: calc(100% - 48px);
          margin-left: 48px;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .bm-id td {
          padding: 0 3px 0 0;
          vertical-align: top;
          overflow-wrap: anywhere;
        }
        .bm-id td:first-child {
          width: 84px;
        }
        .bm-id td:nth-child(2) {
          width: 14px;
        }

        .bm-tabel {
          width: 100%;
          margin-top: 6px;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .bm-tabel th,
        .bm-tabel td {
          border: 1px solid #000;
          padding: 4px 3px;
          text-align: center;
          vertical-align: middle;
          overflow-wrap: anywhere;
        }
        .bm-tabel th {
          font-weight: bold;
        }
        .bm-tabel td {
          padding: 7px 3px;
        }

        .bm-document .bm-butir {
          display: grid;
          grid-template-columns: 27px 1fr;
          margin-top: 3px;
          text-align: justify;
        }
        .bm-document .bm-blok.bm-akhir {
          margin-top: 12px;
        }

        .bm-ttd {
          display: grid;
          margin-top: 12px;
        }
        .bm-ttd-kiri {
          display: grid;
          column-gap: 12px;
          row-gap: 18px;
          align-content: start;
        }
        .bm-ttd-sel {
          display: flex;
          flex-direction: column;
          min-width: 0;
          overflow-wrap: anywhere;
          word-break: normal;
        }
        .bm-ttd-sel > * {
          min-width: 0;
          max-width: 100%;
        }
        .bm-ttd-kepala {
          display: flex;
          flex-direction: column;
          min-height: calc(2 * 1.15em);
        }
        /* 28 mm: cukup untuk materai tempel dan tanda tangan */
        .bm-ttd-ruang {
          height: 106px;
        }
        .bm-ttd-nama {
          overflow-wrap: anywhere;
          line-height: 1.2;
        }
        .bm-garis {
          text-decoration: underline;
        }
      `}</style>
    </div>
  );
}
