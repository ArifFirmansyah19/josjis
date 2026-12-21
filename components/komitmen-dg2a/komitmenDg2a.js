/*
 * Komitmen Debitur Downgrade to 2A: dibaca dari Sheet1 file cluster, hanya baris mbu milik unit di Master Data > Unit.
 * Satu baris disimpan utuh (kolom A sampai V) supaya unduhannya sama dengan file aslinya;
 * yang diisi di aplikasi hanya kolom W.
 */
import { jumlahPerUnit, namaKolom, nomor, unitDari } from "@/components/agf-kurang/agfKurang";
import { daftarUnit } from "@/lib/unit";

export const JUDUL = [
  "posisi", "distrik_19", "area", "cluster", "kd_mbu", "mbu", "lnacn1", "acctno", "cifno", "orgamt", "cbal",
  "cbalrp_net_psak", "Produk_2", "bikole", "bikole_prev", "carcd", "CARCD_prev", "bisifa", "produk_lain",
  "month_restru", "tgl_restru_efektif", "carcd_lain", "UPGRADE KOL 1 / STAY DOWNGRADE",
];
const ISIAN = JUDUL.length - 1;
export const STATUS = ["UPGRADE", "STAY DOWNGRADE"]; // pilihan kolom W di template
const K = Object.fromEntries(JUDUL.map((j, i) => [j, i]));

export const tampilan = (d) => ({
  cif: nomor(d[K.cifno]),
  rekening: nomor(d[K.acctno]),
  nama: String(d[K.lnacn1] ?? "").trim(),
  produk: String(d[K.Produk_2] ?? "").trim(),
  kol: nomor(d[K.bikole]),
});

/** "30/11/2026": tanggal posisi di file. */
export function posisi(d) {
  const v = d?.[K.posisi];
  if (typeof v !== "number") return String(v ?? "").trim();
  return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10).split("-").reverse().join("/");
}

/** Hasil: { baris: [{unit, rekening, data, status}], jumlah: {kode unit: banyak} }. */
export async function bacaFile(file) {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const buku = XLSX.read(buf, { type: "array", dense: true });
  for (const nama of buku.SheetNames) {
    const isi = XLSX.utils.sheet_to_json(buku.Sheets[nama], { header: 1, raw: true, defval: null, blankrows: false });
    const iJudul = isi.slice(0, 10).findIndex((r) => r.some((v) => String(v ?? "").trim() === "mbu"));
    if (iJudul < 0) continue;
    const letak = isi[iJudul].map((v) => String(v ?? "").trim());
    const kolom = JUDUL.map((j) => letak.indexOf(j));
    for (const wajib of ["acctno", "lnacn1"]) {
      if (kolom[K[wajib]] < 0) throw new Error(`Kolom ${wajib} tidak ditemukan di sheet ${nama}.`);
    }
    const iStatus = kolom[ISIAN] >= 0 ? kolom[ISIAN] : letak.findIndex((j) => /upgrade|stay/i.test(j));

    const baris = [];
    const sudah = new Set();
    isi.slice(iJudul + 1).forEach((r) => {
      const unit = unitDari(r[kolom[K.mbu]]);
      if (!unit) return;
      const data = kolom.slice(0, ISIAN).map((k) => (k < 0 || r[k] === "" || r[k] === undefined ? null : r[k]));
      const rekening = nomor(data[K.acctno]);
      if (!rekening || sudah.has(`${unit}|${rekening}`)) return;
      sudah.add(`${unit}|${rekening}`);
      const status = String(iStatus < 0 ? "" : (r[iStatus] ?? "")).replace(/\s+/g, " ").trim().toUpperCase();
      baris.push({ unit, rekening, data, status: STATUS.includes(status) ? status : null });
    });
    if (!baris.length) throw new Error(`Tidak ada data ${daftarUnit().map((u) => u.shortName).join(" / ")} di kolom mbu file ini.`);
    return { baris, jumlah: jumlahPerUnit(baris) };
  }
  throw new Error('Kolom "mbu" tidak ditemukan. Pastikan file Komitmen Debitur Downgrade to 2A dari cluster.');
}

/* ---------- unduhan ---------- */

const TEMPLATE = "/templates/komitmen-dg2a/komitmen-dg2a.xlsx";
// gaya sel baris data sama dengan file cluster: A tanggal posisi, K dan L nominal, W isian
const GAYA = { 0: 3, 10: 4, 11: 4, 22: 5 };
const aman = (v) =>
  String(v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
function sel(ref, s, v) {
  const gaya = s ? ` s="${s}"` : "";
  if (v === null || v === undefined || v === "") return `<c r="${ref}"${gaya}/>`;
  if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${gaya}><v>${v}</v></c>`;
  return `<c r="${ref}"${gaya} t="inlineStr"><is><t xml:space="preserve">${aman(v)}</t></is></c>`;
}

/** baris: [{data, status}] satu unit, berurutan. */
export async function buatExcel(baris) {
  const [{ default: JSZip }, res] = await Promise.all([import("jszip"), fetch(TEMPLATE)]);
  if (!res.ok) throw new Error("Template Excel gagal dimuat. Periksa koneksi internet.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const akhir = Math.max(2, baris.length + 1);
  const isi = baris.map((b, i) => {
    const r = i + 2;
    const nilai = [...b.data.slice(0, ISIAN), b.status];
    return `<row r="${r}">${JUDUL.map((_, k) => sel(`${namaKolom(k)}${r}`, GAYA[k], nilai[k] ?? null)).join("")}</row>`;
  });
  const xml = await zip.file("xl/worksheets/sheet1.xml").async("string");
  if (!xml.includes("<!--BARIS-->")) throw new Error("Susunan template Komitmen DG to 2A berubah.");
  zip.file(
    "xl/worksheets/sheet1.xml",
    xml
      .replace('<dimension ref="A1:W1" />', `<dimension ref="A1:W${akhir}" />`)
      .replace("<!--BARIS-->", () => isi.join(""))
      .replace("<!--SARING-->", `<autoFilter ref="A1:W${akhir}"/>`)
      .replace(
        "<!--PILIHAN-->",
        `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="W2:W${akhir}"><formula1>"${STATUS.join(",")}"</formula1></dataValidation></dataValidations>`,
      ),
  );
  const buku = await zip.file("xl/workbook.xml").async("string");
  zip.file("xl/workbook.xml", buku.replace("$W$1<", `$W$${akhir}<`));
  return zip.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
