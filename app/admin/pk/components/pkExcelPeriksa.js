/* ============================================================
 * Pemeriksaan isi file import PK sebelum disimpan.
 * Tidak menyentuh database: hasilnya daftar baris siap simpan
 * dan daftar baris yang dilewati beserta alasannya.
 * ========================================================== */

import {
  BIAYA_SKMHT_DEFAULT,
  BUNGA_KUR_DEFAULT,
  JENIS_JIWA,
  addMonths,
  jiwaDefault,
  rekomendasiAsuransi,
  asuradurUntuk,
  bayarOlehSistem,
  kunciDuplikat,
  mmsLewatUsia,
  moralBoleh,
  nilaiPengikatan,
  pesanMmsLewatUsia,
  requiredBinding,
  standarBiaya,
  tanggalAkhirPolis,
  umurSaatPk,
} from "./pkData";
import {
  flattenAgunan,
  isiDariPemilik,
  ownerOptions,
  pasanganPemilikOtomatis,
  perluDataPemilik,
  susunSimpanAgunan,
  ttlPemilikOtomatis,
  withFallback,
} from "./agunanPemilik";
import { premiKalkulator } from "./premiKalkulator";
import { NAMA_KOSONG, PILIH_ASURANSI, susunanSheet } from "./pkExcelKolom";
import { gabungTanggal, kunciKolom, teks } from "./pkExcelNilai";

export const MAKS_BARIS_IMPOR = 1000; // PK
export const MAKS_BARIS_ANAK = 5000; // tiap sheet lain

const idBaru = () => globalThis.crypto.randomUUID();
const sama = (a, b) => kunciKolom(a) === kunciKolom(b);
const adaIsi = (v) => v !== null && v !== undefined && v !== "";
const tanpaIsi = (v) => !kunciKolom(v); // kosong atau hanya tanda strip
const duplikat = (pesan) => ({ jenis: "duplikat", pesan });
const salah = (pesan) => ({ jenis: "salah", pesan });

/* ---------- baca baris satu sheet ---------- */

// Tanggal, Bulan, dan Tahun PK menjadi satu tanggal; template lama sudah berisi tanggal lengkap
function tanggalPk(n) {
  if (typeof n.pk_hari === "string") return { value: n.pk_hari };
  if (!n.pk_hari || !n.pk_bulan || !n.pk_tahun) return { value: null };
  const t = gabungTanggal(n.pk_hari, n.pk_bulan, n.pk_tahun);
  return t.error ? { error: `Tanggal PK dikosongkan: ${t.error}` } : t;
}

function bacaSheet(sheet, rows, refs) {
  const kolom = sheet.kolom.filter((k) => !k.info);
  const isi = (rows || []).slice(1).map((r, i) => ({ r, baris: i + 2 })).filter(({ r }) => r.some((c) => teks(c) !== ""));
  const out = { total: isi.length, data: [], masalah: [], fatal: "" };
  if (!isi.length) return out;

  const judul = rows[0].map(kunciKolom);
  const cariJudul = (head) => (head ? judul.indexOf(kunciKolom(head)) : -1);
  const letak = new Map(kolom.map((k) => [k, cariJudul(k.head) >= 0 ? cariJudul(k.head) : cariJudul(k.headLama)]));
  if (![...letak.values()].some((x) => x >= 0)) {
    out.fatal = `Sheet ${sheet.nama}: judul kolom tidak dikenali. Gunakan template dan jangan ubah baris judulnya.`;
    return out;
  }
  const maks = sheet.id === "pk" ? MAKS_BARIS_IMPOR : MAKS_BARIS_ANAK;
  if (isi.length > maks) {
    out.fatal = `Sheet ${sheet.nama}: terlalu banyak baris (${isi.length}). Maksimal ${maks} baris sekali impor.`;
    return out;
  }
  for (const { r, baris } of isi) {
    const n = {};
    // isian yang tidak terbaca dikosongkan dan dicatat; barisnya tetap diterima
    const catatan = [];
    for (const k of kolom) {
      const i = letak.get(k);
      let h = k.parse(i < 0 ? "" : r[i], refs);
      if (h.error) {
        catatan.push(`${k.head} dikosongkan: ${h.error}`);
        h = k.parse("", refs);
      }
      n[k.key] = h.error || h.value === "" || h.value === undefined ? null : h.value;
    }
    const kosong = kolom.filter((k) => k.wajib && n[k.key] === null && !catatan.some((c) => c.startsWith(`${k.head} dikosongkan`)));
    if (sheet.id === "pk") {
      const t = tanggalPk(n);
      if (t.error) catatan.push(t.error);
      n.tanggal_pk = t.value ?? null;
      ["pk_hari", "pk_bulan", "pk_tahun"].forEach((k) => delete n[k]);
    }
    if (kosong.length && sheet.id !== "asuransi") catatan.unshift(`Belum diisi: ${kosong.map((k) => k.head).join(", ")}.`);
    out.data.push({ baris, n, catatan });
  }
  return out;
}

/* ---------- PK ---------- */

const KOLOM_PASANGAN = [
  "nama_pasangan", "nik_pasangan", "profesi_pasangan", "tempat_lahir_pasangan", "tanggal_lahir_pasangan", "nomor_handphone_pasangan",
  "pasangan_punya_rekening", "cif_pasangan", "rekening_tabungan_pasangan",
];
const ALAMAT_PASANGAN = ["jalan", "rt", "rw", "desa_kelurahan", "kecamatan", "kabupaten"].map((k) => `alamat_pasangan_${k}`);
const menikah = (p) => /^menikah$/i.test(p.status_debitur || "");

// kolom di sheet Data PK yang disimpan ke tabel asuransi dan pengikatan
const KOLOM_TURUNAN = ["jiwa_jenis", "jiwa_premi", "kebakaran_premi", "notaris_biaya"];

export function bangunPayload(n, unitId) {
  const { mks, ...p } = n;
  KOLOM_TURUNAN.forEach((k) => delete p[k]);
  p.nama_debitur ||= NAMA_KOSONG;
  Object.assign(p, { unit_id: unitId, nomor_pk_manual: true, mks_id: mks ?? null });

  if (p.jenis_pengajuan_kredit === "KUR" && !adaIsi(p.bunga_per_tahun)) p.bunga_per_tahun = BUNGA_KUR_DEFAULT;
  p.bunga_per_bulan = adaIsi(p.bunga_per_tahun) ? Number((p.bunga_per_tahun / 12).toFixed(4)) : null;
  if (!p.tanggal_acuan_angsuran) p.tanggal_acuan_angsuran = addMonths(p.tanggal_pk, 1) || null;
  if (!p.addendum_ke) p.tanggal_pk_add_pk_sebelumnya = null;

  // biaya: Umum mengikuti ketentuan standar, Diskon memakai angka yang diisi
  const s = standarBiaya(p.jenis_pengajuan_kredit, p.limit_kredit);
  const rupiahDari = (pct) => Math.round((p.limit_kredit * pct) / 100);
  const beda = (a, b) => adaIsi(a) && Number(a) !== Number(b);
  if (p.biaya_diskon === null || p.biaya_diskon === undefined) {
    p.biaya_diskon = Boolean(s) && (beda(p.biaya_provisi, s.provisiPct) || beda(p.biaya_provisi_rupiah, rupiahDari(s.provisiPct)) || beda(p.biaya_admin, s.admin));
  }
  if (s && !p.biaya_diskon) Object.assign(p, { biaya_provisi: s.provisiPct, biaya_provisi_rupiah: null, biaya_admin: s.admin });
  // cukup salah satu: persen dihitung dari rupiah, atau sebaliknya
  if (!adaIsi(p.biaya_provisi) && adaIsi(p.biaya_provisi_rupiah) && p.limit_kredit) {
    p.biaya_provisi = Number(((p.biaya_provisi_rupiah / p.limit_kredit) * 100).toFixed(4));
  }
  const pct = p.biaya_provisi ?? s?.provisiPct ?? null;
  const admin = p.biaya_admin ?? s?.admin ?? null;
  p.biaya_provisi = pct;
  p.biaya_admin = admin;
  p.biaya_provisi_rupiah ??= pct === null || !p.limit_kredit ? null : rupiahDari(pct);
  p.biaya_admin_persen = admin === null || !p.limit_kredit ? null : Number(((admin / p.limit_kredit) * 100).toFixed(4));
  p.total_biaya = pct === null && admin === null ? null : (p.biaya_provisi_rupiah || 0) + (admin || 0);
  p.nominal_blokir_angsuran = p.blokir_angsuran_kali && p.angsuran_kredit ? p.blokir_angsuran_kali * p.angsuran_kredit : null;

  // data pasangan hanya untuk debitur menikah
  if (menikah(p)) {
    if (p.pasangan_punya_rekening === null && (p.cif_pasangan || p.rekening_tabungan_pasangan)) p.pasangan_punya_rekening = true;
    if (p.alamat_pasangan_sama_debitur === null) {
      p.alamat_pasangan_sama_debitur = Boolean(p.nama_pasangan) && !ALAMAT_PASANGAN.some((k) => p[k]);
    }
  } else {
    KOLOM_PASANGAN.forEach((k) => (p[k] = null));
    p.alamat_pasangan_sama_debitur = false;
  }
  if (!menikah(p) || p.alamat_pasangan_sama_debitur) ALAMAT_PASANGAN.forEach((k) => (p[k] = null));
  return p;
}

/* ---------- mencari PK dan agunan yang dirujuk ---------- */

// PK yang cocok dengan rekening dan nomor PK; nama hanya dipakai bila keduanya kosong
function cariPk(n, daftar) {
  if (!n.ref_rekening && !n.ref_nomor_pk && !n.ref_nama) return [];
  return daftar.filter(
    (t) =>
      (!n.ref_rekening || sama(t.pk.rekening_kredit, n.ref_rekening)) &&
      (!n.ref_nomor_pk || sama(t.pk.nomor_pk, n.ref_nomor_pk)) &&
      (n.ref_rekening || n.ref_nomor_pk || sama(t.pk.nama_debitur, n.ref_nama)) &&
      (teks(t.pk.addendum_ke) || "") === (n.ref_addendum || ""),
  );
}

const nomorAgunan = (a) => (a.jenis_agunan === "BPKB" ? a.nomor_bpkb : a.jenis_agunan === "LAINNYA" ? a.nomor_identitas : a.nomor_sertifikat);

function targetDari(pk, baru, anak) {
  const milik = (rows) => (rows || []).filter((r) => r.pk_id === pk.id);
  return {
    pk,
    baru,
    related: milik(anak?.related),
    asuransi: milik(anak?.asuransi).map((r) => r.jenis_asuransi),
    dokumen: new Set(milik(anak?.dokumen).map((r) => r.document_id)),
    agunan: milik(anak?.agunan).map((a) => {
      const f = flattenAgunan(a);
      return {
        id: a.id,
        lama: true,
        pemilik: a.nama_pemilik,
        nomor: nomorAgunan(f),
        jenis: f.jenis_agunan,
        peran: a.peran_agunan,
        ikat: a.status_pengikatan,
        punyaIkat: Boolean(a.pengikatan),
        migrasi: (a.migrasi || []).map(kunciMigrasi),
      };
    }),
  };
}

const kunciMigrasi = (m) => [m.tanggal_migrasi || "", m.status, kunciKolom(m.asal), kunciKolom(m.tujuan)].join("|");

/** PK yang sudah ada di aplikasi dan dirujuk sheet lain, supaya data anaknya bisa dimuat dulu. */
export function pkLamaDirujuk(buku, pkLama, refs) {
  const daftar = pkLama.map((pk) => ({ pk }));
  const ids = new Set();
  susunanSheet(refs).slice(1).forEach((sheet) => {
    bacaSheet(sheet, buku[sheet.id], refs).data.forEach(({ n }) => cariPk(n, daftar).forEach((t) => ids.add(t.pk.id)));
  });
  return [...ids];
}

/* ---------- penyusun baris tiap sheet: menghasilkan { data } atau masalah ---------- */

const ALAMAT = ["alamat_jalan", "alamat_rt", "alamat_rw", "alamat_desa_kelurahan", "alamat_kecamatan", "alamat_kabupaten"];

function susunPihak(n, t) {
  n.nama ||= NAMA_KOSONG;
  if (t.related.some((r) => sama(r.nama, n.nama) && sama(r.nik, n.nik))) return duplikat(`${n.nama} sudah ada di pihak ketiga PK ini.`);
  const { alamat_sumber: pilihan, ...row } = n;
  const sumber = pilihan || (ALAMAT.some((k) => n[k]) ? "SENDIRI" : "DEBITUR");
  const pertama = t.related[0];
  if (sumber === "PERTAMA" && !pertama) return salah("Ini pihak ketiga pertama di PK ini, jadi Sumber Alamat tidak bisa Sama dengan pihak ketiga pertama.");
  const pk = t.pk;
  if (sumber === "DEBITUR") {
    Object.assign(row, {
      alamat_jalan: pk.alamat_jalan, alamat_rt: pk.rt, alamat_rw: pk.rw,
      alamat_desa_kelurahan: pk.alamat_desa_kelurahan, alamat_kecamatan: pk.alamat_kecamatan, alamat_kabupaten: pk.alamat_kabupaten,
    });
  } else if (sumber === "PERTAMA") {
    const w = withFallback(pertama);
    ALAMAT.forEach((k) => (row[k] = w[k] ?? null));
  }
  Object.assign(row, {
    id: idBaru(),
    has_account: n.has_account ?? Boolean(n.cif || n.savings_account_number),
    alamat_sama_debitur: sumber === "DEBITUR",
    alamat_sama_pihak_pertama: sumber === "PERTAMA",
  });
  t.related.push(row);
  return { data: row };
}

// sumber pemilik yang tidak diisi dicocokkan dari nama pemilik
function pilihPemilik(n, owners) {
  const kelompok = (o) => o.value.split(":")[0];
  const cocokNama = (o) => o.data && sama(o.data.nama, n.nama_pemilik);
  if (n.pemilik_sumber === "PIHAK") return owners.find((o) => kelompok(o) === "PIHAK" && cocokNama(o));
  if (n.pemilik_sumber) return owners.find((o) => o.value === n.pemilik_sumber);
  if (!n.nama_pemilik) return null;
  return owners.find(cocokNama) || owners.find((o) => o.value === "SENDIRI");
}

function susunAgunan(n, t) {
  const pk = t.pk;
  const utama = n.peran_agunan === "UTAMA";
  const catatan = [];
  if (tanpaIsi(n.nomor)) n.nomor = null;
  if (!n.jenis_agunan) n.jenis_agunan = "LAINNYA";
  if (n.jenis_agunan === "LAINNYA") n.jenis_agunan_lainnya ||= "Belum Diisi";
  if (!utama && !moralBoleh(pk.jenis_pengajuan_kredit, pk.limit_kredit)) {
    catatan.push("Periksa perannya: Moral Obligasi hanya untuk KUM di atas Rp25 juta atau KUR di atas Rp100 juta.");
  }
  const serupa = t.agunan.filter((a) => a.jenis === n.jenis_agunan && a.peran === n.peran_agunan);
  if (n.nomor && serupa.some((a) => sama(a.nomor, n.nomor))) return duplikat(`Agunan ${n.nomor} sudah ada di PK ini.`);
  // tanpa nomor: dibandingkan dengan agunan tanpa nomor yang sudah tersimpan
  if (!n.nomor && serupa.some((a) => a.lama && tanpaIsi(a.nomor) && (!n.nama_pemilik || sama(a.pemilik, n.nama_pemilik)))) {
    return duplikat("Agunan tanpa nomor yang serupa sudah ada di PK ini.");
  }
  const ikat = utama ? requiredBinding(pk.jenis_pengajuan_kredit, pk.limit_kredit, n.jenis_agunan, "UTAMA") : "TIDAK_ADA";
  const sertifikat = (j) => j === "SHM" || j === "SHM_NIB";
  if (
    ikat !== "TIDAK_ADA" &&
    t.agunan.some((a) => a.peran === "UTAMA" && sertifikat(a.jenis) && requiredBinding(pk.jenis_pengajuan_kredit, pk.limit_kredit, a.jenis, "UTAMA") !== ikat)
  ) {
    return salah("Agunan Utama dalam satu PK harus memakai jenis pengikatan yang sama. SHM dan SHM NIB menghasilkan pengikatan berbeda pada limit ini.");
  }

  const { nomor: nomorAsli, status_migrasi, ...f } = n;
  // database mewajibkan nomor untuk SHM dan BPKB
  const nomor = nomorAsli ?? (n.jenis_agunan === "LAINNYA" ? null : "-");
  Object.assign(f, {
    nomor_sertifikat: sertifikat(n.jenis_agunan) ? nomor : null,
    nomor_bpkb: n.jenis_agunan === "BPKB" ? nomor : null,
    nomor_identitas: nomor,
    nilai_agunan: n.nilai_agunan ?? pk.limit_kredit,
  });

  // pemilik: kolom yang kosong diisi dari debitur, pasangan, atau pihak ketiga
  const pilihan = pilihPemilik(n, ownerOptions(pk, t.related));
  if (n.pemilik_sumber && !pilihan) {
    catatan.push(
      n.pemilik_sumber === "PIHAK"
        ? `Nama Pemilik "${n.nama_pemilik || ""}" tidak ditemukan di sheet Pihak Ketiga, jadi data pemilik tidak terisi otomatis.`
        : "PK ini belum punya data pasangan, jadi data pemilik tidak terisi otomatis.",
    );
  }
  f.pemilik_sumber = pilihan?.value ?? null;
  if (pilihan?.data) {
    const otomatis = isiDariPemilik(pilihan.data, f);
    Object.entries(otomatis).forEach(([k, v]) => {
      if (!adaIsi(f[k])) f[k] = v || null;
    });
  }
  if (perluDataPemilik(f)) {
    const ctx = { pk, related: t.related };
    const ttl = ttlPemilikOtomatis(f, ctx) || {};
    f.tempat_lahir_pemilik ||= ttl.tempat || null;
    f.tanggal_lahir_pemilik ||= ttl.tanggal || null;
    const pas = pasanganPemilikOtomatis(f, ctx);
    // hanya bila pasangan pemilik belum diisi, supaya data dua orang tidak tercampur
    if (pas && !f.nama_pasangan_pemilik) {
      Object.assign(f, {
        nama_pasangan_pemilik: pas.nama || null,
        nik_pasangan_pemilik: pas.nik || null,
        tempat_lahir_pasangan_pemilik: pas.tempat || null,
        tanggal_lahir_pasangan_pemilik: pas.tanggal || null,
        alamat_pasangan_pemilik: pas.alamat || null,
      });
    }
  }

  const item = {
    id: null, nomor, jenis: n.jenis_agunan, peran: n.peran_agunan, punyaIkat: false, migrasi: [],
    ikat: ikat === "TIDAK_ADA" ? "TIDAK_DIIKAT" : ikat,
  };
  t.agunan.push(item);
  return { data: { ...susunSimpanAgunan(f), status_migrasi, item }, catatan };
}

function cariAgunan(n, t, syarat) {
  let daftar = t.agunan;
  if (n.ref_agunan) {
    daftar = daftar.filter((a) => sama(a.nomor, n.ref_agunan));
    if (!daftar.length) return salah(`Agunan "${n.ref_agunan}" tidak ditemukan di PK ini, atau baris agunannya salah.`);
  }
  const cocok = syarat ? daftar.filter(syarat) : daftar;
  if (cocok.length === 1) return { agunan: cocok[0] };
  if (!daftar.length) return salah("PK ini belum punya agunan. Isi sheet Agunan lebih dulu.");
  if (!cocok.length) return salah("Agunan ini tidak memerlukan pengikatan SKMHT atau APHT (ditentukan dari peran, jenis agunan, jenis kredit, dan limit). Lengkapi data itu bila belum diisi.");
  return salah("PK ini punya lebih dari satu agunan yang cocok. Isi Nomor Sertifikat / BPKB.");
}

const terikat = (a) => a.ikat === "SKMHT" || a.ikat === "APHT";
// Biaya Notaris di Data PK berlaku langsung bila agunan yang diikat hanya satu
const biayaNotarisPk = (t) => (t.agunan.filter(terikat).length === 1 ? t.turunan?.notaris_biaya ?? null : null);

function barisPengikatan(n, a, t, refs) {
  const { ref_agunan: _buang, ...row } = n;
  return {
    ...row,
    required_type: a.ikat,
    actual_type: a.ikat,
    nomor_apht: n.nomor_apht?.toUpperCase() ?? null,
    tanggal_order_notaris: n.tanggal_order_notaris || t.pk.tanggal_pk || null,
    rekening_notaris: refs.notaris.find((x) => x.value === n.notaris_id)?.rekening || null,
    biaya: n.biaya ?? biayaNotarisPk(t) ?? (a.ikat === "SKMHT" ? BIAYA_SKMHT_DEFAULT : null),
    nilai_pengikatan: nilaiPengikatan(t.pk.limit_kredit),
  };
}

function susunPengikatan(n, t, refs) {
  const c = cariAgunan(n, t, terikat);
  if (!c.agunan) return c;
  const a = c.agunan;
  if (a.punyaIkat) return duplikat("Data pengikatan agunan ini sudah ada.");
  const catatan = [];
  if (a.ikat !== "APHT" && (n.nomor_apht || n.tanggal_apht || n.peringkat_apht)) {
    catatan.push("Nomor, tanggal, dan peringkat APHT tidak disimpan karena agunan ini diikat SKMHT.");
    Object.assign(n, { nomor_apht: null, tanggal_apht: null, peringkat_apht: null });
  }
  a.punyaIkat = true;
  if (adaIsi(n.biaya)) t.biayaRinci = true;
  return { data: { agunan: a, row: barisPengikatan(n, a, t, refs) }, catatan };
}

const TAMBAHAN = ["SIJITU", "MMS", "NONE"];
const kelompokAsuransi = (j) => [JENIS_JIWA, TAMBAHAN].find((k) => k.includes(j)) || [j];

function asuradurBawaan(jenis, daftar) {
  if (JENIS_JIWA.includes(jenis)) return asuradurUntuk(daftar, jenis);
  if (jenis === "KEBAKARAN") return daftar.find((a) => /kebakaran/i.test(a.jenis));
  return jenis === "AXA" ? daftar.find((a) => /axa mandiri/i.test(a.label)) : null;
}

// premi di sheet Data PK dipakai bila premi di sheet Asuransi kosong
function premiPk(jenis, { turunan: x }) {
  if (!x) return null;
  if (jenis === "KEBAKARAN") return x.kebakaran_premi ?? null;
  return JENIS_JIWA.includes(jenis) && (!x.jiwa_jenis || x.jiwa_jenis === jenis) ? x.jiwa_premi ?? null : null;
}

function susunAsuransi(n, t, refs) {
  const { pk } = t;
  const { penjamin, ...row } = n;
  const jenis = n.jenis_asuransi;
  if (!jenis) return salah("Jenis Asuransi belum diisi atau tidak dikenali.");
  const nama = (j) => PILIH_ASURANSI.find((p) => p.value === j)?.label || j;
  const lama = t.asuransi.find((j) => kelompokAsuransi(jenis).includes(j));
  if (lama) return duplikat(lama === jenis ? `Asuransi ${nama(jenis)} sudah ada di PK ini.` : `PK ini sudah memakai ${nama(lama)}, jadi ${nama(jenis)} dilewati.`);
  if (jenis === "PENJAMINAN" && pk.jenis_pengajuan_kredit && pk.jenis_pengajuan_kredit !== "KUR") return salah("Penjaminan hanya untuk KUR.");
  const umur = umurSaatPk(pk);
  if (jenis === "MMS" && mmsLewatUsia(umur)) return salah(pesanMmsLewatUsia(umur));

  const asuradur = refs.asuradur.find((a) => a.value === n.asuradur_id) || asuradurBawaan(jenis, refs.asuradur);
  row.asuradur_id = asuradur?.value ?? null;
  row.provider = jenis === "PENJAMINAN" ? penjamin || "JAMKRINDO" : asuradur?.label ?? null;
  if (jenis !== "AFMS") row.jenis_kredit_kalkulator = null;
  row.premi_kalkulator = JENIS_JIWA.includes(jenis) ? premiKalkulator(pk, jenis, row.jenis_kredit_kalkulator).premi : null;
  if (!TAMBAHAN.includes(jenis)) {
    row.tanggal_mulai = n.tanggal_mulai || pk.tanggal_pk || null;
    row.tanggal_akhir = n.tanggal_akhir || tanggalAkhirPolis(row.tanggal_mulai, pk.jangka_waktu) || null;
  }
  row.payment_status = bayarOlehSistem(pk, jenis) ? "SUDAH" : n.payment_status || (["PENJAMINAN", "NONE"].includes(jenis) ? null : "BELUM");
  row.premi = n.premi ?? premiPk(jenis, t);
  t.asuransi.push(jenis);
  return { data: row };
}

function susunDokumen(n, t) {
  const isi = Object.entries(n).filter(([k, v]) => k.startsWith("dok_") && v).map(([k, v]) => ({ document_id: k.slice(4), ...v }));
  if (!isi.length) return salah("Belum ada dokumen yang diisi di baris ini.");
  const baru = isi.filter((d) => !t.dokumen.has(d.document_id));
  if (!baru.length) return duplikat("Semua dokumen di baris ini sudah punya status di aplikasi.");
  baru.forEach((d) => t.dokumen.add(d.document_id));
  return { data: baru.map((d) => ({ rejection_note: null, expired_at: null, ...d })) };
}

function susunMigrasi(n, t) {
  const c = cariAgunan(n, t);
  if (!c.agunan) return c;
  const { ref_agunan: _buang, ...row } = n;
  const kunci = kunciMigrasi(row);
  if (c.agunan.migrasi.includes(kunci)) return duplikat("Riwayat migrasi yang sama sudah ada.");
  c.agunan.migrasi.push(kunci);
  return { data: { agunan: c.agunan, row } };
}

const PENYUSUN = { pihak: susunPihak, agunan: susunAgunan, pengikatan: susunPengikatan, asuransi: susunAsuransi, dokumen: susunDokumen, migrasi: susunMigrasi };

/* ---------- premi dan biaya notaris dari sheet Data PK ---------- */

const ASURANSI_KOSONG = { order_status: "BELUM", metode_bayar: "REKENING" };
const kolomKosong = (sheet) => Object.fromEntries(sheet.kolom.filter((k) => !k.info && !k.key.startsWith("ref_")).map((k) => [k.key, null]));

/**
 * Baris asuransi dan pengikatan dari kolom premi dan biaya di Data PK. Bila sheet Asuransi atau
 * Pengikatan sudah mengisi yang sama, sheet itu yang dipakai.
 */
function susunTurunan(id, sheet, t, refs) {
  const x = t.turunan;
  if (!x) return [];
  const bawaan = kolomKosong(sheet);
  if (id === "pengikatan") {
    if (!adaIsi(x.notaris_biaya)) return [];
    const ikat = t.agunan.filter(terikat);
    if (!ikat.length) return [salah("Biaya Notaris belum tersimpan: PK ini belum punya agunan Utama yang diikat SKMHT atau APHT di sheet Agunan.")];
    if (ikat.some((a) => a.punyaIkat)) {
      return ikat.length === 1 || t.biayaRinci
        ? []
        : [salah("Biaya Notaris belum tersimpan: PK ini punya lebih dari satu agunan yang diikat. Isi Biaya Pengikatan tiap agunan di sheet Pengikatan.")];
    }
    // lebih dari satu agunan: biayanya dicatat di agunan pertama
    ikat[0].punyaIkat = true;
    const isi = { ...bawaan, status: "BELUM_DIPROSES", status_bayar: "BELUM", biaya: x.notaris_biaya };
    return [{ data: { agunan: ikat[0], row: barisPengikatan(isi, ikat[0], t, refs) } }];
  }
  const daftar = [];
  if ((x.jiwa_jenis || adaIsi(x.jiwa_premi)) && !t.asuransi.some((j) => JENIS_JIWA.includes(j))) {
    const jenis = x.jiwa_jenis || jiwaDefault(rekomendasiAsuransi(umurSaatPk(t.pk), t.pk.limit_kredit).names);
    daftar.push(susunAsuransi({ ...bawaan, ...ASURANSI_KOSONG, jenis_asuransi: jenis, premi: x.jiwa_premi }, t, refs));
  }
  if (adaIsi(x.kebakaran_premi) && !t.asuransi.includes("KEBAKARAN")) {
    daftar.push(susunAsuransi({ ...bawaan, ...ASURANSI_KOSONG, jenis_asuransi: "KEBAKARAN", premi: x.kebakaran_premi }, t, refs));
  }
  return daftar;
}

/* ---------- pemeriksaan seluruh buku ---------- */

/**
 * buku: { pk: [[judul], [baris]...], pihak: ..., ... } (sheet yang tidak ada boleh kosong)
 * konteks: { unitId, refs, kunciAda, pkLama, anakLama }
 * Hasil: { fatal, total, siap: { pk: [...], pihak: [...] }, masalah, catatan, ringkas }
 * masalah: baris yang dilewati. catatan: baris yang tetap disimpan tetapi belum lengkap.
 * Tiap baris siap: { baris, pkId, data }.
 */
export function periksaBuku(buku, { unitId, refs, kunciAda = [], pkLama = [], anakLama = {} }) {
  const hasil = { fatal: "", total: 0, siap: {}, masalah: [], catatan: [], ringkas: [] };
  const sheets = susunanSheet(refs);
  const terbaca = sheets.map((sheet) => ({ sheet, ...bacaSheet(sheet, buku[sheet.id], refs) }));
  const gagal = terbaca.filter((b) => b.fatal);
  if (gagal.length) return { ...hasil, fatal: gagal.map((b) => b.fatal).join(" ") };

  const target = pkLama.map((pk) => targetDari(pk, false, anakLama));
  const ada = new Set(kunciAda);
  const dalamFile = new Map();

  for (const { sheet, total, data, masalah } of terbaca) {
    const siap = [];
    const lewat = [...masalah];
    const kurang = []; // baris yang disimpan tetapi belum lengkap
    for (const { baris, n, catatan } of data) {
      if (sheet.id === "pk") {
        const kunci = kunciDuplikat(n);
        if (!["nama_debitur", "rekening_kredit", "nomor_pk", "nomor_aplikasi", "cif", "nomor_ktp"].some((k) => n[k])) {
          lewat.push({ baris, ...salah("Baris ini tidak berisi nama, rekening, nomor PK, nomor aplikasi, CIF, atau NIK, jadi dilewati.") });
        } else if (ada.has(kunci)) {
          lewat.push({ baris, ...duplikat(n.nomor_pk && n.rekening_kredit ? "PK dengan nomor PK dan rekening pinjaman yang sama sudah ada di aplikasi." : "Data yang sama persis sudah ada di aplikasi.") });
        } else if (dalamFile.has(kunci)) {
          lewat.push({ baris, ...duplikat(`Datanya sama dengan baris ${dalamFile.get(kunci)} di file ini.`) });
        } else {
          dalamFile.set(kunci, baris);
          const pk = { id: idBaru(), ...bangunPayload(n, unitId) };
          const t = targetDari(pk, true);
          t.turunan = Object.fromEntries(KOLOM_TURUNAN.map((k) => [k, n[k]]));
          t.baris = baris;
          target.push(t);
          siap.push({ baris, pkId: pk.id, data: pk });
          if (catatan.length) kurang.push({ baris, jenis: "catatan", pesan: catatan.join(" ") });
        }
        continue;
      }

      const cocok = cariPk(n, target);
      if (cocok.length !== 1) {
        lewat.push({
          baris,
          ...salah(
            cocok.length
              ? "Lebih dari satu PK cocok. Isi Rekening Pinjaman dan Nomor PK."
              : "PK-nya tidak ditemukan di unit ini. Periksa Rekening Pinjaman, Nomor PK, dan Adendum Ke.",
          ),
        });
        continue;
      }
      const t = cocok[0];
      if (n.ref_nama && !sama(n.ref_nama, t.pk.nama_debitur)) {
        lewat.push({ baris, ...salah(`Nama debitur "${n.ref_nama}" tidak sama dengan PK-nya (${t.pk.nama_debitur}).`) });
        continue;
      }
      const isi = Object.fromEntries(Object.entries(n).filter(([k]) => !k.startsWith("ref_") || k === "ref_agunan"));
      const h = PENYUSUN[sheet.id](isi, t, refs);
      if (h.jenis) lewat.push({ baris, ...h });
      else {
        siap.push({ baris, pkId: t.pk.id, data: h.data });
        // rekening kosong tidak perlu dicatat: PK-nya sudah ketemu
        const semua = [...catatan, ...(h.catatan || [])].filter((c) => c !== "Belum diisi: Rekening Pinjaman.").map((c) => c.replace("Belum diisi: Rekening Pinjaman, ", "Belum diisi: "));
        if (semua.length) kurang.push({ baris, jenis: "catatan", pesan: semua.join(" ") });
      }
    }
    if (sheet.id === "asuransi" || sheet.id === "pengikatan") {
      for (const t of target) {
        for (const h of susunTurunan(sheet.id, sheet, t, refs)) {
          if (h.jenis) lewat.push({ asal: "Data PK", baris: t.baris, ...h });
          else siap.push({ asal: "Data PK", baris: t.baris, pkId: t.pk.id, data: h.data });
        }
      }
    }
    hasil.total += total;
    hasil.siap[sheet.id] = siap;
    const urut = (daftar) => daftar.sort((a, b) => a.baris - b.baris).map(({ asal, ...m }) => ({ sheet: asal || sheet.nama, ...m }));
    hasil.masalah.push(...urut(lewat));
    hasil.catatan.push(...urut(kurang));
    hasil.ringkas.push({
      id: sheet.id,
      nama: sheet.nama,
      siap: siap.length,
      kurang: kurang.length,
      duplikat: lewat.filter((m) => m.jenis === "duplikat").length,
      salah: lewat.filter((m) => m.jenis === "salah").length,
    });
  }
  return hasil;
}
