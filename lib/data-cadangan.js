import "server-only";

import { randomUUID } from "node:crypto";
// versi siap pakai (tanpa dependensi Node seperti rimraf) supaya build Turbopack di drive D: tidak gagal
import ExcelJS from "exceljs/dist/exceljs.min.js";
import JSZip from "jszip";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { PAKET } from "@/lib/data-paket";

export { PAKET };

/**
 * Mesin backup, export, restore, dan import Excel JOSJIS.
 * Satu format untuk semuanya: satu sheet/berkas per tabel, baris pertama nama kolom.
 * Backup ZIP juga menyimpan salinan JSON tiap tabel supaya restore persis sama.
 */

// Akun login dan sesi tidak pernah ikut di-backup atau di-restore.
export const TABEL_KECUALI = ["pengguna", "pengguna_unit", "user_profiles", "user_sessions", "perangkat", "backup_riwayat"];

// Kolom yang diisi sistem, tidak perlu ada di template.
const KOLOM_SISTEM = /^(created_at|updated_at|created_by|updated_by|dikunci|dikunci_at|dikunci_oleh|locked_.*|import_batch_id|status_selesai_at|deleted_at|deleted_by)$/;



// Tabel rujukan yang boleh diisi dengan nama/kode (bukan kode acak), dan cara menampilkannya di daftar pilihan.
const RUJUKAN = {
  unit: { kolom: "id, kode_unit, kode_legacy, nama_unit, nama_pendek", kunci: (r) => [r.kode_unit, r.kode_legacy, r.nama_unit, r.nama_pendek], label: (r) => r.kode_unit },
  cabang: { kolom: "id, nama_cabang, kode_cabang", kunci: (r) => [r.nama_cabang, r.kode_cabang], label: (r) => r.nama_cabang },
  pegawai: { kolom: "id, nip, nama", kunci: (r) => [r.nip, r.nama], label: (r) => r.nama },
  mks: { kolom: "id, kode_agen, pegawai:pegawai_id(nama)", kunci: (r) => [r.kode_agen, r.pegawai?.nama], label: (r) => r.pegawai?.nama || r.kode_agen },
  notaris: { kolom: "id, nama_notaris", kunci: (r) => [r.nama_notaris], label: (r) => r.nama_notaris },
  asuradur: { kolom: "id, nama_asuradur", kunci: (r) => [r.nama_asuradur], label: (r) => r.nama_asuradur },
  pk: { kolom: "id, nomor_pk, nomor_aplikasi", kunci: (r) => [r.nomor_pk, r.nomor_aplikasi], label: (r) => r.nomor_pk },
};

// Kolom wajib yang boleh dikosongkan di template karena diisi otomatis oleh database.
const TERISI_OTOMATIS = { surat_keluar: ["nomor_urut", "tahun", "hari"] };
const bolehKosong = (tabel, kolom) => (TERISI_OTOMATIS[tabel] || []).includes(kolom);

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const norm = (v) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export async function ambilKatalog() {
  const { data, error } = await supabaseAdmin.rpc("data_katalog");
  if (error) throw new Error(`Katalog data gagal dibaca: ${error.message}`);
  return (data || []).map((t) => ({
    ...t,
    kolom: (t.kolom || []).map((k) => ({ ...k, otomatis: Boolean(k.otomatis), wajib: Boolean(k.wajib), bawaan: Boolean(k.bawaan) })),
  }));
}

async function ambilSemuaBaris(nama, kunci) {
  const hasil = [];
  const urut = (kunci && kunci[0]) || "id";
  for (let dari = 0; ; dari += 1000) {
    const { data, error } = await supabaseAdmin.from(nama).select("*").order(urut, { ascending: true }).range(dari, dari + 999);
    if (error) throw new Error(`${nama}: ${error.message}`);
    hasil.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return hasil;
}

function nilaiSel(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "string" && v.length > 32000) return `${v.slice(0, 32000)}…`;
  return v;
}

function namaSheet(nama, dipakai) {
  let s = nama.replace(/[\\/?*[\]:]/g, "_").slice(0, 31);
  let i = 2;
  while (dipakai.has(s)) s = `${nama.slice(0, 28)}_${i++}`;
  dipakai.add(s);
  return s;
}

/** Workbook satu tabel (dipakai di dalam ZIP backup). */
async function workbookTabel(t, baris) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "JOSJIS";
  const kolom = t.kolom.map((k) => k.nama);
  const ws = wb.addWorksheet(t.nama.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(kolom);
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14234B" } };
  for (const r of baris) ws.addRow(kolom.map((k) => nilaiSel(r[k])));
  kolom.forEach((k, i) => {
    ws.getColumn(i + 1).width = Math.min(40, Math.max(10, k.length + 2));
  });
  const meta = wb.addWorksheet("_josjis", { state: "hidden" });
  meta.addRow(["sheet", "tabel", "baris_mulai"]);
  meta.addRow([ws.name, t.nama, 2]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/**
 * Buat ZIP backup: excel/<tabel>.xlsx, json/<tabel>.json, dan BACA-SAYA.txt.
 * tabelDipilih kosong = semua tabel kecuali akun.
 */
export async function buatZipBackup({ tabelDipilih = null, judul = "Backup JOSJIS" } = {}) {
  const katalog = await ambilKatalog();
  const pilih = katalog.filter((t) => !TABEL_KECUALI.includes(t.nama) && (!tabelDipilih || tabelDipilih.includes(t.nama)));
  const zip = new JSZip();
  const ringkas = [];
  let total = 0;

  for (const t of pilih) {
    const baris = await ambilSemuaBaris(t.nama, t.kunci);
    total += baris.length;
    ringkas.push({ tabel: t.nama, baris: baris.length });
    zip.file(`json/${t.nama}.json`, JSON.stringify(baris));
    if (baris.length || tabelDipilih) zip.file(`excel/${t.nama}.xlsx`, await workbookTabel(t, baris));
  }

  const waktu = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
  zip.file(
    "BACA-SAYA.txt",
    [
      judul,
      `Dibuat: ${waktu} WIB`,
      `Jumlah tabel: ${pilih.length}, jumlah baris: ${total}`,
      "",
      "Folder excel: satu file Excel per tabel, bisa dibuka di Excel/Google Sheets.",
      "Folder json: salinan persis untuk restore di JOSJIS (menu Backup & Export > Restore).",
      "Akun login pengguna tidak ikut disimpan. File lampiran (foto/PDF) tersimpan terpisah di penyimpanan JOSJIS.",
      "",
      ...ringkas.map((r) => `${r.tabel}: ${r.baris} baris`),
    ].join("\r\n"),
  );

  const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return { buffer, jumlahTabel: pilih.length, jumlahBaris: total, ringkas };
}

/** Simpan ZIP ke Storage (bucket backup) dan catat di riwayat. */
export async function simpanBackup({ jenis = "MANUAL", dibuatOleh = "Sistem" } = {}) {
  const hasil = await buatZipBackup({ judul: `Backup JOSJIS (${jenis.toLowerCase()})` });
  const stempel = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/^(\d{8})(\d{4})$/, "$1-$2");
  const namaFile = `josjis-backup-${stempel}${jenis === "OTOMATIS" ? "-otomatis" : jenis === "PINDAH_CABANG" ? "-pindah-cabang" : ""}.zip`;
  const path = `${stempel.slice(0, 4)}/${namaFile}`;
  const { error: upErr } = await supabaseAdmin.storage.from("backup").upload(path, hasil.buffer, { contentType: "application/zip", upsert: true });
  if (upErr) throw new Error(`Backup gagal disimpan: ${upErr.message}`);
  const { data, error } = await supabaseAdmin
    .from("backup_riwayat")
    .insert({ nama_file: namaFile, path, ukuran_bytes: hasil.buffer.length, jenis, jumlah_tabel: hasil.jumlahTabel, jumlah_baris: hasil.jumlahBaris, dibuat_oleh: dibuatOleh })
    .select("*")
    .single();
  if (error) throw new Error(`Riwayat backup gagal dicatat: ${error.message}`);
  return { riwayat: data, ...hasil };
}

/** Backup otomatis lama dihapus, sisakan beberapa yang terbaru. */
export async function rapikanBackupOtomatis(sisakan = 14) {
  const { data } = await supabaseAdmin.from("backup_riwayat").select("id, path").eq("jenis", "OTOMATIS").order("created_at", { ascending: false });
  const lama = (data || []).slice(sisakan);
  if (!lama.length) return 0;
  await supabaseAdmin.storage.from("backup").remove(lama.map((b) => b.path));
  await supabaseAdmin.from("backup_riwayat").delete().in("id", lama.map((b) => b.id));
  return lama.length;
}

/* ------------------------------ TEMPLATE ------------------------------ */

async function ambilRujukan(nama) {
  const r = RUJUKAN[nama];
  if (!r) return [];
  const { data } = await supabaseAdmin.from(nama).select(r.kolom).limit(5000);
  return data || [];
}

const PETUNJUK_KOLOM = (k, katalog, adaDiPaket, tabel) => {
  if (bolehKosong(tabel, k.nama)) return "Kosongkan = diisi otomatis";
  if (k.nama === "id") return "Kunci baris: isi bebas (mis. PK1, AG1) untuk dirujuk sheet lain. Kosongkan bila tidak perlu.";
  if (k.relasi) {
    const t = k.relasi.tabel;
    if (k.relasi.kolom !== "id") return `Isi ${k.relasi.kolom} dari ${t}`;
    if (adaDiPaket.has(t)) return `Isi Kunci dari sheet ${t}`;
    if (RUJUKAN[t]) return `Pilih dari daftar ${t}`;
    return `Kode ${t}`;
  }
  if (k.pilihan?.length) return `Pilih: ${k.pilihan.join(" / ")}`;
  if (/^date$/.test(k.tipe)) return "Tanggal (dd/mm/yyyy)";
  if (/^timestamp/.test(k.tipe)) return "Tanggal dan jam";
  if (/^(int|numeric|float)/.test(k.tipe)) return "Angka";
  if (k.tipe === "bool") return "Ya / Tidak";
  if (/^json/.test(k.tipe) || k.tipe.startsWith("_")) return "Daftar/JSON";
  return "";
};

/** Template Excel untuk satu paket: satu sheet per tabel, baris 1 nama kolom, baris 2 petunjuk, isi mulai baris 3. */
export async function buatTemplate(paketId, { denganData = false } = {}) {
  const paket = PAKET.find((p) => p.id === paketId);
  if (!paket) throw new Error("Jenis data tidak dikenal.");
  const katalog = await ambilKatalog();
  const tabel = paket.tabel.map((n) => katalog.find((t) => t.nama === n)).filter(Boolean).sort((a, b) => a.urutan - b.urutan);
  const adaDiPaket = new Set(tabel.map((t) => t.nama));

  const wb = new ExcelJS.Workbook();
  wb.creator = "JOSJIS";
  const petunjuk = wb.addWorksheet("Petunjuk");
  const ref = wb.addWorksheet("Daftar Pilihan", { state: "veryHidden" });
  const meta = wb.addWorksheet("_josjis", { state: "hidden" });
  meta.addRow(["sheet", "tabel", "baris_mulai"]);

  // daftar pilihan untuk dropdown
  let kolRef = 1;
  const rentang = {};
  const tambahDaftar = (kunci, nilai) => {
    if (rentang[kunci] || !nilai.length) return rentang[kunci];
    const huruf = ref.getColumn(kolRef).letter;
    ref.getCell(1, kolRef).value = kunci;
    nilai.forEach((v, i) => (ref.getCell(i + 2, kolRef).value = v));
    rentang[kunci] = `'Daftar Pilihan'!$${huruf}$2:$${huruf}$${nilai.length + 1}`;
    kolRef += 1;
    return rentang[kunci];
  };
  for (const nama of Object.keys(RUJUKAN)) {
    if (adaDiPaket.has(nama)) continue;
    const pakai = tabel.some((t) => t.kolom.some((k) => k.relasi?.tabel === nama && k.relasi.kolom === "id"));
    if (!pakai) continue;
    const rows = await ambilRujukan(nama);
    tambahDaftar(`ref:${nama}`, [...new Set(rows.map(RUJUKAN[nama].label).filter(Boolean))].sort());
  }

  const dipakai = new Set(["Petunjuk", "Daftar Pilihan", "_josjis"]);
  for (const t of tabel) {
    const kolom = t.kolom.filter((k) => !k.otomatis && !KOLOM_SISTEM.test(k.nama));
    const ws = wb.addWorksheet(namaSheet(t.nama, dipakai), { views: [{ state: "frozen", ySplit: 2 }] });
    meta.addRow([ws.name, t.nama, 3]);
    ws.addRow(kolom.map((k) => k.nama));
    ws.addRow(kolom.map((k) => PETUNJUK_KOLOM(k, katalog, adaDiPaket, t.nama)));
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    kolom.forEach((k, i) => {
      const c = h.getCell(i + 1);
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: k.wajib && !bolehKosong(t.nama, k.nama) ? "FFB91C1C" : "FF14234B" } };
      ws.getColumn(i + 1).width = Math.min(36, Math.max(12, k.nama.length + 4));
    });
    ws.getRow(2).font = { italic: true, size: 9, color: { argb: "FF6B7280" } };
    ws.getRow(2).alignment = { wrapText: true, vertical: "top" };
    ws.getRow(2).height = 42;

    // dropdown untuk kolom pilihan dan rujukan, 500 baris
    kolom.forEach((k, i) => {
      let daftar = null;
      if (k.pilihan?.length) daftar = tambahDaftar(`pilihan:${t.nama}.${k.nama}`, k.pilihan);
      else if (k.relasi?.kolom === "id" && !adaDiPaket.has(k.relasi.tabel) && rentang[`ref:${k.relasi.tabel}`]) daftar = rentang[`ref:${k.relasi.tabel}`];
      else if (k.tipe === "bool") daftar = tambahDaftar("bool", ["Ya", "Tidak"]);
      if (!daftar) return;
      const huruf = ws.getColumn(i + 1).letter;
      for (let r = 3; r <= 502; r += 1) {
        ws.getCell(`${huruf}${r}`).dataValidation = { type: "list", allowBlank: true, formulae: [daftar], showErrorMessage: !k.relasi, error: "Pilih dari daftar." };
      }
    });

    if (denganData) {
      const baris = await ambilSemuaBaris(t.nama, t.kunci);
      for (const r of baris) ws.addRow(kolom.map((k) => nilaiSel(r[k.nama])));
    }
  }

  petunjuk.getColumn(1).width = 110;
  [
    [`Template ${paket.nama} – JOSJIS`, { bold: true, size: 14 }],
    [paket.keterangan],
    [""],
    ["Cara mengisi:", { bold: true }],
    ["1. Isi tiap sheet mulai baris ke-3. Baris 1 nama kolom (jangan diubah), baris 2 petunjuk."],
    ["2. Kolom berwarna merah wajib diisi."],
    ["3. Kolom id: isi kunci bebas, misalnya PK1, PK2. Sheet lain merujuk kunci ini (mis. kolom pk_id diisi PK1)."],
    ["4. Kolom unit, MKS, notaris, asuradur cukup dipilih dari daftar (nama atau kode), tidak perlu kode acak."],
    ["5. Tanggal boleh format Excel biasa. Angka tanpa titik ribuan."],
    ["6. Unggah file ini di menu Template & Import. Tekan Periksa dulu, baru Simpan."],
    ["7. Baris yang id-nya sudah ada di JOSJIS akan diperbarui, yang belum ada akan ditambahkan."],
  ].forEach(([teks, font]) => {
    const row = petunjuk.addRow([teks]);
    if (font) row.font = font;
  });

  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), namaFile: `Template ${paket.nama} JOSJIS.xlsx` };
}

/* ------------------------------- IMPORT ------------------------------- */

function ubahNilai(v, k, dariJson = false) {
  if (v === undefined || v === null) return null;
  if (dariJson) {
    // salinan JSON dari backup sudah bertipe benar; cukup rapikan teks kosong
    return v === "" ? null : v;
  }
  if (typeof v === "object" && !(v instanceof Date)) {
    if (v.richText) v = v.richText.map((x) => x.text).join("");
    else if (v.text !== undefined) v = v.text;
    else if (v.result !== undefined) v = v.result;
    else if (v.hyperlink) v = v.text || v.hyperlink;
  }
  if (typeof v === "string") {
    v = v.trim();
    if (v === "") return null;
  }
  const t = k.tipe;
  if (/^(int2|int4|int8|numeric|float4|float8)$/.test(t)) {
    if (typeof v === "number") return v;
    const s = String(v).replace(/\s/g, "");
    const angka = Number(/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(",", "."));
    if (Number.isNaN(angka)) throw new Error(`"${v}" bukan angka`);
    return angka;
  }
  if (t === "bool") {
    if (typeof v === "boolean") return v;
    const s = norm(v);
    if (["ya", "y", "true", "1", "iya", "sudah"].includes(s)) return true;
    if (["tidak", "t", "false", "0", "no", "belum"].includes(s)) return false;
    throw new Error(`"${v}" bukan Ya/Tidak`);
  }
  if (t === "date") {
    if (v instanceof Date) return new Date(v.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
    if (typeof v === "number") return new Date(Math.round((v - 25569) * 86400 * 1000)).toISOString().slice(0, 10);
    const s = String(v);
    const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    throw new Error(`"${v}" bukan tanggal`);
  }
  if (/^timestamp/.test(t)) {
    if (v instanceof Date) return v.toISOString();
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) throw new Error(`"${v}" bukan tanggal/jam`);
    return d.toISOString();
  }
  if (/^json/.test(t) || t.startsWith("_")) {
    if (typeof v !== "string") return v;
    try {
      return JSON.parse(v);
    } catch {
      if (t.startsWith("_")) return v.split(/[,;]\s*/).filter(Boolean);
      return v;
    }
  }
  return typeof v === "string" ? v : v instanceof Date ? v.toISOString() : String(v);
}

/** Baca file unggahan (ZIP backup atau Excel template/backup) menjadi { tabel: [baris mentah] }. */
export async function bacaBerkas(buffer, namaFile) {
  const hasil = {};
  const dariWorkbook = async (buf) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const meta = wb.getWorksheet("_josjis");
    const peta = {};
    if (meta) {
      meta.eachRow((row, i) => {
        if (i === 1) return;
        peta[String(row.getCell(1).value)] = { tabel: String(row.getCell(2).value), mulai: Number(row.getCell(3).value) || 2 };
      });
    }
    wb.eachSheet((ws) => {
      const info = peta[ws.name] || (meta ? null : { tabel: ws.name, mulai: 2 });
      if (!info || ["Petunjuk", "Daftar Pilihan", "_josjis"].includes(ws.name)) return;
      const kepala = [];
      ws.getRow(1).eachCell({ includeEmpty: false }, (c, i) => (kepala[i] = String(c.value ?? "").trim()));
      const baris = [];
      ws.eachRow({ includeEmpty: false }, (row, n) => {
        if (n < info.mulai) return;
        const obj = {};
        let isi = false;
        kepala.forEach((k, i) => {
          if (!k) return;
          const v = row.getCell(i).value;
          if (v !== null && v !== undefined && v !== "") isi = true;
          obj[k] = v;
        });
        if (isi) baris.push({ ...obj, __baris: n });
      });
      hasil[info.tabel] = (hasil[info.tabel] || []).concat(baris);
    });
  };

  if (/\.zip$/i.test(namaFile)) {
    const zip = await JSZip.loadAsync(buffer);
    const json = Object.keys(zip.files).filter((f) => /^json\/[^/]+\.json$/.test(f));
    if (json.length) {
      for (const f of json) hasil[f.replace(/^json\/|\.json$/g, "")] = JSON.parse(await zip.files[f].async("string"));
      return { tabel: hasil, dariBackup: true, dariJson: true };
    }
    for (const f of Object.keys(zip.files).filter((x) => /\.xlsx$/i.test(x))) await dariWorkbook(await zip.files[f].async("nodebuffer"));
    return { tabel: hasil, dariBackup: true };
  }
  await dariWorkbook(buffer);
  return { tabel: hasil, dariBackup: false };
}

/**
 * Periksa dan (bila simpan=true) simpan data ke database.
 * Baris dengan id yang sudah ada diperbarui; id baru ditambahkan. Tidak ada data yang dihapus.
 * db: klien Supabase atas nama Admin yang sedang login, supaya aturan akses dan Audit Log berlaku seperti biasa.
 */
export async function imporData(dataTabel, { simpan = false, dariBackup = false, dariJson = false, db = supabaseAdmin } = {}) {
  const katalog = await ambilKatalog();
  const nama = Object.keys(dataTabel).filter((n) => !TABEL_KECUALI.includes(n));
  const tidakDikenal = nama.filter((n) => !katalog.some((t) => t.nama === n));
  const tabel = katalog.filter((t) => nama.includes(t.nama)).sort((a, b) => a.urutan - b.urutan);

  // kunci sementara (PK1, AG1) -> uuid baru
  const petaKunci = {};
  for (const t of tabel) {
    const pk = t.kunci?.length === 1 ? t.kolom.find((k) => k.nama === t.kunci[0]) : null;
    if (!pk || pk.tipe !== "uuid") continue;
    petaKunci[t.nama] = {};
    for (const r of dataTabel[t.nama]) {
      const v = r[pk.nama] === null || r[pk.nama] === undefined ? "" : String(r[pk.nama]?.text ?? r[pk.nama]).trim();
      if (v && !POLA_UUID.test(v)) petaKunci[t.nama][v] ??= randomUUID();
    }
  }

  // rujukan nama/kode -> id untuk tabel di luar file
  const rujukan = {};
  const butuh = new Set();
  for (const t of tabel) for (const k of t.kolom) if (k.relasi?.kolom === "id" && RUJUKAN[k.relasi.tabel]) butuh.add(k.relasi.tabel);
  for (const n of butuh) {
    rujukan[n] = new Map();
    for (const r of await ambilRujukan(n)) for (const kunci of RUJUKAN[n].kunci(r)) if (kunci) rujukan[n].set(norm(kunci), r.id);
  }

  const laporan = [];
  for (const t of tabel) {
    const kolomPeta = Object.fromEntries(t.kolom.map((k) => [k.nama, k]));
    const pk = t.kunci?.[0];
    const masalah = [];
    const siap = [];
    for (const mentah of dataTabel[t.nama]) {
      const baris = mentah.__baris;
      const r = {};
      let salah = false;
      for (const [kol, nilai] of Object.entries(mentah)) {
        const k = kolomPeta[kol];
        if (!k || kol === "__baris" || k.otomatis) continue;
        try {
          let v = ubahNilai(nilai, k, dariJson);
          if (k.relasi && v !== null && k.relasi.kolom === "id" && typeof v === "string" && !POLA_UUID.test(v)) {
            const dariFile = petaKunci[k.relasi.tabel]?.[v];
            const dariDb = rujukan[k.relasi.tabel]?.get(norm(v));
            if (dariFile) v = dariFile;
            else if (dariDb) v = dariDb;
            else throw new Error(`"${v}" tidak ditemukan di ${k.relasi.tabel}`);
          }
          if (kol === pk && typeof v === "string" && petaKunci[t.nama]?.[v]) v = petaKunci[t.nama][v];
          if (k.pilihan?.length && v !== null && !k.pilihan.includes(v)) {
            const cocok = k.pilihan.find((p) => norm(p) === norm(v));
            if (cocok) v = cocok;
            else throw new Error(`"${v}" bukan pilihan (${k.pilihan.join("/")})`);
          }
          if (v !== null || dariBackup) r[kol] = v;
        } catch (err) {
          salah = true;
          if (masalah.length < 50) masalah.push(`${baris ? `Baris ${baris}, ` : ""}${kol}: ${err.message}`);
        }
      }
      if (pk && !r[pk] && kolomPeta[pk]?.tipe === "uuid") r[pk] = randomUUID();
      if (!dariBackup) {
        for (const k of t.kolom) {
          if (k.wajib && !bolehKosong(t.nama, k.nama) && (r[k.nama] === undefined || r[k.nama] === null)) {
            salah = true;
            if (masalah.length < 50) masalah.push(`${baris ? `Baris ${baris}, ` : ""}${k.nama} wajib diisi`);
          }
        }
      }
      if (!salah) siap.push(r);
    }

    const lap = { tabel: t.nama, jumlah: dataTabel[t.nama].length, siap: siap.length, masalah, tersimpan: 0 };
    if (simpan && siap.length) {
      const konflik = (t.kunci || ["id"]).join(",");
      for (let i = 0; i < siap.length; i += 500) {
        const potong = siap.slice(i, i + 500);
        const { error } = await db.from(t.nama).upsert(potong, { onConflict: konflik, defaultToNull: false });
        if (error) {
          lap.masalah.push(`Gagal menyimpan baris ${i + 1}-${i + potong.length}: ${error.message}`);
          break;
        }
        lap.tersimpan += potong.length;
      }
    }
    laporan.push(lap);
  }

  return {
    laporan,
    tidakDikenal,
    dilewati: Object.keys(dataTabel).filter((n) => TABEL_KECUALI.includes(n)),
    totalSiap: laporan.reduce((n, l) => n + l.siap, 0),
    totalMasalah: laporan.reduce((n, l) => n + l.masalah.length, 0),
    totalTersimpan: laporan.reduce((n, l) => n + l.tersimpan, 0),
  };
}
