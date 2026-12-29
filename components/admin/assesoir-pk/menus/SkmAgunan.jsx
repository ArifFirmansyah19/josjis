"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  FileText,
  Files,
  FileImage,
  Database,
  PencilLine,
  ShieldCheck,
  Building2,
  ChevronRight,
  ArrowLeft,
  UserRound,
  CalendarDays,
  Wallet,
  FolderOpen,
  FileDown,
  X,
} from "lucide-react";
import { jsPDF } from "jspdf";

import { useUnit } from "@/components/UnitContext";
import { supabase } from "@/lib/supabase";
import { UNIT_UUID } from "@/app/admin/pk/constants/pkConstants";

import PkPickerModal from "./PkPickerModal";
import { cariUnit, namaPendekUnit } from "@/lib/unit";
import { konfirmasiHapus } from "@/lib/konfirmasi";

const DOCUMENTS = [
  {
    id: "surat-asn-polri",
    name: "Surat Pernyataan ASN/POLRI",
    category: "Surat Pernyataan",
    icon: FileText,
    products: ["KUR"],
  },
  {
    id: "surat-pernyataan-debitur",
    name: "Surat Pernyataan Debitur",
    category: "Surat Pernyataan",
    icon: FileText,
    products: ["KUR", "KUM"],
  },
  {
    id: "skm-agunan",
    name: "SKM Agunan",
    category: "Surat Kuasa",
    icon: ShieldCheck,
    products: ["KUR", "KUM", "KPP"],
  },
  {
    id: "gcg",
    name: "GCG",
    category: "Dokumen PK",
    icon: Files,
    products: ["KUR", "KUM", "KPP", "KSM"],
  },
  {
    id: "delegasi-ots",
    name: "Template Delegasi OTS",
    category: "Dokumen OTS",
    icon: FileText,
    products: ["KUR", "KUM", "KPP", "KSM"],
  },
  {
    id: "kolase-foto-ots",
    name: "Kolase Foto OTS",
    category: "Dokumentasi",
    icon: FileImage,
    products: ["KUR", "KUM", "KPP", "KSM"],
  },
  {
    id: "kolase-foto-pk",
    name: "Kolase Foto PK",
    category: "Dokumentasi",
    icon: FileImage,
    products: ["KUR", "KUM", "KPP", "KSM"],
  },
  {
    id: "order-magi",
    name: "Order Magi",
    category: "Order",
    icon: Building2,
    products: ["KUR"],
  },
  {
    id: "order-asuransi-kebakaran",
    name: "Order Asuransi Kebakaran",
    category: "Order",
    icon: Building2,
    products: ["KUR", "KUM", "KPP", "KSM"],
  },
];
const CATEGORIES = [
  "Semua",
  "Surat Pernyataan",
  "Surat Kuasa",
  "Dokumen PK",
  "Dokumen OTS",
  "Dokumentasi",
  "Order",
];
const todayLocal = () => {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000).toISOString().slice(0, 10);
};
const EMPTY_FORM = {
  tanggalDokumen: todayLocal(),
  unitCode: "",
  pejabatNama: "",
  pejabatJabatan: "",
  debiturNama: "",
  debiturGender: "L",
  debiturTglLahir: "",
  debiturNik: "",
  debiturJalan: "",
  debiturRt: "",
  debiturRw: "",
  debiturDesa: "",
  debiturKecamatan: "",
  debiturKabupaten: "",
  debiturStatusPerkawinan: "BELUM_MENIKAH",
  debiturPasanganNama: "",
  debiturPasanganGender: "P",
  debiturPasanganNik: "",
  pemilikNama: "",
  pemilikGender: "L",
  pemilikTglLahir: "",
  pemilikNik: "",
  pemilikJalan: "",
  pemilikRt: "",
  pemilikRw: "",
  pemilikDesa: "",
  pemilikKecamatan: "",
  pemilikKabupaten: "",
  pemilikStatusPerkawinan: "BELUM_MENIKAH",
  pemilikPasanganNama: "",
  pemilikPasanganGender: "P",
  pemilikPasanganNik: "",
  pemilikSamaAlamatDebitur: false,
  pemilikHubungan: "ORANG_TUA",
  nomorPk: "",
  tanggalPk: "",
  jenisFasilitas: "KUR",
  limitKredit: "",
  jenisDokumen: "SHM",
  jenisDokumenLainnya: "",
  nomorDokumen: "",
  jenisAgunan: "Tanah dan Bangunan",
  jenisAgunanLainnya: "",
  desaAgunan: "",
  atasNamaDokumen: "",
  luasAgunan: "",
  agunanList: [
    {
      jenisDokumen: "SHM",
      jenisDokumenLainnya: "",
      nomorDokumen: "",
      desaAgunan: "",
      atasNamaDokumen: "",
      luasAgunan: "",
    },
  ],
};

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}
function formatTanggal(value) {
  if (!value) return "-";
  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}
function getProduct(pk) {
  return String(pk?.jenis_pengajuan_kredit || "").toUpperCase();
}
// Tipe agunan kini disimpan di tabel master `agunan` (kolom tipe_agunan),
// bukan lagi di pk_agunan.objek_agunan.
const tipeAgunan = (item) => item?.agunan?.tipe_agunan || item?.objek_agunan || "";

function isHouseCollateral(pk) {
  return (pk?.pk_agunan || []).some((item) => {
    const objectName = String(tipeAgunan(item)).toLowerCase();
    const isMain = !item?.peran_agunan || item.peran_agunan === "UTAMA";
    const isBound =
      ["APHT", "SKMHT"].includes(item?.jenis_pengikatan) ||
      ["APHT", "SKMHT"].includes(item?.status_pengikatan);
    return (
      isMain && isBound && /rumah|bangunan|ruko|tempat tinggal/.test(objectName)
    );
  });
}
function isDocumentAvailable(document, pk) {
  const product = getProduct(pk);
  if (!document.products.includes(product)) return false;
  if (
    document.id === "surat-asn-polri" &&
    !/ASN|PNS|POLRI|POLISI/i.test(pk?.profesi || "")
  )
    return false;
  if (document.id === "order-asuransi-kebakaran" && !isHouseCollateral(pk))
    return false;
  return true;
}
function titleCase(value) {
  return String(value || "")
    .toLocaleLowerCase("id-ID")
    .replace(
      /(^|[\s'-])([a-zà-ÿ])/g,
      (m, p, c) => p + c.toLocaleUpperCase("id-ID"),
    )
    .replace(/\b(shm|shgb|nib|kur|kum|kpp|ksm)\b/gi, (word) =>
      word.toLocaleUpperCase("id-ID"),
    );
}
const OWNER_ADDRESS_PARTS = [
  "Jalan",
  "Rt",
  "Rw",
  "Desa",
  "Kecamatan",
  "Kabupaten",
];
const DEBTOR_ADDRESS_KEYS = OWNER_ADDRESS_PARTS.map((part) => `debitur${part}`);
function ageAt(dob, dateValue) {
  if (!dob || !dateValue) return "";
  const birth = new Date(`${dob}T00:00:00`);
  const at = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(at.getTime()) || birth > at)
    return "";
  let age = at.getFullYear() - birth.getFullYear();
  if (
    at.getMonth() < birth.getMonth() ||
    (at.getMonth() === birth.getMonth() && at.getDate() < birth.getDate())
  )
    age -= 1;
  return String(age);
}
function indoDate(value) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
function salutation(gender) {
  return gender === "P" ? "Nyonya" : "Tuan";
}
function isMarried(status) {
  return status === "MENIKAH";
}
function letterLabel(index) {
  let value = index + 1;
  let label = "";
  while (value > 0) {
    value -= 1;
    label = String.fromCharCode(97 + (value % 26)) + label;
    value = Math.floor(value / 26);
  }
  return label;
}
function personAddress(form, prefix) {
  const road = form[`${prefix}Jalan`]?.trim();
  const rt = form[`${prefix}Rt`]?.trim();
  const rw = form[`${prefix}Rw`]?.trim();
  const desa = titleCase(form[`${prefix}Desa`]);
  const kec = titleCase(form[`${prefix}Kecamatan`]);
  const kab = titleCase(form[`${prefix}Kabupaten`]);
  const parts = [];
  if (road) {
    const cleanRoad = titleCase(road)
      .replace(/^(jalan|jl\.?)[\s.]*/i, "")
      .trim();
    parts.push(`Jalan ${cleanRoad}`);
  }
  if (rt || rw) parts.push(`RT/RW ${rt || "-"}/${rw || "-"}`);
  if (desa) parts.push(`Desa ${desa}`);
  if (kec) parts.push(`Kecamatan ${kec}`);
  if (kab) parts.push(`Kabupaten ${kab}`);
  return parts.join(", ");
}
function docType(form) {
  return form.jenisDokumen === "LAINNYA"
    ? titleCase(form.jenisDokumenLainnya)
    : form.jenisDokumen;
}
function collateralType(form) {
  return form.jenisAgunan === "LAINNYA"
    ? titleCase(form.jenisAgunanLainnya)
    : form.jenisAgunan;
}
function numeric(value) {
  return Number(String(value || "").replace(/[^0-9]/g, "")) || 0;
}
function formatNumber(value) {
  return numeric(value).toLocaleString("id-ID");
}

/* ------------------------------------------------------------
 * KETENTUAN SKM AGUNAN
 * 1) Agunan harus milik PIHAK KETIGA (ayah/ibu debitur, pasangan, orang
 *    tua pasangan, dst), bukan atas nama debitur sendiri.
 * 2) Agunan yang diikat: KUM > Rp25 jt s.d. Rp500 jt, atau
 *    KUR/KPP > Rp100 jt s.d. Rp500 jt.
 * ------------------------------------------------------------ */
const BATAS_ATAS_IKAT = 500000000;
const BATAS_BAWAH_KUM = 25000000;
const BATAS_BAWAH_KUR = 100000000;

function limitMemenuhi(jenis, limit) {
  const j = String(jenis || "").toUpperCase();
  const nilai = Number(limit || 0);

  if (nilai > BATAS_ATAS_IKAT) return false;
  if (j === "KUM") return nilai > BATAS_BAWAH_KUM;
  if (j === "KUR" || j === "KPP") return nilai > BATAS_BAWAH_KUR;

  return false;
}

const normalNama = (v) =>
  String(v || "")
    .toLocaleLowerCase("id-ID")
    .replace(/\s+/g, " ")
    .trim();

const HUBUNGAN_SENDIRI = /^(debitur|sendiri|diri sendiri)$/i;

function agunanPihakKetiga(item, namaDebitur) {
  const hubungan = String(item?.hubungan_dengan_debitur || "").trim();
  const pemilik = normalNama(item?.nama_pemilik);

  if (!hubungan || HUBUNGAN_SENDIRI.test(hubungan)) return false;
  if (pemilik && pemilik === normalNama(namaDebitur)) return false;

  return true;
}

const SKM_KOLOM = `
  id, unit_id, cif, nama_debitur, nomor_ktp, tempat_lahir, tanggal_lahir,
  jenis_kelamin, status_debitur, nomor_pk, tanggal_pk, jenis_pengajuan_kredit,
  limit_kredit, rekening_kredit, alamat_jalan, rt, rw, alamat_desa_kelurahan,
  alamat_kecamatan, alamat_kabupaten, nama_pasangan, nik_pasangan,
  pk_agunan!inner (
    id, jenis_agunan, nama_pemilik, nomor_ktp_pemilik, hubungan_dengan_debitur,
    nomor_sertifikat, desa_kelurahan, luas_tanah,
    pemilik_alamat_jalan, pemilik_alamat_rt, pemilik_alamat_rw,
    pemilik_alamat_desa, pemilik_alamat_kecamatan, pemilik_alamat_kabupaten,
    agunan:agunan_id (tipe_agunan)
  )
`;

// Syarat di database: jenis + rentang limit + agunan milik pihak ketiga.
function filterSkm(query) {
  return query
    .in("jenis_pengajuan_kredit", ["KUM", "KUR", "KPP"])
    .gt("limit_kredit", BATAS_BAWAH_KUM)
    .lte("limit_kredit", BATAS_ATAS_IKAT)
    .or(
      `and(jenis_pengajuan_kredit.eq.KUM,limit_kredit.gt.${BATAS_BAWAH_KUM}),and(jenis_pengajuan_kredit.in.(KUR,KPP),limit_kredit.gt.${BATAS_BAWAH_KUR})`,
    )
    .not("pk_agunan.hubungan_dengan_debitur", "is", null)
    .neq("pk_agunan.hubungan_dengan_debitur", "")
    .not("pk_agunan.hubungan_dengan_debitur", "ilike", "debitur")
    .not("pk_agunan.hubungan_dengan_debitur", "ilike", "sendiri")
    .not("pk_agunan.hubungan_dengan_debitur", "ilike", "diri sendiri");
}

function agunanSkmDari(pk) {
  return (pk?.pk_agunan || []).filter((a) =>
    agunanPihakKetiga(a, pk.nama_debitur),
  );
}

function saringSkm(pk) {
  return (
    limitMemenuhi(pk.jenis_pengajuan_kredit, pk.limit_kredit) &&
    agunanSkmDari(pk).length > 0
  );
}

function infoSkm(pk) {
  const daftar = agunanSkmDari(pk);
  const pertama = daftar[0];

  return `Agunan ${titleCase(pertama?.nama_pemilik || "-")} (${titleCase(
    pertama?.hubungan_dengan_debitur || "-",
  )})${daftar.length > 1 ? ` + ${daftar.length - 1} agunan lain` : ""} · ${formatRupiah(pk.limit_kredit)}`;
}

// Bila pemilik agunan adalah PASANGAN debitur, identitasnya otomatis
// mengikuti data pasangan di bagian debitur (nama, jenis kelamin, NIK),
// dan "pasangan pemilik" otomatis berisi data debitur sendiri.
function sinkronPasanganPemilik(f) {
  return {
    pemilikNama: f.debiturPasanganNama,
    pemilikGender: f.debiturPasanganGender,
    pemilikNik: f.debiturPasanganNik,
    pemilikStatusPerkawinan: "MENIKAH",
    pemilikPasanganNama: f.debiturNama,
    pemilikPasanganGender: f.debiturGender,
    pemilikPasanganNik: f.debiturNik,
    pemilikSamaAlamatDebitur: true,
    pemilikJalan: f.debiturJalan,
    pemilikRt: f.debiturRt,
    pemilikRw: f.debiturRw,
    pemilikDesa: f.debiturDesa,
    pemilikKecamatan: f.debiturKecamatan,
    pemilikKabupaten: f.debiturKabupaten,
  };
}

function hubunganDari(text) {
  const v = String(text || "").toLowerCase();

  if (/^(istri|suami|pasangan|spouse)$/.test(v.trim())) return "PASANGAN";
  if (/mertua|(orang tua|ayah|ibu|bapak).*(pasangan|istri|suami|spouse)/.test(v))
    return "ORANG_TUA_PASANGAN";
  if (/orang tua|ayah|ibu|bapak/.test(v)) return "ORANG_TUA";

  return "LAINNYA";
}

function jkDari(value, bawaan = "L") {
  if (!value) return bawaan;

  return /perempuan|wanita|^p$/i.test(String(value)) ? "P" : "L";
}

function perkawinanDari(status, gender) {
  const v = String(status || "").toLowerCase();

  if (/belum/.test(v) || /lajang/.test(v)) return "BELUM_MENIKAH";
  if (/menikah|kawin/.test(v)) return "MENIKAH";
  if (/duda/.test(v)) return "DUDA";
  if (/janda/.test(v)) return "JANDA";
  if (/cerai/.test(v)) return gender === "P" ? "JANDA" : "DUDA";

  return "BELUM_MENIKAH";
}

// Isi surat (teks + tanda tangan) disusun sekali di sini, lalu dipakai
// oleh PDF dan oleh pratinjau di layar sehingga keduanya selalu sama.
function buildSkmDoc(form, kind) {
  const isInventory = kind === "persediaan";
  const blocks = [];
  const add = (text, options = {}) => blocks.push({ text, ...options });
  const dateText = indoDate(form.tanggalDokumen);
  const unitName = namaPendekUnit(form.unitCode);
  const officer = `${titleCase(form.pejabatNama)} selaku ${form.pejabatJabatan} Unit ${unitName}`;
  const debtor = titleCase(form.debiturNama);
  const owner = titleCase(form.pemilikNama);
  const debtorAge = ageAt(form.debiturTglLahir, form.tanggalDokumen);
  const ownerAge = ageAt(form.pemilikTglLahir, form.tanggalDokumen);
  const facility = String(form.jenisFasilitas || "").toUpperCase();
  const pkDate = formatTanggal(form.tanggalPk);
  const agreement = `akta Perjanjian Kredit No ${form.nomorPk || "................"} Tanggal ${pkDate || "................"}`;
  const debtorMarried = isMarried(form.debiturStatusPerkawinan);
  const ownerMarried = isMarried(form.pemilikStatusPerkawinan);
  const collaterals =
    Array.isArray(form.agunanList) && form.agunanList.length
      ? form.agunanList
      : [
          {
            jenisDokumen: form.jenisDokumen,
            jenisDokumenLainnya: form.jenisDokumenLainnya,
            nomorDokumen: form.nomorDokumen,
            desaAgunan: form.desaAgunan,
            atasNamaDokumen: form.atasNamaDokumen,
            luasAgunan: form.luasAgunan,
          },
        ];

  add(`Pada hari ini ${dateText}, yang bertanda tangan di bawah ini:`, {
    gap: 3.5,
  });

  const grantor = isInventory
    ? {
        gender: form.debiturGender,
        name: debtor,
        age: debtorAge,
        address: personAddress(form, "debitur"),
        nik: form.debiturNik,
        kabupaten: form.debiturKabupaten,
        married: debtorMarried,
        spouseGender: form.debiturPasanganGender,
        spouseName: form.debiturPasanganNama,
        spouseNik: form.debiturPasanganNik,
      }
    : {
        gender: form.pemilikGender,
        name: owner,
        age: ownerAge,
        address: personAddress(form, "pemilik"),
        nik: form.pemilikNik,
        kabupaten: form.pemilikKabupaten,
        married: ownerMarried,
        spouseGender: form.pemilikPasanganGender,
        spouseName: form.pemilikPasanganNama,
        spouseNik: form.pemilikPasanganNik,
      };
  const spouseClause = grantor.married
    ? ` dan untuk melakukan perbuatan hukum telah mendapat persetujuan dari ${salutation(grantor.spouseGender)} ${titleCase(grantor.spouseName)}, pemegang KTP no. ${grantor.spouseNik}, yang turut hadir dan menandatangani akta ini`
    : " dan untuk melakukan perbuatan hukum dan menandatangani akta ini";
  const grantorLine = `${salutation(grantor.gender)} ${grantor.name}, ${grantor.age} tahun, bertempat tinggal di ${grantor.address}, pemegang KTP. no. ${grantor.nik} diterbitkan oleh Dinas Kependudukan dan Pencatatan Sipil Kabupaten ${titleCase(grantor.kabupaten)}${spouseClause}, untuk selanjutnya disebut: "PEMBERI KUASA".`;
  add(grantorLine, { gap: 5 });

  add(
    "PEMBERI KUASA dengan ini menerangkan terlebih dahulu hal-hal sebagai berikut:",
    { gap: 2.5 },
  );
  if (isInventory) {
    const stockValue = formatRupiah(numeric(form.limitKredit));
    add(
      "1. Bahwa PEMBERI KUASA adalah sebagai pemilik yang atas barang-barang berupa:",
      { indent: 3, gap: 1.2 },
    );
    add(
      `${collateralType(form)} senilai ${stockValue} yang selanjutnya dalam akta ini disebut "Agunan".`,
      { indent: 3, gap: 3 },
    );
  } else {
    add(
      "1. Bahwa PEMBERI KUASA adalah sebagai pemilik yang atas barang-barang berupa:",
      { indent: 3, gap: 1.2 },
    );
    collaterals.forEach((item, index) => {
      const type =
        item.jenisDokumen === "LAINNYA"
          ? titleCase(item.jenisDokumenLainnya)
          : item.jenisDokumen || "SHM";
      const number = String(item.nomorDokumen || "................").trim();
      const village = titleCase(item.desaAgunan || "");
      const registeredName = titleCase(
        item.atasNamaDokumen || form.pemilikNama,
      );
      const area = item.luasAgunan
        ? `${formatNumber(item.luasAgunan)} M2`
        : "................ M2";
      const villageText = village ? ` ${village}` : "";
      add(
        `${letterLabel(index)}. ${type} Nomor ${number}${villageText ? ` Desa${villageText}` : ""} tercatat atas nama ${registeredName} seluas ${area} yang selanjutnya dalam akta ini disebut "Agunan".`,
        { indent: 8, gap: index === collaterals.length - 1 ? 2.2 : 0.7 },
      );
    });
  }
  const pointTwoText = isInventory
    ? `2. Bahwa PEMBERI KUASA telah memperoleh fasilitas kredit ${facility} atas nama ${debtor} berdasarkan ${agreement} selanjutnya disebut "Perjanjian Kredit".`
    : `2. Bahwa PEMBERI KUASA telah mengetahui pemberian fasilitas kredit ${facility} atas nama ${debtor} berdasarkan ${agreement} selanjutnya disebut "Perjanjian Kredit".`;

  add(pointTwoText, { indent: 3, gap: 2.2 });
  add(
    "3. Kuasa yang diberikan oleh PEMBERI KUASA baru dapat digunakan apabila PEMBERI KUASA telah wanprestasi/ingkar janji/lalai berdasarkan Perjanjian Kredit.",
    { indent: 3, gap: 5 },
  );
  add(
    "Bahwa PEMBERI KUASA dengan ini memberikan kuasa dan kewenangan sepenuhnya kepada:",
    { gap: 2.5 },
  );
  add(
    `PT Bank Mandiri (Persero) Tbk. berkedudukan di Jakarta Selatan dan berkantor pusat di Jl. Jend. Gatot Subroto Kav. 36-38 Jakarta 12190, didirikan berdasarkan hukum negara Republik Indonesia, dalam hal ini diwakili oleh ${officer}, oleh karena itu sah bertindak untuk dan atas nama PT Bank Mandiri (Persero) Tbk., selanjutnya disebut: "PENERIMA KUASA" KHUSUS.`,
    { gap: 5 },
  );
  add(
    "Untuk dan atas nama PEMBERI KUASA melakukan tindakan-tindakan hukum sebagai berikut:",
    { gap: 4 },
  );
  const clauses = [
    "Melepaskan hak atau menjual/memindahtangankan dalam bentuk apapun juga kepada orang atau pihak siapa dan manapun atas Agunan.",
    "Menawarkan kepada siapapun juga termasuk kepada dirinya sendiri sebagai PENERIMA KUASA.",
    "Menentukan pembeli dan nilai/harga penjualan atas Agunan termasuk menerima pembayarannya dan menggunakannya untuk melunasi/mengurangi kewajiban PEMBERI KUASA berdasarkan Perjanjian Kredit.",
    "Membayar biaya-biaya dan ongkos yang timbul berkenaan dengan penjualan Agunan.",
    "Menyatakan sisa kewajiban tetap menjadi tanggung jawab PEMBERI KUASA jika hasil penjualan tidak mencukupi untuk pelunasan kewajiban PEMBERI KUASA, dan PENERIMA KUASA tetap berhak melakukan upaya-upaya penagihan sesuai Perjanjian Kredit.",
    "Menghadap pejabat-pejabat yang berwenang, memberikan keterangan-keterangan atau penjelasan-penjelasan, melakukan penolakan, menandatangani akta-akta atau dokumen-dokumen yang berhubungan dengan itu.",
    "Melakukan tindakan apapun juga yang dianggap perlu sehubungan dengan pelaksanaan pemberian kuasa ini tanpa ada yang dikecualikan.",
  ];
  clauses.forEach((clause, index) =>
    add(`${index + 1}. ${clause}`, { indent: 0, gap: 1.8 }),
  );
  add(
    "Sehubungan dengan pemberian kuasa ini, maka PEMBERI KUASA dengan ini membebaskan PENERIMA KUASA dari segala risiko ataupun kerugian yang timbul akibat dari tuntutan pihak ketiga lainnya.",
    { gap: 3 },
  );
  add(
    "Kuasa ini diberikan dengan Hak Substitusi dan tidak dapat ditarik kembali, diubah, dan atau tidak akan berakhir dikarenakan sebab-sebab yang tercantum dalam pasal 1813, 1814 dan 1816 Kitab Undang-Undang Hukum Perdata atau dikarenakan sebab apapun juga tanpa persetujuan tertulis terlebih dahulu dari PENERIMA KUASA.",
    { gap: 3 },
  );
  add(
    "Demikian Surat Kuasa ini dibuat dan akan berakhir setelah adanya pemberitahuan dari PENERIMA KUASA yang menyatakan bahwa seluruh kewajiban PEMBERI KUASA sehubungan dengan Perjanjian Kredit tersebut diatas berakhir/dinyatakan selesai/lunas.",
    { gap: 4 },
  );


  const bankName = "PT. Bank Mandiri (Persero), Tbk";
  const unitLine = unitName;
  const officerName = titleCase(form.pejabatNama);
  const items = [];
  const text = (t, x, dy, size = 10, align) =>
    items.push({ type: "text", text: t, x, dy, size, align });
  const box = (x, dy, w, h) => items.push({ type: "box", x, dy, w, h });

  if (grantor.married) {
    const xGrantor = 22;
    const xSpouse = 82;
    const xBank = 139;
    text("Pemberi Kuasa,", xGrantor, 0);
    text("Menyetujui,", xSpouse, 0);
    text("Penerima Kuasa,", xBank, 0);
    text(bankName, xBank, 5, 9);
    text(unitLine, xBank, 9, 9);
    box(xGrantor, 17, 22, 12);
    text("Meterai 10.000", xGrantor + 11, 24, 8, "center");
    text(grantor.name, xGrantor, 43);
    text(titleCase(grantor.spouseName), xSpouse, 43);
    text(officerName, xBank, 43, 9);
  } else {
    const xGrantor = 31;
    const xBank = 112;
    text("Pemberi Kuasa,", xGrantor, 0);
    text("Penerima Kuasa,", xBank, 0);
    text(bankName, xBank, 5, 9);
    text(unitLine, xBank, 9, 9);
    box(xGrantor, 17, 22, 12);
    text("Meterai 10.000", xGrantor + 11, 24, 8, "center");
    text(grantor.name, xGrantor, 43);
    text(officerName, xBank, 43, 9);
  }

  const suffix = isInventory ? "SKM-Persediaan" : "SKM-Pihak-Ketiga";
  const filenameName =
    (isInventory ? debtor : owner).replace(/[^a-z0-9]+/gi, "-") || "Debitur";

  return {
    title: "SURAT KUASA MENJUAL AGUNAN",
    blocks,
    items,
    filename: `${suffix}-${filenameName}.pdf`,
  };
}

function createSkmPdf({ form, kind }) {
  const model = buildSkmDoc(form, kind);
  // Template SKM Pihak Ketiga: A4 portrait, margin 1 inch atas/bawah dan 0,75 inch kiri/kanan.
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  const pageWidth = 210;
  const left = 19.05;
  const right = 19.05;
  const width = pageWidth - left - right;
  let y = 25.4;
  const bodyFont = "helvetica"; // Arial-compatible metric in jsPDF standard fonts.
  const setBody = () => {
    doc.setFont(bodyFont, "normal");
    doc.setFontSize(10);
  };
  const addPageIfNeeded = (needed = 8) => {
    if (y + needed > 270) {
      doc.addPage("a4", "portrait");
      y = 25.4;
    }
  };
  const paragraph = (text, options = {}) => {
    const {
      bold = false,
      align = "justify",
      indent = 0,
      gap = 2.1,
      fontSize = 10,
      lineHeight = 1.18,
    } = options;
    doc.setFont(bodyFont, bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(String(text || ""), width - indent);
    const lineStep = fontSize * 0.3528 * lineHeight;
    addPageIfNeeded(lines.length * lineStep + gap);
    doc.text(lines, left + indent, y, {
      align,
      maxWidth: width - indent,
      lineHeightFactor: lineHeight,
    });
    y += lines.length * lineStep + gap;
    setBody();
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(model.title, pageWidth / 2, y, { align: "center" });
  y += 12;

  model.blocks.forEach((block) => paragraph(block.text, block));

  // Tanda tangan mengikuti akhir isi surat setelah dua baris kosong.
  // Hanya pindah ke halaman berikutnya bila ruang tanda tangan memang tidak cukup.
  y += 8.4;
  addPageIfNeeded(62);
  const signatureY = y;

  doc.setFont("helvetica", "normal");

  model.items.forEach((item) => {
    if (item.type === "box") {
      doc.rect(item.x, signatureY + item.dy, item.w, item.h);
      return;
    }

    doc.setFontSize(item.size);
    doc.text(
      item.text,
      item.x,
      signatureY + item.dy,
      item.align ? { align: item.align } : undefined,
    );
  });

  doc.save(model.filename);
}

// Pemisahan halaman untuk pratinjau: memakai aturan yang sama persis dengan
// PDF (satu paragraf tidak dipotong; batas bawah 270 mm; tanda tangan butuh
// ruang 62 mm, kalau kurang pindah ke halaman baru).
let skmPengukur = null;

function paginateSkm(model) {
  if (!skmPengukur) {
    skmPengukur = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });
  }

  const doc = skmPengukur;
  const width = 210 - 19.05 * 2;
  const pages = [{ blocks: [], signature: null }];
  let y = 25.4 + 12; // judul

  const halamanBaru = () => {
    pages.push({ blocks: [], signature: null });
    y = 25.4;
  };

  model.blocks.forEach((block) => {
    const {
      bold = false,
      indent = 0,
      gap = 2.1,
      fontSize = 10,
      lineHeight = 1.18,
    } = block;

    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(fontSize);

    const lines = doc.splitTextToSize(String(block.text || ""), width - indent);
    const needed = lines.length * (fontSize * 0.3528 * lineHeight) + gap;

    if (y + needed > 270) halamanBaru();

    pages[pages.length - 1].blocks.push(block);
    y += needed;
  });

  y += 8.4;

  let jarakTtd = 8.4;

  if (y + 62 > 270) {
    halamanBaru();
    jarakTtd = 0;
  }

  pages[pages.length - 1].signature = { gap: jarakTtd };

  return pages;
}

// mm (satuan PDF) -> em. Pada kertas pratinjau 1em = 10 pt = 3,528 mm.
const emMm = (mm) => `${(mm / 3.528).toFixed(3)}em`;

function PreviewSkm({ form }) {
  const [jenis, setJenis] = useState("pihak-ketiga");
  // "fit"  : lebar kertas mengikuti layar (tidak terpotong)
  // "asli" : ukuran kertas A4 sebenarnya, digeser ke samping
  const [mode, setMode] = useState("fit");

  const model = useMemo(() => buildSkmDoc(form, jenis), [form, jenis]);
  const pages = useMemo(() => paginateSkm(model), [model]);
  const kiri = 19.05;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h3 className="font-semibold text-zinc-900">Pratinjau surat</h3>
        <span className="text-xs text-zinc-500">
          {pages.length} halaman · berubah saat data diisi
        </span>
      </div>

      <div className="inline-flex w-full rounded-xl bg-zinc-100 p-1">
        {[
          ["pihak-ketiga", "SKM Pihak Ketiga"],
          ["persediaan", "SKM Persediaan"],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={jenis === key}
            onClick={() => setJenis(key)}
            className={`min-h-11 flex-1 rounded-lg px-3 text-sm font-medium transition ${
              jenis === key
                ? "bg-white text-zinc-900 shadow-sm"
                : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3 px-1 sm:hidden">
        <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs font-medium">
          {[
            ["fit", "Sesuai layar"],
            ["asli", "Ukuran asli"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              aria-pressed={mode === key}
              className={`rounded-md px-3 py-1.5 transition ${
                mode === key
                  ? "bg-zinc-900 text-white"
                  : "text-zinc-600 hover:bg-zinc-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "asli" && (
          <span className="text-xs text-zinc-500">Geser ke samping</span>
        )}
      </div>

      {/* Di layar besar tingginya dibatasi agar tidak melebihi form;
          halaman digulir di dalam kotak ini. */}
      <div className="overflow-auto rounded-2xl border border-zinc-200 bg-zinc-100 p-3 sm:p-4 xl:max-h-[calc(100vh-13rem)]">
        {pages.map((page, index) => (
          <div key={index}>
            <div className="my-3 flex items-center gap-3 text-xs font-medium text-zinc-500 first:mt-0">
              <span className="h-px flex-1 bg-zinc-300" />
              Halaman {index + 1} dari {pages.length}
              <span className="h-px flex-1 bg-zinc-300" />
            </div>

            <div
              className={`mx-auto w-full overflow-hidden bg-white shadow-md ${
                mode === "asli" ? "max-sm:min-w-[794px]" : ""
              }`}
              style={{ containerType: "inline-size", aspectRatio: "210 / 297" }}
            >
              <div
                style={{
                  fontFamily:
                    'Arial, Helvetica, "Liberation Sans", sans-serif',
                  fontSize: "1.6798cqw",
                  color: "#000",
                  padding: `${emMm(25.4)} ${emMm(19.05)} 0`,
                }}
              >
                {index === 0 && (
                  <div
                    style={{
                      textAlign: "center",
                      fontWeight: 700,
                      fontSize: "1.4em",
                      lineHeight: 1.2,
                      marginBottom: emMm(7.4),
                    }}
                  >
                    {model.title}
                  </div>
                )}

                {page.blocks.map((block, i) => (
                  <div
                    key={i}
                    style={{
                      textAlign: "justify",
                      fontWeight: block.bold ? 700 : 400,
                      fontSize: block.fontSize
                        ? `${block.fontSize / 10}em`
                        : "1em",
                      lineHeight: block.lineHeight || 1.18,
                      paddingLeft: block.indent ? emMm(block.indent) : 0,
                      marginBottom: emMm(block.gap ?? 2.1),
                      overflowWrap: "anywhere",
                    }}
                  >
                    {block.text}
                  </div>
                ))}

                {page.signature && (
                  <div
                    style={{
                      position: "relative",
                      marginTop: emMm(page.signature.gap),
                      height: emMm(48),
                    }}
                  >
                    {model.items.map((item, i) =>
                      item.type === "box" ? (
                        <div
                          key={i}
                          style={{
                            position: "absolute",
                            left: emMm(item.x - kiri),
                            top: emMm(item.dy),
                            width: emMm(item.w),
                            height: emMm(item.h),
                            border: "0.07em solid #000",
                          }}
                        />
                      ) : (
                        <div
                          key={i}
                          style={{
                            position: "absolute",
                            left: emMm(item.x - kiri),
                            top: `calc(${emMm(item.dy)} - 0.85em)`,
                            lineHeight: 1,
                            whiteSpace: "nowrap",
                            transform:
                              item.align === "center"
                                ? "translateX(-50%)"
                                : undefined,
                          }}
                        >
                          <span style={{ fontSize: `${item.size / 10}em` }}>
                            {item.text}
                          </span>
                        </div>
                      ),
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  required = false,
  readOnly = false,
  formatOnBlur = true,
  className = "",
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-2 block text-sm font-medium text-zinc-700">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      <input
        type={type}
        value={value ?? ""}
        onChange={(e) => {
          const nextValue = e.target.value;
          onChange(
            formatOnBlur && !readOnly && type === "text"
              ? titleCase(nextValue)
              : nextValue,
          );
        }}
        onBlur={() => {
          if (
            formatOnBlur &&
            !readOnly &&
            type === "text" &&
            String(value || "").trim()
          ) {
            onChange(titleCase(value));
          }
        }}
        placeholder={placeholder}
        required={required}
        readOnly={readOnly}
        className={`min-h-12 w-full min-w-0 rounded-xl border border-zinc-200 px-4 py-3 text-[15px] text-zinc-900 shadow-sm outline-none transition placeholder:text-zinc-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 ${readOnly ? "cursor-default bg-zinc-50 text-zinc-600" : "bg-white"}`}
      />
    </label>
  );
}
function SelectField({
  label,
  value,
  onChange,
  options,
  required = false,
  className = "",
}) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-2 block text-sm font-medium text-zinc-700">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="min-h-12 w-full min-w-0 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-[15px] text-zinc-900 shadow-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
function Section({ title, children, note }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5 md:p-6">
      <div className="mb-5 border-b border-zinc-100 pb-3">
        <h3 className="text-base font-semibold tracking-tight text-zinc-900">
          {title}
        </h3>
        {note && (
          <p className="mt-1.5 text-sm leading-relaxed text-zinc-500">{note}</p>
        )}
      </div>
      <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
        {children}
      </div>
    </section>
  );
}

// mksId: diisi hanya untuk akun MKS agar hanya debitur miliknya yang muncul.
export default function SkmAgunan({ onBack, mksId = null }) {
  const { activeUnit } = useUnit();
  const [category, setCategory] = useState("Semua");
  const [documentSearch, setDocumentSearch] = useState("");
  const [selectedDocument, setSelectedDocument] = useState(
    DOCUMENTS.find((item) => item.id === "skm-agunan"),
  );
  const [selectedPk, setSelectedPk] = useState(null);
  const [showSkmForm, setShowSkmForm] = useState(true);
  const [entryMode, setEntryMode] = useState("manual");
  const [showPicker, setShowPicker] = useState(false);
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    unitCode: activeUnit?.value || "",
  });
  const [units, setUnits] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [loadingOfficers, setLoadingOfficers] = useState(false);
  const [generating, setGenerating] = useState(false);

  const activeUnitUuid = UNIT_UUID[activeUnit?.value];
  useEffect(() => {
    let alive = true;
    async function loadUnits() {
      const { data, error: unitError } = await supabase
        .from("unit")
        .select("id, nama_unit, kode_unit")
        .eq("status", "AKTIF")
        .order("nama_unit");
      if (!alive) return;
      if (unitError) {
        console.error("Gagal memuat unit SKM", unitError);
        return;
      }
      setUnits(data || []);
      const current = data?.find(
        (u) => u.kode_unit === (activeUnit?.value || ""),
      );
      if (current) setForm((old) => ({ ...old, unitCode: current.kode_unit }));
    }
    loadUnits();
    return () => {
      alive = false;
    };
  }, [activeUnit?.value]);

  useEffect(() => {
    let alive = true;
    async function loadOfficer() {
      const unitId = UNIT_UUID[form.unitCode];
      if (!unitId) {
        setOfficers([]);
        return;
      }
      setLoadingOfficers(true);
      const { data, error: officerError } = await supabase
        .from("pegawai")
        .select("id, nama, jabatan, jenis_pegawai")
        .eq("unit_id", unitId)
        .eq("jenis_pegawai", "PENGAWAS")
        .eq("aktif", true)
        .order("nama");
      if (!alive) return;
      if (officerError) {
        console.error("Gagal memuat pejabat Pengawas:", officerError);
        setOfficers([]);
      } else {
        setOfficers(data || []);
        if (data?.length)
          setForm((old) => ({
            ...old,
            pejabatNama: data[0].nama,
            pejabatJabatan: data[0].jabatan || "",
          }));
        else
          setForm((old) => ({ ...old, pejabatNama: "", pejabatJabatan: "" }));
      }
      setLoadingOfficers(false);
    }
    loadOfficer();
    return () => {
      alive = false;
    };
  }, [form.unitCode]);

  const visibleDocuments = useMemo(() => {
    const keyword = documentSearch.trim().toLowerCase();
    return DOCUMENTS.filter(
      (item) =>
        (category === "Semua" || item.category === category) &&
        (!keyword || item.name.toLowerCase().includes(keyword)),
    );
  }, [category, documentSearch]);
  const setValue = (key, value) =>
    setForm((old) => {
      const next = { ...old, [key]: value };
      if (key === "debiturStatusPerkawinan" && value !== "MENIKAH") {
        next.debiturPasanganNama = "";
        next.debiturPasanganNik = "";
      }
      if (key === "pemilikStatusPerkawinan" && value !== "MENIKAH") {
        next.pemilikPasanganNama = "";
        next.pemilikPasanganNik = "";
      }

      // Saat alamat pemilik disamakan, salin alamat debitur dan terus sinkronkan
      // setiap kali bagian alamat debitur diubah.
      if (key === "pemilikSamaAlamatDebitur" && value === true) {
        for (const debtorKey of DEBTOR_ADDRESS_KEYS) {
          const ownerKey = debtorKey.replace("debitur", "pemilik");
          next[ownerKey] = old[debtorKey] || "";
        }
      } else if (
        old.pemilikSamaAlamatDebitur &&
        DEBTOR_ADDRESS_KEYS.includes(key)
      ) {
        const ownerKey = key.replace("debitur", "pemilik");
        next[ownerKey] = value;
      }

      // Pemilik agunan = pasangan debitur: ikuti data pasangan di atas.
      if (key === "pemilikHubungan" && value === "PASANGAN") {
        next.debiturStatusPerkawinan = "MENIKAH";
      }

      if (
        key === "pemilikHubungan" &&
        old.pemilikHubungan === "PASANGAN" &&
        value !== "PASANGAN"
      ) {
        Object.assign(next, {
          pemilikNama: "",
          pemilikNik: "",
          pemilikStatusPerkawinan: "BELUM_MENIKAH",
          pemilikPasanganNama: "",
          pemilikPasanganNik: "",
          pemilikSamaAlamatDebitur: false,
        });
      }

      if (next.pemilikHubungan === "PASANGAN") {
        Object.assign(next, sinkronPasanganPemilik(next));
      }

      return next;
    });

  function setAgunanItem(index, key, value) {
    setForm((old) => ({
      ...old,
      agunanList: (old.agunanList || []).map((item, i) =>
        i === index ? { ...item, [key]: value } : item,
      ),
    }));
  }
  function addAgunanItem() {
    setForm((old) => ({
      ...old,
      agunanList: [
        ...(old.agunanList || []),
        {
          jenisDokumen: "SHM",
          jenisDokumenLainnya: "",
          nomorDokumen: "",
          desaAgunan: "",
          atasNamaDokumen: old.pemilikNama || "",
          luasAgunan: "",
        },
      ],
    }));
  }
  function removeAgunanItem(index) {
    setForm((old) => ({
      ...old,
      agunanList: (old.agunanList || []).filter((_, i) => i !== index),
    }));
  }

  function chooseDocument(document) {
    setSelectedDocument(document);
    setSelectedPk(null);
    setShowSkmForm(false);
  }
  function backToCatalog() {
    onBack?.();
  }
  function choosePk(pk) {
    const daftar = agunanSkmDari(pk);
    const pertama = daftar[0] || {};
    const unitCode =
      cariUnit(pk.unit_id)?.value ||
      "";

    const gDebitur = jkDari(pk.jenis_kelamin, "L");
    const hubungan = String(pertama.hubungan_dengan_debitur || "");
    const pemilikPasangan = /^(istri|suami|pasangan|spouse)$/i.test(hubungan);
    const gPemilik = pemilikPasangan
      ? gDebitur === "L"
        ? "P"
        : "L"
      : /ibu/i.test(hubungan)
        ? "P"
        : "L";

    const alamatDebitur = {
      Jalan: titleCase(pk.alamat_jalan),
      Rt: String(pk.rt || "").trim(),
      Rw: String(pk.rw || "").trim(),
      Desa: titleCase(pk.alamat_desa_kelurahan),
      Kecamatan: titleCase(pk.alamat_kecamatan),
      Kabupaten: titleCase(pk.alamat_kabupaten),
    };

    const alamatPemilik = {
      Jalan: titleCase(pertama.pemilik_alamat_jalan),
      Rt: String(pertama.pemilik_alamat_rt || "").trim(),
      Rw: String(pertama.pemilik_alamat_rw || "").trim(),
      Desa: titleCase(pertama.pemilik_alamat_desa),
      Kecamatan: titleCase(pertama.pemilik_alamat_kecamatan),
      Kabupaten: titleCase(pertama.pemilik_alamat_kabupaten),
    };

    const pemilikAdaAlamat = Object.values(alamatPemilik).some(Boolean);
    const alamatPakai =
      pemilikAdaAlamat || !pemilikPasangan ? alamatPemilik : alamatDebitur;

    const statusDebitur = perkawinanDari(pk.status_debitur, gDebitur);
    const adaPasangan = Boolean(pk.nama_pasangan);

    setSelectedPk(pk);
    setForm((old) => {
      const next = {
        ...EMPTY_FORM,
        tanggalDokumen: old.tanggalDokumen || todayLocal(),
        unitCode: unitCode || old.unitCode,
        pejabatNama: old.pejabatNama,
        pejabatJabatan: old.pejabatJabatan,

        debiturNama: titleCase(pk.nama_debitur),
        debiturGender: gDebitur,
        debiturTglLahir: pk.tanggal_lahir || "",
        debiturNik: pk.nomor_ktp || "",
        debiturStatusPerkawinan: adaPasangan ? "MENIKAH" : statusDebitur,
        debiturPasanganNama: adaPasangan ? titleCase(pk.nama_pasangan) : "",
        debiturPasanganGender: gDebitur === "L" ? "P" : "L",
        debiturPasanganNik: adaPasangan ? pk.nik_pasangan || "" : "",

        pemilikHubungan: hubunganDari(hubungan),
        pemilikNama: titleCase(pertama.nama_pemilik),
        pemilikGender: gPemilik,
        pemilikNik: pertama.nomor_ktp_pemilik || "",
        pemilikStatusPerkawinan: pemilikPasangan ? "MENIKAH" : "BELUM_MENIKAH",
        pemilikPasanganNama: pemilikPasangan ? titleCase(pk.nama_debitur) : "",
        pemilikPasanganGender: pemilikPasangan ? gDebitur : "P",
        pemilikPasanganNik: pemilikPasangan ? pk.nomor_ktp || "" : "",

        nomorPk: pk.nomor_pk || "",
        tanggalPk: pk.tanggal_pk || "",
        jenisFasilitas: getProduct(pk) || "KUR",
        limitKredit: pk.limit_kredit
          ? String(Math.round(Number(pk.limit_kredit)))
          : "",

        atasNamaDokumen: titleCase(pertama.nama_pemilik),
        agunanList: daftar.map((item) => ({
          jenisDokumen: item.jenis_agunan || "SHM",
          jenisDokumenLainnya: "",
          nomorDokumen: item.nomor_sertifikat || "",
          desaAgunan: titleCase(item.desa_kelurahan),
          atasNamaDokumen: titleCase(item.nama_pemilik),
          luasAgunan: item.luas_tanah
            ? String(Math.round(Number(item.luas_tanah)))
            : "",
        })),
      };

      for (const [bagian, nilai] of Object.entries(alamatDebitur)) {
        next[`debitur${bagian}`] = nilai;
      }

      for (const [bagian, nilai] of Object.entries(alamatPakai)) {
        next[`pemilik${bagian}`] = nilai;
      }

      // Pemilik = pasangan: NIK-nya diambil dari data pasangan debitur,
      // dan NIK debitur otomatis menjadi NIK pasangan pemilik.
      if (next.pemilikHubungan === "PASANGAN") {
        if (!next.debiturPasanganNama) {
          next.debiturStatusPerkawinan = "MENIKAH";
          next.debiturPasanganNama = titleCase(pertama.nama_pemilik);
          next.debiturPasanganNik = pertama.nomor_ktp_pemilik || "";
          next.debiturPasanganGender = gPemilik;
        }

        Object.assign(next, sinkronPasanganPemilik(next));
      }

      return next;
    });

    setEntryMode("database");
    setShowPicker(false);
  }
  function validateSkm() {
    const required = [
      "debiturNama",
      "debiturTglLahir",
      "debiturNik",
      "debiturJalan",
      "debiturRt",
      "debiturRw",
      "debiturDesa",
      "debiturKecamatan",
      "debiturKabupaten",
      "pemilikNama",
      "pemilikTglLahir",
      "pemilikNik",
      "pemilikJalan",
      "pemilikRt",
      "pemilikRw",
      "pemilikDesa",
      "pemilikKecamatan",
      "pemilikKabupaten",
      "nomorPk",
      "tanggalPk",
      "limitKredit",
      "pejabatNama",
      "pejabatJabatan",
    ];
    const missing = required.filter((key) => !String(form[key] || "").trim());
    if (isMarried(form.debiturStatusPerkawinan)) {
      if (!String(form.debiturPasanganNama || "").trim())
        missing.push("nama pasangan debitur");
      if (!String(form.debiturPasanganNik || "").trim())
        missing.push("NIK pasangan debitur");
    }
    if (isMarried(form.pemilikStatusPerkawinan)) {
      if (!String(form.pemilikPasanganNama || "").trim())
        missing.push("nama pasangan pemilik agunan");
      if (!String(form.pemilikPasanganNik || "").trim())
        missing.push("NIK pasangan pemilik agunan");
    }
    if (!Array.isArray(form.agunanList) || !form.agunanList.length)
      missing.push("minimal satu data agunan sertifikat");
    (form.agunanList || []).forEach((item, index) => {
      const label = `agunan ${index + 1}`;
      if (!String(item.nomorDokumen || "").trim())
        missing.push(`nomor dokumen ${label}`);
      if (!String(item.desaAgunan || "").trim()) missing.push(`desa ${label}`);
      if (!String(item.atasNamaDokumen || "").trim())
        missing.push(`nama pemegang ${label}`);
      if (!String(item.luasAgunan || "").trim()) missing.push(`luas ${label}`);
      if (
        item.jenisDokumen === "LAINNYA" &&
        !String(item.jenisDokumenLainnya || "").trim()
      )
        missing.push(`jenis dokumen ${label}`);
    });
    if (
      !ageAt(form.debiturTglLahir, form.tanggalDokumen) ||
      !ageAt(form.pemilikTglLahir, form.tanggalDokumen)
    )
      missing.push("tanggal lahir tidak valid");
    if (numeric(form.limitKredit) <= 0) missing.push("limit pinjaman");
    else if (!limitMemenuhi(form.jenisFasilitas, numeric(form.limitKredit)))
      missing.push(
        "limit di luar ketentuan SKM Agunan (KUM di atas Rp25 juta s.d. Rp500 juta, KUR/KPP di atas Rp100 juta s.d. Rp500 juta)",
      );

    // Agunan wajib milik pihak ketiga, bukan atas nama debitur sendiri.
    const debitur = normalNama(form.debiturNama);
    const milikDebitur =
      debitur &&
      (normalNama(form.pemilikNama) === debitur ||
        (form.agunanList || []).some(
          (item) => normalNama(item.atasNamaDokumen) === debitur,
        ));

    if (milikDebitur)
      missing.push(
        "agunan atas nama debitur sendiri tidak dapat memakai SKM Agunan (pemilik harus orang tua atau pasangan)",
      );
    if (
      form.jenisAgunan === "LAINNYA" &&
      !String(form.jenisAgunanLainnya || "").trim()
    )
      missing.push("jenis agunan lainnya");
    return [...new Set(missing)];
  }
  function generateBothPdfs(event) {
    event.preventDefault();
    const missing = validateSkm();
    if (missing.length) {
      alert(
        `Lengkapi data wajib terlebih dahulu. Periksa: ${missing.join(", ")}`,
      );
      return;
    }
    setGenerating(true);
    try {
      createSkmPdf({ form, kind: "pihak-ketiga" });
      createSkmPdf({ form, kind: "persediaan" });
    } catch (err) {
      console.error(err);
      alert("PDF gagal dibuat. Silakan periksa kembali data dan coba lagi.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-0 pb-24 sm:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-zinc-500">
            <FolderOpen size={16} />
            <span>Administrasi</span>
            <ChevronRight size={14} />
            <button
              type="button"
              onClick={backToCatalog}
              className="text-zinc-600 hover:text-zinc-900"
            >
              Assesoir PK
            </button>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900">
            SKM Agunan
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Surat kuasa menjaminkan agunan milik pihak ketiga.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm">
          <Building2 size={16} className="text-zinc-500" />
          <span className="font-medium">{activeUnit?.name || "-"}</span>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={backToCatalog}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-zinc-900"
        >
          <ArrowLeft size={17} /> Kembali ke menu
        </button>
      </div>
      {showSkmForm ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_30rem] xl:items-start">
        <form onSubmit={generateBothPdfs} className="min-w-0 space-y-5">
          {/* SWITCH METODE ISIAN */}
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
                    aria-pressed={entryMode === key}
                    onClick={() => {
                      if (key === "database") {
                        setShowPicker(true);
                      } else {
                        setEntryMode("manual");
                        setSelectedPk(null);
                      }
                    }}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition sm:flex-none ${
                      entryMode === key
                        ? "bg-white text-zinc-900 shadow-sm"
                        : "text-zinc-600 hover:text-zinc-900"
                    }`}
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
                    {selectedPk.nomor_pk || "Tanpa nomor PK"} · ganti PK
                  </button>
                ) : (
                  "Isi sendiri, atau ambil dari Database PK."
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
            <div className="font-semibold">Ketentuan SKM Agunan</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-amber-900/90">
              <li>
                Agunan harus milik pihak ketiga (ayah/ibu debitur, pasangan,
                atau orang tua pasangan), bukan atas nama debitur sendiri.
              </li>
              <li>
                Agunan yang diikat: KUM di atas Rp25 juta s.d. Rp500 juta, atau
                KUR/KPP di atas Rp100 juta s.d. Rp500 juta.
              </li>
            </ul>
          </div>
          <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm leading-relaxed text-blue-950 sm:p-5">
            <div className="font-semibold">
              Dua dokumen dalam satu pengisian
            </div>
            <p className="mt-1 text-blue-900/80">
              Setelah data lengkap, sistem membuat SKM Pihak Ketiga dan SKM
              Persediaan sebagai dua file PDF terpisah. Data formulir tidak
              disimpan ke database.
            </p>
          </div>
          <Section title="Tanggal Dokumen dan Unit Kerja">
            <Field
              label="Tanggal dokumen"
              type="date"
              value={form.tanggalDokumen}
              onChange={(v) => setValue("tanggalDokumen", v)}
              required
            />
            <SelectField
              label="Unit kerja"
              value={form.unitCode}
              onChange={(v) => setValue("unitCode", v)}
              options={units.map((u) => ({
                value: u.kode_unit,
                label: u.nama_unit,
              }))}
              required
            />
            <label className="block sm:col-span-2">
              <span className="mb-1.5 block text-xs font-medium text-zinc-600">
                Pejabat/Pengawas penandatangan
              </span>
              <select
                value={form.pejabatNama}
                onChange={(e) => {
                  const p = officers.find((x) => x.nama === e.target.value);
                  setForm((old) => ({
                    ...old,
                    pejabatNama: p?.nama || "",
                    pejabatJabatan: p?.jabatan || "",
                  }));
                }}
                required
                className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2.5 text-sm"
              >
                {loadingOfficers ? (
                  <option value="">Memuat pejabat...</option>
                ) : officers.length ? (
                  officers.map((p) => (
                    <option key={p.id} value={p.nama}>
                      {p.nama} — {p.jabatan}
                    </option>
                  ))
                ) : (
                  <option value="">Pengawas aktif tidak ditemukan</option>
                )}
              </select>
            </label>
            <div className="text-xs text-zinc-500 sm:col-span-2">
              Nama dan jabatan diambil dari data pegawai aktif dengan jenis
              PENGAWAS pada unit yang dipilih.
            </div>
          </Section>
          <Section title="Data Debitur">
            <Field
              label="Nama debitur"
              value={form.debiturNama}
              onChange={(v) => setValue("debiturNama", v)}
              required
            />
            <SelectField
              label="Jenis kelamin"
              value={form.debiturGender}
              onChange={(v) => setValue("debiturGender", v)}
              options={[
                { value: "L", label: "Laki-laki (Tuan)" },
                { value: "P", label: "Perempuan (Nyonya)" },
              ]}
            />
            <SelectField
              label="Status perkawinan"
              value={form.debiturStatusPerkawinan}
              onChange={(v) => setValue("debiturStatusPerkawinan", v)}
              options={[
                { value: "MENIKAH", label: "Menikah" },
                { value: "BELUM_MENIKAH", label: "Belum menikah" },
                { value: "DUDA", label: "Duda" },
                { value: "JANDA", label: "Janda" },
              ]}
              required
            />
            <Field
              label="Tanggal lahir (umur otomatis)"
              type="date"
              value={form.debiturTglLahir}
              onChange={(v) => setValue("debiturTglLahir", v)}
              required
            />
            <Field
              label="Umur saat tanggal dokumen"
              value={
                ageAt(form.debiturTglLahir, form.tanggalDokumen)
                  ? `${ageAt(form.debiturTglLahir, form.tanggalDokumen)} tahun`
                  : "-"
              }
              onChange={() => {}}
              readOnly
            />
            <Field
              label="NIK debitur"
              value={form.debiturNik}
              onChange={(v) => setValue("debiturNik", v)}
              formatOnBlur={false}
              required
            />
            <Field
              label="Jalan"
              value={form.debiturJalan}
              onChange={(v) => setValue("debiturJalan", v)}
              required
            />
            <Field
              label="RT"
              value={form.debiturRt}
              onChange={(v) => setValue("debiturRt", v)}
              required
            />
            <Field
              label="RW"
              value={form.debiturRw}
              onChange={(v) => setValue("debiturRw", v)}
              required
            />
            <Field
              label="Desa"
              value={form.debiturDesa}
              onChange={(v) => setValue("debiturDesa", v)}
              required
            />
            <Field
              label="Kecamatan"
              value={form.debiturKecamatan}
              onChange={(v) => setValue("debiturKecamatan", v)}
              required
            />
            <Field
              label="Kabupaten"
              value={form.debiturKabupaten}
              onChange={(v) => setValue("debiturKabupaten", v)}
              required
            />
          </Section>
          {isMarried(form.debiturStatusPerkawinan) && (
            <Section
              title="Data Pasangan Debitur"
              note="Data pasangan wajib diisi untuk SKM Persediaan."
            >
              <Field
                label="Nama pasangan"
                value={form.debiturPasanganNama}
                onChange={(v) => setValue("debiturPasanganNama", v)}
                required
              />
              <SelectField
                label="Jenis kelamin pasangan"
                value={form.debiturPasanganGender}
                onChange={(v) => setValue("debiturPasanganGender", v)}
                options={[
                  { value: "L", label: "Laki-laki (Tuan)" },
                  { value: "P", label: "Perempuan (Nyonya)" },
                ]}
              />
              <Field
                label="NIK pasangan"
                value={form.debiturPasanganNik}
                onChange={(v) => setValue("debiturPasanganNik", v)}
                formatOnBlur={false}
                required
              />
            </Section>
          )}
          <Section
            title="Data Pemilik Agunan"
            note="Centang jika alamat pemilik agunan sama dengan alamat debitur. Alamat akan mengikuti data debitur secara otomatis."
          >
            <SelectField
              label="Hubungan pemilik dengan debitur"
              value={form.pemilikHubungan}
              onChange={(v) => setValue("pemilikHubungan", v)}
              className="sm:col-span-2"
              options={[
                { value: "PASANGAN", label: "Pasangan debitur (suami/istri)" },
                { value: "ORANG_TUA", label: "Orang tua debitur (ayah/ibu)" },
                {
                  value: "ORANG_TUA_PASANGAN",
                  label: "Orang tua pasangan debitur",
                },
                { value: "LAINNYA", label: "Pihak ketiga lainnya" },
              ]}
            />
            {form.pemilikHubungan === "PASANGAN" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-relaxed text-emerald-900 sm:col-span-2">
                Nama, jenis kelamin, dan NIK pemilik mengikuti data pasangan
                debitur. Data debitur otomatis menjadi data pasangan pemilik
                agunan, begitu juga alamatnya.
              </div>
            )}
            <label className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-sm text-blue-950 sm:col-span-2">
              <input
                type="checkbox"
                checked={Boolean(form.pemilikSamaAlamatDebitur)}
                onChange={(e) =>
                  setValue("pemilikSamaAlamatDebitur", e.target.checked)
                }
                className="mt-0.5 size-4 shrink-0 rounded border-zinc-300"
              />
              <span>
                <span className="block font-semibold">
                  Samakan alamat pemilik agunan dengan alamat debitur
                </span>
                <span className="mt-0.5 block text-xs text-blue-900/75">
                  Jalan, RT/RW, desa, kecamatan, dan kabupaten akan disalin dan
                  tetap tersinkron.
                </span>
              </span>
            </label>
            <Field
              label="Nama pemilik agunan"
              value={form.pemilikNama}
              onChange={(v) => setValue("pemilikNama", v)}
              required
              readOnly={form.pemilikHubungan === "PASANGAN"}
            />
            <SelectField
              label="Jenis kelamin"
              value={form.pemilikGender}
              onChange={(v) => setValue("pemilikGender", v)}
              options={[
                { value: "L", label: "Laki-laki (Tuan)" },
                { value: "P", label: "Perempuan (Nyonya)" },
              ]}
            />
            <SelectField
              label="Status perkawinan"
              value={form.pemilikStatusPerkawinan}
              onChange={(v) => setValue("pemilikStatusPerkawinan", v)}
              options={[
                { value: "MENIKAH", label: "Menikah" },
                { value: "BELUM_MENIKAH", label: "Belum menikah" },
                { value: "DUDA", label: "Duda" },
                { value: "JANDA", label: "Janda" },
              ]}
              required
            />
            <Field
              label="Tanggal lahir (umur otomatis)"
              type="date"
              value={form.pemilikTglLahir}
              onChange={(v) => setValue("pemilikTglLahir", v)}
              required
            />
            <Field
              label="Umur saat tanggal dokumen"
              value={
                ageAt(form.pemilikTglLahir, form.tanggalDokumen)
                  ? `${ageAt(form.pemilikTglLahir, form.tanggalDokumen)} tahun`
                  : "-"
              }
              onChange={() => {}}
              readOnly
            />
            <Field
              label="NIK pemilik agunan"
              value={form.pemilikNik}
              onChange={(v) => setValue("pemilikNik", v)}
              formatOnBlur={false}
              required
              readOnly={form.pemilikHubungan === "PASANGAN"}
            />
            <Field
              label="Jalan"
              value={form.pemilikJalan}
              onChange={(v) => setValue("pemilikJalan", v)}
              required
              readOnly={form.pemilikSamaAlamatDebitur}
            />
            <Field
              label="RT"
              value={form.pemilikRt}
              onChange={(v) => setValue("pemilikRt", v)}
              required
              readOnly={form.pemilikSamaAlamatDebitur}
            />
            <Field
              label="RW"
              value={form.pemilikRw}
              onChange={(v) => setValue("pemilikRw", v)}
              required
              readOnly={form.pemilikSamaAlamatDebitur}
            />
            <Field
              label="Desa"
              value={form.pemilikDesa}
              onChange={(v) => setValue("pemilikDesa", v)}
              required
              readOnly={form.pemilikSamaAlamatDebitur}
            />
            <Field
              label="Kecamatan"
              value={form.pemilikKecamatan}
              onChange={(v) => setValue("pemilikKecamatan", v)}
              required
              readOnly={form.pemilikSamaAlamatDebitur}
            />
            <Field
              label="Kabupaten"
              value={form.pemilikKabupaten}
              onChange={(v) => setValue("pemilikKabupaten", v)}
              required
              readOnly={form.pemilikSamaAlamatDebitur}
            />
          </Section>
          {isMarried(form.pemilikStatusPerkawinan) && (
            <Section
              title="Data Pasangan Pemilik Agunan"
              note="Data pasangan wajib diisi untuk SKM Pihak Ketiga."
            >
              <Field
                label="Nama pasangan"
                value={form.pemilikPasanganNama}
                onChange={(v) => setValue("pemilikPasanganNama", v)}
                required
                readOnly={form.pemilikHubungan === "PASANGAN"}
              />
              <SelectField
                label="Jenis kelamin pasangan"
                value={form.pemilikPasanganGender}
                onChange={(v) => setValue("pemilikPasanganGender", v)}
                options={[
                  { value: "L", label: "Laki-laki (Tuan)" },
                  { value: "P", label: "Perempuan (Nyonya)" },
                ]}
              />
              <Field
                label="NIK pasangan"
                value={form.pemilikPasanganNik}
                onChange={(v) => setValue("pemilikPasanganNik", v)}
                formatOnBlur={false}
                required
                readOnly={form.pemilikHubungan === "PASANGAN"}
              />
            </Section>
          )}
          <Section title="Data Pinjaman">
            <Field
              label="Nomor PK"
              value={form.nomorPk}
              onChange={(v) => setValue("nomorPk", v)}
              formatOnBlur={false}
              required
            />
            <Field
              label="Tanggal PK"
              type="date"
              value={form.tanggalPk}
              onChange={(v) => setValue("tanggalPk", v)}
              required
            />
            <SelectField
              label="Jenis fasilitas"
              value={form.jenisFasilitas}
              onChange={(v) => setValue("jenisFasilitas", v)}
              options={["KUR", "KUM", "KPP", "KSM"].map((v) => ({
                value: v,
                label: v,
              }))}
            />
            <Field
              label="Limit pinjaman (Rp)"
              value={form.limitKredit ? formatNumber(form.limitKredit) : ""}
              onChange={(v) =>
                setValue("limitKredit", v.replace(/[^0-9]/g, ""))
              }
            />
          </Section>
          <Section
            title="Data Agunan Sertifikat"
            note="Tambahkan seluruh sertifikat/agunan. Pada PDF SKM Pihak Ketiga, data akan ditulis berurutan a., b., c., dan seterusnya."
          >
            <div className="sm:col-span-2 space-y-4">
              {(form.agunanList || []).map((item, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-zinc-200 p-4"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold text-zinc-800">
                      Agunan {letterLabel(index)}.
                    </div>
                    {(form.agunanList || []).length > 1 && (
                      <button
                        type="button"
                        onClick={async (klik) => { if (!(await konfirmasiHapus("agunan ini"))) return; (() => removeAgunanItem(index))(klik); }}
                        className="text-xs font-medium text-red-600 hover:text-red-700"
                      >
                        Hapus agunan
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                    <SelectField
                      label="Jenis dokumen"
                      value={item.jenisDokumen}
                      onChange={(v) => setAgunanItem(index, "jenisDokumen", v)}
                      options={[
                        { value: "SHM", label: "SHM" },
                        { value: "SHGB", label: "SHGB" },
                        { value: "SHM NIB", label: "SHM NIB" },
                        { value: "LAINNYA", label: "Lainnya (isi manual)" },
                      ]}
                      required
                    />
                    {item.jenisDokumen === "LAINNYA" && (
                      <Field
                        label="Jenis dokumen lainnya"
                        value={item.jenisDokumenLainnya}
                        onChange={(v) =>
                          setAgunanItem(index, "jenisDokumenLainnya", v)
                        }
                        required
                      />
                    )}
                    <Field
                      label="Nomor dokumen/sertifikat"
                      value={item.nomorDokumen}
                      onChange={(v) => setAgunanItem(index, "nomorDokumen", v)}
                      formatOnBlur={false}
                      required
                    />
                    <Field
                      label="Desa lokasi agunan"
                      value={item.desaAgunan}
                      onChange={(v) => setAgunanItem(index, "desaAgunan", v)}
                      required
                    />
                    <Field
                      label="Atas nama dokumen/sertifikat"
                      value={item.atasNamaDokumen}
                      onChange={(v) =>
                        setAgunanItem(index, "atasNamaDokumen", v)
                      }
                      required
                    />
                    <Field
                      label="Luas agunan (m²)"
                      value={
                        item.luasAgunan ? formatNumber(item.luasAgunan) : ""
                      }
                      onChange={(v) =>
                        setAgunanItem(
                          index,
                          "luasAgunan",
                          v.replace(/[^0-9]/g, ""),
                        )
                      }
                      placeholder="Contoh: 20.012"
                      required
                    />
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={addAgunanItem}
                className="inline-flex items-center gap-2 rounded-xl border border-dashed border-zinc-300 px-4 py-3 text-sm font-semibold text-zinc-700 hover:border-zinc-500 hover:bg-zinc-50"
              >
                + Tambah Agunan
              </button>
            </div>
          </Section>
          <Section
            title="Data Agunan Persediaan"
            note="Pilih jenis objek agunan yang akan dicantumkan pada SKM Persediaan."
          >
            <SelectField
              label="Jenis agunan persediaan"
              value={
                [
                  "Tanah dan Bangunan",
                  "Tanah dan Rumah",
                  "Tanah Perkebunan",
                ].includes(form.jenisAgunan)
                  ? form.jenisAgunan
                  : form.jenisAgunan === "LAINNYA"
                    ? "LAINNYA"
                    : "LAINNYA"
              }
              onChange={(v) => setValue("jenisAgunan", v)}
              options={[
                { value: "Tanah dan Bangunan", label: "Tanah dan Bangunan" },
                { value: "Tanah dan Rumah", label: "Tanah dan Rumah" },
                { value: "Tanah Perkebunan", label: "Tanah Perkebunan" },
                { value: "LAINNYA", label: "Isi sendiri" },
              ]}
              required
            />
            {form.jenisAgunan === "LAINNYA" && (
              <Field
                label="Jenis agunan (isi sendiri)"
                value={form.jenisAgunanLainnya}
                onChange={(v) => setValue("jenisAgunanLainnya", v)}
                placeholder="Contoh: Tanah Sawah"
                required
              />
            )}
            <Field
              label="Nilai persediaan (otomatis dari limit pinjaman)"
              value={
                form.limitKredit ? formatRupiah(numeric(form.limitKredit)) : "-"
              }
              onChange={() => {}}
              readOnly
            />
          </Section>
          <div className="sticky bottom-2 z-10 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white/95 p-4 shadow-lg backdrop-blur sm:static sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <div className="font-semibold text-zinc-900">
                Buat dua dokumen PDF
              </div>
              <p className="mt-1 text-xs leading-relaxed text-zinc-500">
                SKM Pihak Ketiga dan SKM Persediaan akan diunduh sebagai dua
                file terpisah.
              </p>
            </div>
            <button
              type="submit"
              disabled={generating || loadingOfficers || !officers.length}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <FileDown size={17} />
              {generating ? "Membuat PDF..." : "Generate 2 PDF"}
            </button>
          </div>
        </form>

        <aside className="min-w-0 xl:sticky xl:top-4">
          <PreviewSkm form={form} />
        </aside>
        </div>
      ) : null}

      {showPicker && (
        <PkPickerModal
          unitUuid={activeUnitUuid}
          mksId={mksId}
          judul="Pilih PK untuk SKM Agunan"
          catatan="Hanya PK dengan agunan milik pihak ketiga dan limit sesuai ketentuan."
          kolom={SKM_KOLOM}
          terapkanFilter={filterSkm}
          saringBaris={saringSkm}
          infoBaris={infoSkm}
          onPick={choosePk}
          onClose={() => setShowPicker(false)}
        />
      )}
    </div>
  );
}
