/*
 * Pemroses RaportMU (.xlsb) langsung di browser, tanpa Excel dan tanpa VPS.
 *
 * Data debitur di file ini tidak ada di sheet, tetapi di "pivot cache": salinan data
 * mentah yang dipakai Excel saat angka pivot diklik dua kali (Show Details). Bagian
 * itu dibaca langsung menurut format MS-XLSB, lalu disaring seperti pivotnya.
 * File tidak dikirim ke mana pun.
 */

const CABANG = ["Jambi Kuamang Kuning 1", "Jambi Kuamang Kuning 2"];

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

const KOLOM_BOOKING = [
  ["F", "acctno"],
  ["G", "nama"],
  ["H", "limit"],
  ["O", "produk"],
  ["P", "tglcair"],
  ["Q", "tgl_jt_angs"],
  ["T", "angsuran"],
  ["Z", "AGF1"],
  ["AE", "nama_mks"],
  ["AK", "CIF"],
  ["AL", "Tenor"],
  ["AR", "App No"],
  ["BA", "alamat"],
];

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

// Hanya baris Kuamang Kuning 1 dan 2 yang disimpan, supaya ringan di HP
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
  if (!baris.length) throw new Error("Tidak ada data Jambi Kuamang Kuning 1 atau 2 di file ini.");
  return { judul: kolom.map((k) => k.nama), baris, buffer };
}

// 2A, Easy Call, dan Booking memakai file yang sama: cukup dibaca sekali
const tersimpan = new WeakMap();
function muat(file) {
  if (!tersimpan.has(file)) {
    const janji = buka(file);
    tersimpan.set(file, janji);
    janji.catch(() => tersimpan.delete(file));
  }
  return tersimpan.get(file);
}

/** Total bade 2A unit menurut sheet PortUnit, untuk pembanding; null bila tidak ketemu. */
async function bade2AdiPortUnit(isi, unit) {
  isi.portUnit ??= import("xlsx").then((XLSX) => {
    const buku = XLSX.read(isi.buffer, { type: "array", sheets: ["PortUnit"] });
    return XLSX.utils.sheet_to_json(buku.Sheets.PortUnit, { header: 1, defval: "" });
  });
  const baris = await isi.portUnit;
  const judul = baris.find((r) => r.some((sel) => rapikan(sel) === "2a"));
  const kolom = judul?.findIndex((sel) => rapikan(sel) === "2a") ?? -1;
  const milik = baris.find((r) => r.some((sel) => rapikan(sel) === rapikan(unit)));
  if (kolom < 0 || !milik) return null;
  return Number(milik[kolom]) || 0;
}

// Bentuk sama dengan sheet hasil Show Details: judul, baris kosong, nama kolom, lalu data
const bentukSheet = (keterangan, judul, data) => [[keterangan], [], judul, ...data];

/* ---------- yang dipakai halaman RaportMU ---------- */

export async function proses2A(file, unit) {
  const isi = await muat(file);
  const { judul, baris } = isi;
  const data = baris.filter((r) => rapikan(r[3]) === rapikan(unit) && rapikan(r[11]) === "2a");
  const bade = data.reduce((jumlah, r) => jumlah + (Number(r[8]) || 0), 0);
  let pembanding = null;
  try {
    pembanding = await bade2AdiPortUnit(isi, unit);
  } catch (err) {
    console.error("PortUnit tidak bisa dibaca untuk pembanding:", err);
  }
  return {
    data: bentukSheet(`2A ${unit}`, judul, data),
    jumlah: data.length,
    bade,
    pembanding,
    cocok: pembanding === null ? null : Math.abs(pembanding - bade) < 0.01,
  };
}

export async function prosesEasyCall(file) {
  const { judul, baris } = await muat(file);
  const data = baris.filter((r) => rapikan(r[28]).startsWith("easy"));
  return { data: bentukSheet("Easy Call", judul, data) };
}

const barisBooking = (baris) => baris.filter((r) => rapikan(r[13]) === "booking" && r[30]);

export async function opsiBooking(file) {
  const { baris } = await muat(file);
  const branches = Object.fromEntries(CABANG.map((cabang) => [cabang, new Set()]));
  barisBooking(baris).forEach((r) => {
    const cabang = CABANG.find((c) => rapikan(c) === rapikan(r[3]));
    branches[cabang].add(String(r[30]).trim());
  });
  return {
    branches: Object.fromEntries(
      Object.entries(branches).map(([cabang, nama]) => [
        cabang,
        [...nama].sort((a, b) => a.localeCompare(b, "id")).map((name) => ({ name })),
      ]),
    ),
  };
}

const hurufKolom = (i) =>
  (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : "") + String.fromCharCode(65 + (i % 26));

const tanggalPendek = (value) => {
  const m = /^(\d{4})-(\d{2})-(\d{2}) \d{2}:/.exec(String(value ?? ""));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
};

export async function prosesBooking(file, branch, name) {
  const { judul, baris } = await muat(file);
  const data = barisBooking(baris)
    .filter((r) => rapikan(r[3]) === rapikan(branch) && rapikan(r[30]) === rapikan(name))
    .map((r) => r.map(tanggalPendek));
  if (!data.length) throw new Error("Tidak ada data Booking untuk pilihan ini.");
  const total = (produk) =>
    data.reduce((jumlah, r) => jumlah + (rapikan(r[14]) === produk ? Number(r[7]) || 0 : 0), 0);
  return {
    branch,
    name,
    createdSheet: "Booking",
    headers: judul,
    data,
    columnLetters: judul.map((_, i) => hurufKolom(i)),
    displayColumns: KOLOM_BOOKING.map(([column, header]) => ({ column, header })),
    totals: { kum: total("kum"), kur: total("kur") },
  };
}
