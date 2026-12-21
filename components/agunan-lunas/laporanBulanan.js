import { namaPendekUnit } from "@/lib/unit";
// Laporan Agunan Lunas bulanan: mengisi template resmi (No, Unit, Nama Debitur,
// Rekening Pinjaman, Jaminan Utama, Moral obligasi, Keterangan) dari data unit aktif.
const TEMPLATE = "/templates/agunan-lunas/agunan-lunas-bulanan.xlsx";
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const GAYA = 7; // gaya sel isian pada template (huruf Arial Narrow 10, bergaris)
const GAYA_TENGAH = 31; // sama, rata tengah (kolom No dan Rekening Pinjaman)
const KOLOM_TENGAH = new Set([0, 3]);
const KOLOM_KOSONG_BIASA = 6; // Keterangan: dibiarkan kosong bila tidak ada isi

function aman(teks) {
  return String(teks)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sel(ref, nilai, gaya) {
  if (nilai === null || nilai === undefined || nilai === "") return `<c r="${ref}" s="${gaya}"/>`;
  if (typeof nilai === "number") return `<c r="${ref}" s="${gaya}"><v>${nilai}</v></c>`;
  return `<c r="${ref}" s="${gaya}" t="inlineStr"><is><t xml:space="preserve">${aman(nilai)}</t></is></c>`;
}

function urutan(a, b) {
  const x = Number(a?.nomor_urut);
  const y = Number(b?.nomor_urut);
  const okX = Number.isFinite(x);
  const okY = Number.isFinite(y);
  if (okX && okY && x !== y) return x - y;
  if (okX !== okY) return okX ? -1 : 1;
  return String(a?.nama_debitur || "").localeCompare(String(b?.nama_debitur || ""), "id");
}

export function namaFileLaporanBulanan(tanggal = new Date()) {
  const bulan = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", month: "numeric" }).format(tanggal),
  );
  return `${BULAN[bulan - 1]}_Agunan Lunas di unit Jambi Bungo.xlsx`;
}

export async function buatLaporanBulanan(rows, unitCode) {
  const [{ default: JSZip }, res] = await Promise.all([import("jszip"), fetch(TEMPLATE)]);
  if (!res.ok) throw new Error("Template laporan gagal dimuat. Periksa koneksi internet.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const unit = namaPendekUnit(unitCode); // dari Master Data > Unit
  const isi = [...rows].sort(urutan).map((item, i) => {
    const r = i + 3;
    const nilai = [
      i + 1,
      unit,
      String(item.nama_debitur || "").trim(),
      String(item.nomor_rekening_pinjaman || "").trim(),
      String(item.jaminan_utama || "").trim(),
      String(item.moral_obligasi || "").trim(),
      String(item.keterangan_warning || "").trim(),
    ];
    return `<row r="${r}" spans="1:7">${nilai
      .map((v, k) =>
        sel(
          `${"ABCDEFG"[k]}${r}`,
          v === "" && k !== KOLOM_KOSONG_BIASA ? "-" : v,
          KOLOM_TENGAH.has(k) ? GAYA_TENGAH : GAYA,
        ),
      ).join("")}</row>`;
  });
  const akhir = Math.max(2, rows.length + 2);
  const xml = await zip.file("xl/worksheets/sheet1.xml").async("string");
  if (!xml.includes("<!--BARIS-->")) throw new Error("Susunan template laporan berubah.");
  zip.file(
    "xl/worksheets/sheet1.xml",
    xml.replace('<dimension ref="A2:G2"/>', `<dimension ref="A2:G${akhir}"/>`).replace("<!--BARIS-->", () => isi.join("")),
  );
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
