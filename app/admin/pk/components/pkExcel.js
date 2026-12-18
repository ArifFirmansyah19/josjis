/* ============================================================
 * Excel untuk halaman PK: template import, ketentuan pengisian,
 * pembacaan dan validasi file, serta export seluruh data.
 * Bagian yang menyusun data tidak memakai pustaka xlsx supaya
 * mudah diuji. Pustaka dimuat hanya saat tombol Excel ditekan.
 * ========================================================== */

import {
  ADDENDUM,
  BUNGA_KUR_DEFAULT,
  JENIS_KELAMIN,
  JENIS_KREDIT,
  JENIS_PINJAMAN,
  STATUS_DEBITUR,
  TUJUAN_DEFAULT,
  addMonths,
  kunciDuplikat,
  parseAngka,
  standarBiaya,
} from "./pkData";

export const MAKS_BARIS_IMPOR = 1000;

/* ---------- pembaca nilai sel ---------- */

const teks = (v) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (v instanceof Date) return "";
  return String(v).trim();
};
const kunciKolom = (h) => String(h ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
const rapat = (s) => String(s || "").replace(/\s+/g, " ").trim();

function isoDari(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  if (y < 1900 || y > 2200) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// tanggal: serial Excel, dd/mm/yyyy, dd-mm-yyyy, atau yyyy-mm-dd
export function bacaTanggal(v) {
  if (v === null || v === undefined || v === "") return { value: "" };
  if (v instanceof Date) {
    const iso = isoDari(v.getFullYear(), v.getMonth() + 1, v.getDate());
    return iso ? { value: iso } : { error: "Tanggal tidak valid." };
  }
  if (typeof v === "number") {
    if (v < 1 || v > 80000) return { error: "Tanggal tidak valid." };
    const d = new Date(Math.round((v - 25569) * 86400000));
    const iso = isoDari(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
    return iso ? { value: iso } : { error: "Tanggal tidak valid." };
  }
  const s = String(v).trim();
  let m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(s);
  if (m) {
    const iso = isoDari(Number(m[3]), Number(m[2]), Number(m[1]));
    return iso ? { value: iso } : { error: `Tanggal "${s}" tidak valid.` };
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) {
    const iso = isoDari(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { value: iso } : { error: `Tanggal "${s}" tidak valid.` };
  }
  return { error: `Tanggal "${s}" tidak dikenali. Pakai format dd/mm/yyyy.` };
}

export function bacaAngka(v, { min = 0 } = {}) {
  if (v === null || v === undefined || v === "") return { value: null };
  const n = typeof v === "number" ? v : parseAngka(String(v), true);
  if (n === null) return { value: null };
  if (!Number.isFinite(n)) return { error: `Angka "${v}" tidak valid.` };
  if (n < min) return { error: `Angka tidak boleh kurang dari ${min}.` };
  return { value: n };
}

// nomor panjang (NIK, rekening) harus tersimpan sebagai teks supaya tidak terpotong Excel
function bacaNomor(v, { panjangMin, label }) {
  if (v === null || v === undefined || v === "") return { value: "" };
  if (typeof v === "number") {
    if (v >= 1e15) return { error: `${label} terpotong oleh Excel. Ubah kolom menjadi format Teks lalu isi ulang.` };
    return { value: String(Math.round(v)) };
  }
  const s = String(v).replace(/[\s'`]/g, "");
  if (panjangMin && s.length < panjangMin) return { error: `${label} kurang dari ${panjangMin} digit.` };
  return { value: s };
}

const cocok = (v, daftar) => {
  const t = kunciKolom(v);
  return daftar.find((d) => kunciKolom(d) === t) || null;
};

/* ---------- definisi kolom ---------- */

// parse(raw, ctx, row) -> { value } | { error }. row berisi nilai kolom yang sudah terbaca di depannya.
export const KOLOM = [
  {
    key: "nama_debitur", head: "Nama Debitur", wajib: true, lebar: 28, contoh: "ARIF CHANDRA",
    aturan: "Wajib. Otomatis huruf besar.",
    parse: (v) => (teks(v) ? { value: rapat(teks(v)).toUpperCase() } : { error: "Nama debitur wajib diisi." }),
  },
  {
    key: "nomor_aplikasi", head: "Nomor Aplikasi", lebar: 22, contoh: "KUM11081A16102001",
    aturan: "Boleh kosong. Otomatis huruf besar, tanpa spasi.",
    parse: (v) => ({ value: teks(v).replace(/\s+/g, "").toUpperCase() || null }),
  },
  { key: "cif", head: "CIF", lebar: 14, contoh: "12345678", aturan: "Boleh kosong.", parse: (v) => ({ value: teks(v) || null }) },
  {
    key: "jenis_pengajuan_kredit", head: "Jenis Kredit", wajib: true, lebar: 13, contoh: "KUM",
    aturan: `Wajib. Pilih salah satu: ${JENIS_KREDIT.join(", ")}.`,
    parse: (v) => {
      const j = cocok(v, JENIS_KREDIT);
      return j ? { value: j } : { error: `Jenis kredit harus salah satu dari ${JENIS_KREDIT.join(", ")}.` };
    },
  },
  {
    key: "jenis_pinjaman", head: "Jenis Pinjaman", lebar: 22, contoh: "Baru",
    aturan: `Boleh kosong (otomatis Baru). Pilihan: ${JENIS_PINJAMAN.join(", ")}.`,
    parse: (v) => {
      if (!teks(v)) return { value: "Baru" };
      const j = cocok(v, JENIS_PINJAMAN);
      return { value: j || rapat(teks(v)) };
    },
  },
  {
    key: "nomor_pk", head: "Nomor PK", wajib: true, lebar: 28, contoh: "R02.Um.JKN/492/KUM/2026",
    aturan: "Wajib. Tulis lengkap seperti nomor PK sebenarnya.",
    parse: (v) => (teks(v) ? { value: rapat(teks(v)) } : { error: "Nomor PK wajib diisi." }),
  },
  {
    key: "addendum_ke", head: "Adendum Ke", lebar: 11, contoh: "",
    aturan: `Kosongkan bila bukan adendum. Isi ${ADDENDUM.join(", ")} untuk PK adendum. Adendum berbeda tidak dianggap duplikat.`,
    parse: (v) => {
      const t = teks(v);
      if (!t || /^(0|none|tidak ada|-)$/i.test(t)) return { value: null };
      return ADDENDUM.includes(t) ? { value: t } : { error: `Adendum harus kosong atau salah satu dari ${ADDENDUM.join(", ")}.` };
    },
  },
  {
    key: "status_pk", head: "Status PK", lebar: 11, contoh: "AKTIF",
    aturan: "Boleh kosong (otomatis AKTIF). Pilihan: AKTIF atau DRAFT.",
    parse: (v) => {
      if (!teks(v)) return { value: "AKTIF" };
      const s = cocok(v, ["AKTIF", "DRAFT"]);
      return s ? { value: s } : { error: "Status PK harus AKTIF atau DRAFT." };
    },
  },
  {
    key: "tanggal_pk", head: "Tanggal PK", wajib: true, lebar: 13, contoh: "17/12/2026",
    aturan: "Wajib. Format dd/mm/yyyy (misalnya 17/12/2026).",
    parse: (v) => {
      const t = bacaTanggal(v);
      if (t.error) return t;
      return t.value ? t : { error: "Tanggal PK wajib diisi." };
    },
  },
  {
    key: "rekening_kredit", head: "Rekening Pinjaman", wajib: true, lebar: 20, contoh: "1100012345678",
    aturan: "Wajib. Format Teks supaya angkanya tidak terpotong.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "Rekening pinjaman" });
      if (n.error) return n;
      return n.value ? n : { error: "Rekening pinjaman wajib diisi." };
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
    key: "limit_kredit", head: "Limit Kredit", wajib: true, lebar: 16, contoh: "250000000",
    aturan: "Wajib. Angka saja, boleh dengan titik ribuan (250.000.000).",
    parse: (v) => {
      const a = bacaAngka(v);
      if (a.error) return a;
      return a.value > 0 ? a : { error: "Limit kredit wajib diisi dan lebih dari 0." };
    },
  },
  {
    key: "jangka_waktu", head: "Jangka Waktu (Bulan)", lebar: 12, contoh: "36",
    aturan: "Boleh kosong. Angka bulat, misalnya 36.",
    parse: (v) => {
      const a = bacaAngka(v);
      if (a.error) return a;
      if (a.value !== null && !Number.isInteger(a.value)) return { error: "Jangka waktu harus bilangan bulat." };
      return a;
    },
  },
  {
    key: "bunga_per_tahun", head: "Bunga Per Tahun (%)", lebar: 12, contoh: "9,5",
    aturan: `Boleh kosong. KUR otomatis ${BUNGA_KUR_DEFAULT}%. Bunga per bulan dihitung otomatis (per tahun dibagi 12).`,
    parse: (v) => bacaAngka(v),
  },
  {
    key: "angsuran_kredit", head: "Angsuran", lebar: 16, contoh: "5600230,75",
    aturan: "Boleh kosong. Boleh pakai koma desimal (5.600.230,75).",
    parse: (v) => bacaAngka(v),
  },
  {
    key: "tanggal_acuan_angsuran", head: "Tanggal Acuan Angsuran", lebar: 14, contoh: "17/01/2027",
    aturan: "Boleh kosong. Otomatis tanggal PK ditambah 1 bulan.",
    parse: (v) => bacaTanggal(v),
  },
  {
    key: "tujuan_kredit", head: "Tujuan Kredit", lebar: 32, contoh: TUJUAN_DEFAULT,
    aturan: `Boleh kosong (otomatis "${TUJUAN_DEFAULT}").`,
    parse: (v) => ({ value: rapat(teks(v)) || TUJUAN_DEFAULT }),
  },
  {
    key: "biaya_provisi", head: "Provisi (%)", lebar: 11, contoh: "0,5",
    aturan: "Boleh kosong. Kosong berarti memakai ketentuan standar. Isi bila ada promo.",
    parse: (v) => bacaAngka(v),
  },
  {
    key: "biaya_admin", head: "Biaya Administrasi", lebar: 16, contoh: "2000000",
    aturan: "Boleh kosong. Kosong berarti memakai ketentuan standar. Isi bila ada promo.",
    parse: (v) => bacaAngka(v),
  },
  {
    key: "mks", head: "MKS", lebar: 22, contoh: "",
    aturan: "Boleh kosong. Tulis nama MKS persis seperti di aplikasi.",
    parse: (v, ctx) => {
      const t = rapat(teks(v)).toUpperCase();
      if (!t) return { value: null };
      const id = ctx.mks[t];
      return id ? { value: id } : { error: `MKS "${teks(v)}" tidak ditemukan di unit ini.` };
    },
  },
  {
    key: "jenis_kelamin", head: "Jenis Kelamin", lebar: 14, contoh: "LAKI-LAKI",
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
    key: "status_debitur", head: "Status Debitur", lebar: 13, contoh: "Menikah",
    aturan: `Boleh kosong. Pilihan: ${STATUS_DEBITUR.join(", ")}.`,
    parse: (v) => {
      if (!teks(v)) return { value: null };
      const s = cocok(v, STATUS_DEBITUR);
      return s ? { value: s } : { error: `Status debitur harus salah satu dari ${STATUS_DEBITUR.join(", ")}.` };
    },
  },
  {
    key: "nomor_ktp", head: "NIK", lebar: 20, contoh: "1501011234560001",
    aturan: "Boleh kosong. 16 digit. Wajib berformat Teks supaya tidak terpotong.",
    parse: (v) => {
      const n = bacaNomor(v, { label: "NIK" });
      if (n.error) return n;
      if (n.value && !/^\d{16}$/.test(n.value)) return { error: "NIK harus 16 digit angka." };
      return { value: n.value || null };
    },
  },
  { key: "tempat_lahir", head: "Tempat Lahir", lebar: 18, contoh: "Jambi", aturan: "Boleh kosong.", parse: (v) => ({ value: rapat(teks(v)) || null }) },
  { key: "tanggal_lahir", head: "Tanggal Lahir", lebar: 13, contoh: "05/03/1988", aturan: "Boleh kosong. Format dd/mm/yyyy.", parse: (v) => bacaTanggal(v) },
  {
    key: "profesi", head: "Pekerjaan", lebar: 16, contoh: "Petani",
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
];

const KOLOM_WAJIB = KOLOM.filter((k) => k.wajib);

/* ---------- template ---------- */

export function susunTemplate() {
  const header = KOLOM.map((k) => k.head);
  const CONTOH = [
    {
      nama_debitur: "ARIF CHANDRA", nomor_aplikasi: "KUM11081A16102001", cif: "12345678",
      jenis_pengajuan_kredit: "KUM", jenis_pinjaman: "Baru", nomor_pk: "R02.Um.JKN/492/KUM/2026",
      addendum_ke: "", status_pk: "AKTIF", tanggal_pk: "17/12/2026", rekening_kredit: "1100012345678",
      rekening_tabungan: "1100087654321", limit_kredit: "250000000", jangka_waktu: "36", bunga_per_tahun: "9,5",
      angsuran_kredit: "5600230,75", tanggal_acuan_angsuran: "17/01/2027", tujuan_kredit: TUJUAN_DEFAULT,
      biaya_provisi: "0,75", biaya_admin: "1875000", mks: "", jenis_kelamin: "LAKI-LAKI", status_debitur: "Menikah",
      nomor_ktp: "1501011234560001", tempat_lahir: "Jambi", tanggal_lahir: "05/03/1988", profesi: "Petani",
      alamat_jalan: "Lintas Sumatera", rt: "01", rw: "02", alamat_desa_kelurahan: "Ampelu Mudo",
      alamat_kecamatan: "Batanghari", alamat_kabupaten: "Muaro Jambi", nomor_handphone: "081234567890",
      nama_pasangan: "SITI AMINAH", nik_pasangan: "1501015678900002",
    },
    {
      nama_debitur: "BUDI SANTOSO", nomor_aplikasi: "KUR11081A16102002", cif: "87654321",
      jenis_pengajuan_kredit: "KUR", jenis_pinjaman: "Baru", nomor_pk: "R02.Um.JKN/493/KUR/2026",
      addendum_ke: "", status_pk: "AKTIF", tanggal_pk: "18/12/2026", rekening_kredit: "1100012345999",
      rekening_tabungan: "", limit_kredit: "100000000", jangka_waktu: "36", bunga_per_tahun: "6",
      angsuran_kredit: "3042500", tanggal_acuan_angsuran: "18/01/2027", tujuan_kredit: TUJUAN_DEFAULT,
      biaya_provisi: "", biaya_admin: "", mks: "", jenis_kelamin: "LAKI-LAKI", status_debitur: "Lajang",
      nomor_ktp: "1501011234560003", tempat_lahir: "Bungo", tanggal_lahir: "21/08/1995", profesi: "Wiraswasta",
      alamat_jalan: "", rt: "03", rw: "01", alamat_desa_kelurahan: "Kuamang Kuning",
      alamat_kecamatan: "Pelepat", alamat_kabupaten: "Bungo", nomor_handphone: "082198765432",
      nama_pasangan: "", nik_pasangan: "",
    },
    {
      nama_debitur: "DEWI LESTARI", nomor_aplikasi: "KUM11081A16102003", cif: "23456789",
      jenis_pengajuan_kredit: "KUM", jenis_pinjaman: "Top Up Kum To Kum", nomor_pk: "R02.Um.JKN/494/KUM/2026",
      addendum_ke: "", status_pk: "DRAFT", tanggal_pk: "21/12/2026", rekening_kredit: "1100012346001",
      rekening_tabungan: "1100087654555", limit_kredit: "150000000", jangka_waktu: "48", bunga_per_tahun: "10",
      angsuran_kredit: "", tanggal_acuan_angsuran: "", tujuan_kredit: "Untuk Usaha Perkebunan Karet",
      biaya_provisi: "0", biaya_admin: "0", mks: "", jenis_kelamin: "PEREMPUAN", status_debitur: "Menikah",
      nomor_ktp: "1501016507900004", tempat_lahir: "Muara Bungo", tanggal_lahir: "25/07/1990", profesi: "Petani",
      alamat_jalan: "Jalan Merdeka", rt: "04", rw: "02", alamat_desa_kelurahan: "Sungai Beringin",
      alamat_kecamatan: "Pelepat Ilir", alamat_kabupaten: "Bungo", nomor_handphone: "085266778899",
      nama_pasangan: "HENDRA GUNAWAN", nik_pasangan: "1501011010850005",
    },
    {
      nama_debitur: "ARIF CHANDRA", nomor_aplikasi: "KUM11081A16102001", cif: "12345678",
      jenis_pengajuan_kredit: "KUM", jenis_pinjaman: "Baru", nomor_pk: "R02.Um.JKN/492/KUM/2026",
      addendum_ke: "1", status_pk: "AKTIF", tanggal_pk: "17/06/2027", rekening_kredit: "1100012345678",
      rekening_tabungan: "1100087654321", limit_kredit: "250000000", jangka_waktu: "36", bunga_per_tahun: "9,5",
      angsuran_kredit: "5600230,75", tanggal_acuan_angsuran: "17/07/2027", tujuan_kredit: TUJUAN_DEFAULT,
      biaya_provisi: "", biaya_admin: "", mks: "", jenis_kelamin: "LAKI-LAKI", status_debitur: "Menikah",
      nomor_ktp: "1501011234560001", tempat_lahir: "Jambi", tanggal_lahir: "05/03/1988", profesi: "Petani",
      alamat_jalan: "Lintas Sumatera", rt: "01", rw: "02", alamat_desa_kelurahan: "Ampelu Mudo",
      alamat_kecamatan: "Batanghari", alamat_kabupaten: "Muaro Jambi", nomor_handphone: "081234567890",
      nama_pasangan: "SITI AMINAH", nik_pasangan: "1501015678900002",
    },
  ];
  const contoh = CONTOH.map((c) => KOLOM.map((k) => c[k.key] ?? ""));
  const ketentuan = [
    ["Kolom", "Wajib", "Aturan pengisian", "Contoh"],
    ...KOLOM.map((k) => [k.head, k.wajib ? "Ya" : "Tidak", k.aturan, k.contoh]),
  ];
  const umum = [
    ["Ketentuan umum"],
    ["1. Isi data mulai baris ke-2 pada sheet Data PK. Baris pertama (judul kolom) jangan diubah atau dihapus."],
    ["2. Sheet Contoh Isian hanya contoh dan tidak ikut diimpor."],
    [`3. Maksimal ${MAKS_BARIS_IMPOR} baris sekali impor.`],
    ["4. Kolom NIK, rekening, nomor HP, RT, dan RW harus berformat Teks. Pilih kolomnya, ubah format sel menjadi Teks, baru isi. Bila tidak, Excel memotong angka panjang."],
    ["5. Tanggal ditulis dd/mm/yyyy, misalnya 17/12/2026."],
    ["6. Duplikat: nama debitur, rekening pinjaman, dan nomor PK yang sama dianggap duplikat dan dilewati. Bila adendumnya berbeda (1 sampai 5), tidak dianggap duplikat."],
    ["7. Baris yang salah tidak ikut disimpan. Aplikasi menampilkan daftar baris yang salah beserta alasannya sebelum Anda menekan Impor."],
    ["8. Nama dan alamat otomatis dirapikan: nama debitur huruf besar, alamat huruf kapital di awal kata."],
    ["9. Biaya provisi dan administrasi memakai ketentuan standar bila dikosongkan. Isi bila ada promo."],
    ["10. Nomor PK dari impor ditulis apa adanya dan tidak membuat nomor di register surat keluar."],
  ];
  return {
    data: { aoa: [header], lebar: KOLOM.map((k) => k.lebar) },
    contoh: { aoa: [header, ...contoh], lebar: KOLOM.map((k) => k.lebar) },
    ketentuan: { aoa: [...umum, [], ...ketentuan], lebar: [26, 8, 90, 28] },
  };
}

/* ---------- baca dan validasi file ---------- */

// rows: array of array (baris pertama judul). Hasil: { baris:[{baris,payload}], masalah:[{baris,pesan,jenis}], total }
export function periksaBaris(rows, { unitId, mksOptions = [], kunciAda = [] } = {}) {
  const hasil = { baris: [], masalah: [], total: 0, fatal: "" };
  if (!rows || rows.length === 0) {
    hasil.fatal = "File kosong.";
    return hasil;
  }
  const judul = rows[0].map(kunciKolom);
  const indeks = {};
  KOLOM.forEach((k) => {
    const i = judul.indexOf(kunciKolom(k.head));
    if (i >= 0) indeks[k.key] = i;
  });
  const hilang = KOLOM_WAJIB.filter((k) => indeks[k.key] === undefined).map((k) => k.head);
  if (hilang.length) {
    hasil.fatal = `Kolom wajib tidak ditemukan: ${hilang.join(", ")}. Gunakan template terbaru dan jangan ubah judul kolom.`;
    return hasil;
  }

  const mks = {};
  mksOptions.forEach((o) => {
    mks[String(o.label || "").trim().toUpperCase()] = o.value;
  });
  const ada = new Set(kunciAda);
  const dalamFile = new Map();
  const isi = rows.slice(1).map((r, i) => ({ r, baris: i + 2 })).filter(({ r }) => r.some((c) => teks(c) !== ""));
  hasil.total = isi.length;
  if (isi.length > MAKS_BARIS_IMPOR) {
    hasil.fatal = `Terlalu banyak baris (${isi.length}). Maksimal ${MAKS_BARIS_IMPOR} baris sekali impor.`;
    return hasil;
  }

  for (const { r, baris } of isi) {
    const nilai = {};
    const salah = [];
    for (const k of KOLOM) {
      const idx = indeks[k.key];
      const mentah = idx === undefined ? "" : r[idx];
      const out = k.parse(mentah, { mks }, nilai);
      if (out.error) salah.push(`${k.head}: ${out.error}`);
      else nilai[k.key] = out.value;
    }
    if (salah.length) {
      hasil.masalah.push({ baris, jenis: "salah", pesan: salah.join(" ") });
      continue;
    }

    const kunci = kunciDuplikat({
      nama_debitur: nilai.nama_debitur,
      rekening_kredit: nilai.rekening_kredit,
      nomor_pk: nilai.nomor_pk,
      addendum_ke: nilai.addendum_ke,
    });
    if (ada.has(kunci)) {
      hasil.masalah.push({ baris, jenis: "duplikat", pesan: "Duplikat: nama debitur, rekening pinjaman, dan nomor PK sudah ada di data." });
      continue;
    }
    if (dalamFile.has(kunci)) {
      hasil.masalah.push({ baris, jenis: "duplikat", pesan: `Duplikat dengan baris ${dalamFile.get(kunci)} di file ini.` });
      continue;
    }
    dalamFile.set(kunci, baris);
    hasil.baris.push({ baris, payload: bangunPayload(nilai, unitId) });
  }
  return hasil;
}

export function bangunPayload(n, unitId) {
  const p = { ...n, unit_id: unitId, nomor_pk_manual: true, mks_id: n.mks ?? null };
  delete p.mks;
  if (p.jenis_pengajuan_kredit === "KUR" && (p.bunga_per_tahun === null || p.bunga_per_tahun === undefined)) {
    p.bunga_per_tahun = BUNGA_KUR_DEFAULT;
  }
  if (p.bunga_per_tahun !== null && p.bunga_per_tahun !== undefined) {
    p.bunga_per_bulan = Number((p.bunga_per_tahun / 12).toFixed(4));
  }
  if (!p.tanggal_acuan_angsuran && p.tanggal_pk) p.tanggal_acuan_angsuran = addMonths(p.tanggal_pk, 1);
  if (!p.tanggal_acuan_angsuran) p.tanggal_acuan_angsuran = null;

  // biaya: standar kecuali diisi sendiri (promo)
  const s = standarBiaya(p.jenis_pengajuan_kredit, p.limit_kredit);
  const pct = p.biaya_provisi ?? s?.provisiPct ?? null;
  const admin = p.biaya_admin ?? s?.admin ?? null;
  p.biaya_provisi = pct;
  p.biaya_admin = admin;
  p.biaya_provisi_rupiah = pct === null ? null : Math.round((p.limit_kredit * pct) / 100);
  p.total_biaya = pct === null && admin === null ? null : (p.biaya_provisi_rupiah || 0) + (admin || 0);

  // data pasangan hanya untuk debitur menikah
  if (!/^menikah$/i.test(p.status_debitur || "")) {
    p.nama_pasangan = null;
    p.nik_pasangan = null;
  }
  Object.keys(p).forEach((k) => {
    if (p[k] === undefined) delete p[k];
    else if (p[k] === "") p[k] = null;
  });
  return p;
}

/* ---------- export ---------- */

const serial = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return null;
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000) + 25569;
};

const FMT_TGL = "dd/mm/yyyy";
const FMT_RP = "#,##0";
const FMT_RP2 = "#,##0.00";

const alamat = (r) =>
  [r.alamat_jalan, r.rt || r.rw ? `RT/RW ${r.rt || "-"}/${r.rw || "-"}` : "", r.alamat_desa_kelurahan, r.alamat_kecamatan, r.alamat_kabupaten]
    .filter(Boolean)
    .join(", ");

// definisi kolom export: [judul, ambil(r, ctx), tipe]  tipe: t teks, n angka, rp, rp2, tgl
export const KOLOM_EXPORT = [
  ["Nama Debitur", (r) => r.nama_debitur, "t"],
  ["CIF", (r) => r.cif, "t"],
  ["Nomor Aplikasi", (r) => r.nomor_aplikasi, "t"],
  ["Jenis Kredit", (r) => r.jenis_pengajuan_kredit, "t"],
  ["Jenis Pinjaman", (r) => r.jenis_pinjaman, "t"],
  ["Nomor PK", (r) => r.nomor_pk, "t"],
  ["Adendum Ke", (r) => r.addendum_ke, "t"],
  ["Status PK", (r) => r.status_pk, "t"],
  ["Terkunci", (r) => (r.dikunci ? "Ya" : "Tidak"), "t"],
  ["Tanggal PK", (r) => r.tanggal_pk, "tgl"],
  ["Tanggal Aplikasi", (r) => r.tanggal_aplikasi, "tgl"],
  ["Rekening Pinjaman", (r) => r.rekening_kredit, "t"],
  ["Rekening Tabungan", (r) => r.rekening_tabungan, "t"],
  ["Limit Kredit", (r) => r.limit_kredit, "rp"],
  ["Jangka Waktu (Bulan)", (r) => r.jangka_waktu, "n"],
  ["Bunga Per Tahun (%)", (r) => r.bunga_per_tahun, "n"],
  ["Bunga Per Bulan (%)", (r) => r.bunga_per_bulan, "n"],
  ["Angsuran", (r) => r.angsuran_kredit, "rp2"],
  ["Tanggal Acuan Angsuran", (r) => r.tanggal_acuan_angsuran, "tgl"],
  ["Tujuan Kredit", (r) => r.tujuan_kredit, "t"],
  ["Provisi (%)", (r) => r.biaya_provisi, "n"],
  ["Provisi (Rp)", (r) => r.biaya_provisi_rupiah, "rp"],
  ["Biaya Administrasi", (r) => r.biaya_admin, "rp"],
  ["Materai", (r) => (r.materai_sudah ? "Sudah" : "Belum"), "t"],
  ["Total Biaya Pra Realisasi", (r) => r.total_biaya, "rp"],
  ["MKS", (r, c) => c.mksNames[r.mks_id] || "", "t"],
  ["Jenis Kelamin", (r) => r.jenis_kelamin, "t"],
  ["Status Debitur", (r) => r.status_debitur, "t"],
  ["Sapaan", (r) => r.penyebutan_debitur, "t"],
  ["NIK", (r) => r.nomor_ktp, "t"],
  ["Tempat Lahir", (r) => r.tempat_lahir, "t"],
  ["Tanggal Lahir", (r) => r.tanggal_lahir, "tgl"],
  ["Pekerjaan", (r) => r.profesi, "t"],
  ["Alamat", (r) => alamat(r), "t"],
  ["Nomor HP", (r) => r.nomor_handphone, "t"],
  ["Nama Pasangan", (r) => r.nama_pasangan, "t"],
  ["NIK Pasangan", (r) => r.nik_pasangan, "t"],
  ["CIF Pasangan", (r) => r.cif_pasangan, "t"],
  ["Rekening Pasangan", (r) => r.rekening_tabungan_pasangan, "t"],
  ["Jumlah Agunan", (r, c) => c.jumlahAgunan[r.id] || 0, "n"],
];

const JENIS_AGUNAN_LABEL = { SHM: "SHM", SHM_NIB: "SHM NIB", BPKB: "BPKB", LAINNYA: "Lainnya" };
const PERAN_LABEL = { UTAMA: "Utama", MORAL_OBLIGATION: "Moral Obligasi" };

export const KOLOM_AGUNAN = [
  ["Nama Debitur", (a, c) => c.pk[a.pk_id]?.nama_debitur, "t"],
  ["Nomor PK", (a, c) => c.pk[a.pk_id]?.nomor_pk, "t"],
  ["Peran", (a) => PERAN_LABEL[a.peran_agunan] || a.peran_agunan, "t"],
  ["Jenis Agunan", (a) => JENIS_AGUNAN_LABEL[a.master?.jenis_agunan ?? a.jenis_agunan] || a.master?.jenis_agunan_lainnya || "", "t"],
  ["Tipe Agunan", (a) => a.master?.tipe_agunan, "t"],
  ["Nomor Sertifikat / BPKB", (a) => a.master?.nomor_sertifikat ?? a.master?.nomor_bpkb ?? a.nomor_sertifikat ?? a.nomor_bpkb, "t"],
  ["Luas Tanah (m2)", (a) => a.master?.luas ?? a.luas_tanah, "n"],
  ["Nama Pemilik", (a) => a.nama_pemilik, "t"],
  ["NIK Pemilik", (a) => a.nomor_ktp_pemilik, "t"],
  ["Hubungan dengan Debitur", (a) => a.hubungan_dengan_debitur, "t"],
  ["Alamat Pemilik", (a) => a.alamat_pemilik, "t"],
  ["Nilai Agunan", (a) => a.master?.nilai_agunan ?? a.nilai_agunan, "rp"],
  ["Posisi Agunan", (a) => a.master?.lokasi_fisik ?? a.lokasi_fisik, "t"],
  ["Status Order", (a) => a.status_order, "t"],
  ["Status Dokumen", (a) => a.status_dokumen, "t"],
  ["Pengikatan", (a) => a.status_pengikatan, "t"],
];

function nilaiSel(v, tipe) {
  if (v === null || v === undefined || v === "") return { v: "", t: "s" };
  if (tipe === "tgl") {
    const s = serial(v);
    return s === null ? { v: String(v), t: "s" } : { v: s, t: "n", z: FMT_TGL };
  }
  if (tipe === "rp" || tipe === "rp2" || tipe === "n") {
    const n = Number(v);
    if (!Number.isFinite(n)) return { v: String(v), t: "s" };
    return { v: n, t: "n", z: tipe === "rp" ? FMT_RP : tipe === "rp2" ? FMT_RP2 : undefined };
  }
  return { v: String(v), t: "s" };
}

// lebar kolom menyesuaikan isi (tidak bertumpuk)
function lebarKolom(judul, sel) {
  let maks = String(judul).length;
  for (const baris of sel) {
    const c = baris;
    const t = c.t === "n" ? (c.z ? 14 : String(c.v).length + 2) : String(c.v ?? "").length;
    if (t > maks) maks = t;
  }
  return Math.min(Math.max(maks + 3, 10), 60);
}

export function susunTabel(daftarKolom, baris, ctx) {
  const judul = ["No", ...daftarKolom.map((k) => k[0])];
  const isi = baris.map((r, i) => [{ v: i + 1, t: "n" }, ...daftarKolom.map((k) => nilaiSel(k[1](r, ctx), k[2]))]);
  const lebar = judul.map((j, c) => (c === 0 ? 6 : lebarKolom(j, isi.map((b) => b[c]))));
  return { judul, isi, lebar };
}

export function susunExport({ pk, agunan, mksNames }) {
  const jumlahAgunan = {};
  agunan.forEach((a) => {
    jumlahAgunan[a.pk_id] = (jumlahAgunan[a.pk_id] || 0) + 1;
  });
  const peta = {};
  pk.forEach((r) => {
    peta[r.id] = r;
  });
  const urutAgunan = [...agunan].sort((a, b) => {
    const x = peta[a.pk_id]?.nama_debitur || "";
    const y = peta[b.pk_id]?.nama_debitur || "";
    return x.localeCompare(y, "id");
  });
  return {
    pk: susunTabel(KOLOM_EXPORT, pk, { mksNames: mksNames || {}, jumlahAgunan }),
    agunan: susunTabel(KOLOM_AGUNAN, urutAgunan, { pk: peta }),
  };
}

/* ---------- penulis berkas (memakai pustaka xlsx) ---------- */

function sheetDariTabel(XLSX, { judul, isi, lebar }) {
  const ws = {};
  judul.forEach((j, c) => {
    ws[XLSX.utils.encode_cell({ r: 0, c })] = { t: "s", v: j };
  });
  isi.forEach((baris, r) => {
    baris.forEach((cell, c) => {
      if (cell.v === "" && cell.t === "s") return;
      const out = { t: cell.t, v: cell.v };
      if (cell.z) out.z = cell.z;
      ws[XLSX.utils.encode_cell({ r: r + 1, c })] = out;
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: isi.length, c: judul.length - 1 } });
  ws["!cols"] = lebar.map((w) => ({ wch: w }));
  ws["!autofilter"] = { ref: ws["!ref"] };
  return ws;
}

function sheetDariAoa(XLSX, { aoa, lebar }) {
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = lebar.map((w) => ({ wch: w }));
  return ws;
}

const stempel = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}${d.getFullYear()}`;
};

export async function unduhTemplatePk() {
  const XLSX = await import("xlsx");
  const t = susunTemplate();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetDariAoa(XLSX, t.data), "Data PK");
  XLSX.utils.book_append_sheet(wb, sheetDariAoa(XLSX, t.contoh), "Contoh Isian");
  XLSX.utils.book_append_sheet(wb, sheetDariAoa(XLSX, t.ketentuan), "Ketentuan");
  XLSX.writeFile(wb, "Template-Import-PK.xlsx");
}

export async function eksporPkExcel({ pk, agunan, mksNames, unitNama }) {
  const XLSX = await import("xlsx");
  const t = susunExport({ pk, agunan, mksNames });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheetDariTabel(XLSX, t.pk), "Data PK");
  XLSX.utils.book_append_sheet(wb, sheetDariTabel(XLSX, t.agunan), "Agunan");
  const nama = String(unitNama || "PK").replace(/[^A-Za-z0-9 _-]/g, "").replace(/\s+/g, "-");
  XLSX.writeFile(wb, `Data-PK-${nama}-${stempel()}.xlsx`);
}

// baca file .xlsx menjadi array baris (nilai mentah: angka tetap angka, tanggal berupa serial)
export async function bacaFileExcel(file) {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const nama = wb.SheetNames.find((n) => kunciKolom(n) === "datapk") || wb.SheetNames[0];
  const ws = wb.Sheets[nama];
  if (!ws) throw new Error("Sheet data tidak ditemukan di file ini.");
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" });
}
