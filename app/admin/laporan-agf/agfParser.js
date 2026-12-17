// Pembaca file Excel "Laporan AGF Cukup Belum Posting" dan pembuat teks laporan.
// Fungsi di sini murni (tanpa React/Supabase) supaya mudah diuji.

export const NAMA_UNIT = { JKK1: "Jambi Kuamang Kuning 1", JKK2: "Jambi Kuamang Kuning 2" };

// Nama kolom di file (dinormalisasi) dan huruf kolom sebagai cadangan bila judul tidak ditemukan.
const KOLOM = {
  mbu: { judul: "mbunew", huruf: "AC", idx: 28, label: "mbu_new" },
  cif: { judul: "cifno", huruf: "C", idx: 2, label: "cifno" },
  rekening: { judul: "acctno", huruf: "D", idx: 3, label: "acctno" },
  nama: { judul: "lnacn1", huruf: "E", idx: 4, label: "lnacn1" },
  bade: { judul: "badedaily", huruf: "F", idx: 5, label: "bade_daily" },
  tunggakan: { judul: "totaltunggakan", huruf: "K", idx: 10, label: "total_tunggakan" },
  jt: { judul: "tgljt", huruf: "N", idx: 13, label: "TGL_JT" },
  kol: { judul: "carcddaily", huruf: "P", idx: 15, label: "CARCD_DAILY" },
  produk: { judul: "produk2", huruf: "Q", idx: 16, label: "produk_2" },
  rekAgf: { judul: "dracct", huruf: "Z", idx: 25, label: "dracct" },
  mks: { judul: "offcrname", huruf: "AM", idx: 38, label: "OFFCR_name" },
};

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function teks(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  return String(v).replace(/\s+/g, " ").trim();
}

// Nomor rekening: angka besar tidak boleh jadi notasi ilmiah atau kehilangan nol di depan.
export function teksNomor(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v.toLocaleString("fullwide", { useGrouping: false, maximumFractionDigits: 0 }) : "";
  return teks(v).replace(/\.0+$/, "");
}

export function angka(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  let s = String(v ?? "").trim().replace(/[^\d,.\-]/g, "");
  if (!s || s === "-") return 0;
  const k = s.lastIndexOf(",");
  const t = s.lastIndexOf(".");
  if (k >= 0 && t >= 0) {
    // pemisah desimal = yang paling kanan
    s = k > t ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (k >= 0) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if ((s.match(/\./g) || []).length > 1) {
    s = s.replace(/\./g, "");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

const dua = (n) => String(n).padStart(2, "0");

export function tanggal(v) {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getFullYear()}-${dua(v.getMonth() + 1)}-${dua(v.getDate())}`;
  if (typeof v === "number") {
    if (v >= 19000101 && v <= 21001231) {
      const s = String(Math.trunc(v));
      return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    }
    if (v > 20000 && v < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
      return `${d.getUTCFullYear()}-${dua(d.getUTCMonth() + 1)}-${dua(d.getUTCDate())}`;
    }
    return null;
  }
  const s = String(v).trim();
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${dua(m[2])}-${dua(m[3])}`;
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${dua(m[2])}-${dua(m[1])}`;
  }
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return null;
}

export function kodeUnitDariMbu(v) {
  const m = /KUAMANG\s*KUNING\s*(\d)/i.exec(String(v ?? ""));
  if (!m) return null;
  return m[1] === "1" ? "JKK1" : m[1] === "2" ? "JKK2" : null;
}

export const bulatRibuan = (n) => Math.ceil(Math.round(n * 100) / 100 / 1000) * 1000;

/**
 * rows: array of array (hasil sheet_to_json header:1).
 * Hasil: { records, stats, error }
 */
export function bacaBaris(rows) {
  const hasil = {
    records: [],
    error: "",
    stats: { barisData: 0, JKK1: 0, JKK2: 0, unitLain: 0, tanpaRekening: 0, duplikat: 0, kolomHuruf: [], produkLainnya: [] },
  };
  if (!Array.isArray(rows) || rows.length === 0) {
    hasil.error = "Sheet kosong.";
    return hasil;
  }

  // cari baris judul di 20 baris pertama
  let barisJudul = -1;
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const n = (rows[i] || []).map(norm);
    if (n.includes(KOLOM.mbu.judul) || n.includes(KOLOM.rekening.judul)) {
      barisJudul = i;
      break;
    }
  }
  const judul = barisJudul >= 0 ? (rows[barisJudul] || []).map(norm) : [];
  const idx = {};
  Object.entries(KOLOM).forEach(([kunci, k]) => {
    const i = judul.indexOf(k.judul);
    if (i >= 0) idx[kunci] = i;
    else {
      idx[kunci] = k.idx;
      hasil.stats.kolomHuruf.push(`${k.label} (kolom ${k.huruf})`);
    }
  });

  const peta = new Map();
  const produkLain = new Set();
  for (let r = barisJudul + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    if (row.every((c) => c === "" || c === null || c === undefined)) continue;
    hasil.stats.barisData++;
    const unitCode = kodeUnitDariMbu(row[idx.mbu]);
    if (!unitCode) {
      hasil.stats.unitLain++;
      continue;
    }
    const rekening = teksNomor(row[idx.rekening]);
    if (!rekening) {
      hasil.stats.tanpaRekening++;
      continue;
    }
    const produk = teks(row[idx.produk]);
    const rec = {
      unitCode,
      rekening_pinjaman: rekening,
      cif: teksNomor(row[idx.cif]),
      nama_debitur: teks(row[idx.nama]),
      bade: Math.round(angka(row[idx.bade]) * 100) / 100,
      total_tunggakan: Math.round(angka(row[idx.tunggakan]) * 100) / 100,
      tanggal_jatuh_tempo: tanggal(row[idx.jt]),
      kol: teksNomor(row[idx.kol]),
      produk,
      rek_agf: teksNomor(row[idx.rekAgf]),
      mks: teks(row[idx.mks]),
    };
    if (!/KUR|KUM/i.test(produk)) produkLain.add(produk || "(kosong)");
    const key = `${unitCode}|${rekening}`;
    if (peta.has(key)) hasil.stats.duplikat++;
    peta.set(key, rec);
  }
  hasil.records = [...peta.values()];
  hasil.stats.JKK1 = hasil.records.filter((x) => x.unitCode === "JKK1").length;
  hasil.stats.JKK2 = hasil.records.filter((x) => x.unitCode === "JKK2").length;
  hasil.stats.produkLainnya = [...produkLain].slice(0, 10);
  if (barisJudul < 0 && hasil.records.length === 0) {
    hasil.error = "Judul kolom (mbu_new, acctno, dan seterusnya) tidak ditemukan di sheet ini.";
  }
  return hasil;
}

/* ---------- format angka dan teks laporan ---------- */

export const rupiahBulat = (n) => Math.round(Number(n) || 0).toLocaleString("id-ID");
export const rupiah2 = (n) =>
  (Number(n) || 0).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const juta = (n) =>
  ((Number(n) || 0) / 1_000_000).toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const tanggalPanjang = (d = new Date()) =>
  d.toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });

export const tanggalPendek = (iso) => {
  if (!iso) return "-";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

export function buatLaporan({ template, kodeUnit, tanggalTeks, kum, kur, sertakanNpl = true }) {
  const no = (/\d/.exec(kodeUnit || "") || ["1"])[0];
  const t1 = (x) => `Pendebetan AGF: ${x.noa} NoA/${juta(x.bade)} jt`;
  const t2 = (x) => `Pendebetan AGF : ${x.noa} NoA / Rp ${juta(x.bade)} Juta`;

  if (template === 1) {
    const blok = (judul, x) =>
      [
        `*${judul}*`,
        "Up To 01 : NoA/Bade",
        "Restru : NoA/Bade",
        t1(x),
        "Easycoll : NoA/Bade",
        "Lunas : NoA/Bade",
        "Up NPL to 2 : NoA/Bade",
        "Down to 03 : NoA/Bade",
      ].join("\n");
    return [
      "Semangat Pagi",
      "*Urgent mohon Segera laporan Kualitas* :",
      tanggalTeks,
      "",
      `Unit : MBU Kuamang Kuning ${no}`,
      blok("KUM", kum),
      "",
      blok("KUR", kur),
      "",
      "*Mohon bantuanya pada kesempatan pertama*",
      "",
      "Terima kasih",
    ].join("\n");
  }

  const kosong = "0 NoA / Rp 0 Juta";
  const blok = (judul, x) =>
    [`*${judul}*`, "Up to 01 : " + kosong, "Restru : " + kosong, t2(x), "Easy Call 2A : " + kosong, "Lunas : " + kosong].join("\n");
  const baris = [
    "Update Kualitas hari ini",
    `Tanggal : ${tanggalTeks}`,
    "",
    `Unit : Jambi Kuamang Kuning ${no}`,
    "",
    blok("KUM", kum),
    "",
    blok("KUR", kur),
  ];
  if (sertakanNpl) {
    baris.push(
      "",
      "*Upgrade NPL*",
      "",
      "*KUM*",
      `Down to 03 : ${kosong}`,
      `Up to 2 : ${kosong}`,
      `Lunas/Subro : ${kosong}`,
      `Restru : ${kosong}`,
      "",
      "*KUR*",
      `Up to 01 : ${kosong}`,
      `Restru : ${kosong}`,
      `Pendebetan AGF : ${kosong}`,
      `Easy Call 2A : ${kosong}`,
      `Lunas : ${kosong}`,
    );
  }
  baris.push("", "Demikian kami sampaikan, terima kasih.");
  return baris.join("\n");
}
