import { cariUnit, daftarUnit } from "./unit.js";
/*
 * Pemroses RaportMU (.xlsb) langsung di browser, tanpa Excel dan tanpa VPS.
 *
 * Data debitur di file ini tidak ada di sheet, tetapi di "pivot cache": salinan data
 * mentah yang dipakai Excel saat angka pivot diklik dua kali (Show Details). Bagian
 * itu dibaca langsung menurut format MS-XLSB, lalu disaring seperti pivotnya.
 * Yang disimpan di server hanya hasil bacanya untuk JKK 1 dan JKK 2, bukan filenya.
 */

// Nama unit di file RaportMU = nama unit di Master Data > Unit (dibaca saat dipakai)
export const CABANG = new Proxy([], {
  get(_, kunci) {
    const daftar = daftarUnit().map((u) => u.name);
    const nilai = Reflect.get(daftar, kunci);
    return typeof nilai === "function" ? nilai.bind(daftar) : nilai;
  },
  has: (_, kunci) => kunci in daftarUnit().map((u) => u.name),
  ownKeys: () => Reflect.ownKeys(daftarUnit().map((u) => u.name)),
  getOwnPropertyDescriptor: (_, kunci) => Reflect.getOwnPropertyDescriptor(daftarUnit().map((u) => u.name), kunci),
});

/** Kolektibilitas yang masuk proses Kol > 1. */
export const KOL_LEBIH_1 = ["2A", "2B", "2C", "3", "4", "5"];

// Urutan kolom yang dipakai seluruh aplikasi; diperiksa supaya data tidak pernah tertukar
const KOLOM = {
  3: "mbu",
  5: "acctno",
  6: "nama",
  7: "limit",
  8: "bade",
  11: "kol_is",
  13: "kol_was",
  14: "produk",
  19: "angsuran",
  24: "total_tgg",
  25: "agf1",
  28: "easy_coll",
  30: "nama_mks",
};

const rapikan = (value) => String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();

/* ---------- pembaca biner ---------- */

// Tiap rekaman BIFF12: nomor jenis (1-2 byte), panjang (1-4 byte), lalu isinya
function* rekaman(bytes) {
  let p = 0;
  while (p < bytes.length) {
    let jenis = bytes[p++];
    if (jenis & 0x80) jenis = (jenis & 0x7f) | ((bytes[p++] & 0x7f) << 7);
    let panjang = 0;
    let geser = 0;
    let b;
    do {
      b = bytes[p++];
      panjang |= (b & 0x7f) << geser;
      geser += 7;
    } while (b & 0x80 && geser < 28);
    yield [jenis, p, panjang];
    p += panjang;
  }
}

function pembaca(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf16 = new TextDecoder("utf-16le");
  const teks = (p) => {
    const akhir = p + 4 + view.getUint32(p, true) * 2;
    return [utf16.decode(bytes.subarray(p + 4, akhir)), akhir];
  };
  const tanggal = (p) => {
    const dua = (n) => String(n).padStart(2, "0");
    const jam = [bytes[p + 5], bytes[p + 6], bytes[p + 7]].map(dua).join(":");
    return `${view.getUint16(p, true)}-${dua(view.getUint16(p + 2, true))}-${dua(bytes[p + 4])} ${jam}`;
  };
  const nilai = (jenis, p) => {
    switch (jenis) {
      case 21:
      case 28:
        return view.getFloat64(p, true);
      case 22:
      case 29:
        return Boolean(bytes[p]);
      case 24:
      case 31:
        return teks(p)[0];
      case 25:
      case 32:
        return tanggal(p);
      default:
        return null; // kosong atau error
    }
  };
  return { view, teks, tanggal, nilai };
}

const BERUBAH = "Susunan file RaportMU berubah, jadi belum bisa dibaca.";

function bacaKolom(bytes) {
  const { view, teks, tanggal, nilai } = pembaca(bytes);
  const kolom = [];
  for (const [jenis, p] of rekaman(bytes)) {
    if (jenis === 183) {
      kolom.push({ nama: teks(p + 20)[0], isi: [] });
    } else if (jenis >= 20 && jenis <= 32 && jenis !== 26 && kolom.length) {
      kolom.at(-1).isi.push(nilai(jenis, p));
    } else if (jenis === 191) {
      // deretan nilai sejenis
      const tipe = view.getUint16(p, true);
      const banyak = view.getUint32(p + 2, true);
      let q = p + 6;
      for (let i = 0; i < banyak; i++) {
        if (tipe === 1) {
          kolom.at(-1).isi.push(view.getFloat64(q, true));
          q += 8;
        } else if (tipe === 2) {
          const [isi, akhir] = teks(q);
          kolom.at(-1).isi.push(isi);
          q = akhir;
        } else if (tipe === 32) {
          kolom.at(-1).isi.push(tanggal(q));
          q += 8;
        } else {
          throw new Error(BERUBAH);
        }
      }
    }
  }
  return kolom;
}

// Hanya baris milik unit kita (Master Data > Unit) yang disimpan, supaya ringan di HP
function bacaBaris(bytes, kolom) {
  const { view, nilai } = pembaca(bytes);
  const cabang = new Set(CABANG.map(rapikan));
  const hasil = [];
  let baris = null;
  const selesai = () => {
    if (!baris) return;
    if (baris.length !== kolom.length) throw new Error(BERUBAH);
    if (cabang.has(rapikan(baris[3]))) hasil.push(baris);
  };
  for (const [jenis, p] of rekaman(bytes)) {
    if (jenis === 34) {
      selesai();
      baris = [];
    } else if (baris && jenis === 26) {
      baris.push(kolom[baris.length]?.isi[view.getUint32(p, true)] ?? null);
    } else if (baris && jenis >= 20 && jenis <= 32) {
      baris.push(nilai(jenis, p));
    }
  }
  selesai();
  return hasil;
}

/* ---------- isi file ---------- */

async function buka(file) {
  if (!/\.xlsb$/i.test(file?.name || "")) {
    throw new Error("Gunakan file RaportMU asli berformat .xlsb.");
  }
  const buffer = await file.arrayBuffer();
  const { default: JSZip } = await import("jszip");
  let zip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error("File tidak bisa dibuka. Pastikan unduhannya lengkap dan tidak diberi kata sandi.");
  }

  const ambil = (alamat, tipe) => {
    const isi = zip.file(alamat);
    if (!isi) throw new Error(BERUBAH);
    return isi.async(tipe);
  };
  // berkas .rels: daftar [Id, alamat tujuan]
  const tautan = async (alamat) => {
    const potong = alamat.split("/");
    const nama = potong.pop();
    const xml = await ambil([...potong, "_rels", `${nama}.rels`].join("/"), "string");
    return [...xml.matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => {
      const tujuan = /Target="([^"]*)"/.exec(tag)?.[1] || "";
      const folder = [...potong];
      tujuan.split("/").forEach((bagian) => (bagian === ".." ? folder.pop() : folder.push(bagian)));
      return [/Id="([^"]*)"/.exec(tag)?.[1], tujuan.startsWith("/") ? tujuan.slice(1) : folder.join("/")];
    });
  };
  const cari = (daftar, pola) => {
    const ketemu = daftar.find(([, alamat]) => pola.test(alamat));
    if (!ketemu) throw new Error(BERUBAH);
    return ketemu[1];
  };

  // sheet PortUnit -> pivotnya -> data mentah pivot itu
  const buku = await ambil("xl/workbook.bin", "uint8array");
  const { teks } = pembaca(buku);
  let idSheet = "";
  for (const [jenis, p] of rekaman(buku)) {
    if (jenis !== 156) continue;
    const [id, lanjut] = teks(p + 8);
    if (rapikan(teks(lanjut)[0]) === "portunit") idSheet = id;
  }
  if (!idSheet) throw new Error('Sheet "PortUnit" tidak ditemukan di file ini.');
  const sheet = (await tautan("xl/workbook.bin")).find(([id]) => id === idSheet)?.[1];
  const pivot = cari(await tautan(sheet), /pivotTable\d+\.bin$/);
  const definisi = cari(await tautan(pivot), /pivotCacheDefinition\d+\.bin$/);
  const isi = cari(await tautan(definisi), /pivotCacheRecords\d+\.bin$/);

  const kolom = bacaKolom(await ambil(definisi, "uint8array"));
  Object.entries(KOLOM).forEach(([urutan, nama]) => {
    if (rapikan(kolom[urutan]?.nama) !== nama) throw new Error(BERUBAH);
  });
  const baris = bacaBaris(await ambil(isi, "uint8array"), kolom);
  if (!baris.length) throw new Error(`Tidak ada data ${CABANG.join(" / ")} di file ini.`);
  const judul = kolom.map((k) => k.nama);
  return { name: file.name, size: file.size, judul, baris, badeKol: await badeKolDiPortUnit(buffer) };
}

/** Baca file RaportMU menjadi data yang dipakai seluruh menu RaportMU. */
export const bacaRaport = buka;

/** Tanda pengenal dari isi file: file yang sama selalu menghasilkan tanda yang sama. */
export async function idFile(file) {
  const hash = await window.crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(hash)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Total bade kol > 1 tiap unit menurut sheet PortUnit, untuk pembanding; null bila tidak ketemu. */
async function badeKolDiPortUnit(buffer) {
  const hasil = Object.fromEntries(CABANG.map((cabang) => [cabang, null]));
  try {
    const XLSX = await import("xlsx");
    const buku = XLSX.read(buffer, { type: "array", sheets: ["PortUnit"] });
    const baris = XLSX.utils.sheet_to_json(buku.Sheets.PortUnit, { header: 1, defval: "" });
    const judul = baris.find((r) => r.some((sel) => rapikan(sel) === "2a"));
    const kolom = KOL_LEBIH_1.map((kol) => judul?.findIndex((sel) => rapikan(sel) === rapikan(kol)) ?? -1);
    CABANG.forEach((cabang) => {
      const milik = baris.find((r) => r.some((sel) => rapikan(sel) === rapikan(cabang)));
      if (kolom.every((k) => k >= 0) && milik) {
        hasil[cabang] = kolom.reduce((jumlah, k) => jumlah + (Number(milik[k]) || 0), 0);
      }
    });
  } catch (err) {
    console.error("PortUnit tidak bisa dibaca untuk pembanding:", err);
  }
  return hasil;
}

/* ---------- yang dipakai halaman RaportMU ---------- */

const teksKol = (r) => String(r[11] ?? "").trim().toUpperCase();

/** Debitur kol 2A, 2B, 2C, 3, 4, dan 5 di satu unit, kol terburuk di atas. */
export function prosesKol(raport, unit) {
  const urutan = (r) => KOL_LEBIH_1.indexOf(teksKol(r));
  const data = raport.baris
    .filter((r) => rapikan(r[3]) === rapikan(unit) && urutan(r) >= 0)
    .sort((a, b) => urutan(b) - urutan(a));
  return {
    data,
    bade: data.reduce((jumlah, r) => jumlah + (Number(r[8]) || 0), 0),
    pembanding: raport.badeKol?.[unit] ?? null,
  };
}

/** Debitur Easy Call; unit boleh kosong untuk JKK 1 dan JKK 2 sekaligus. */
export function prosesEasyCall(raport, unit) {
  return {
    data: raport.baris.filter((r) => rapikan(r[28]).startsWith("easy") && (!unit || rapikan(r[3]) === rapikan(unit))),
  };
}

/** Seluruh pinjaman aktif JKK 1 dan JKK 2, urut nama. */
export function daftarPinjaman(raport) {
  return raport.baris
    .map((r, i) => ({
      key: `${r[5]}-${i}`,
      tanggal: String(r[15] ?? "").slice(0, 10),
      bulan: String(r[15] ?? "").slice(0, 7),
      unit: cariUnit(r[3])?.value || "",
      rekening: String(r[5] ?? ""),
      nama: String(r[6] ?? "").trim(),
      limit: Number(r[7]) || 0, // juta
      bade: Number(r[8]) || 0, // juta
      kol: teksKol(r),
      produk: String(r[14] ?? "").trim().toUpperCase(),
      tanggalAngsuran: Number(r[16]) || 0,
      hariTunggak: Number(r[18]) || 0,
      angsuran: Number(r[19]) || 0,
      tunggakan: Number(r[24]) || 0,
      rekeningAgf: String(r[25] ?? ""),
      saldoAgf: r[26] === null || r[26] === undefined ? null : Number(r[26]) || 0,
      kecukupan: String(r[27] ?? "").trim(),
      easyCall: String(r[28] ?? "").trim(),
      mks: String(r[30] ?? "").trim(),
      cif: String(r[36] ?? ""),
      tenor: r[37] ?? "",
      aplikasi: String(r[43] ?? "").trim(),
      bayarTerakhir: String(r[44] ?? "").slice(0, 10),
      hp: String(r[51] ?? ""),
      alamat: [r[52], r[53], r[54]].filter((v) => typeof v === "string").map((v) => v.trim()).filter(Boolean).join(", "),
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
}

/**
 * Jatuh tempo angsuran terdekat mulai hari ini (WIB): { iso, sisa hari }. Tanggal 29-31
 * jatuh di hari terakhir bila bulannya lebih pendek.
 */
export function jatuhTempoBerikutnya(tanggalAngsuran, hariIni = new Date()) {
  if (!tanggalAngsuran) return null;
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(hariIni).split("-").map(Number);
  const kini = Date.UTC(y, m - 1, d);
  const pada = (bulan) => Date.UTC(y, bulan, Math.min(tanggalAngsuran, new Date(Date.UTC(y, bulan + 1, 0)).getUTCDate()));
  const tempo = pada(m - 1) >= kini ? pada(m - 1) : pada(m);
  return { iso: new Date(tempo).toISOString().slice(0, 10), sisa: Math.round((tempo - kini) / 86400000) };
}

/**
 * Semua pencairan JKK 1 dan JKK 2, terbaru di atas. Bulan booking dihitung dari tanggal
 * cair; untuk bulan berjalan hasilnya sama dengan tanda Booking di Excel.
 */
export function daftarBooking(raport) {
  return daftarPinjaman(raport)
    .filter((b) => b.tanggal)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.nama.localeCompare(b.nama, "id"));
}

/** "2026-12-16": tanggal posisi data di dalam file. */
export const posisiData = (raport) => String(raport?.baris?.[0]?.[0] ?? "").slice(0, 10);
