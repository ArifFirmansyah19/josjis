/*
 * Unduhan Rencana Pipeline: baris datanya ditulis langsung di template,
 * supaya judul, warna, lebar kolom, dan pilihan tiap kolom tetap seperti aslinya.
 */
import { AREA, CLUSTER, KETERANGAN, PRODUK, PROGRESS, SEGMEN, namaBulan } from "./pipelineData";

const TEMPLATE = "/templates/pipeline/rencana-pipeline.xlsx";
const SHEET = "xl/worksheets/sheet1.xml";
const AWAL = 6; // baris data pertama
// nomor gaya sel di template; tanggal dan limit memakai format yang tidak ikut bahasa komputer
const GAYA = { B: 129, C: 8, D: 9, E: 10, F: 10, G: 11, H: 12, I: 149, J: 148, K: 17, L: 10, M: 10 };

const aman = (v) =>
  String(v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
const sel = (alamat, gaya, isi) =>
  typeof isi === "number"
    ? `<c r="${alamat}" s="${gaya}"><v>${isi}</v></c>`
    : `<c r="${alamat}" s="${gaya}" t="inlineStr"><is><t xml:space="preserve">${aman(isi)}</t></is></c>`;
const nomorTanggal = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000) + 25569;

/** Isi satu baris sesuai urutan kolom B sampai M. */
export const kolomPipeline = (b, kodeCabang) => ({
  B: AREA,
  C: CLUSTER,
  D: kodeCabang,
  E: b.nama_sgp,
  F: b.nama_cadeb,
  G: b.nik_cadeb,
  H: b.produk,
  I: Number(b.limit_kredit),
  J: nomorTanggal(b.tanggal_rencana),
  K: b.segmen,
  L: b.progress,
  M: b.keterangan,
});

export async function buatExcelPipeline(baris, kodeCabang) {
  const [{ default: JSZip }, res] = await Promise.all([import("jszip"), fetch(TEMPLATE)]);
  if (!res.ok) throw new Error("Template Excel gagal dimuat. Periksa koneksi internet.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());

  const akhir = AWAL + baris.length - 1;
  const data = baris.map((b, i) => {
    const r = AWAL + i;
    const isi = Object.entries(kolomPipeline(b, kodeCabang)).map(([k, v]) => sel(`${k}${r}`, GAYA[k], v));
    return `<row r="${r}" ht="15" customHeight="1">${isi.join("")}</row>`;
  });
  const pilihan = { H: PRODUK, K: SEGMEN, L: PROGRESS, M: KETERANGAN };
  const validasi = Object.entries(pilihan).map(
    ([k, daftar]) =>
      `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${k}${AWAL}:${k}${akhir}"><formula1>"${aman(daftar.join(","))}"</formula1></dataValidation>`,
  );

  const xml = await zip.file(SHEET).async("string");
  if (!xml.includes("<!--BARIS-->") || !xml.includes("<!--PILIHAN-->")) throw new Error("Susunan template pipeline berubah.");
  zip.file(
    SHEET,
    xml
      .replace("<!--BARIS-->", () => data.join(""))
      .replace("<!--PILIHAN-->", () => `<dataValidations count="${validasi.length}">${validasi.join("")}</dataValidations>`)
      .replace('ref="B1:N5"', `ref="B1:N${akhir}"`)
      .replace('ref="H1:H5"', `ref="H1:H${akhir}"`),
  );
  const buku = await zip.file("xl/workbook.xml").async("string");
  zip.file("xl/workbook.xml", buku.replace("$H$5<", `$H$${akhir}<`));
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/** "MBC_Jambi_Bungo_Pipeline_KUM_KUR_Desember_2026_11081A.xlsx", ditambah nama SGP bila disaring. */
export const namaFilePipeline = (bulan, kodeCabang, sgp = "") =>
  `${["MBC_Jambi_Bungo_Pipeline_KUM_KUR", namaBulan(bulan), kodeCabang, sgp].filter(Boolean).join("_").replace(/[^A-Za-z0-9]+/g, "_").replace(/_+$/, "")}.xlsx`;
