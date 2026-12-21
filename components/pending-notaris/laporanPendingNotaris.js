import { cabangUnit, cariUnit } from "@/lib/unit";
// Pending Notaris: membaca warna kolom P dari template cluster dan membuat laporan
// "Notaris Update" sesuai template resmi Region II.
// Aturan warna kolom P: tulisan MERAH = agunan masih pending notaris,
// tulisan HITAM = agunan sudah selesai pengikatan.

const TEMPLATE = "/templates/pending-notaris/pending-notaris.xlsx";
const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const PENYEBAB = ["Proses Floating", "Dokumen Tidak Lengkap", "Permasalahan Hukum/Sengketa", "Lainnya"];

const bersih = (v) => (v === null || v === undefined ? "" : String(v).trim());

// Pemisah antar agunan: koma yang diikuti uraian agunan baru (APHT/SHM, Hak Tanggungan/... SHM, BN AN SHM, dst.)
const BATAS =
  /,\s*(?=(?:(?:APHT|APHB|SKMHT|HT|ROYA|HAK\s+TANGGUNGAN|HIBAH|TURUN\s+WARIS|BN|BALIK\s+NAMA)[^,]*?(?:\/\s*|\s+))?(?:SHM(?:\s*NIB)?|SHGB|HGB|AJB|SKT|BPKB|SERTIFIKAT)\b)/gi;

function urai(teks) {
  return String(teks)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

// Potongan teks + warna dari sel rich text SheetJS (properti .r berisi XML <r>…</r>)
export function potonganWarna(sel) {
  const teks = bersih(sel?.v ?? sel?.w ?? "");
  const xml = typeof sel?.r === "string" ? sel.r : "";
  const runs = [...xml.matchAll(/<r>([\s\S]*?)<\/r>/g)];
  if (!runs.length) return [{ teks: String(sel?.v ?? ""), merah: false }];
  return runs.map(([, isi]) => {
    const warna = (isi.match(/<color\b[^>]*rgb="([0-9A-Fa-f]{6,8})"/) || [])[1] || "";
    const t = [...isi.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => urai(m[1])).join("");
    return { teks: t, merah: /FF0000$/i.test(warna) };
  }).filter((p) => p.teks) || [{ teks, merah: false }];
}

export function pisahAgunan(teks) {
  return String(teks || "")
    .split(BATAS)
    .map((p) => p.trim().replace(/^,+|,+$/g, "").trim())
    .filter(Boolean);
}

/**
 * Kolom P → daftar agunan beserta statusnya.
 * - L "Selesai": semua agunan selesai.
 * - L "Pending" dan ada tulisan merah: merah = PENDING, hitam = SELESAI.
 * - L "Pending" tanpa tulisan merah: semua agunan masih PENDING.
 */
export function agunanDariSel(sel, statusL) {
  const potongan = potonganWarna(sel);
  let gabung = "";
  const merah = [];
  for (const p of potongan) {
    for (const ch of p.teks) {
      gabung += ch;
      merah.push(p.merah);
    }
  }
  const bagian = [];
  let dari = 0;
  for (const m of gabung.matchAll(BATAS)) {
    bagian.push([dari, m.index]);
    dari = m.index + m[0].length;
  }
  bagian.push([dari, gabung.length]);
  const hasil = bagian
    .map(([a, b]) => {
      const t = gabung.slice(a, b).trim().replace(/^,+|,+$/g, "").trim();
      let nMerah = 0;
      let n = 0;
      for (let i = a; i < b; i++) {
        if (/[0-9A-Za-z]/.test(gabung[i])) {
          n++;
          if (merah[i]) nMerah++;
        }
      }
      return { teks: t, merah: n > 0 && nMerah * 2 > n };
    })
    .filter((x) => x.teks);
  const selesai = /selesai/i.test(bersih(statusL)) && !/sebagian/i.test(bersih(statusL));
  const adaMerah = hasil.some((x) => x.merah);
  return hasil.map((x) => {
    const jenis = x.teks.match(/\b(SHM\s*NIB|SHM|SHGB|HGB|AJB|SKT|BPKB|SERTIFIKAT)\b/i);
    return {
      id: null,
      pk_agunan_id: null,
      jenis_agunan: jenis ? jenis[1].toUpperCase().replace(/\s+/g, " ") : "",
      nomor_agunan: x.teks,
      lokasi_agunan: "",
      nama_pemilik: "",
      status_pengikatan: selesai ? "SELESAI" : adaMerah && !x.merah ? "SELESAI" : "PENDING",
    };
  });
}

/* ---------------- Laporan (unduh) ---------------- */

function bulanTahunWib(tanggal = new Date()) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jakarta", year: "numeric", month: "numeric" });
  const p = Object.fromEntries(f.formatToParts(tanggal).map((x) => [x.type, x.value]));
  return { tahun: Number(p.year), bulan: Number(p.month) };
}

export function namaFileLaporan(tanggal = new Date()) {
  const { tahun, bulan } = bulanTahunWib(tanggal);
  return `Update_Template_Pending_Notaris_Region_II_${tahun}_bulan_${BULAN[bulan - 1]}.xlsx`;
}

function aman(teks) {
  return String(teks)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sel(ref, s, nilai) {
  if (nilai === null || nilai === undefined || nilai === "") return `<c r="${ref}" s="${s}"/>`;
  if (typeof nilai === "number") return `<c r="${ref}" s="${s}"><v>${nilai}</v></c>`;
  if (Array.isArray(nilai)) {
    // rich text: [{teks, merah}]
    const r = nilai
      .map(
        (p) =>
          `<r><rPr><sz val="10"/><color ${p.merah ? 'rgb="FFFF0000"' : 'theme="1"'}/><rFont val="Calibri"/><family val="2"/><scheme val="minor"/></rPr><t xml:space="preserve">${aman(p.teks)}</t></r>`,
      )
      .join("");
    return `<c r="${ref}" s="${s}" t="inlineStr"><is>${r}</is></c>`;
  }
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${aman(nilai)}</t></is></c>`;
}

// tanggal "YYYY-MM-DD" → nomor seri Excel (agar tampil dd/mm/yyyy)
function serialTanggal(v) {
  const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000);
}

function angkaAtauTeks(v) {
  const t = bersih(v);
  if (/^\d{1,15}$/.test(t) && !t.startsWith("0")) return Number(t);
  return t;
}

const digit = (t) => String(t || "").replace(/\D/g, "");

// Agunan berupa nomor saja (hasil tautan PK) tidak ditulis lagi bila nomornya sudah ada di uraian lain
function agunanLaporan(daftar = []) {
  const teks = daftar.filter((a) => !/^[\d.\s]+$/.test(bersih(a.nomor_agunan)));
  return daftar.filter((a) => {
    const t = bersih(a.nomor_agunan);
    if (!t) return false;
    if (!/^[\d.\s]+$/.test(t)) return true;
    const no = digit(t);
    return !teks.some((x) => new RegExp(`(^|\\D)${no}(\\D|$)`).test(bersih(x.nomor_agunan)));
  });
}

export function barisLaporan(row) {
  // nama & kode unit dari Master Data > Unit
  const u = cariUnit(row.kode_unit) || cariUnit(row.unit_id);
  const unit = { mbu: u?.shortName || row.mbu || "", kode: u?.code || row.kode_mbu || "" };
  const kodeCabang = Number((unit.kode.match(/^\d+/) || [])[0]) || "";
  const daftar = agunanLaporan(row.agunan || []);
  const selesai = daftar.length > 0 && daftar.every((a) => a.status_pengikatan === "SELESAI");
  const statusL = selesai || row.status_pending_pengikatan === "SELESAI" ? "Selesai" : "Pending";
  const sebagian = !selesai && daftar.some((a) => a.status_pengikatan === "SELESAI");
  const p = [];
  daftar.forEach((a, i) => {
    if (i) p.push({ teks: ", ", merah: false });
    p.push({ teks: bersih(a.nomor_agunan), merah: sebagian && a.status_pengikatan !== "SELESAI" });
  });
  const tanggal = serialTanggal(row.tanggal_covernote);
  const penyebab = statusL === "Selesai" ? "Lainnya" : bersih(row.penyebab_pending) || "Proses Floating";
  const ket = statusL === "Selesai" ? "Selesai" : bersih(row.keterangan_pending);
  const nominal = row.nominal_pengikatan === null || row.nominal_pengikatan === undefined || row.nominal_pengikatan === "" ? "" : Number(row.nominal_pengikatan);
  return [
    "Region 2",
    "Area Jambi",
    "Cluster Jambi Bungo",
    unit.mbu,
    unit.kode,
    cabangUnit(row.kode_unit),
    kodeCabang,
    angkaAtauTeks(row.cif),
    angkaAtauTeks(row.norek),
    bersih(row.nama),
    bersih(row.produk),
    statusL,
    bersih(row.nomor_covernote),
    tanggal ?? "",
    bersih(row.notaris?.nama_notaris),
    sebagian ? p : p.map((x) => x.teks).join(""),
    Number.isFinite(nominal) ? nominal : "",
    bersih(row.komitmen_penyelesaian),
    row.tahun_covernote ? Number(row.tahun_covernote) : tanggal ? Number(String(row.tanggal_covernote).slice(0, 4)) : "",
    penyebab,
    ket,
  ];
}

const KOLOM = "ABCDEFGHIJKLMNOPQRSTU".split("");

export async function buatLaporan(rows) {
  const [{ default: JSZip }, res] = await Promise.all([import("jszip"), fetch(TEMPLATE)]);
  if (!res.ok) throw new Error("Template laporan gagal dimuat. Periksa koneksi internet.");
  const zip = await JSZip.loadAsync(await res.arrayBuffer());
  const xml = await zip.file("xl/worksheets/sheet1.xml").async("string");
  const contoh = xml.match(/<!--CONTOH-->([\s\S]*?)<!--\/CONTOH-->/);
  if (!contoh || !xml.includes("<!--BARIS-->")) throw new Error("Susunan template Pending Notaris berubah.");
  // gaya tiap kolom diambil dari baris contoh template
  const gaya = Object.fromEntries([...contoh[1].matchAll(/<c r="([A-Z]+)3" s="(\d+)"/g)].map((m) => [m[1], m[2]]));
  const isi = rows.map((row, i) => {
    const r = i + 3;
    const nilai = barisLaporan(row);
    return `<row r="${r}" spans="1:21">${KOLOM.map((k, j) => sel(`${k}${r}`, gaya[k] || "0", nilai[j])).join("")}</row>`;
  });
  const akhir = Math.max(3, rows.length + 2);
  const pilihan =
    `<dataValidations count="2">` +
    `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="L3:L${akhir}"><formula1>"Pending,Selesai"</formula1></dataValidation>` +
    `<dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="T3:T${akhir}"><formula1>"${PENYEBAB.join(",")}"</formula1></dataValidation>` +
    `</dataValidations>`;
  zip.file(
    "xl/worksheets/sheet1.xml",
    xml
      .replace(contoh[0], "")
      .replace('<dimension ref="A1:U2"/>', `<dimension ref="A1:U${akhir}"/>`)
      .replace("<!--BARIS-->", () => isi.join(""))
      .replace("<!--SARING-->", `<autoFilter ref="A2:U${akhir}"/>`)
      .replace("<!--PILIHAN-->", pilihan),
  );
  const buku = await zip.file("xl/workbook.xml").async("string");
  zip.file(
    "xl/workbook.xml",
    buku.replace(
      "<definedNames/>",
      `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'Notaris Update'!$A$2:$U$${akhir}</definedName></definedNames>`,
    ),
  );
  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
