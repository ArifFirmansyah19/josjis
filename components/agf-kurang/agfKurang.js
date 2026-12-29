import { daftarUnit, labelUnit, unitDariTeks } from "@/lib/unit";
/*
 * AGF Kurang: dibaca dari Sheet2 file monitoring cluster, hanya baris mbu_new milik unit di Master Data > Unit.
 * Satu baris disimpan utuh (kolom A sampai AW) supaya unduhannya sama dengan file aslinya;
 * yang diisi di aplikasi hanya kolom AX (UPGRADE / STAY) dan AY (KET).
 */

// judul kolom A sampai AY, sama dengan file cluster
export const JUDUL = [
  "posisi_daily", "posisi_memopost", "cifno", "acctno", "lnacn1", "bade_daily", "blnke", "freld6", "orgamt", "ANGSURAN",
  "total_tunggakan", "penint", "saldo_all_rek_agf", "TGL_JT", "CARCD_DAILY", "produk_2", "ket_prod1", "bisifa", "ket_restru",
  "blnke_restru", "new_region", "DISTRIK_19", "SMR_UNIT", "cluster_new", "dracct", "area", "kd_new", "mbu_new", "ket_jt",
  "saldo_agf", "ket_200", "ket_limit", "advpmt", "MEMO", "minnom_harus_tagih", "Cek_6BlnTerakhir", "Cek_12BlnTerakhir",
  "OFFCR", "OFFCR_name", "list_blokir", "nom_total_blokir", "produk_lain", "cek_owing_CC", "nom_total_blokir_owg_only",
  "kolancarKUM", "kolancarKUR", "CU_HPNO", "mbu_pareto", "CARCD_Okt26", "UPGRADE / STAY", "KET",
];
const ISIAN = JUDUL.length - 2; // AX dan AY diisi di aplikasi
export const STATUS = ["UPGRADE KOL 1", "STAY KOL 2A"]; // pilihan kolom AX di template
const K = Object.fromEntries(JUDUL.map((j, i) => [j, i]));

const rapikan = (v) => String(v ?? "").replace(/\s+/g, " ").trim().toUpperCase();

/** Kode unit dari kolom mbu/mbu_new (dicocokkan dengan Master Data > Unit); kosong bila bukan unit kita. */
export function unitDari(mbu) {
  return unitDariTeks(rapikan(mbu))?.value || "";
}

/** { JKK1: 33, JKK2: 26, ... } untuk semua unit aktif */
export function jumlahPerUnit(baris) {
  return Object.fromEntries(daftarUnit().map((u) => [u.value, baris.filter((b) => b.unit === u.value).length]));
}

/** "33 debitur JKK 1 dan 26 debitur JKK 2" */
export function teksJumlahPerUnit(jumlah) {
  const bagian = Object.entries(jumlah)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${n} debitur ${labelUnit(k)}`);
  return bagian.length <= 1 ? bagian.join("") || "0 debitur" : `${bagian.slice(0, -1).join(", ")} dan ${bagian[bagian.length - 1]}`;
}

/** Angka panjang (CIF, rekening, HP) tanpa .0 dan tanpa notasi E. */
export function nomor(v) {
  if (v === null || v === undefined || v === "") return "";
  if (typeof v === "number") return Number.isInteger(v) ? BigInt(v).toString() : String(v);
  const s = String(v).trim();
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(s)) return BigInt(Math.round(Number(s))).toString();
  return s.replace(/^(\d+)\.0+$/, "$1");
}

const sebagaiAngka = (v) => {
  if (typeof v === "number") return v;
  const s = String(v ?? "").trim();
  return s && Number.isFinite(Number(s)) ? Number(s) : null;
};

/** 1000000 -> "1.000.000"; desimal tidak dibulatkan. */
export function ribuan(v) {
  const n = sebagaiAngka(v);
  if (n === null) return String(v ?? "").trim();
  return n.toLocaleString("id-ID", { maximumFractionDigits: 10 });
}

/** Tunggakan: bila ada desimal dibulatkan ke ribuan di atasnya, 1.525.816,81 -> 1.526.000. */
export function tunggakan(v) {
  const n = sebagaiAngka(v);
  if (n === null) return String(v ?? "").trim();
  return ribuan(Number.isInteger(n) ? n : Math.ceil(n / 1000) * 1000);
}

/** Bade dari file dalam juta. */
/** Bade dari file cluster dalam rupiah (124.520.332,47 -> Rp 124.520.332); angka kecil dianggap juta. */
export const bade = (v) => {
  const n = sebagaiAngka(v);
  if (n === null) return String(v ?? "");
  if (Math.abs(n) < 100000) return `${n.toLocaleString("id-ID", { maximumFractionDigits: 2 })} jt`;
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
};

/** Isi yang ditampilkan dari satu baris (array kolom A sampai AY). */
export function tampilan(d) {
  const ambil = (j) => d[K[j]];
  return {
    cif: nomor(ambil("cifno")),
    rekening: nomor(ambil("acctno")),
    nama: String(ambil("lnacn1") ?? "").trim(),
    bade: bade(ambil("bade_daily")),
    angsuran: ribuan(ambil("ANGSURAN")),
    tunggakan: tunggakan(ambil("total_tunggakan")),
    adaTunggakan: (sebagaiAngka(ambil("total_tunggakan")) || 0) > 0,
    saldo: ribuan(ambil("saldo_all_rek_agf")),
    tglJt: nomor(ambil("TGL_JT")),
    kol: String(ambil("CARCD_DAILY") ?? "").trim(),
    jenis: String(ambil("produk_2") ?? "").trim(),
    rekeningAgf: nomor(ambil("dracct")),
    ketAgf: String(ambil("ket_200") ?? "").trim(),
    memo: ribuan(ambil("MEMO")),
    mks: String(ambil("OFFCR_name") ?? "").trim(),
    blokir: String(ambil("list_blokir") ?? "").trim(),
    nominalBlokir: ribuan(ambil("nom_total_blokir")),
    hp: nomor(ambil("CU_HPNO")),
  };
}

const serialKeTeks = (n) => {
  const t = new Date(Math.round((n - 25569) * 86400000));
  const dua = (x) => String(x).padStart(2, "0");
  return `${dua(t.getUTCDate())}/${dua(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} ${dua(t.getUTCHours())}.${dua(t.getUTCMinutes())}`;
};
/** "28/11/2026 09.02": posisi memo post di file. */
export function posisi(d) {
  const v = d?.[K.posisi_memopost];
  return typeof v === "number" ? serialKeTeks(v) : String(v ?? "").trim();
}

/**
 * Baca file cluster. Hasil: { baris: [{unit, rekening, data, status, keterangan}], jumlah: {kode unit: banyak} }.
 * Sheet dipilih dari judul mbu_new (biasanya Sheet2), kolom dicocokkan dari judulnya.
 */
export async function bacaFile(file) {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const daftar = XLSX.read(buf, { type: "array", bookSheets: true }).SheetNames;
  const urutan = [...daftar.filter((n) => /sheet\s*2/i.test(n)), ...daftar.filter((n) => !/sheet\s*2/i.test(n))];

  for (const nama of urutan) {
    const sheet = XLSX.read(buf, { type: "array", sheets: [nama], dense: true }).Sheets[nama];
    if (!sheet) continue;
    const isi = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null, blankrows: false });
    const iJudul = isi.slice(0, 10).findIndex((r) => r.some((v) => String(v ?? "").trim() === "mbu_new"));
    if (iJudul < 0) continue;

    const letak = isi[iJudul].map((v) => String(v ?? "").trim());
    const kolom = JUDUL.map((j) => letak.indexOf(j));
    for (const wajib of ["acctno", "lnacn1", "mbu_new"]) {
      if (kolom[K[wajib]] < 0) throw new Error(`Kolom ${wajib} tidak ditemukan di sheet ${nama}.`);
    }

    const baris = [];
    const sudah = new Set();
    isi.slice(iJudul + 1).forEach((r) => {
      const unit = unitDari(r[kolom[K.mbu_new]]);
      if (!unit) return;
      const data = kolom.slice(0, ISIAN).map((k) => {
        const v = k < 0 ? null : r[k];
        return v === "" || v === undefined ? null : v;
      });
      const rekening = nomor(data[K.acctno]);
      if (!rekening || sudah.has(`${unit}|${rekening}`)) return;
      sudah.add(`${unit}|${rekening}`);
      const status = rapikan(kolom[K["UPGRADE / STAY"]] < 0 ? "" : r[kolom[K["UPGRADE / STAY"]]]);
      const ket = kolom[K.KET] < 0 ? "" : String(r[kolom[K.KET]] ?? "").trim();
      baris.push({ unit, rekening, data, status: STATUS.includes(status) ? status : null, keterangan: ket.slice(0, 500) || null });
    });
    if (!baris.length) throw new Error(`Tidak ada data ${daftarUnit().map((u) => u.shortName).join(" / ")} di kolom mbu_new file ini.`);
    return { baris, jumlah: jumlahPerUnit(baris) };
  }
  throw new Error('Sheet dengan kolom "mbu_new" tidak ditemukan. Pastikan file AGF Kurang dari cluster.');
}

/* ---------- unduhan ---------- */

const TEMPLATE = "/templates/agf-kurang/agf-kurang.xlsx";
// gaya sel baris data, sama dengan file cluster: A teks posisi, B tanggal, D rekening, F bade, AW kol bulan lalu, AX dan AY isian
const GAYA_KHUSUS = { 0: 51, 1: 52, 3: 54, 5: 55, 48: 56, 49: 57, 50: 57 };
const gaya = (i) => GAYA_KHUSUS[i] ?? 53;

export function namaKolom(i) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}
const aman = (v) =>
  String(v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

function sel(ref, s, v) {
  if (v === null || v === undefined || v === "") return `<c r="${ref}" s="${s}"/>`;
  if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${aman(v)}</t></is></c>`;
}

/** baris: [{data, status, keterangan}] satu unit, berurutan. */
export async function buatExcel(baris) {
  const [{ default: JSZip }, res] = await Promise.all([import("jszip"), fetch(TEMPLATE)]);
  if (!res.ok) throw new Error("Template Excel gagal dimuat. Periksa koneksi internet.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const akhir = Math.max(2, baris.length + 1);
  const isi = baris.map((b, i) => {
    const r = i + 2;
    const nilai = [...b.data.slice(0, ISIAN), b.status, b.keterangan];
    return `<row r="${r}">${JUDUL.map((_, k) => sel(`${namaKolom(k)}${r}`, gaya(k), nilai[k] ?? null)).join("")}</row>`;
  });
  const xml = await zip.file("xl/worksheets/sheet1.xml").async("string");
  if (!xml.includes("<!--BARIS-->")) throw new Error("Susunan template AGF Kurang berubah.");
  zip.file(
    "xl/worksheets/sheet1.xml",
    xml
      .replace('<dimension ref="A1:AY1"/>', `<dimension ref="A1:AY${akhir}"/>`)
      .replace("<!--BARIS-->", () => isi.join(""))
      .replace("<!--SARING-->", `<autoFilter ref="A1:AY${akhir}"/>`)
      .replace(
        "<!--PILIHAN-->",
        `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="AX2:AX${akhir}"><formula1>"${STATUS.join(",")}"</formula1></dataValidation></dataValidations>`,
      ),
  );
  const buku = await zip.file("xl/workbook.xml").async("string");
  zip.file("xl/workbook.xml", buku.replace("$AY$1<", `$AY$${akhir}<`));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
