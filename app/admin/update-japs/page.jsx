"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Clock3,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  Users,
} from "lucide-react";

import { supabase } from "@/lib/supabase";
import { useUnit } from "@/components/UnitContext";
import { daftarDinamis } from "@/lib/unit";
import { konfirmasiHapus } from "@/lib/konfirmasi";

/* ==== LOGIKA EXCEL (diuji terpisah, tanpa React) ==== */

// Unit dari Master Data > Unit
const UNIT_FILE = daftarDinamis((u) => ({ value: u.value, nama: u.name, id: u.id, kawasan: u.kawasan }));
// kode kawasan unit (Master Data > Unit), cadangan K04110
const kodeKawasan = (kode) => UNIT_FILE.find((u) => u.value === kode)?.kawasan || "K04110";
const STATUS_DEBITUR = ["Menikah", "Belum Menikah", "Janda", "Duda"];
const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const SATU_HARI = 24 * 60 * 60 * 1000;

const normalisasi = (v) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function decodeXml(s) {
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16)),
    )
    .replace(/&amp;/g, "&");
}

function escXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function kolomKeIndeks(col) {
  let n = 0;
  for (const ch of col) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

function atribut(teks, nama) {
  const m = new RegExp(`\\b${nama}="([^"]*)"`).exec(teks);
  return m ? decodeXml(m[1]) : "";
}

function bacaSharedStrings(xml) {
  const hasil = [];
  const re = /<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g;
  let m;
  while ((m = re.exec(xml))) {
    let teks = "";
    if (m[1]) {
      const tr = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
      let x;
      while ((x = tr.exec(m[1]))) teks += x[1];
    }
    hasil.push(decodeXml(teks));
  }
  return hasil;
}

function bacaSheet(xml, ss) {
  const baris = new Map();
  const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  let rm;
  while ((rm = rowRe.exec(xml))) {
    const nomor = Number(atribut(rm[1], "r"));
    if (!nomor || !rm[2]) continue;
    const sel = new Map();
    const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cRe.exec(rm[2]))) {
      if (cm[2] == null) continue;
      const ref = /\br="([A-Z]+)\d+"/.exec(cm[1]);
      if (!ref) continue;
      const tipe = atribut(cm[1], "t");
      let nilai = "";
      if (tipe === "inlineStr") {
        const tr = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let x;
        while ((x = tr.exec(cm[2]))) nilai += x[1];
        nilai = decodeXml(nilai);
      } else {
        const v = /<v>([\s\S]*?)<\/v>/.exec(cm[2]);
        if (v)
          nilai = tipe === "s" ? (ss[Number(v[1])] ?? "") : decodeXml(v[1]);
      }
      sel.set(ref[1], nilai);
    }
    baris.set(nomor, sel);
  }
  return baris;
}

function daftarSheet(workbookXml, relsXml) {
  const rel = {};
  const relRe = /<Relationship\b([^>]*?)\/>/g;
  let r;
  while ((r = relRe.exec(relsXml))) {
    rel[atribut(r[1], "Id")] = atribut(r[1], "Target");
  }
  const hasil = [];
  const shRe = /<sheet\b([^>]*?)\/>/g;
  let s;
  while ((s = shRe.exec(workbookXml))) {
    const target = rel[atribut(s[1], "r:id")];
    if (!target) continue;
    hasil.push({
      nama: atribut(s[1], "name"),
      tersembunyi: /^(hidden|veryHidden)$/.test(atribut(s[1], "state")),
      path: target.startsWith("/")
        ? target.slice(1)
        : `xl/${target.replace(/^\.\//, "")}`,
    });
  }
  return hasil;
}

const KOLOM_WAJIB = {
  unit: "unit",
  nama: "nama debitur",
  kawasan: "kode kawasan",
  agen: "kode agen",
  rekening: "ada rekening supose",
  status: "status debitur",
};

/* Kolom pencocokan ke Database PK dikenali dari judulnya, di luar kolom pasangan. */
const JUDUL_PASANGAN = /supose|suppose|spouse|pasangan|suami|istri/;
function cariKolom(judul, ...pola) {
  for (const p of pola) {
    const ada = judul.find(
      (j) => p.test(j.teks) && !JUDUL_PASANGAN.test(j.teks),
    );
    if (ada) return ada.col;
  }
  return "";
}

function indeksKeKolom(n) {
  let s = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26))
    s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

/* Kolom pasangan tepat setelah Status Debitur: W rekening, X CIF, Y nama. */
function kolomPasangan(kolStatus) {
  const i = kolomKeIndeks(kolStatus);
  return {
    rek: indeksKeKolom(i + 1),
    cif: indeksKeKolom(i + 2),
    nama: indeksKeKolom(i + 3),
  };
}

/* Angka panjang di Excel bisa tersimpan sebagai 1.9008775009E10. */
function angkaUtuh(v) {
  const s = String(v ?? "").trim();
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(s))
    return BigInt(Math.round(Number(s))).toString();
  return s.replace(/\.0+$/, "");
}
const rapikanCif = (v) => angkaUtuh(v).replace(/\D/g, "").replace(/^0+/, "");
const rapikanNama = (v) =>
  String(v ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

const NAMA_BULAN = [
  "jan",
  "feb",
  "mar",
  "apr",
  "mei",
  "jun",
  "jul",
  "agu",
  "sep",
  "okt",
  "nov",
  "des",
];
/* Nilai sel tanggal/periode -> "2026-12", atau "" bila tidak dikenali. */
function bulanDariSel(v) {
  const s = String(v ?? "").trim();
  if (!s) return "";
  const buat = (y, m) =>
    y >= 2000 && y <= 2100 && m >= 1 && m <= 12
      ? `${y}-${String(m).padStart(2, "0")}`
      : "";
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Math.round((Math.floor(Number(s)) - 25569) * SATU_HARI));
    return buat(d.getUTCFullYear(), d.getUTCMonth() + 1);
  }
  let m =
    /^(\d{4})(\d{2})(\d{2})?$/.exec(s) || /^(\d{4})[-/.](\d{1,2})/.exec(s);
  if (m) return buat(Number(m[1]), Number(m[2]));
  m = /^\d{1,2}[-/.](\d{1,2})[-/.](\d{4})/.exec(s);
  if (m) return buat(Number(m[2]), Number(m[1]));
  m = /([a-z]{3,})[^a-z0-9]*(\d{4})/i.exec(s);
  if (m) {
    const kunci = m[1].toLowerCase().slice(0, 3);
    const i = NAMA_BULAN.indexOf(
      {
        may: "mei",
        aug: "agu",
        ags: "agu",
        oct: "okt",
        dec: "des",
        nop: "nov",
      }[kunci] || kunci,
    );
    return i >= 0 ? buat(Number(m[2]), i + 1) : "";
  }
  return "";
}
const labelBulan = (b) =>
  b
    ? new Intl.DateTimeFormat("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${b}-01T00:00:00Z`))
    : "tanpa tanggal PK";

/* Pilihan isi kolom "Ada Rekening Suppose" mengikuti daftar validasi di file bila ada. */
async function pilihanRekening(zip, sheets, ss, xml, col) {
  const standar = { ya: "Ya", tidak: "Tidak" };
  const idx = kolomKeIndeks(col);
  const kena = (sqref) =>
    sqref.split(/\s+/).some((r) => {
      const m = /^([A-Z]+)\d*(?::([A-Z]+)\d*)?$/.exec(r.replace(/\$/g, ""));
      return (
        m && kolomKeIndeks(m[1]) <= idx && idx <= kolomKeIndeks(m[2] || m[1])
      );
    });
  const re = /<((?:x14:)?dataValidation)\b([^>]*)>([\s\S]*?)<\/\1>/g;
  let m;
  while ((m = re.exec(xml))) {
    const sqref =
      atribut(m[2], "sqref") ||
      (/<xm:sqref>([\s\S]*?)<\/xm:sqref>/.exec(m[3]) || [])[1] ||
      "";
    if (!kena(sqref)) continue;
    const rumus = decodeXml(
      (/<xm:f>([\s\S]*?)<\/xm:f>/.exec(m[3]) ||
        /<formula1>([\s\S]*?)<\/formula1>/.exec(m[3]) ||
        [])[1] || "",
    ).trim();
    let daftar = [];
    if (rumus.startsWith('"'))
      daftar = rumus.replace(/^"|"$/g, "").split(/[,;]/);
    else {
      const r =
        /^(?:'?([^'!]+)'?!)?\$?([A-Z]+)\$?(\d+):\$?[A-Z]+\$?(\d+)$/.exec(rumus);
      const target = r?.[1] ? sheets.find((s) => s.nama === r[1]) : null;
      const isi =
        r &&
        (target
          ? await zip.file(target.path)?.async("string")
          : r[1]
            ? ""
            : xml);
      if (isi) {
        const b = bacaSheet(isi, ss);
        for (
          let n = Number(r[3]);
          n <= Math.min(Number(r[4]), Number(r[3]) + 50);
          n++
        )
          daftar.push(b.get(n)?.get(r[2]) ?? "");
      }
    }
    daftar = daftar.map((x) => String(x).trim()).filter(Boolean);
    const ya = daftar.find((x) => /^(ya|iya|ada|yes|y)$/i.test(x));
    const tidak = daftar.find((x) => /^(tidak( ada)?|no|n|t)$/i.test(x));
    if (ya || tidak)
      return { ya: ya || standar.ya, tidak: tidak || standar.tidak };
  }
  return standar;
}

function cariJudul(baris) {
  for (let rn = 1; rn <= 8; rn++) {
    const sel = baris.get(rn);
    if (!sel) continue;
    const label = new Map();
    for (const [col, v] of sel) label.set(normalisasi(v), col);
    const kolom = {};
    let lengkap = true;
    for (const [kunci, teks] of Object.entries(KOLOM_WAJIB)) {
      // ejaan "SUPOSE" pada contoh dan "SUPPOSE" dianggap sama
      const col =
        label.get(teks) ||
        (kunci === "rekening" ? label.get("ada rekening suppose") : undefined);
      if (!col) {
        lengkap = false;
        break;
      }
      kolom[kunci] = col;
    }
    if (lengkap) {
      for (const [teks, col] of label) {
        if (teks === "jenis produk akuisisi") kolom.produk = col;
      }
      const judul = [...label]
        .filter(([teks]) => teks)
        .map(([teks, col]) => ({
          col,
          teks,
          asli: String(sel.get(col)).replace(/\s+/g, " ").trim(),
        }));
      return {
        nomor: rn,
        kolom,
        judul,
        kolomCif: cariKolom(judul, /^(no(mor)?\.? )?cif$/, /\bcif\b/),
        kolomTanggal: cariKolom(
          judul,
          /^(tanggal|tgl)\.? (pk|booking|pencairan|cair|realisasi|akad)/,
          /(tanggal|tgl|date).*(booking|pencairan|cair|realisasi|akad|buka|open|akuisisi|pk)/,
          /^(periode|bulan)\b/,
        ),
      };
    }
  }
  return null;
}

async function bacaWorkbook(buf) {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(buf);
  const wbFile = zip.file("xl/workbook.xml");
  const relFile = zip.file("xl/_rels/workbook.xml.rels");
  if (!wbFile || !relFile)
    throw new Error("File bukan Excel .xlsx yang valid.");

  const sheets = daftarSheet(
    await wbFile.async("string"),
    await relFile.async("string"),
  );
  const ssFile = zip.file("xl/sharedStrings.xml");
  const ss = ssFile ? bacaSharedStrings(await ssFile.async("string")) : [];

  // Sheet DETAIL dulu, lalu sheet tampak lainnya. Sheet tersembunyi dilewati.
  const urut = [...sheets]
    .filter((s) => !s.tersembunyi)
    .sort(
      (a, b) =>
        (normalisasi(b.nama) === "detail") - (normalisasi(a.nama) === "detail"),
    );

  for (const sheet of urut) {
    const f = zip.file(sheet.path);
    if (!f) continue;
    const xmlSheet = await f.async("string");
    const baris = bacaSheet(xmlSheet, ss);
    const judul = cariJudul(baris);
    if (!judul) continue;

    const { kolom } = judul;
    const petaUnit = new Map(
      UNIT_FILE.map((u) => [normalisasi(u.nama), u.value]),
    );
    const rows = [];
    const unitMirip = new Set();
    for (const rn of [...baris.keys()].sort((a, b) => a - b)) {
      if (rn <= judul.nomor) continue;
      const sel = baris.get(rn);
      const unit = sel.get(kolom.unit) ?? "";
      if (normalisasi(unit).includes("kuamang")) unitMirip.add(unit.trim());
      const unitBaris = petaUnit.get(normalisasi(unit));
      if (!unitBaris) continue;
      rows.push({
        row: rn,
        unit: unitBaris,
        nama: String(sel.get(kolom.nama) ?? "").trim(),
        produk: kolom.produk ? String(sel.get(kolom.produk) ?? "").trim() : "",
        sel: Object.fromEntries(sel),
      });
    }
    return {
      sheetPath: sheet.path,
      sheetNama: sheet.nama,
      kolom,
      judulBaris: judul.nomor,
      judul: judul.judul,
      kolomCif: judul.kolomCif,
      kolomTanggal: judul.kolomTanggal,
      kolomPasangan: kolomPasangan(kolom.status),
      opsiRekening: await pilihanRekening(
        zip,
        sheets,
        ss,
        xmlSheet,
        kolom.rekening,
      ),
      rows,
      unitMirip: [...unitMirip],
    };
  }
  throw new Error(
    "Kolom UNIT, NAMA DEBITUR, KODE KAWASAN, KODE AGEN, ADA REKENING SUPOSE, dan STATUS DEBITUR tidak ditemukan. Pastikan memakai format file Update JAPS.",
  );
}

function isiSel(xmlBaris, col, rn, jenis, nilai) {
  const ref = `${col}${rn}`;
  const re = new RegExp(`<c r="${ref}"([^>]*?)(?:\\/>|>[\\s\\S]*?<\\/c>)`);
  const ada = re.exec(xmlBaris);
  const gaya = ada ? (/\bs="\d+"/.exec(ada[1]) || [""])[0] : "";
  const s = gaya ? ` ${gaya}` : "";
  const sel =
    jenis === "angka"
      ? `<c r="${ref}"${s}><v>${nilai}</v></c>`
      : `<c r="${ref}"${s} t="inlineStr"><is><t>${escXml(nilai)}</t></is></c>`;
  if (ada) return xmlBaris.replace(re, () => sel);

  const idx = kolomKeIndeks(col);
  const cre = /<c r="([A-Z]+)\d+"/g;
  let cm;
  let pos = -1;
  while ((cm = cre.exec(xmlBaris))) {
    if (kolomKeIndeks(cm[1]) > idx) {
      pos = cm.index;
      break;
    }
  }
  if (pos < 0) pos = xmlBaris.lastIndexOf("</row>");
  return xmlBaris.slice(0, pos) + sel + xmlBaris.slice(pos);
}

/* Hanya sel Q, S, U, V, Y (nama pasangan bila menikah) dan W, X (bila pasangan punya rekening) pada baris
 * terpilih yang diubah. Sheet lain, rumus,
 * validasi data, dan format tidak disentuh. */
async function tulisWorkbook(buf, info, isian) {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(buf);
  let xml = await zip.file(info.sheetPath).async("string");
  const { kolom } = info;

  for (const item of isian) {
    const re = new RegExp(
      `<row r="${item.row}"[^>]*?(?<!/)>[\\s\\S]*?<\\/row>`,
    );
    const ada = re.exec(xml);
    if (!ada) throw new Error(`Baris ${item.row} tidak ditemukan di file.`);
    let baris = ada[0];
    baris = isiSel(baris, kolom.kawasan, item.row, "teks", kodeKawasan(item.unit));
    baris = /^\d+$/.test(item.kodeAgen)
      ? isiSel(baris, kolom.agen, item.row, "angka", item.kodeAgen)
      : isiSel(baris, kolom.agen, item.row, "teks", item.kodeAgen);
    const pas = item.pasangan;
    baris = isiSel(
      baris,
      kolom.rekening,
      item.row,
      "teks",
      pas ? info.opsiRekening.ya : info.opsiRekening.tidak,
    );
    baris = isiSel(baris, kolom.status, item.row, "teks", item.status);
    if (pas) {
      // teks, supaya digit nomor rekening dan CIF tidak berubah
      if (pas.rek)
        baris = isiSel(
          baris,
          info.kolomPasangan.rek,
          item.row,
          "teks",
          pas.rek,
        );
      if (pas.cif)
        baris = isiSel(
          baris,
          info.kolomPasangan.cif,
          item.row,
          "teks",
          pas.cif,
        );
    }
    // nama pasangan (kolom Y) diisi untuk setiap debitur menikah, ada rekening atau tidak
    if (item.namaPasangan) {
      baris = isiSel(baris, info.kolomPasangan.nama, item.row, "teks", item.namaPasangan);
    }
    xml = xml.replace(re, () => baris);
  }
  zip.file(info.sheetPath, xml);

  // Agar kolom rumus (kawasan, nama agen) dihitung ulang saat file dibuka.
  const wbFile = zip.file("xl/workbook.xml");
  const wb = (await wbFile.async("string")).replace(
    /<calcPr\b([^>]*?)\/>/,
    (m, a) =>
      /fullCalcOnLoad=/.test(a) ? m : `<calcPr${a} fullCalcOnLoad="1"/>`,
  );
  zip.file("xl/workbook.xml", wb);

  return zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    mimeType: XLSX_MIME,
  });
}

/* ==== AKHIR LOGIKA EXCEL ==== */

/* ==== PENCOCOKAN DATABASE PK ==== */

const KOLOM_PK =
  "id,nama_debitur,cif,tanggal_pk,mks_id,status_debitur,nama_pasangan,pasangan_punya_rekening,cif_pasangan,rekening_tabungan_pasangan";

/* Semua PK unit ini; penyaringan bulan dilakukan saat mencocokkan supaya
 * debitur yang ada di bulan lain bisa diberi keterangan. */
async function ambilPk(unitId) {
  const semua = [];
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await supabase
      .from("pk")
      .select(KOLOM_PK)
      .eq("unit_id", unitId)
      .order("id")
      .range(dari, dari + 999);
    if (error) throw error;
    semua.push(...(data || []));
    if (!data || data.length < 1000) return semua;
  }
}

const menikahPk = (status) =>
  /^(menikah|kawin)$/i.test(String(status || "").trim());

/* -> { patch, catatan: { tipe: "ok" | "kurang" | "gagal", teks } } */
function cocokkan({ nama, cif, bulan }, daftarPk, mksPeta) {
  const gagal = (teks) => ({
    patch: null,
    catatan: {
      tipe: "gagal",
      teks: `Data tidak ditemukan. ${teks} Silakan isi manual.`,
    },
  });
  const n = rapikanNama(nama);
  const c = rapikanCif(cif);
  if (!n || !c) return gagal("Nama atau CIF di Excel kosong.");

  const namaSama = daftarPk.filter((p) => rapikanNama(p.nama_debitur) === n);
  const cifSama = daftarPk.filter((p) => rapikanCif(p.cif) === c);
  const keduanya = namaSama.filter((p) => rapikanCif(p.cif) === c);
  const cocok = keduanya
    .filter((p) => String(p.tanggal_pk || "").slice(0, 7) === bulan)
    .sort((a, b) => String(b.tanggal_pk).localeCompare(String(a.tanggal_pk)));

  if (!cocok.length) {
    if (keduanya.length)
      return gagal(
        `Nama dan CIF ada di Database PK, tetapi bulannya ${[...new Set(keduanya.map((p) => labelBulan(String(p.tanggal_pk || "").slice(0, 7))))].join(", ")}.`,
      );
    if (namaSama.length)
      return gagal(
        `Nama ada di Database PK, tetapi CIF-nya ${[...new Set(namaSama.map((p) => p.cif || "kosong"))].join(", ")}.`,
      );
    if (cifSama.length)
      return gagal(
        `CIF ada di Database PK, tetapi namanya ${[...new Set(cifSama.map((p) => p.nama_debitur))].join(", ")}.`,
      );
    return gagal("Nama dan CIF ini tidak ada di Database PK unit ini.");
  }

  const pk = cocok[0];
  const kurang = [];
  const patch = { rek: "", cifPas: "", namaPas: "", adaRek: "" };
  let info = "";
  const mks = mksPeta.get(pk.mks_id);
  if (mks?.kodeAgen) patch.mksId = mks.id;
  else kurang.push(mks ? `kode agen ${mks.nama}` : "MKS");

  const status = String(pk.status_debitur || "").trim();
  const menikah = menikahPk(status);
  if (status) patch.status = menikah ? "Menikah" : "Belum Menikah";
  else kurang.push("status debitur");

  if (menikah) {
    patch.namaPas = String(pk.nama_pasangan || "")
      .trim()
      .toUpperCase();
    if (!patch.namaPas) kurang.push("nama pasangan");
  }
  if (menikah && pk.pasangan_punya_rekening) {
    patch.adaRek = "ya";
    patch.rek = angkaUtuh(pk.rekening_tabungan_pasangan);
    patch.cifPas = angkaUtuh(pk.cif_pasangan);
    if (patch.rek && !patch.cifPas) kurang.push("CIF pasangan");
    else if (!patch.cifPas) info = " CIF dan rekening pasangan dikosongkan.";
    else if (!patch.rek) info = " Rekening pasangan dikosongkan, CIF terisi.";
  }
  const ganda =
    cocok.length > 1
      ? ` Ada ${cocok.length} PK di bulan ini, dipakai yang terbaru.`
      : "";
  return {
    patch,
    catatan: kurang.length
      ? {
          tipe: "kurang",
          teks: `Ditemukan, tetapi di Database PK belum ada: ${kurang.join(", ")}. Silakan lengkapi manual.${ganda}`,
        }
      : { tipe: "ok", teks: `Terisi dari Database PK.${info}${ganda}` },
  };
}

/* ==== AKHIR PENCOCOKAN ==== */

const K_FILE = "josjis:update-japs:file";
const K_SEL = "josjis:update-japs:sel";

function bufKeBase64(buf) {
  const bytes = new Uint8Array(buf);
  let biner = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    biner += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(biner);
}

function base64KeBuf(b64) {
  const biner = atob(b64);
  const bytes = new Uint8Array(biner.length);
  for (let i = 0; i < biner.length; i++) bytes[i] = biner.charCodeAt(i);
  return bytes.buffer;
}

function hapusPenyimpanan() {
  try {
    sessionStorage.removeItem(K_FILE);
    sessionStorage.removeItem(K_SEL);
  } catch {
    /* penyimpanan tidak tersedia */
  }
}

function bacaPenyimpanan() {
  try {
    const mentah = sessionStorage.getItem(K_FILE);
    if (!mentah) return null;
    const data = JSON.parse(mentah);
    if (!data || Date.now() > data.expiresAt) {
      hapusPenyimpanan();
      return data ? { kedaluwarsa: true } : null;
    }
    return data;
  } catch {
    return null;
  }
}

function jamTanggal(ms) {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ms));
}

function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(onClose, 4500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  const merah = toast.tipe === "error";
  return (
    <div className="fixed inset-x-3 top-4 z-[80] mx-auto max-w-md">
      <div
        role="status"
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lg ${
          merah
            ? "border-red-200 bg-red-50 text-red-800"
            : "border-emerald-200 bg-emerald-50 text-emerald-800"
        }`}
      >
        {merah ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        ) : (
          <Check className="mt-0.5 h-4 w-4 shrink-0" />
        )}
        <span className="min-w-0 break-words">{toast.pesan}</span>
      </div>
    </div>
  );
}

function Tile({ label, nilai, ikon: Ikon, aksen }) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:gap-3 sm:p-4">
      <div className={`rounded-xl p-2 sm:p-2.5 ${aksen}`}>
        <Ikon className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-zinc-500">{label}</p>
        <p className="text-xl font-bold text-zinc-900">{nilai}</p>
      </div>
    </div>
  );
}

const selectClass =
  "h-11 w-full min-w-0 rounded-xl border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100 disabled:bg-zinc-50";

export default function UpdateJapsPage() {
  const { activeUnit } = useUnit();
  const aktif = activeUnit?.value;
  const unitAktif = UNIT_FILE.find((u) => u.value === aktif) || null;

  const [info, setInfo] = useState(null);
  const [meta, setMeta] = useState(null);
  const [pilihan, setPilihan] = useState({});
  const [mksList, setMksList] = useState([]);
  const [mksError, setMksError] = useState("");
  const [memuatMks, setMemuatMks] = useState(true);
  const [membaca, setMembaca] = useState(false);
  const [error, setError] = useState("");
  const [sibuk, setSibuk] = useState("");
  const [toast, setToast] = useState(null);
  const [seret, setSeret] = useState(false);
  const [kolomCif, setKolomCif] = useState("");
  const [bulan, setBulan] = useState("");
  const [memproses, setMemproses] = useState(false);

  const bufRef = useRef(null);
  const inputRef = useRef(null);
  const tutupToast = useCallback(() => setToast(null), []);
  const tampilToast = (pesan, tipe = "ok") => setToast({ pesan, tipe });

  const muatMks = useCallback(async () => {
    setMemuatMks(true);
    setMksError("");
    try {
      const [mks, pegawai] = await Promise.all([
        supabase.from("mks").select("id,pegawai_id,kode_agen"),
        supabase
          .from("pegawai")
          .select("id,nama,aktif,unit_id")
          .in(
            "unit_id",
            UNIT_FILE.map((u) => u.id),
          ),
      ]);
      if (mks.error) throw mks.error;
      if (pegawai.error) throw pegawai.error;

      const peta = new Map((pegawai.data || []).map((p) => [p.id, p]));
      const unitDariId = new Map(UNIT_FILE.map((u) => [u.id, u.value]));
      const daftar = (mks.data || [])
        .map((m) => ({ m, p: peta.get(m.pegawai_id) }))
        .filter(({ p }) => p && p.aktif !== false)
        .map(({ m, p }) => ({
          id: m.id,
          nama: p.nama,
          unit: unitDariId.get(p.unit_id),
          kodeAgen: String(m.kode_agen || "").trim(),
        }))
        .sort((a, b) => a.nama.localeCompare(b.nama));
      setMksList(daftar);
    } catch (e) {
      setMksError(e?.message || "Daftar MKS gagal dimuat.");
    } finally {
      setMemuatMks(false);
    }
  }, []);

  useEffect(() => {
    muatMks();
  }, [muatMks]);

  /* Pulihkan file yang tersimpan sementara (sessionStorage, maksimal 1 hari). */
  useEffect(() => {
    let batal = false;
    (async () => {
      const data = bacaPenyimpanan();
      if (!data) return;
      if (data.kedaluwarsa) {
        tampilToast("File sementara sudah lewat 1 hari dan dihapus.", "error");
        return;
      }
      try {
        const buf = base64KeBuf(data.b64);
        const hasil = await bacaWorkbook(buf);
        if (batal) return;
        let simpan = {};
        try {
          simpan = JSON.parse(sessionStorage.getItem(K_SEL) || "{}") || {};
        } catch {
          simpan = {};
        }
        bufRef.current = buf;
        setInfo(hasil);
        setPilihan(simpan);
        setMeta({
          nama: data.nama,
          savedAt: data.savedAt,
          expiresAt: data.expiresAt,
          tersimpan: true,
        });
      } catch {
        hapusPenyimpanan();
      }
    })();
    return () => {
      batal = true;
    };
  }, []);

  /* Simpan pilihan MKS dan status agar tidak hilang saat halaman dimuat ulang. */
  useEffect(() => {
    if (!meta?.tersimpan) return;
    try {
      sessionStorage.setItem(K_SEL, JSON.stringify(pilihan));
    } catch {
      /* diabaikan */
    }
  }, [pilihan, meta]);

  const buang = useCallback(() => {
    hapusPenyimpanan();
    bufRef.current = null;
    setInfo(null);
    setMeta(null);
    setPilihan({});
    setError("");
  }, []);

  /* Hapus otomatis saat melewati batas 1 hari. */
  useEffect(() => {
    if (!meta?.expiresAt) return undefined;
    const sisa = Math.min(meta.expiresAt - Date.now(), 2 ** 31 - 1);
    const t = setTimeout(
      () => {
        buang();
        tampilToast("File sementara sudah lewat 1 hari dan dihapus.", "error");
      },
      Math.max(sisa, 0),
    );
    return () => clearTimeout(t);
  }, [meta?.expiresAt, buang]);

  const prosesFile = async (file) => {
    if (!file) return;
    setError("");
    if (!/\.xlsx$/i.test(file.name)) {
      setError("Gunakan file Excel berformat .xlsx.");
      return;
    }
    setMembaca(true);
    try {
      const buf = await file.arrayBuffer();
      const hasil = await bacaWorkbook(buf);
      bufRef.current = buf;

      const sekarang = Date.now();
      const baru = {
        nama: file.name,
        savedAt: sekarang,
        expiresAt: sekarang + SATU_HARI,
        tersimpan: false,
      };
      hapusPenyimpanan();
      try {
        sessionStorage.setItem(
          K_FILE,
          JSON.stringify({ ...baru, b64: bufKeBase64(buf) }),
        );
        baru.tersimpan = true;
      } catch {
        tampilToast(
          "File terlalu besar untuk disimpan sementara. Tetap bisa diproses selama halaman ini terbuka.",
          "error",
        );
      }
      setInfo(hasil);
      setMeta(baru);
      setPilihan({});
      const jumlahAktif = hasil.rows.filter((r) => r.unit === aktif).length;
      tampilToast(
        jumlahAktif > 0
          ? `Ditemukan ${jumlahAktif} data ${unitAktif?.nama || "unit aktif"}.`
          : `Tidak ada data ${unitAktif?.nama || "unit aktif"} di file ini.`,
        jumlahAktif > 0 ? "ok" : "error",
      );
    } catch (e) {
      setError(e?.message || "File tidak bisa dibaca.");
    } finally {
      setMembaca(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const mksPeta = useMemo(
    () => new Map(mksList.map((m) => [m.id, m])),
    [mksList],
  );
  const mksAktif = useMemo(
    () => mksList.filter((m) => m.unit === aktif),
    [mksList, aktif],
  );

  const semuaBaris = useMemo(
    () =>
      (info?.rows || []).map((r) => {
        const p = pilihan[r.row] || {};
        const mks = p.mksId ? mksPeta.get(p.mksId) : null;
        // nama pasangan wajib untuk debitur menikah; rekening pasangan opsional
        const menikah = p.status === "Menikah";
        const namaPasangan = menikah ? String(p.namaPas || "").trim() : "";
        const adaRek = menikah && p.adaRek === "ya";
        const pasangan = adaRek
          ? {
              rek: String(p.rek || "").trim(),
              cif: String(p.cifPas || "").trim(),
              nama: namaPasangan,
            }
          : null;
        const pasanganLengkap =
          (!menikah || Boolean(namaPasangan)) &&
          (!pasangan ||
            Boolean(
              /^\d*$/.test(pasangan.rek) &&
              /^\d*$/.test(pasangan.cif) &&
              (!pasangan.rek || pasangan.cif), // rekening tanpa CIF tidak boleh
            ));
        return {
          ...r,
          mksId: p.mksId || "",
          status: p.status || "",
          mks,
          kodeAgen: mks?.kodeAgen || "",
          pasangan,
          namaPasangan,
          catatan: p.catatan || null,
          lengkap: Boolean(mks && mks.kodeAgen && p.status && pasanganLengkap),
        };
      }),
    [info, pilihan, mksPeta],
  );

  const baris = useMemo(
    () => semuaBaris.filter((b) => b.unit === aktif),
    [semuaBaris, aktif],
  );
  const barisLain = useMemo(
    () => semuaBaris.filter((b) => b.unit !== aktif),
    [semuaBaris, aktif],
  );
  const unitLain = UNIT_FILE.find((u) => u.value !== aktif && semuaBaris.some((b) => b.unit === u.value));

  const jumlahLengkap = baris.filter((b) => b.lengkap).length;
  /* Hasil proses otomatis yang masih harus diisi manual. */
  const perluManual = baris.filter(
    (b) => b.catatan && b.catatan.tipe !== "ok" && !b.lengkap,
  );
  const semuaLengkap = baris.length > 0 && jumlahLengkap === baris.length;
  /* Yang ditulis ke Excel: baris lengkap milik unit aktif dan unit lain. */
  const barisTulis = semuaBaris.filter((b) => b.lengkap);

  const ubah = (rn, patch) =>
    setPilihan((prev) => ({ ...prev, [rn]: { ...prev[rn], ...patch } }));

  /* Bulan PK: awalnya dari tanggal terbanyak di file, atau bulan ini. */
  const bulanFile = useMemo(() => {
    if (!info?.kolomTanggal) return "";
    const hitung = new Map();
    for (const r of info.rows) {
      if (r.unit !== aktif) continue;
      const b = bulanDariSel(r.sel[info.kolomTanggal]);
      if (b) hitung.set(b, (hitung.get(b) || 0) + 1);
    }
    return [...hitung].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  }, [info, aktif]);
  useEffect(() => {
    if (!info) return;
    setKolomCif(info.kolomCif);
    setBulan(
      bulanFile ||
        new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
          year: "numeric",
          month: "2-digit",
        })
          .format(new Date())
          .slice(0, 7),
    );
  }, [info, bulanFile]);

  const prosesOtomatis = async () => {
    if (memproses || !unitAktif) return;
    if (!kolomCif)
      return tampilToast("Pilih dulu kolom CIF di file Excel.", "error");
    if (!bulan) return tampilToast("Pilih dulu bulan PK.", "error");
    setMemproses(true);
    try {
      const daftarPk = await ambilPk(unitAktif.id);
      const hasil = baris.map((b) => [
        b.row,
        cocokkan(
          { nama: b.nama, cif: b.sel[kolomCif], bulan },
          daftarPk,
          mksPeta,
        ),
      ]);
      // baris yang tidak ditemukan tetap memakai isian manualnya
      setPilihan((prev) => {
        const next = { ...prev };
        for (const [rn, h] of hasil)
          next[rn] = { ...prev[rn], ...(h.patch || {}), catatan: h.catatan };
        return next;
      });
      const jml = (t) => hasil.filter(([, h]) => h.catatan.tipe === t).length;
      const sisa = jml("kurang") + jml("gagal");
      tampilToast(
        `${jml("ok")} dari ${hasil.length} data terisi otomatis.${sisa ? ` ${sisa} data perlu diisi manual.` : " Cek preview lalu unduh."}`,
        sisa ? "error" : "ok",
      );
    } catch (e) {
      tampilToast(e?.message || "Database PK gagal dibaca.", "error");
    } finally {
      setMemproses(false);
    }
  };

  const buatFile = async () => {
    const blob = await tulisWorkbook(
      bufRef.current,
      info,
      barisTulis.map((b) => ({
        row: b.row,
        unit: b.unit,
        kodeAgen: b.kodeAgen,
        status: b.status,
        pasangan: b.pasangan,
        namaPasangan: b.namaPasangan,
      })),
    );
    // Nama file tetap sama dengan file yang diunggah.
    return { blob, nama: meta?.nama || "Update JAPS.xlsx" };
  };

  const unduh = (blob, nama) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const aksiUnduh = async () => {
    if (!semuaLengkap || sibuk) return;
    setSibuk("unduh");
    try {
      const { blob, nama } = await buatFile();
      unduh(blob, nama);
      tampilToast("Excel berhasil dibuat dan diunduh.");
    } catch (e) {
      tampilToast(e?.message || "Excel gagal dibuat.", "error");
    } finally {
      setSibuk("");
    }
  };

  return (
    <main className="mx-auto w-full max-w-[1200px] min-w-0 space-y-5 px-3 pb-8 sm:px-5 lg:px-7">
      <Toast toast={toast} onClose={tutupToast} />

      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-blue-50 p-2.5">
            <FileSpreadsheet className="h-5 w-5 text-blue-700" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl">
              Update JAPS
            </h1>
            <p className="mt-0.5 text-xs text-zinc-500">
              {unitAktif?.nama || activeUnit?.name || "-"} · isi MKS dan status
              debitur pada Excel
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={muatMks}
          disabled={memuatMks}
          className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50"
        >
          {memuatMks ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Muat ulang MKS
        </button>
      </div>

      {mksError && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{mksError}</span>
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:p-5">
        {meta ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <div className="rounded-xl bg-emerald-50 p-2.5">
                <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-900">
                  {meta.nama}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
                  <Clock3 className="h-3.5 w-3.5 shrink-0" />
                  {meta.tersimpan
                    ? `Tersimpan sementara sampai ${jamTanggal(meta.expiresAt)}`
                    : "Tidak tersimpan sementara, hilang jika halaman ditutup"}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={membaca}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-200 px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 sm:flex-none"
              >
                <UploadCloud className="h-4 w-4" />
                Ganti file
              </button>
              <button
                type="button"
                onClick={async (klik) => { if (!(await konfirmasiHapus("file JAPS yang sudah diunggah"))) return; (buang)(klik); }}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50 sm:flex-none"
              >
                <Trash2 className="h-4 w-4" />
                Hapus
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setSeret(true);
            }}
            onDragLeave={() => setSeret(false)}
            onDrop={(e) => {
              e.preventDefault();
              setSeret(false);
              prosesFile(e.dataTransfer.files?.[0]);
            }}
            disabled={membaca}
            className={`flex w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
              seret
                ? "border-blue-400 bg-blue-50"
                : "border-zinc-300 hover:border-blue-300 hover:bg-zinc-50"
            }`}
          >
            {membaca ? (
              <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
            ) : (
              <UploadCloud className="h-7 w-7 text-blue-600" />
            )}
            <span className="text-sm font-semibold text-zinc-900">
              {membaca ? "Membaca file..." : "Unggah file Update JAPS (.xlsx)"}
            </span>
            <span className="text-xs text-zinc-500">
              Ketuk untuk memilih file, atau tarik file ke sini.
            </span>
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => prosesFile(e.target.files?.[0])}
        />
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {info && !unitAktif && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Unit aktif belum dikenali. Pilih unit yang terdaftar di Master Data
          &gt; Unit pada bar atas.
        </div>
      )}

      {info && unitAktif && baris.length === 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">
            Tidak ada data dengan UNIT “{unitAktif.nama}”.
          </p>
          <p className="mt-1 text-xs">
            {barisLain.length > 0
              ? `File ini berisi ${barisLain.length} data ${unitLain?.nama}. Ganti unit aktif untuk mengisinya.`
              : info.unitMirip.length > 0
                ? `Unit mirip di file: ${info.unitMirip.join(", ")}.`
                : "Tidak ada unit kita (Master Data > Unit) di file ini."}
          </p>
        </div>
      )}

      {info && unitAktif && baris.length > 0 && (
        <>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <Tile
              label="Data unit ini"
              nilai={baris.length}
              ikon={Users}
              aksen="bg-blue-50 text-blue-700"
            />
            <Tile
              label="Sudah lengkap"
              nilai={jumlahLengkap}
              ikon={Check}
              aksen="bg-emerald-50 text-emerald-700"
            />
            <Tile
              label="Belum lengkap"
              nilai={baris.length - jumlahLengkap}
              ikon={AlertCircle}
              aksen="bg-amber-50 text-amber-700"
            />
          </div>

          <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4 sm:p-5">
            <h2 className="text-sm font-bold text-blue-950">
              Proses otomatis dari Database PK
            </h2>
            <p className="mt-1 text-xs leading-5 text-blue-900">
              Mencari nama dan CIF yang sama di Database PK {unitAktif.value}{" "}
              pada bulan yang dipilih, lalu mengisi MKS, kode agen, status, dan
              rekening pasangan.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-blue-950">
                  Bulan PK
                </span>
                <input
                  type="month"
                  value={bulan}
                  onChange={(e) => setBulan(e.target.value)}
                  className={selectClass}
                />
              </label>
              <label className="block min-w-0">
                <span className="mb-1 block text-xs font-medium text-blue-950">
                  Kolom CIF di Excel
                </span>
                <select
                  className={selectClass}
                  value={kolomCif}
                  onChange={(e) => setKolomCif(e.target.value)}
                >
                  <option value="">Pilih kolom CIF</option>
                  {info.judul.map((j) => (
                    <option key={j.col} value={j.col}>
                      {j.col} · {j.asli}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={prosesOtomatis}
                disabled={memproses || memuatMks || !kolomCif || !bulan}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {memproses ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {memproses ? "Memproses..." : "Proses otomatis"}
              </button>
            </div>
            <p className="mt-2 text-xs text-blue-900">
              {bulanFile
                ? `Bulan diambil dari kolom ${info.kolomTanggal} di file. Bisa diganti.`
                : "Tanggal tidak dikenali di file. Pastikan bulannya benar."}
            </p>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-bold text-zinc-900">
                Isi data debitur
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Kode Kawasan <b>{kodeKawasan(aktif)}</b> terisi otomatis. Kode Agen
                mengikuti MKS yang dipilih. Hasil proses otomatis tetap bisa
                diubah di sini.
              </p>
            </div>

            {perluManual.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                <p className="font-semibold">
                  {perluManual.length} data perlu diisi manual
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs leading-5">
                  {perluManual.map((b) => (
                    <li key={b.row} className="break-words">
                      <b>{b.nama || "(tanpa nama)"}</b> (baris Excel {b.row}):{" "}
                      {b.catatan.tipe === "gagal"
                        ? "data tidak ditemukan"
                        : "data di Database PK belum lengkap"}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="space-y-3">
              {baris.map((b, i) => (
                <div
                  key={b.row}
                  className="grid gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,0.6fr)_minmax(0,1fr)] md:items-end"
                >
                  <div className="min-w-0">
                    <p className="text-xs text-zinc-500">
                      {i + 1}. Baris Excel {b.row}
                      {b.produk ? ` · ${b.produk}` : ""}
                    </p>
                    <p className="mt-0.5 break-words text-sm font-bold text-zinc-900">
                      {b.nama || "(tanpa nama)"}
                    </p>
                    {kolomCif && (
                      <p className="mt-0.5 text-xs tabular-nums text-zinc-500">
                        CIF {angkaUtuh(b.sel[kolomCif]) || "-"}
                      </p>
                    )}
                  </div>

                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Nama MKS
                    </span>
                    <select
                      className={selectClass}
                      value={b.mksId}
                      disabled={memuatMks}
                      onChange={(e) => ubah(b.row, { mksId: e.target.value })}
                    >
                      <option value="">
                        {memuatMks ? "Memuat MKS..." : "Pilih MKS"}
                      </option>
                      {mksAktif.map((m) => (
                        <option key={m.id} value={m.id} disabled={!m.kodeAgen}>
                          {m.nama}
                          {m.kodeAgen ? "" : " (belum ada kode agen)"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="min-w-0">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Kode Agen
                    </span>
                    <div className="flex h-11 items-center rounded-xl bg-zinc-50 px-3 text-sm font-semibold tabular-nums text-zinc-900">
                      {b.kodeAgen || "-"}
                    </div>
                  </div>

                  <label className="block min-w-0">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Status Debitur
                    </span>
                    <select
                      className={selectClass}
                      value={b.status}
                      onChange={(e) => ubah(b.row, { status: e.target.value })}
                    >
                      <option value="">Pilih status</option>
                      {STATUS_DEBITUR.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>

                  {b.status === "Menikah" && (
                    <div className="grid gap-3 border-t border-zinc-100 pt-3 sm:grid-cols-2 md:col-span-full md:grid-cols-4">
                      <label className="block min-w-0">
                        <span className="mb-1 block text-xs font-medium text-zinc-600">
                          Nama pasangan (kolom {info?.kolomPasangan?.nama || "Y"}) <span className="text-red-600">*</span>
                        </span>
                        <input
                          type="text"
                          value={pilihan[b.row]?.namaPas ?? b.namaPasangan}
                          onChange={(e) => ubah(b.row, { namaPas: e.target.value.toUpperCase() })}
                          className={selectClass}
                        />
                      </label>
                      <label className="block min-w-0">
                        <span className="mb-1 block text-xs font-medium text-zinc-600">
                          Ada rekening pasangan?
                        </span>
                        <select
                          className={selectClass}
                          value={b.pasangan ? "ya" : "tidak"}
                          onChange={(e) =>
                            ubah(b.row, { adaRek: e.target.value })
                          }
                        >
                          <option value="tidak">Tidak</option>
                          <option value="ya">Ya</option>
                        </select>
                      </label>
                      {b.pasangan &&
                        [
                          [
                            "rek",
                            "Rekening tabungan pasangan",
                            b.pasangan.rek,
                            true,
                            false,
                          ],
                          [
                            "cifPas",
                            "CIF pasangan",
                            b.pasangan.cif,
                            true,
                            Boolean(b.pasangan.rek),
                          ],
                        ].map(([kunci, judul, nilai, angka, wajib]) => (
                          <label key={kunci} className="block min-w-0">
                            <span className="mb-1 block text-xs font-medium text-zinc-600">
                              {judul}{" "}
                              {wajib ? (
                                <span className="text-red-600">*</span>
                              ) : (
                                <span className="font-normal text-zinc-500">
                                  (opsional)
                                </span>
                              )}
                            </span>
                            <input
                              type="text"
                              inputMode={angka ? "numeric" : undefined}
                              value={pilihan[b.row]?.[kunci] ?? nilai}
                              onChange={(e) =>
                                ubah(b.row, {
                                  [kunci]: angka
                                    ? e.target.value.replace(/\D/g, "")
                                    : e.target.value.toUpperCase(),
                                })
                              }
                              className={selectClass}
                            />
                          </label>
                        ))}
                    </div>
                  )}

                  {b.catatan && b.catatan.tipe !== "ok" && b.lengkap ? (
                    <p className="flex items-start gap-1.5 text-xs leading-5 text-emerald-700 md:col-span-full">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      Sudah dilengkapi manual.
                    </p>
                  ) : b.catatan ? (
                    <p
                      className={`flex items-start gap-1.5 text-xs leading-5 md:col-span-full ${
                        b.catatan.tipe === "ok"
                          ? "text-emerald-700"
                          : b.catatan.tipe === "kurang"
                            ? "text-amber-800"
                            : "text-red-700"
                      }`}
                    >
                      {b.catatan.tipe === "ok" ? (
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="min-w-0 break-words">
                        {b.catatan.teks}
                      </span>
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 text-zinc-500" />
              <h2 className="text-sm font-bold text-zinc-900">
                Preview isian Excel
              </h2>
            </div>
            <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-zinc-50 text-xs text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Baris</th>
                    <th className="px-4 py-2.5 font-medium">Nama Debitur</th>
                    <th className="px-4 py-2.5 font-medium">Kode Kawasan</th>
                    <th className="px-4 py-2.5 font-medium">Kode Agen</th>
                    <th className="px-4 py-2.5 font-medium">
                      Ada Rek. Suppose
                    </th>
                    <th className="px-4 py-2.5 font-medium">Status Debitur</th>
                    <th className="px-4 py-2.5 font-medium">
                      Rek. Pasangan ({info.kolomPasangan.rek})
                    </th>
                    <th className="px-4 py-2.5 font-medium">
                      CIF Pasangan ({info.kolomPasangan.cif})
                    </th>
                    <th className="px-4 py-2.5 font-medium">
                      Nama Pasangan ({info.kolomPasangan.nama})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100">
                  {baris.map((b) => (
                    <tr key={b.row}>
                      <td className="px-4 py-2.5 tabular-nums text-zinc-500">
                        {b.row}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-zinc-900">
                        {b.nama}
                        {b.mks && (
                          <span className="block text-xs font-normal text-zinc-500">
                            MKS {b.mks.nama}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {b.lengkap ? (
                          kodeKawasan(b.unit)
                        ) : (
                          <span className="text-zinc-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        {b.kodeAgen || <span className="text-zinc-400">-</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        {b.lengkap ? (
                          b.pasangan ? (
                            info.opsiRekening.ya
                          ) : (
                            info.opsiRekening.tidak
                          )
                        ) : (
                          <span className="text-zinc-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {b.status || <span className="text-zinc-400">-</span>}
                      </td>
                      {["rek", "cif", "nama"].map((k) => (
                        <td key={k} className="px-4 py-2.5 tabular-nums">
                          {b.pasangan?.[k] || (
                            <span className="text-zinc-400">-</span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-zinc-500">
              Hanya baris yang sudah lengkap ditulis ke Excel, pada kolom Kode
              Kawasan, Kode Agen, Ada Rekening Suppose, dan Status Debitur.
              Kolom rekening, CIF, dan nama pasangan hanya diisi bila ada
              rekening pasangan. Data lain di file tetap utuh.
            </p>
          </section>

          <div className="sticky bottom-3 z-20 rounded-2xl border border-zinc-200 bg-white/95 p-3 shadow-lg backdrop-blur">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="px-1 text-xs text-zinc-500">
                {semuaLengkap
                  ? "Data sudah lengkap. File siap diunduh."
                  : `Lengkapi isian untuk ${baris.length - jumlahLengkap} data lagi.`}
              </p>
              <button
                type="button"
                onClick={aksiUnduh}
                disabled={!semuaLengkap || Boolean(sibuk)}
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sibuk === "unduh" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                Unduh Excel
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}
