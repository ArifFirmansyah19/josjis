/* ============================================================
 * Susunan template Excel PK: satu sheet untuk tiap tabel.
 * Kolom yang sama dipakai untuk template, import, dan export,
 * jadi file hasil export bisa diimpor lagi.
 *
 * Kolom: { key, head, wajib, tipe, lebar, pilihan, bebas, aturan, contoh, parse, nilai, info }
 * - wajib: kolom penting (hijau tua). Bila kosong, baris tetap diterima dan dicatat belum lengkap.
 * - tipe: teks (bawaan), "n", "rp", "rp2", atau "tgl"
 * - pilihan: isi dropdown; bebas berarti boleh diketik di luar daftar.
 *   Teks ("mks", "notaris", "asuradur") berarti daftar dari database.
 * - parse(nilaiSel, refs) -> { value } | { error }; nilai(baris, { refs }) untuk export
 * - headLama: judul di template sebelumnya, tetap dikenali saat import
 * - info: hanya ada di export, tidak dibaca saat import
 * ========================================================== */

import { JENIS_KREDIT as PLAN_AMFS } from "../../rumus/amfs/amfsHitung";
import {
  ADDENDUM,
  BUNGA_KUR_DEFAULT,
  HUBUNGAN_PEMILIK,
  HUBUNGAN_PIHAK,
  JENIS_AGUNAN,
  JENIS_KELAMIN,
  JENIS_KREDIT,
  JENIS_PINJAMAN,
  LOKASI_FISIK,
  PEKERJAAN,
  PERAN_AGUNAN,
  STATUS_DEBITUR,
  STATUS_DOKUMEN_AGUNAN,
  STATUS_MIGRASI,
  STATUS_ORDER,
  STATUS_ORDER_FORM,
  STATUS_PENGIKATAN,
  STATUS_RIWAYAT,
  TIPE_AGUNAN,
  TUJUAN_DEFAULT,
  METODE_BAYAR,
  PENJAMINAN,
} from "./pkData";
import {
  BULAN,
  bacaAngka,
  bacaBulan,
  bacaBulat,
  bacaJudul,
  bacaNomor,
  bacaPersen,
  bacaTanggal,
  bacaTeks,
  bacaTgl,
  cocok,
  duaPilihan,
  kunciKolom,
  nomor,
  nomorAngka,
  pilih,
  rapat,
  teks,
} from "./pkExcelNilai";

const YA_TIDAK = ["Ya", "Tidak"];
const yaTidak = (v) => (v === null || v === undefined ? "" : v ? "Ya" : "Tidak");
const SUDAH_BELUM = [{ value: "SUDAH", label: "Sudah" }, { value: "BELUM", label: "Belum" }];
const namaDari = (daftar, id) => daftar.find((x) => x.value === id)?.label || "";

// "DALAM_PROSES" -> "Dalam proses"
const kalimat = (v) => String(v).charAt(0) + String(v).slice(1).toLowerCase().replace(/_/g, " ");
const kode = (daftar) => daftar.map((v) => ({ value: v, label: kalimat(v) }));
const lengkapi = (utama, semua) => [...utama, ...kode(semua.filter((v) => !utama.some((u) => u.value === v)))];
const label = (daftar, v) => daftar.find((d) => d.value === v)?.label ?? v ?? "";
const labels = (daftar) => daftar.map((d) => d.label);

/** Kolom pilihan: dropdown berisi label, yang disimpan kodenya. */
const kolomPilihan = (key, head, daftar, { awal = null, aturan, ...lain }) => ({
  key, head, lebar: 18, ...lain,
  pilihan: labels(daftar),
  aturan: `${aturan} Pilihan: ${labels(daftar).join(", ")}.`,
  parse: pilih(head, daftar, awal),
  nilai: (r) => label(daftar, r[key]),
});

const rp = (key, head, aturan, contoh = "") => ({ key, head, tipe: "rp2", lebar: 16, aturan, contoh, parse: (v) => bacaAngka(v) });
const tgl = (key, head, aturan = "Boleh kosong. Format dd/mm/yyyy.", contoh = "") => ({ key, head, tipe: "tgl", lebar: 14, aturan, contoh, parse: bacaTgl });
const isi = (key, head, lebar = 18, aturan = "Boleh kosong.", contoh = "") => ({ key, head, lebar, aturan, contoh, parse: bacaTeks });
const judul = (key, head, lebar = 18, aturan = "Boleh kosong.", contoh = "") => ({ key, head, lebar, aturan, contoh, parse: bacaJudul });
const digit = (key, head, aturan = "Boleh kosong. Format Teks.", contoh = "", opsi) => ({ key, head, lebar: 20, aturan, contoh, parse: nomor(head, opsi) });
const NIK = { digit: 16 };

// "2026-11-15" -> [2026, 11, 15]
const bagianTanggal = (iso) => (iso ? String(iso).slice(0, 10).split("-").map(Number) : []);

// asuransi jiwa per PK; AMFS sering ditulis AJK, jadi semua sebutannya dikenali
export const JIWA = [
  { value: "MAGI", label: "AII MAGI", alias: ["AII"] },
  { value: "AFMS", label: "AJK AMFS", alias: ["AMFS", "AJK"] },
];

/** Pengganti isian yang tidak boleh kosong di database. */
export const NAMA_KOSONG = "(TANPA NAMA)";

/* ---------- 1. Data PK (tabel pk) ---------- */

export const KOLOM_PK = [
  {
    key: "nama_debitur", head: "Nama Debitur", wajib: true, lebar: 28, contoh: "ARIF CHANDRA",
    aturan: "Sebaiknya diisi. Otomatis huruf besar.",
    parse: (v) => ({ value: rapat(teks(v)).toUpperCase() || null }),
  },
  {
    key: "nomor_aplikasi", head: "Nomor Aplikasi", lebar: 22, contoh: "KUM11081A16102001",
    aturan: "Boleh kosong. Otomatis huruf besar, tanpa spasi.",
    parse: (v) => ({ value: teks(v).replace(/\s+/g, "").toUpperCase() || null }),
  },
  { key: "cif", head: "CIF", lebar: 14, contoh: "12345678", aturan: "Boleh kosong.", parse: (v) => ({ value: teks(v) || null }) },
  {
    key: "jenis_pengajuan_kredit", pilihan: JENIS_KREDIT, head: "Jenis Kredit", wajib: true, lebar: 13, contoh: "KUM",
    aturan: `Sebaiknya diisi. Pilih salah satu: ${JENIS_KREDIT.join(", ")}.`,
    parse: (v) => {
      if (!teks(v)) return { value: null };
      const j = cocok(v, JENIS_KREDIT);
      return j ? { value: j } : { error: `Jenis kredit harus salah satu dari ${JENIS_KREDIT.join(", ")}.` };
    },
  },
  {
    key: "jenis_pinjaman", pilihan: JENIS_PINJAMAN, bebas: true, head: "Jenis Pinjaman", lebar: 22, contoh: "Baru",
    aturan: `Boleh kosong (otomatis Baru). Pilihan: ${JENIS_PINJAMAN.join(", ")}.`,
    parse: (v) => {
      if (!teks(v)) return { value: "Baru" };
      const j = cocok(v, JENIS_PINJAMAN);
      return { value: j || rapat(teks(v)) };
    },
  },
  {
    key: "nomor_pk", head: "Nomor PK", wajib: true, lebar: 28, contoh: "R02.Um.JKN/492/KUM/2026",
    aturan: "Sebaiknya diisi. Tulis lengkap seperti nomor PK sebenarnya.",
    parse: (v) => ({ value: rapat(teks(v)) || null }),
  },
  {
    key: "nomor_bast_moral", head: "Nomor BAST Moral Obligasi", headLama: "Nomor BAST Moral", lebar: 28, contoh: "",
    aturan: "Boleh kosong. Nomor BAST untuk PK yang punya agunan Moral Obligasi. Satu nomor per PK.",
    parse: bacaTeks,
  },
  {
    key: "addendum_ke", pilihan: ADDENDUM, head: "Adendum Ke", lebar: 13, contoh: "",
    aturan: `Kosongkan bila bukan adendum. Isi ${ADDENDUM.join(", ")} untuk PK adendum. Adendum berbeda tidak dianggap duplikat.`,
    parse: (v) => {
      const t = teks(v);
      if (!t || /^(0|none|tidak ada|-)$/i.test(t)) return { value: null };
      return ADDENDUM.includes(t) ? { value: t } : { error: `Adendum harus kosong atau salah satu dari ${ADDENDUM.join(", ")}.` };
    },
  },
  {
    key: "tanggal_pk_add_pk_sebelumnya", head: "Tanggal PK Sebelumnya", tipe: "tgl", lebar: 14, contoh: "",
    aturan: "Hanya untuk PK adendum: tanggal PK sebelum adendum ini.",
    parse: bacaTgl,
  },
  {
    key: "status_pk", pilihan: ["AKTIF", "DRAFT"], head: "Status PK", lebar: 11, contoh: "AKTIF",
    aturan: "Boleh kosong (otomatis AKTIF). Pilihan: AKTIF atau DRAFT.",
    parse: (v) => {
      if (!teks(v)) return { value: "AKTIF" };
      const s = cocok(v, ["AKTIF", "DRAFT"]);
      return s ? { value: s } : { error: "Status PK harus AKTIF atau DRAFT." };
    },
  },
  {
    key: "pk_hari", head: "Tanggal PK", tipe: "n", wajib: true, lebar: 10, contoh: "17",
    aturan: "Sebaiknya diisi. Tanggalnya saja, 1 sampai 31. Bulan dan tahunnya di dua kolom berikutnya.",
    parse: (v) => {
      const t = teks(v);
      if (!t) return { value: null };
      if (/^\d{1,2}$/.test(t)) return Number(t) >= 1 && Number(t) <= 31 ? { value: Number(t) } : { error: "Tanggal harus 1 sampai 31." };
      return bacaTanggal(v); // template lama: tanggal lengkap dalam satu kolom
    },
    nilai: (r) => bagianTanggal(r.tanggal_pk)[2],
  },
  {
    key: "pk_bulan", head: "Bulan PK", wajib: true, judulBoleh: true, lebar: 13, contoh: "Desember", pilihan: BULAN, bebas: true,
    aturan: "Sebaiknya diisi. Nama bulan, misalnya November. Boleh juga angkanya (11).",
    parse: bacaBulan,
    nilai: (r) => BULAN[bagianTanggal(r.tanggal_pk)[1] - 1],
  },
  {
    key: "pk_tahun", head: "Tahun PK", tipe: "thn", wajib: true, judulBoleh: true, lebar: 10, contoh: "2026",
    aturan: "Sebaiknya diisi. Empat angka, misalnya 2026.",
    parse: bacaBulat("Tahun PK", 1990, 2200),
    nilai: (r) => bagianTanggal(r.tanggal_pk)[0],
  },
  { key: "tanggal_aplikasi", head: "Tanggal Aplikasi", tipe: "tgl", lebar: 14, contoh: "10/12/2026", aturan: "Boleh kosong. Format dd/mm/yyyy.", parse: bacaTgl },
  {
    key: "rekening_kredit", head: "Rekening Pinjaman", wajib: true, lebar: 20, contoh: "1100012345678",
    aturan: "Sebaiknya diisi. Format Teks supaya angkanya tidak terpotong.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "Rekening pinjaman" });
      if (n.error) return n;
      return { value: n.value || null };
    },
  },
  {
    key: "rekening_tabungan", head: "Rekening Tabungan", lebar: 20, contoh: "1100087654321",
    aturan: "Boleh kosong. Format Teks.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "Rekening tabungan" });
      return n.error ? n : { value: n.value || null };
    },
  },
  {
    key: "limit_kredit", tipe: "rp", head: "Limit Kredit", wajib: true, lebar: 16, contoh: "250000000",
    aturan: "Sebaiknya diisi. Angka saja, boleh dengan titik ribuan (250.000.000).",
    parse: (v) => {
      const a = bacaAngka(v);
      if (a.error) return a;
      return { value: a.value || null };
    },
  },
  {
    key: "jangka_waktu", tipe: "n", head: "Jangka Waktu (Bulan)", lebar: 12, contoh: "36",
    aturan: "Boleh kosong. Angka bulat, misalnya 36.",
    parse: (v) => {
      const a = bacaAngka(v);
      if (a.error) return a;
      if (a.value !== null && !Number.isInteger(a.value)) return { error: "Jangka waktu harus bilangan bulat." };
      return a;
    },
  },
  {
    key: "bunga_per_tahun", tipe: "n", head: "Bunga Per Tahun (%)", lebar: 12, contoh: "9,5",
    aturan: `Boleh kosong. KUR otomatis ${BUNGA_KUR_DEFAULT}%. Bunga per bulan dihitung otomatis (per tahun dibagi 12).`,
    parse: bacaPersen,
  },
  {
    key: "angsuran_kredit", tipe: "rp2", head: "Angsuran", lebar: 16, contoh: "5600230,75",
    aturan: "Boleh kosong. Boleh pakai koma desimal (5.600.230,75).",
    parse: (v) => bacaAngka(v),
  },
  {
    key: "tanggal_acuan_angsuran", tipe: "tgl", head: "Tanggal Acuan Angsuran", lebar: 14, contoh: "17/01/2027",
    aturan: "Boleh kosong. Otomatis tanggal PK ditambah 1 bulan.",
    parse: (v) => bacaTanggal(v),
  },
  {
    key: "tujuan_kredit", head: "Tujuan Kredit", lebar: 32, contoh: TUJUAN_DEFAULT,
    aturan: `Boleh kosong (otomatis "${TUJUAN_DEFAULT}").`,
    parse: (v) => ({ value: rapat(teks(v)) || TUJUAN_DEFAULT }),
  },
  {
    key: "biaya_diskon", head: "Ketentuan Biaya", lebar: 12, contoh: "Umum", pilihan: ["Umum", "Diskon"],
    aturan: "Umum: provisi dan administrasi selalu memakai ketentuan standar. Diskon: memakai angka di dua kolom berikutnya. Bila kosong, dianggap Diskon jika angkanya berbeda dari standar.",
    parse: duaPilihan("Ketentuan biaya", "Diskon", "Umum", null),
    nilai: (r) => (r.biaya_diskon ? "Diskon" : "Umum"),
  },
  {
    key: "biaya_provisi", tipe: "n", head: "Provisi (%)", lebar: 11, contoh: "0,5",
    aturan: "Boleh kosong. Lihat juga Provisi (Rp). Kosong berarti memakai ketentuan standar.",
    parse: bacaPersen,
  },
  {
    key: "biaya_provisi_rupiah", head: "Provisi (Rp)", tipe: "rp", lebar: 15, contoh: "1250000",
    aturan: "Boleh kosong. Isi Provisi (%) atau Provisi (Rp), yang lain dihitung dari limit kredit. Keduanya kosong berarti ketentuan standar.",
    parse: (v) => bacaAngka(v),
  },
  {
    key: "biaya_admin", tipe: "rp", head: "Biaya Administrasi", lebar: 16, contoh: "1875000",
    aturan: "Boleh kosong. Kosong berarti memakai ketentuan standar.",
    parse: (v) => bacaAngka(v),
  },
  {
    key: "jiwa_jenis", head: "Jenis Asuransi Jiwa", lebar: 16, contoh: "AII MAGI", pilihan: labels(JIWA),
    aturan: "Boleh kosong. AII MAGI atau AJK AMFS. Bila kosong tetapi preminya diisi, dipilih otomatis sesuai usia dan limit. Rincian lain (polis, tanggal) ada di sheet Asuransi.",
    parse: pilih("Jenis asuransi jiwa", JIWA),
    nilai: (r) => label(JIWA, r._jiwa?.jenis_asuransi),
  },
  { ...rp("jiwa_premi", "Premi Asuransi Jiwa", "Boleh kosong. Tersimpan sebagai premi di tab Asuransi.", "1560008,9"), nilai: (r) => r._jiwa?.premi },
  { ...rp("kebakaran_premi", "Premi Asuransi Kebakaran", "Boleh kosong. Tersimpan sebagai premi asuransi kebakaran di tab Asuransi.", "350000"), nilai: (r) => r._kebakaran?.premi },
  {
    ...rp("notaris_biaya", "Biaya Notaris", "Boleh kosong. Tersimpan sebagai biaya pengikatan di tab Pengikatan, jadi PK-nya harus punya agunan Utama yang diikat SKMHT atau APHT di sheet Agunan.", "1500000"),
    nilai: (r) => r._biayaNotaris,
  },
  {
    key: "materai_sudah", head: "Materai", lebar: 10, contoh: "Sudah", pilihan: ["Sudah", "Belum"],
    aturan: "Boleh kosong (otomatis Belum).",
    parse: duaPilihan("Materai", "Sudah", "Belum"),
    nilai: (r) => (r.materai_sudah ? "Sudah" : "Belum"),
  },
  {
    key: "blokir_angsuran_kali", head: "Blokir Angsuran (Kali)", tipe: "n", lebar: 12, contoh: "1", pilihan: ["1", "2", "3"],
    aturan: "Boleh kosong. Isi 1, 2, atau 3. Nominal blokir dihitung otomatis dari angsuran.",
    parse: bacaBulat("Blokir angsuran", 1, 3),
  },
  {
    key: "cleansing_agunan", head: "Cleansing Agunan", lebar: 12, contoh: "Belum", pilihan: ["Sudah", "Belum"],
    aturan: "Boleh kosong (otomatis Belum).",
    parse: pilih("Cleansing agunan", SUDAH_BELUM, "BELUM"),
    nilai: (r) => (r.cleansing_agunan === "SUDAH" ? "Sudah" : "Belum"),
  },
  {
    key: "mks", pilihan: "mks", nilai: (r, c) => namaDari(c.refs.mks, r.mks_id), head: "MKS", lebar: 22, contoh: "",
    aturan: "Boleh kosong. Tulis nama MKS persis seperti di aplikasi.",
    parse: (v, refs) => {
      const t = kunciKolom(v);
      if (!t) return { value: null };
      const ada = refs.mks.find((o) => kunciKolom(o.label) === t);
      return ada ? { value: ada.value } : { error: `MKS "${teks(v)}" tidak ditemukan di unit ini.` };
    },
  },
  {
    key: "jenis_kelamin", pilihan: JENIS_KELAMIN, head: "Jenis Kelamin", lebar: 14, contoh: "LAKI-LAKI",
    aturan: "Boleh kosong. LAKI-LAKI atau PEREMPUAN (boleh L atau P).",
    parse: (v) => {
      const t = teks(v).toUpperCase();
      if (!t) return { value: null };
      if (t === "L" || t === "LAKI-LAKI" || t === "LAKI LAKI" || t === "PRIA") return { value: "LAKI-LAKI" };
      if (t === "P" || t === "PEREMPUAN" || t === "WANITA") return { value: "PEREMPUAN" };
      return { error: `Jenis kelamin harus ${JENIS_KELAMIN.join(" atau ")}.` };
    },
  },
  {
    key: "status_debitur", pilihan: STATUS_DEBITUR, head: "Status Debitur", lebar: 13, contoh: "Menikah",
    aturan: `Boleh kosong. Pilihan: ${STATUS_DEBITUR.join(", ")}.`,
    parse: (v) => {
      if (!teks(v)) return { value: null };
      const s = cocok(v, STATUS_DEBITUR);
      return s ? { value: s } : { error: `Status debitur harus salah satu dari ${STATUS_DEBITUR.join(", ")}.` };
    },
  },
  {
    key: "nomor_ktp", head: "NIK", lebar: 20, contoh: "1501011234560001",
    aturan: "Boleh kosong. 16 digit. Formatnya Teks supaya tidak terpotong.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "NIK" });
      if (n.error) return n;
      if (n.value && !/^\d{16}$/.test(n.value)) return { error: "NIK harus 16 digit angka." };
      return { value: n.value || null };
    },
  },
  { key: "tempat_lahir", head: "Tempat Lahir", lebar: 18, contoh: "Jambi", aturan: "Boleh kosong.", parse: (v) => ({ value: rapat(teks(v)) || null }) },
  { key: "tanggal_lahir", tipe: "tgl", head: "Tanggal Lahir", lebar: 13, contoh: "05/03/1988", aturan: "Boleh kosong. Format dd/mm/yyyy.", parse: (v) => bacaTanggal(v) },
  {
    key: "profesi", pilihan: PEKERJAAN, bebas: true, head: "Pekerjaan", lebar: 16, contoh: "Petani",
    aturan: "Boleh kosong (otomatis Petani). Bisa Wiraswasta atau isian lain.",
    parse: (v) => ({ value: rapat(teks(v)) || "Petani" }),
  },
  { key: "alamat_jalan", head: "Alamat Jalan", lebar: 26, contoh: "Lintas Sumatera", aturan: "Boleh kosong.", parse: (v) => ({ value: rapat(teks(v)) || null }) },
  { key: "rt", head: "RT", lebar: 6, contoh: "01", aturan: "Boleh kosong. Format Teks supaya angka nol di depan tidak hilang.", parse: (v) => ({ value: teks(v) || null }) },
  { key: "rw", head: "RW", lebar: 6, contoh: "02", aturan: "Boleh kosong. Format Teks.", parse: (v) => ({ value: teks(v) || null }) },
  { key: "alamat_desa_kelurahan", head: "Desa / Kelurahan", lebar: 20, contoh: "Ampelu Mudo", aturan: "Boleh kosong.", parse: (v) => ({ value: rapat(teks(v)) || null }) },
  { key: "alamat_kecamatan", head: "Kecamatan", lebar: 18, contoh: "Batanghari", aturan: "Boleh kosong.", parse: (v) => ({ value: rapat(teks(v)) || null }) },
  { key: "alamat_kabupaten", head: "Kabupaten", lebar: 18, contoh: "Muaro Jambi", aturan: "Boleh kosong.", parse: (v) => ({ value: rapat(teks(v)) || null }) },
  {
    key: "nomor_handphone", head: "Nomor HP", lebar: 16, contoh: "081234567890",
    aturan: "Boleh kosong. Format Teks.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "Nomor HP" });
      return n.error ? n : { value: n.value || null };
    },
  },
  {
    key: "nama_pasangan", head: "Nama Pasangan", lebar: 24, contoh: "SITI AMINAH",
    aturan: "Hanya dipakai bila status debitur Menikah. Selain itu diabaikan.",
    parse: (v) => ({ value: rapat(teks(v)) || null }),
  },
  {
    key: "nik_pasangan", head: "NIK Pasangan", lebar: 20, contoh: "1501015678900002",
    aturan: "Hanya dipakai bila status debitur Menikah. 16 digit, format Teks.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "NIK pasangan" });
      if (n.error) return n;
      if (n.value && !/^\d{16}$/.test(n.value)) return { error: "NIK pasangan harus 16 digit angka." };
      return { value: n.value || null };
    },
  },
  { key: "tempat_lahir_pasangan", head: "Tempat Lahir Pasangan", lebar: 18, contoh: "Bungo", aturan: "Hanya dipakai bila status debitur Menikah.", parse: bacaJudul },
  { key: "tanggal_lahir_pasangan", head: "Tanggal Lahir Pasangan", tipe: "tgl", lebar: 14, contoh: "16/07/1990", aturan: "Hanya dipakai bila status debitur Menikah. Format dd/mm/yyyy.", parse: bacaTgl },
  { key: "profesi_pasangan", head: "Pekerjaan Pasangan", lebar: 16, contoh: "Wiraswasta", pilihan: PEKERJAAN, bebas: true, aturan: "Hanya dipakai bila status debitur Menikah. Petani, Wiraswasta, atau isian lain.", parse: bacaJudul },
  { key: "nomor_handphone_pasangan", head: "Nomor HP Pasangan", lebar: 16, contoh: "081298765432", aturan: "Hanya dipakai bila status debitur Menikah. Format Teks.", parse: nomor("Nomor HP pasangan") },
  {
    key: "pasangan_punya_rekening", head: "Pasangan Punya Rekening", lebar: 14, contoh: "Ya", pilihan: YA_TIDAK,
    aturan: "Hanya dipakai bila status debitur Menikah. Otomatis Ya bila CIF atau rekening pasangan diisi.",
    parse: duaPilihan("Pasangan punya rekening", "Ya", "Tidak", null),
    nilai: (r) => yaTidak(r.pasangan_punya_rekening),
  },
  { key: "cif_pasangan", head: "CIF Pasangan", lebar: 14, contoh: "12345680", aturan: "Boleh kosong. Angka saja.", parse: nomorAngka("CIF pasangan") },
  { key: "rekening_tabungan_pasangan", head: "Rekening Pasangan", lebar: 20, contoh: "1100087654322", aturan: "Boleh kosong. Angka saja, format Teks.", parse: nomorAngka("Rekening pasangan") },
  {
    key: "alamat_pasangan_sama_debitur", head: "Alamat Pasangan Sama Debitur", lebar: 14, contoh: "Ya", pilihan: YA_TIDAK,
    aturan: "Ya: alamat pasangan mengikuti debitur. Bila kosong, otomatis Ya kecuali alamat pasangan di kolom berikutnya diisi.",
    parse: duaPilihan("Alamat pasangan sama debitur", "Ya", "Tidak", null),
    nilai: (r) => yaTidak(r.alamat_pasangan_sama_debitur),
  },
  { key: "alamat_pasangan_jalan", head: "Alamat Jalan Pasangan", lebar: 26, contoh: "", aturan: "Isi hanya bila alamat pasangan berbeda dari debitur.", parse: bacaJudul },
  { key: "alamat_pasangan_rt", head: "RT Pasangan", lebar: 9, contoh: "", aturan: "Isi hanya bila alamat pasangan berbeda dari debitur.", parse: bacaTeks },
  { key: "alamat_pasangan_rw", head: "RW Pasangan", lebar: 9, contoh: "", aturan: "Isi hanya bila alamat pasangan berbeda dari debitur.", parse: bacaTeks },
  { key: "alamat_pasangan_desa_kelurahan", head: "Desa / Kelurahan Pasangan", lebar: 20, contoh: "", aturan: "Isi hanya bila alamat pasangan berbeda dari debitur.", parse: bacaJudul },
  { key: "alamat_pasangan_kecamatan", head: "Kecamatan Pasangan", lebar: 18, contoh: "", aturan: "Isi hanya bila alamat pasangan berbeda dari debitur.", parse: bacaJudul },
  { key: "alamat_pasangan_kabupaten", head: "Kabupaten Pasangan", lebar: 18, contoh: "", aturan: "Isi hanya bila alamat pasangan berbeda dari debitur.", parse: bacaJudul },
];


// terisi otomatis oleh aplikasi; hanya ditampilkan di export
const INFO_PK = [
  { head: "Bunga Per Bulan (%)", tipe: "n", nilai: (r) => r.bunga_per_bulan },
  { head: "Total Biaya Pra Realisasi", tipe: "rp", nilai: (r) => r.total_biaya },
  { head: "Nominal Blokir Angsuran", tipe: "rp2", nilai: (r) => r.nominal_blokir_angsuran },
  { head: "Sapaan", nilai: (r) => r.penyebutan_debitur },
  { head: "Terkunci", nilai: (r) => yaTidak(Boolean(r.dikunci)) },
].map((k) => ({ ...k, info: true }));

/* ---------- penghubung ke PK, ada di depan setiap sheet lain ---------- */

const KOLOM_RUJUKAN = [
  {
    key: "ref_nama", head: "Nama Debitur", lebar: 26, contoh: "ARIF CHANDRA",
    aturan: "Bila rekening atau nomor PK juga diisi, namanya harus sama dengan PK-nya (untuk mencegah salah baris).",
    parse: bacaTeks, nilai: (r) => r._pk.nama_debitur,
  },
  {
    key: "ref_rekening", head: "Rekening Pinjaman", wajib: true, lebar: 20, contoh: "1100012345678",
    aturan: "Penghubung ke PK. Sama dengan di sheet Data PK atau PK yang sudah ada di aplikasi. Bila kosong, dicari dari Nomor PK, lalu dari Nama Debitur.",
    parse: nomor("Rekening pinjaman"), nilai: (r) => r._pk.rekening_kredit,
  },
  {
    key: "ref_nomor_pk", head: "Nomor PK", lebar: 26, contoh: "R02.Um.JKN/492/KUM/2026",
    aturan: "Isi bila satu rekening pinjaman punya lebih dari satu nomor PK, atau bila rekening pinjamannya belum ada.",
    parse: bacaTeks, nilai: (r) => r._pk.nomor_pk,
  },
  {
    key: "ref_addendum", head: "Adendum Ke", lebar: 13, contoh: "", pilihan: ADDENDUM,
    aturan: "Isi bila datanya milik PK adendum. Kosong berarti PK awal.",
    parse: (v) => ({ value: /^(0|none|tidak ada|-)$/i.test(teks(v)) ? null : teks(v) || null }), nilai: (r) => r._pk.addendum_ke,
  },
];

/* ---------- 2. Pihak Ketiga (pk_related_party) ---------- */

const SUMBER_ALAMAT = [
  { value: "DEBITUR", label: "Sama dengan debitur" },
  { value: "PERTAMA", label: "Sama dengan pihak ketiga pertama" },
  { value: "SENDIRI", label: "Isi sendiri" },
];
const sumberAlamat = (r) => (r.alamat_sama_debitur ? "DEBITUR" : r.alamat_sama_pihak_pertama ? "PERTAMA" : "SENDIRI");

const KOLOM_PIHAK = [
  { ...judul("nama", "Nama Pihak Ketiga", 26, "Sebaiknya diisi.", "Sulaiman"), wajib: true },
  digit("nik", "NIK", "Boleh kosong. 16 digit, format Teks.", "1501010101600001", NIK),
  judul("tempat_lahir", "Tempat Lahir", 18, "Boleh kosong.", "Jambi"),
  tgl("tanggal_lahir", "Tanggal Lahir", undefined, "01/01/1960"),
  { ...judul("hubungan", "Hubungan", 18, `Boleh kosong. Umumnya: ${HUBUNGAN_PIHAK.join(", ")}. Boleh diketik sendiri.`, "Ayah Debitur"), pilihan: HUBUNGAN_PIHAK, bebas: true },
  digit("phone", "Nomor HP", undefined, "081311112222"),
  {
    key: "has_account", head: "Punya Rekening Mandiri", lebar: 14, contoh: "Ya", pilihan: YA_TIDAK,
    aturan: "Boleh kosong. Otomatis Ya bila CIF atau nomor rekening diisi.",
    parse: duaPilihan("Punya rekening Mandiri", "Ya", "Tidak", null), nilai: (r) => yaTidak(Boolean(r.has_account)),
  },
  isi("cif", "CIF", 14, "Boleh kosong.", "12345999"),
  digit("savings_account_number", "Nomor Rekening", undefined, "1100099998888"),
  {
    ...kolomPilihan("alamat_sumber", "Sumber Alamat", SUMBER_ALAMAT, {
      lebar: 24, contoh: "Sama dengan debitur",
      aturan: "Boleh kosong: otomatis Isi sendiri bila kolom alamat diisi, selain itu Sama dengan debitur.",
    }),
    nilai: (r) => label(SUMBER_ALAMAT, sumberAlamat(r)),
  },
  ...[
    ["alamat_jalan", "Alamat Jalan", 26, bacaJudul], ["alamat_rt", "RT", 6, bacaTeks], ["alamat_rw", "RW", 6, bacaTeks],
    ["alamat_desa_kelurahan", "Desa / Kelurahan", 20, bacaJudul], ["alamat_kecamatan", "Kecamatan", 18, bacaJudul],
    ["alamat_kabupaten", "Kabupaten", 18, bacaJudul],
  ].map(([key, head, lebar, parse]) => ({ key, head, lebar, contoh: "", parse, aturan: "Isi bila Sumber Alamat = Isi sendiri." })),
];

/* ---------- 3. Agunan (agunan dan pk_agunan) ---------- */

export const SUMBER_PEMILIK = [
  { value: "DEBITUR", label: "Debitur" },
  { value: "PASANGAN", label: "Pasangan" },
  { value: "PIHAK", label: "Pihak ketiga" },
  { value: "SENDIRI", label: "Isi sendiri" },
];
const PILIH_JENIS = JENIS_AGUNAN.map((j) => (j.value === "LAINNYA" ? { ...j, label: "Lainnya" } : j));
// lokasi dan status order lama di database tetap dikenali supaya hasil export bisa diimpor lagi
const PILIH_LOKASI = lengkapi(LOKASI_FISIK.map((l) => (l.value === "LAINNYA" ? { ...l, label: "Lainnya" } : l)), ["DEBITUR", "MKA", "MKS", "DALAM_PERJALANAN"]);
const PILIH_ORDER = lengkapi(STATUS_ORDER_FORM, STATUS_ORDER);

const NOMOR_AGUNAN = "Nomor Sertifikat / BPKB";
const KOSONG_PEMILIK = "Boleh kosong: terisi otomatis bila pemiliknya debitur, pasangan, atau pihak ketiga.";
const PEMILIK_LAIN = "Untuk agunan Utama yang pemiliknya bukan debitur. Kosong berarti dicari otomatis dari data debitur dan pihak ketiga.";

const KOLOM_AGUNAN = [
  kolomPilihan("peran_agunan", "Peran", PERAN_AGUNAN, {
    awal: "UTAMA", lebar: 16, contoh: "Utama",
    aturan: "Boleh kosong (otomatis Utama). Moral Obligasi hanya untuk KUM di atas Rp25 juta atau KUR di atas Rp100 juta.",
  }),
  { ...kolomPilihan("jenis_agunan", "Jenis Agunan", PILIH_JENIS, { lebar: 13, contoh: "SHM", aturan: "Sebaiknya diisi." }), wajib: true },
  judul("jenis_agunan_lainnya", "Jenis Agunan Lainnya", 20, "Isi bila Jenis Agunan = Lainnya, misalnya Sporadik."),
  {
    key: "nomor", head: NOMOR_AGUNAN, wajib: true, lebar: 24, contoh: "05.07.01.12.1.00123",
    aturan: "Sebaiknya diisi. Bila belum ada, tersimpan sebagai tanda strip. Untuk jenis Lainnya, isi nomor atau keterangannya (boleh kosong). Format Teks.",
    parse: bacaTeks,
    nilai: (r) => (r.jenis_agunan === "BPKB" ? r.nomor_bpkb : r.jenis_agunan === "LAINNYA" ? r.nomor_identitas : r.nomor_sertifikat),
  },
  { ...judul("tipe_agunan", "Tipe Agunan", 22, `Untuk SHM. Umumnya: ${TIPE_AGUNAN.join(", ")}.`, "Tanah dan Bangunan"), pilihan: TIPE_AGUNAN, bebas: true },
  rp("nilai_agunan", "Nilai Agunan", "Boleh kosong (otomatis sama dengan limit kredit).", "250000000"),
  rp("nilai_bangunan", "Nilai Bangunan", "Boleh kosong. Untuk agunan yang ada bangunannya.", "100000000"),
  tgl("tanggal_terbit", "Tanggal Terbit", "Untuk SHM. Format dd/mm/yyyy.", "12/05/2015"),
  { key: "luas", head: "Luas Tanah (m2)", tipe: "n", lebar: 12, contoh: "10000", aturan: "Untuk SHM. Angka saja.", parse: (v) => bacaAngka(v) },
  judul("alamat_desa_kelurahan", "Desa / Kelurahan Agunan", 20, "Untuk SHM.", "Ampelu Mudo"),
  judul("alamat_kecamatan", "Kecamatan Agunan", 18, "Untuk SHM.", "Batanghari"),
  judul("alamat_kabupaten", "Kabupaten Agunan", 18, "Untuk SHM.", "Muaro Jambi"),
  isi("nomor_polisi", "Nomor Polisi", 13, "Untuk BPKB."),
  isi("nomor_rangka", "Nomor Rangka", 20, "Untuk BPKB."),
  isi("nomor_mesin", "Nomor Mesin", 18, "Untuk BPKB."),
  isi("merek", "Merek", 14, "Untuk BPKB."),
  isi("tipe", "Tipe Kendaraan", 16, "Untuk BPKB."),
  { key: "tahun", head: "Tahun Kendaraan", tipe: "thn", lebar: 11, contoh: "", aturan: "Untuk BPKB. Contoh 2020.", parse: bacaBulat("Tahun kendaraan", 1950, 2200) },
  {
    ...kolomPilihan("pemilik_sumber", "Pemilik Diambil Dari", SUMBER_PEMILIK, {
      lebar: 16, contoh: "Debitur",
      aturan: "Debitur atau Pasangan: data pemilik terisi otomatis. Pihak ketiga: isi juga Nama Pemilik sesuai sheet Pihak Ketiga. Bila kosong, dicocokkan dari Nama Pemilik.",
    }),
    nilai: (r) => label(SUMBER_PEMILIK, String(r.pemilik_sumber || "").split(":")[0]),
  },
  judul("nama_pemilik", "Nama Pemilik", 24, KOSONG_PEMILIK),
  digit("nomor_ktp_pemilik", "NIK Pemilik", `${KOSONG_PEMILIK} 16 digit.`, "", NIK),
  judul("tempat_lahir_pemilik", "Tempat Lahir Pemilik", 18, PEMILIK_LAIN),
  tgl("tanggal_lahir_pemilik", "Tanggal Lahir Pemilik", PEMILIK_LAIN),
  { ...judul("hubungan_dengan_debitur", "Hubungan dengan Debitur", 18, `${KOSONG_PEMILIK} Umumnya: ${HUBUNGAN_PEMILIK.join(", ")}.`), pilihan: HUBUNGAN_PEMILIK, bebas: true },
  judul("pemilik_alamat_jalan", "Alamat Jalan Pemilik", 26, KOSONG_PEMILIK),
  isi("pemilik_alamat_rt", "RT Pemilik", 9, KOSONG_PEMILIK),
  isi("pemilik_alamat_rw", "RW Pemilik", 9, KOSONG_PEMILIK),
  judul("pemilik_alamat_desa", "Desa / Kelurahan Pemilik", 20, KOSONG_PEMILIK),
  judul("pemilik_alamat_kecamatan", "Kecamatan Pemilik", 18, KOSONG_PEMILIK),
  judul("pemilik_alamat_kabupaten", "Kabupaten Pemilik", 18, KOSONG_PEMILIK),
  isi("alamat_pemilik", "Alamat Lengkap Pemilik", 36, "Untuk pemilik lain, misalnya jual beli: alamat satu baris. Selain itu terisi otomatis dari kolom alamat di atas."),
  judul("nama_pasangan_pemilik", "Nama Pasangan Pemilik", 24, PEMILIK_LAIN),
  digit("nik_pasangan_pemilik", "NIK Pasangan Pemilik", `${PEMILIK_LAIN} 16 digit.`, "", NIK),
  judul("tempat_lahir_pasangan_pemilik", "Tempat Lahir Pasangan Pemilik", 18, PEMILIK_LAIN),
  tgl("tanggal_lahir_pasangan_pemilik", "Tanggal Lahir Pasangan Pemilik", PEMILIK_LAIN),
  isi("alamat_pasangan_pemilik", "Alamat Pasangan Pemilik", 36, "Kosongkan bila sama dengan alamat pemilik."),
  kolomPilihan("lokasi_fisik", "Posisi Agunan", PILIH_LOKASI, { awal: "CABANG", lebar: 14, contoh: "Di cabang", aturan: "Boleh kosong (otomatis Di cabang)." }),
  judul("lokasi_keterangan", "Keterangan Posisi", 20, "Isi bila Posisi Agunan = Lainnya."),
  kolomPilihan("status_order", "Status Order", PILIH_ORDER, {
    awal: "PERLU_ORDER", lebar: 18, contoh: "Tidak perlu order",
    aturan: "Boleh kosong (otomatis Perlu diorder, sama seperti formulir).",
  }),
  kolomPilihan("status_dokumen", "Status Dokumen", STATUS_DOKUMEN_AGUNAN, { awal: "BELUM_BISA_DIMIGRASI", lebar: 24, contoh: "Siap migrasi", aturan: "Boleh kosong (otomatis Belum bisa dimigrasi)." }),
  kolomPilihan("status_migrasi", "Status Migrasi", kode(STATUS_MIGRASI), { awal: "BELUM_MIGRASI", lebar: 20, contoh: "Belum migrasi", aturan: "Boleh kosong (otomatis Belum migrasi)." }),
  isi("catatan", "Catatan", 28, "Boleh kosong. Tampil sebagai peringatan di data agunan."),
  { head: "Jenis Pengikatan", info: true, nilai: (r) => (r.status_pengikatan === "TIDAK_DIIKAT" ? "Tidak ada" : r.status_pengikatan) },
];

/* ---------- 4. Pengikatan (agunan_pengikatan) ---------- */

const RUJUKAN_AGUNAN = {
  key: "ref_agunan", head: NOMOR_AGUNAN, lebar: 24, contoh: "05.07.01.12.1.00123",
  aturan: "Nomor agunan yang dimaksud. Boleh kosong bila PK itu hanya punya satu agunan yang cocok.",
  parse: bacaTeks, nilai: (r) => r._nomor,
};

const KOLOM_PENGIKATAN = [
  RUJUKAN_AGUNAN,
  kolomPilihan("status", "Status Proses", kode(STATUS_PENGIKATAN), { awal: "BELUM_DIPROSES", contoh: "Dalam proses", aturan: "Boleh kosong (otomatis Belum diproses)." }),
  {
    key: "notaris_id", head: "Notaris", lebar: 30, contoh: "", pilihan: "notaris",
    aturan: "Boleh kosong. Pilih dari daftar. Rekening notaris terisi otomatis.",
    parse: (v, refs) => {
      const t = kunciKolom(v);
      if (!t) return { value: null };
      const ada = refs.notaris.find((n) => kunciKolom(n.label) === t) || refs.notaris.find((n) => kunciKolom(n.nama ?? n.label) === t);
      return ada ? { value: ada.value } : { error: `Notaris "${teks(v)}" tidak ada di Master Notaris.` };
    },
    nilai: (r, c) => namaDari(c.refs.notaris, r.notaris_id),
  },
  isi("nomor_pengikatan", "Nomor Order Notaris", 18, "Boleh kosong. Ditulis apa adanya, tidak dicatat di Register Surat Keluar.", "125"),
  tgl("tanggal_order_notaris", "Tanggal Order Notaris", "Boleh kosong (otomatis tanggal PK).", "17/12/2026"),
  isi("covernote", "Covernote", 22, "Boleh kosong.", "012/CN/XII/2026"),
  tgl("tanggal_sertifikat_diserahkan", "Tanggal Sertifikat Diserahkan", "Boleh kosong. Tanggal sertifikat diserahkan ke notaris.", "18/12/2026"),
  isi("nomor_apht", "Nomor APHT", 20, "Hanya untuk pengikatan APHT.", "APHT 0465/2026"),
  tgl("tanggal_apht", "Tanggal APHT", "Hanya untuk pengikatan APHT."),
  { key: "peringkat_apht", head: "Peringkat APHT", tipe: "n", lebar: 11, contoh: "1", pilihan: ["1", "2", "3", "4", "5"], aturan: "Hanya untuk pengikatan APHT. 1 sampai 5.", parse: bacaBulat("Peringkat APHT", 1, 5) },
  rp("biaya", "Biaya Pengikatan", "Boleh kosong. SKMHT otomatis Rp350.000.", "1500000"),
  kolomPilihan("status_bayar", "Status Bayar Notaris", SUDAH_BELUM, { awal: "BELUM", lebar: 14, contoh: "Belum", aturan: "Boleh kosong (otomatis Belum)." }),
  digit("virtual_account", "Virtual Account"),
  isi("catatan", "Catatan Pengikatan", 28),
  { head: "Jenis Pengikatan", info: true, nilai: (r) => r.required_type },
  { head: "Nilai Pengikatan", tipe: "rp", info: true, nilai: (r) => r.nilai_pengikatan },
  { head: "Rekening Notaris", info: true, nilai: (r) => r.rekening_notaris },
];

/* ---------- 5. Asuransi (pk_asuransi) ---------- */

export const PILIH_ASURANSI = [
  { value: "PENJAMINAN", label: "Penjaminan" },
  ...JIWA,
  { value: "KEBAKARAN", label: "Kebakaran" },
  { value: "AXA", label: "AXA" },
  { value: "SIJITU", label: "SIJITU" },
  { value: "MMS", label: "MMS" },
  { value: "NONE", label: "Tanpa asuransi tambahan" },
];
const PILIH_ORDER_ASURANSI = kode(["BELUM", "SUDAH", "BELUM_DIORDER", "BELUM_ADVIS", "DIORDER", "SUDAH_ADVIS", "SELESAI"]);

const KOLOM_ASURANSI = [
  {
    ...kolomPilihan("jenis_asuransi", "Jenis Asuransi", PILIH_ASURANSI, {
      lebar: 22, contoh: "AII MAGI",
      aturan: "Wajib, karena tanpa jenisnya asuransi tidak bisa disimpan. Satu baris untuk satu asuransi. Tiap PK paling banyak satu asuransi jiwa (AII MAGI atau AJK AMFS) dan satu tambahan (SIJITU atau MMS).",
    }),
    wajib: true,
  },
  {
    key: "penjamin", head: "Penjamin KUR", lebar: 14, contoh: "", pilihan: PENJAMINAN,
    aturan: `Hanya untuk Penjaminan (otomatis JAMKRINDO bila kosong). Pilihan: ${PENJAMINAN.join(", ")}.`,
    parse: pilih("Penjamin KUR", PENJAMINAN.map((p) => ({ value: p, label: p }))),
    nilai: (r) => (r.jenis_asuransi === "PENJAMINAN" ? r.provider : ""),
  },
  {
    key: "asuradur_id", head: "Asuradur", lebar: 34, contoh: "", pilihan: "asuradur",
    aturan: "Untuk asuransi jiwa, kebakaran, dan AXA. Boleh kosong: dipilih otomatis sesuai jenisnya.",
    parse: (v, refs) => {
      const t = kunciKolom(v);
      if (!t) return { value: null };
      const ada = refs.asuradur.find((a) => kunciKolom(a.label) === t);
      return ada ? { value: ada.value } : { error: `Asuradur "${teks(v)}" tidak ada di Master Asuradur.` };
    },
    nilai: (r, c) => namaDari(c.refs.asuradur, r.asuradur_id),
  },
  isi("nomor_polis", "Nomor Polis", 22, "Boleh kosong. Format Teks.", "MAGI-2026-00981"),
  rp("premi", "Premi", "Boleh kosong. Premi yang sebenarnya dibayar.", "1560008,9"),
  tgl("tanggal_mulai", "Tanggal Mulai", "Boleh kosong (otomatis tanggal PK).", "17/12/2026"),
  tgl("tanggal_akhir", "Tanggal Berakhir", "Boleh kosong (otomatis tanggal mulai ditambah jangka waktu).", "17/12/2029"),
  {
    key: "jenis_kredit_kalkulator", head: "Jenis Kredit Kalkulator AMFS", lebar: 24, contoh: "", pilihan: PLAN_AMFS,
    aturan: `Hanya untuk AJK AMFS, supaya premi kalkulator terhitung. Pilihan: ${PLAN_AMFS.join(", ")}.`,
    parse: pilih("Jenis kredit kalkulator", PLAN_AMFS.map((p) => ({ value: p, label: p }))),
  },
  kolomPilihan("order_status", "Status Order", PILIH_ORDER_ASURANSI, { awal: "BELUM", lebar: 15, contoh: "Belum", aturan: "Boleh kosong (otomatis Belum)." }),
  tgl("tanggal_order", "Tanggal Order"),
  kolomPilihan("payment_status", "Status Bayar", SUDAH_BELUM, { lebar: 12, contoh: "Sudah", aturan: "Boleh kosong (otomatis Belum). Asuransi jiwa dan kebakaran KUM selalu Sudah karena dibayar sistem." }),
  kolomPilihan("metode_bayar", "Metode Bayar", METODE_BAYAR, { awal: "REKENING", lebar: 18, contoh: "Rekening asuradur", aturan: "Boleh kosong (otomatis Rekening asuradur)." }),
  digit("rekening_tujuan", "Rekening Tujuan Lain", "Boleh kosong. Isi bila bukan rekening asuradur."),
  digit("virtual_account", "Virtual Account"),
  { head: "Premi Kalkulator", tipe: "rp2", info: true, nilai: (r) => r.premi_kalkulator },
];

/* ---------- 6. Dokumen (pk_dokumen): satu baris per PK, satu kolom per dokumen ---------- */

const STATUS_DOK = [
  { value: "ADA", label: "Ada" },
  { value: "BELUM", label: "Belum" },
  { value: "DIVERIFIKASI", label: "Diverifikasi" },
  { value: "DITOLAK", label: "Ditolak" },
  { value: "EXPIRED", label: "Expired" },
];

function bacaDokumen(v) {
  const t = teks(v);
  if (!t) return { value: null };
  if (/^(v|x|ya|y|1|true|✓|✔)$/i.test(t)) return { value: { status: "ADA" } };
  const m = /^([^:]+)(?::\s*(.*))?$/.exec(t);
  const s = STATUS_DOK.find((d) => kunciKolom(d.label) === kunciKolom(m[1]));
  const ket = rapat(m[2]);
  if (!s || (ket && !["DITOLAK", "EXPIRED"].includes(s.value)))
    return { error: `isi dengan ${labels(STATUS_DOK).join(", ")}, "Ditolak: alasan", atau "Expired: dd/mm/yyyy".` };
  if (s.value !== "EXPIRED" || !ket) return { value: { status: s.value, rejection_note: ket || null } };
  const d = bacaTgl(ket);
  return d.error ? d : { value: { status: s.value, expired_at: d.value } };
}

const isoKeTeks = (iso) => String(iso).slice(0, 10).split("-").reverse().join("/");

const kolomDokumen = (master) =>
  master.map((d) => ({
    key: `dok_${d.id}`, dokumenId: d.id, head: d.nama, lebar: 15, contoh: "Ada",
    pilihan: labels(STATUS_DOK), bebas: true,
    aturan: 'Kosongkan bila belum dicek. Pilihan: Ada, Belum, Diverifikasi, Ditolak, Expired. Boleh "Ditolak: alasan" atau "Expired: 31/12/2027".',
    parse: bacaDokumen,
    nilai: (r) => {
      const x = r._dokumen?.[d.id];
      if (!x) return "";
      const s = label(STATUS_DOK, x.status);
      if (x.status === "DITOLAK" && x.rejection_note) return `${s}: ${x.rejection_note}`;
      return x.status === "EXPIRED" && x.expired_at ? `${s}: ${isoKeTeks(x.expired_at)}` : s;
    },
  }));

/* ---------- 7. Riwayat Migrasi (pk_agunan_migrasi) ---------- */

const KOLOM_MIGRASI = [
  RUJUKAN_AGUNAN,
  tgl("tanggal_migrasi", "Tanggal Migrasi", undefined, "20/01/2027"),
  kolomPilihan("status", "Status", kode(STATUS_RIWAYAT), { awal: "DIAJUKAN", lebar: 13, contoh: "Diajukan", aturan: "Boleh kosong (otomatis Diajukan)." }),
  tgl("tanggal_selesai", "Tanggal Selesai"),
  isi("asal", "Asal", 18, "Boleh kosong.", "Cabang"),
  isi("tujuan", "Tujuan", 18, "Boleh kosong.", "CO"),
  isi("nomor_surat_keluar", "Nomor Surat Keluar", 24),
  isi("keterangan", "Keterangan", 32),
];

/* ---------- susunan buku ---------- */

/** Semua sheet data. refs: { mks, notaris, asuradur, dokumen } dari database. */
export function susunanSheet(refs) {
  return [
    { id: "pk", nama: "Data PK", kolom: [...KOLOM_PK, ...INFO_PK], isi: "Pinjaman, debitur, alamat, pasangan, biaya, dan blokir. Satu baris per PK." },
    { id: "pihak", nama: "Pihak Ketiga", kolom: [...KOLOM_RUJUKAN, ...KOLOM_PIHAK], isi: "Orang tua, saudara, atau pihak lain yang terlibat. Satu baris per orang." },
    { id: "agunan", nama: "Agunan", kolom: [...KOLOM_RUJUKAN, ...KOLOM_AGUNAN], isi: "Sertifikat, BPKB, atau agunan lain beserta pemiliknya. Satu baris per agunan." },
    { id: "pengikatan", nama: "Pengikatan", kolom: [...KOLOM_RUJUKAN, ...KOLOM_PENGIKATAN], isi: "Order notaris, covernote, APHT, dan biaya untuk agunan Utama yang diikat SKMHT atau APHT." },
    { id: "asuransi", nama: "Asuransi", kolom: [...KOLOM_RUJUKAN, ...KOLOM_ASURANSI], isi: "Penjaminan, jiwa, kebakaran, AXA, dan tambahan. Satu baris per asuransi." },
    { id: "dokumen", nama: "Dokumen", kolom: [...KOLOM_RUJUKAN, ...kolomDokumen(refs.dokumen)], isi: "Ceklis kelengkapan. Satu baris per PK, satu kolom per dokumen." },
    { id: "migrasi", nama: "Riwayat Migrasi", kolom: [...KOLOM_RUJUKAN, ...KOLOM_MIGRASI], isi: "Riwayat perpindahan agunan. Satu baris per kejadian." },
  ];
}
