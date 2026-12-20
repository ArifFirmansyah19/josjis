/*
 * Form Penutupan Asuransi Kebakaran AII (sheet KEBAKARAN) diisi langsung di berkas template,
 * supaya logo, warna, dan sheet lainnya tetap seperti aslinya.
 */
import { addMonths } from "@/app/admin/pk/components/pkData";

const TEMPLATE = "/templates/aii-kebakaran/form-penutupan.xlsx";
const SHEET = "xl/worksheets/sheet2.xml"; // KEBAKARAN

export const OKUPASI = ["Rumah", "Toko", "Ruko", "Kantor"];
export const ALAMAT_KOSONG = { jalan: "", rt: "", rw: "", desa: "", kecamatan: "", kabupaten: "", provinsi: "" };

const rapi = (v) => String(v ?? "").replace(/\s+/g, " ").trim();
const berawalan = (v, kata, awalan) => {
  const t = rapi(v);
  return !t ? "" : kata.test(t) ? t : `${awalan} ${t}`;
};
const tiga = (v) => (/^\d{1,2}$/.test(v) ? v.padStart(3, "0") : v);

/**
 * "Jalan Danau Batur, RT/RW 013/002, Desa Daya Murni, Kec. Pelepat Ilir, Kab. Bungo, Prov. Jambi"
 * Tanpa jalan: "Desa Daya Murni, RT/RW 013/002, Kec. ...". Bagian yang kosong dilewati.
 */
export function susunAlamat(a) {
  // "Desa X" di kolom jalan bukan nama jalan
  const isiJalan = rapi(a.jalan).replace(/^(jalan|jln|jl)\b\.?\s*/i, "").replace(/^-+$/, "");
  const desaDiJalan = /^(desa|kelurahan|kel\.)\s/i.test(isiJalan);
  const jalan = desaDiJalan ? "" : berawalan(isiJalan, /^(dusun|dsn|kampung|kp|perum|blok|gang|gg|lorong)\b/i, "Jalan");
  const desa = berawalan(a.desa || (desaDiJalan ? isiJalan : ""), /^(desa|kelurahan|kel\.)\s/i, "Desa");
  const rt = tiga(rapi(a.rt));
  const rw = tiga(rapi(a.rw));
  const rtrw = rt && rw ? `RT/RW ${rt}/${rw}` : rt ? `RT ${rt}` : rw ? `RW ${rw}` : "";
  return [
    ...(jalan ? [jalan, rtrw, desa] : [desa, rtrw]),
    berawalan(a.kecamatan, /^(kecamatan|kec\.)\s/i, "Kec."),
    berawalan(a.kabupaten, /^(kabupaten|kab\.|kota)\s/i, "Kab."),
    berawalan(a.provinsi, /^(provinsi|prov\.)\s/i, "Prov."),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Tanggal yang sama, sekian bulan kemudian; kosong bila datanya belum lengkap. */
export const periodeAkhir = (awal, tenor) => {
  const n = Number(tenor);
  return awal && Number.isInteger(n) && n > 0 ? addMonths(awal, n) : "";
};

const nomorExcel = (iso) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000) + 25569;
const aman = (v) =>
  String(v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** Isi satu sel kosong di template tanpa mengubah gayanya. */
function isiSel(xml, sel, nilai) {
  const pola = new RegExp(`<c r="${sel}"((?: s="\\d+")?)/>`);
  if (!pola.test(xml)) throw new Error("Susunan template kebakaran berubah.");
  return xml.replace(pola, (_, gaya) => {
    if (nilai === "" || nilai === null || nilai === undefined) return `<c r="${sel}"${gaya}/>`;
    return typeof nilai === "number"
      ? `<c r="${sel}"${gaya}><v>${nilai}</v></c>`
      : `<c r="${sel}"${gaya} t="inlineStr"><is><t xml:space="preserve">${aman(nilai)}</t></is></c>`;
  });
}

/**
 * d: { unitMikro, kodeUnit, telepon, nama, aplikasi, alamat, lokasi, awal, akhir, okupasi, nilai }
 * awal dan akhir "YYYY-MM-DD", nilai dalam rupiah.
 */
export async function buatExcelKebakaran(d) {
  const [{ default: JSZip }, res] = await Promise.all([import("jszip"), fetch(TEMPLATE)]);
  if (!res.ok) throw new Error("Template Excel gagal dimuat. Periksa koneksi internet.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const kode = rapi(d.kodeUnit);
  const isi = {
    D11: rapi(d.unitMikro),
    D12: /^[1-9]\d*$/.test(kode) ? Number(kode) : kode,
    D13: rapi(d.telepon),
    B17: rapi(d.nama).toUpperCase(),
    C17: rapi(d.aplikasi).toUpperCase(),
    D17: d.alamat,
    E17: d.lokasi,
    F17: nomorExcel(d.awal),
    G17: nomorExcel(d.akhir),
    H17: d.okupasi,
    I17: Number(d.nilai),
  };
  let xml = await zip.file(SHEET).async("string");
  Object.entries(isi).forEach(([sel, nilai]) => {
    xml = isiSel(xml, sel, nilai);
  });
  zip.file(SHEET, xml);
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export const namaFileKebakaran = (nama) =>
  `ORDER KEBAKARAN ${rapi(nama).toUpperCase().replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim() || "DEBITUR"}.xlsx`;
