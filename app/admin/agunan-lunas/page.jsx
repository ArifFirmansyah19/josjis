"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { ambilIdentitas } from "@/lib/identitas";
import { useUnit } from "@/components/UnitContext";
import {
  Archive,
  ArrowRightLeft,
  AlertCircle,
  ChevronRight,
  FileSpreadsheet,
  History,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
  Download,
  MessageCircle,
  ClipboardList,
  Table2,
  CheckCircle2,
  FileDown,
} from "lucide-react";
import { useCariUrl } from "@/lib/cari-url";
import { LapisKembali } from "@/lib/kembali";
import PindahAgunanKePk, {
  DaftarAgunanPerShm,
} from "@/components/agunan-lunas/PindahAgunanKePk";
import {
  AgunanEditor,
  AlamatDebitur,
  AlamatPasangan,
  HakTanggunganEditor,
  PihakLainEditor,
} from "@/components/agunan-lunas/RincianForm";
import {
  adaFormatLengkap,
  bacaFormatLengkap,
  buatExcelAgunanLunas,
  formDariRecord,
  SHEET_DEBITUR,
} from "@/components/agunan-lunas/excelRincian";
import {
  HUBUNGAN_PIHAK,
  SUMBER,
  alamatEfektif,
  daftarRinci,
  kapital,
  kapitalLive,
  normAgunan,
  normAlamat,
  siapSimpanAgunan,
  siapSimpanAlamat,
  teksAgunan,
  teksAlamat,
  teksPeran,
} from "@/components/agunan-lunas/rincian";
import {
  buatLaporanBulanan,
  namaFileLaporanBulanan,
} from "@/components/agunan-lunas/laporanBulanan";
import { cariUnit, daftarUnit, gabungLabelUnit, labelUnit, namaPendekUnit, namaUnitSurat, unitDariTeks } from "@/lib/unit";

// pustaka Excel baru dimuat saat ekspor/impor dipakai
let XLSX;
async function muatXlsx() {
  XLSX ??= await import("xlsx");
}

const BLANK_MKS_VALUE = "__BLANK_MKS__";

const STATUS_PINJAMAN_OPTIONS = [
  { value: "PAID_OFF", label: "Lunas" },
  { value: "OUTSTANDING", label: "Belum Lunas" },
];

const EMPTY_FORM = {
  nama_debitur: "",
  jaminan_utama: "",
  moral_obligasi: "",
  nama_mks: "",
  nomor_pk: "",
  nomor_rekening_pinjaman: "",
  nik_debitur: "",
  nama_pasangan: "",
  nik_pasangan: "",
  nomor_bast: "",
  jenis_pinjaman: "",
  limit_pinjaman: "",
  status_pinjaman: "PAID_OFF",
  keterangan_warning: "",
  bundel_agunan: "",
  pihak_lain: [],
  pengambil_agunan: [],
  alamat_debitur: null,
  alamat_pasangan: null,
  agunan_rinci: [],
  ada_ht: false,
};
const INPUT =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-800 outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-100";
const LABEL = "mb-1.5 block text-xs font-semibold text-slate-600";

function normalizeStatusPinjaman(value) {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  if (normalized === "OUTSTANDING") return "OUTSTANDING";
  if (normalized === "PAID_OFF") return "PAID_OFF";
  return "PAID_OFF";
}

function formatStatusPinjaman(value) {
  return normalizeStatusPinjaman(value) === "OUTSTANDING"
    ? "Belum Lunas"
    : "Lunas";
}

function isBlankMks(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

function matchesMksFilter(item, mksFilter) {
  if (!mksFilter) return false;
  if (mksFilter === BLANK_MKS_VALUE) {
    return isBlankMks(item?.nama_mks);
  }
  return String(item?.nama_mks || "").trim() === String(mksFilter).trim();
}

function getMksDisplayLabel(mksFilter) {
  if (mksFilter === BLANK_MKS_VALUE) return "Tanpa MKS (Blank)";
  return String(mksFilter || "").trim() || "Tanpa MKS (Blank)";
}

function compareNomorUrutDesc(a, b) {
  const aNo = Number(a?.nomor_urut);
  const bNo = Number(b?.nomor_urut);
  const aValid = Number.isFinite(aNo);
  const bValid = Number.isFinite(bNo);
  if (aValid && bValid && aNo !== bNo) return bNo - aNo;
  if (aValid !== bValid) return aValid ? -1 : 1;
  return String(a?.nama_debitur || "").localeCompare(
    String(b?.nama_debitur || ""),
    "id",
  );
}

function formatJaminanDanMoral(item) {
  const jaminan = String(item?.jaminan_utama || "").trim();
  const moral = String(item?.moral_obligasi || "").trim();
  const parts = [];

  if (jaminan) {
    parts.push(`${jaminan} (utama)`);
  }
  if (moral) {
    parts.push(`Mor: ${moral}`);
  }

  return parts.length ? parts.join(" / ") : "-";
}

/* ============================================================
 * KONSTANTA & HELPER DATA (akses langsung ke Supabase, tanpa API route)
 * ============================================================ */
// Halaman BAST Penyerahan Agunan (ubah jika alamat halamannya berbeda)
const BAST_PAGE_PATH = "/admin/bast-agunan-lunas";
const DRAFT_PAGE_PATH = "/admin/penyerahan-agunan-lunas/draft";
const PAGE_SIZE = 24;
const IMPORT_CHUNK = 200;
const MAX_IMPORT_ROWS = 2000;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
// Unit dari Master Data > Unit (lihat lib/unit.js)
const kodeUnits = () => daftarUnit().map((u) => u.value);
const UNIT_LABEL = new Proxy({}, { get: (_, kode) => labelUnit(kode) });

const ROW_SELECT =
  "id, nomor_urut, unit_id, unit_excel, nama_debitur, jaminan_utama, moral_obligasi, nama_mks, nomor_pk, nomor_rekening_pinjaman, nik_debitur, nama_pasangan, nik_pasangan, nomor_bast, jenis_pinjaman, limit_pinjaman, status_pinjaman, keterangan_warning, bundel_agunan, sumber_input, created_at, updated_at, alamat_debitur, alamat_pasangan, agunan_rinci, ada_ht, pihak_lain:agunan_lunas_pihak_lain(nama, nik, hubungan, alamat, created_at), pengambil_agunan:agunan_lunas_pengambil(nama, nik, created_at)";

function sortChildren(list) {
  return [...(list || [])]
    .sort((a, b) =>
      String(a.created_at || "").localeCompare(String(b.created_at || "")),
    )
    .map((p) => ({
      nama: p.nama || "",
      nik: p.nik || "",
      ...(p.hubungan !== undefined ? { hubungan: p.hubungan || "" } : {}),
      ...(p.alamat !== undefined ? { alamat: p.alamat || null } : {}),
    }));
}

function normalizeRow(row) {
  return {
    ...row,
    pihak_lain: sortChildren(row.pihak_lain),
    pengambil_agunan: sortChildren(row.pengambil_agunan),
  };
}

/** Ubah error Supabase/jaringan jadi pesan yang mudah dipahami. */
function friendlyError(err, fallback) {
  const code = err?.code;
  const message = String(err?.message || "");
  if (code === "23505") return "Data yang sama sudah ada di database.";
  if (code === "23503")
    return "Data tidak bisa dihapus karena sudah dipakai pada dokumen BAST / penyerahan agunan.";
  if (code === "42501" || /row-level security|permission denied/i.test(message))
    return "Anda tidak punya izin untuk aksi ini. Hanya Admin yang boleh mengubah data.";
  if (/failed to fetch|networkerror|load failed/i.test(message))
    return "Koneksi terputus. Periksa internet Anda lalu coba lagi.";
  return message || fallback;
}

/** Ambil semua baris (Supabase membatasi 1000 baris per request). */
async function fetchAllPages(buildQuery, size = 1000) {
  const all = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await buildQuery().range(from, from + size - 1);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < size) break;
  }
  return all;
}

function cleanText(value) {
  const text = String(value ?? "").trim();
  return text || null;
}

function parseBundel(value) {
  const text = String(value ?? "").trim();
  if (!text) return { value: null };
  const number = Number(text);
  if (!Number.isInteger(number) || number < 1 || number > 10)
    return { error: "Bundel harus berupa angka 1 sampai 10." };
  return { value: number };
}

function parseLimit(value) {
  const text = String(value ?? "")
    .trim()
    .replace(/\s/g, "");
  if (!text) return { value: null };
  const number = Number(text.replace(",", "."));
  if (!Number.isFinite(number) || number < 0)
    return { error: "Limit pinjaman harus berupa angka (dalam juta)." };
  return { value: number };
}

function parseJenis(value) {
  const text = String(value ?? "")
    .trim()
    .toUpperCase();
  if (!text) return { value: null };
  if (text !== "KUR" && text !== "KUM")
    return { error: "Jenis pinjaman harus KUR atau KUM." };
  return { value: text };
}

/** Bentuk payload tabel agunan_lunas_data dari form / baris Excel. */
function buildPayload(form, { unitCode, unitId }) {
  const nama = String(form.nama_debitur ?? "").trim();
  if (!nama) return { error: "Nama debitur wajib diisi." };
  if (!unitId) return { error: "Unit belum terdaftar di database." };
  const bundel = parseBundel(form.bundel_agunan);
  if (bundel.error) return { error: bundel.error };
  const limit = parseLimit(form.limit_pinjaman);
  if (limit.error) return { error: limit.error };
  const jenis = parseJenis(form.jenis_pinjaman);
  if (jenis.error) return { error: jenis.error };
  const adaHt = Boolean(form.ada_ht);
  const rinci = siapSimpanAgunan(form.agunan_rinci, adaHt);
  const teksUtama = teksPeran(rinci, "UTAMA");
  const teksMoral = teksPeran(rinci, "MORAL");
  return {
    payload: {
      unit_id: unitId,
      unit_excel: unitCode,
      nama_debitur: kapital(nama),
      // teks jaminan mengikuti rincian bila rincian diisi
      jaminan_utama: teksUtama || cleanText(form.jaminan_utama),
      moral_obligasi: teksMoral || cleanText(form.moral_obligasi),
      agunan_rinci: rinci,
      ada_ht: adaHt && rinci.some((a) => a.ht),
      alamat_debitur: siapSimpanAlamat(form.alamat_debitur, { bolehSumber: false }),
      alamat_pasangan: String(form.nama_pasangan ?? "").trim()
        ? siapSimpanAlamat(form.alamat_pasangan ?? { sumber: SUMBER.DEBITUR })
        : null,
      nama_mks: cleanText(form.nama_mks),
      nomor_pk: cleanText(form.nomor_pk),
      nomor_rekening_pinjaman: cleanText(form.nomor_rekening_pinjaman),
      nik_debitur: cleanText(form.nik_debitur),
      nama_pasangan: cleanText(kapital(form.nama_pasangan)),
      nik_pasangan: cleanText(form.nik_pasangan),
      nomor_bast: cleanText(form.nomor_bast),
      jenis_pinjaman: jenis.value,
      limit_pinjaman: limit.value,
      status_pinjaman: normalizeStatusPinjaman(form.status_pinjaman),
      keterangan_warning: cleanText(form.keterangan_warning),
      bundel_agunan: bundel.value,
    },
  };
}

function childRows(people, parentId) {
  const base = Date.now();
  return (people || []).map((person, index) => ({
    agunan_lunas_id: parentId,
    nama: kapital(person.nama),
    nik: cleanText(person.nik),
    ...(person.hubungan !== undefined || person.alamat !== undefined
      ? {
          hubungan: cleanText(kapital(person.hubungan)),
          alamat: siapSimpanAlamat(person.alamat),
        }
      : {}),
    created_at: new Date(base + index).toISOString(),
  }));
}

/**
 * Tambah banyak baris sekaligus (1 request untuk data utama).
 * nomor_urut dibuat otomatis oleh database (identity), jadi tidak dikirim dari sini.
 * Jika tabel anak gagal, baris yang baru dibuat dibatalkan agar tidak ada data setengah jadi.
 */
async function insertAgunanRows(entries, { userId, batchId, source }) {
  const dataRows = entries.map((entry) => ({
    ...entry.payload,
    sumber_input: source,
    import_batch_id: batchId || null,
    created_by: userId,
    updated_by: userId,
  }));
  const { data, error } = await supabase
    .from("agunan_lunas_data")
    .insert(dataRows)
    .select("id, nama_debitur");
  if (error) throw error;
  const created = data || [];
  const rollback = () =>
    supabase
      .from("agunan_lunas_data")
      .delete()
      .in(
        "id",
        created.map((row) => row.id),
      );
  // Hasil insert berurutan sama dengan input; pastikan sebelum menempelkan data anak.
  const aligned =
    created.length === entries.length &&
    created.every(
      (row, index) => row.nama_debitur === entries[index].payload.nama_debitur,
    );
  if (!aligned) {
    await rollback();
    throw new Error(
      "Urutan hasil simpan tidak cocok. Impor dibatalkan, silakan coba lagi.",
    );
  }
  const pihak = [];
  const pengambil = [];
  entries.forEach((entry, index) => {
    const id = created[index].id;
    pihak.push(...childRows(entry.pihak_lain, id));
    pengambil.push(...childRows(entry.pengambil_agunan, id));
  });
  try {
    if (pihak.length) {
      const res = await supabase.from("agunan_lunas_pihak_lain").insert(pihak);
      if (res.error) throw res.error;
    }
    if (pengambil.length) {
      const res = await supabase
        .from("agunan_lunas_pengambil")
        .insert(pengambil);
      if (res.error) throw res.error;
    }
  } catch (err) {
    await rollback();
    throw err;
  }
  return created.map((row) => row.id);
}

async function replaceChildren(table, parentId, next, previous) {
  const signature = (list) =>
    JSON.stringify(
      (list || []).map((p) => [
        kapital(p.nama),
        p.nik || "",
        kapital(p.hubungan || ""),
        JSON.stringify(p.alamat === undefined ? null : siapSimpanAlamat(p.alamat)),
      ]),
    );
  if (signature(next) === signature(previous)) return;
  const removed = await supabase
    .from(table)
    .delete()
    .eq("agunan_lunas_id", parentId);
  if (removed.error) throw removed.error;
  if (!next.length) return;
  const inserted = await supabase.from(table).insert(childRows(next, parentId));
  if (inserted.error) {
    if (previous?.length)
      await supabase.from(table).insert(childRows(previous, parentId));
    throw inserted.error;
  }
}

async function updateAgunanRow(item, payload, pihak, pengambil, userId) {
  const { data, error } = await supabase
    .from("agunan_lunas_data")
    .update({
      ...payload,
      updated_by: userId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", item.id)
    .select("id");
  if (error) throw error;
  if (!data?.length)
    throw new Error(
      "Data tidak ditemukan atau Anda tidak punya izin untuk mengubahnya.",
    );
  await replaceChildren(
    "agunan_lunas_pihak_lain",
    item.id,
    pihak,
    item.pihak_lain,
  );
  await replaceChildren(
    "agunan_lunas_pengambil",
    item.id,
    pengambil,
    item.pengambil_agunan,
  );
}

/* ============================================================
 * EXCEL: kolom template, pembaca, dan penulis sheet yang rapi
 * ============================================================ */
function normalizeHeader(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const IMPORT_FIELDS = [
  ["unit", (n) => n.startsWith("unit")],
  [
    "nama_debitur",
    (n) => n === "nama" || n === "debitur" || n.startsWith("namadebitur"),
  ],
  ["nomor_rekening_pinjaman", (n) => n.includes("rekening")],
  ["status_pinjaman", (n) => n.startsWith("status")],
  ["jaminan_utama", (n) => n.startsWith("jaminan")],
  ["moral_obligasi", (n) => n.startsWith("moral")],
  ["nama_mks", (n) => n === "mks" || n.startsWith("namamks")],
  ["bundel_agunan", (n) => n.startsWith("bundel")],
  ["nomor_pk", (n) => n === "nomorpk" || n === "nopk" || n === "pk"],
  ["nik_debitur", (n) => n.startsWith("nikdebitur")],
  ["nama_pasangan", (n) => n.startsWith("namapasangan")],
  ["nik_pasangan", (n) => n.startsWith("nikpasangan")],
  ["nomor_bast", (n) => n === "nomorbast" || n === "nobast"],
  ["jenis_pinjaman", (n) => n.startsWith("jenispinjaman")],
  ["limit_pinjaman", (n) => n.startsWith("limit")],
  ["keterangan_warning", (n) => n.startsWith("keterangan") || n === "warning"],
  ["pihak_lain", (n) => n.startsWith("pihaklain")],
  [
    "pengambil_agunan",
    (n) => n.startsWith("pengambil") || n.startsWith("namayangbisamengambil"),
  ],
];

function detectHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i += 1) {
    const map = {};
    (rows[i] || []).forEach((cell, col) => {
      const key = normalizeHeader(cell);
      if (!key) return;
      for (const [field, test] of IMPORT_FIELDS) {
        if (map[field] === undefined && test(key)) {
          map[field] = col;
          break;
        }
      }
    });
    if (map.nama_debitur !== undefined) return { headerRow: i, map };
  }
  return null;
}

function parseUnitCell(value, fallback) {
  const raw = String(value ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  if (!raw) return { unit: fallback };
  const u = cariUnit(value) || unitDariTeks(value);
  if (u) return { unit: u.value };
  return { error: `Unit "${value}" tidak dikenali. Isi salah satu: ${kodeUnits().join(", ")}.` };
}

function parseStatusCell(value) {
  const raw = String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  if (!raw || raw === "lunas" || raw === "paidoff")
    return { status: "PAID_OFF" };
  if (raw === "belumlunas" || raw === "outstanding")
    return { status: "OUTSTANDING" };
  return {
    error: `Status "${value}" tidak dikenali. Isi Lunas atau Belum Lunas.`,
  };
}

function parsePeopleCell(value) {
  return String(value ?? "")
    .split(/[;\n]/)
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .map((chunk) => {
      const [nama, ...rest] = chunk.split("|");
      return { nama: nama.trim(), nik: rest.join("|").trim() };
    })
    .filter((person) => person.nama);
}

function dedupeKey(unit, rekening, nama) {
  const rek = String(rekening ?? "").trim();
  if (rek) return `${unit}|R|${rek}`;
  return `${unit}|N|${String(nama ?? "")
    .trim()
    .toLowerCase()}`;
}

/** Baris format lama (1 sheet) -> entri impor. */
function entriFormatLama(rows, detected, rowOffset) {
  const { headerRow, map } = detected;
  const get = (row, key) =>
    map[key] === undefined ? "" : String(row[map[key]] ?? "").trim();
  const entries = [];
  for (let i = headerRow + 1; i < rows.length; i += 1) {
    const row = rows[i] || [];
    if (row.every((cell) => String(cell ?? "").trim() === "")) continue;
    entries.push({
      rowNo: rowOffset + i + 1,
      unitRaw: get(row, "unit"),
      statusRaw: get(row, "status_pinjaman"),
      form: {
        nama_debitur: get(row, "nama_debitur"),
        nomor_rekening_pinjaman: get(row, "nomor_rekening_pinjaman"),
        jaminan_utama: get(row, "jaminan_utama"),
        moral_obligasi: get(row, "moral_obligasi"),
        nama_mks: get(row, "nama_mks"),
        bundel_agunan: get(row, "bundel_agunan"),
        nomor_pk: get(row, "nomor_pk"),
        nik_debitur: get(row, "nik_debitur"),
        nama_pasangan: get(row, "nama_pasangan"),
        nik_pasangan: get(row, "nik_pasangan"),
        nomor_bast: get(row, "nomor_bast"),
        jenis_pinjaman: get(row, "jenis_pinjaman"),
        limit_pinjaman: get(row, "limit_pinjaman"),
        keterangan_warning: get(row, "keterangan_warning"),
      },
      pihak_lain: parsePeopleCell(get(row, "pihak_lain")),
      pengambil_agunan: parsePeopleCell(get(row, "pengambil_agunan")),
      punyaRincian: false,
      punyaPihak: map.pihak_lain !== undefined && Boolean(get(row, "pihak_lain")),
    });
  }
  return entries;
}

/** Record format lengkap (3 sheet) -> entri impor. */
function entriFormatLengkap(records) {
  return records.map((rec) => {
    const form = formDariRecord(rec);
    const errorsExtra = [];
    if (rec.gagal) errorsExtra.push("Ada baris agunan / pihak lain yang bermasalah (lihat catatan).");
    if (form.sumberPasanganSalah)
      errorsExtra.push(`Pilihan Alamat Pasangan "${form.sumberPasanganSalah}" tidak dikenali.`);
    if (form.adaHtSalah) errorsExtra.push(`Ada HT "${form.adaHtSalah}" tidak dikenali. Pilih Ya atau Tidak.`);
    if (form.ada_ht && rec.agunan.length && !rec.agunan.some((a) => a.ht))
      errorsExtra.push('Ada HT = Ya, tetapi tidak ada agunan dengan "Masuk HT = Ya" di sheet Agunan.');
    const catatan = [];
    if (form.ada_ht && !rec.agunan.length)
      catatan.push('Ada HT = Ya, tetapi belum ada baris agunan di sheet Agunan. Data HT belum tersimpan.');
    const d = rec.data;
    const alamatDiisi = ["deb_jalan", "deb_rt", "deb_rw", "deb_desa", "deb_kecamatan", "deb_kabupaten"].some((k) =>
      String(d[k] || "").trim(),
    );
    const pasDiisi =
      String(d.pas_sumber || "").trim() ||
      ["pas_jalan", "pas_rt", "pas_rw", "pas_desa", "pas_kecamatan", "pas_kabupaten"].some((k) => String(d[k] || "").trim());
    return {
      rowNo: `${SHEET_DEBITUR} ${rec.rowNo}`,
      unitRaw: d.unit,
      statusRaw: d.status_pinjaman,
      form,
      errorsExtra,
      catatan,
      pihak_lain: rec.pihak,
      pengambil_agunan: parsePeopleCell(d.pengambil_agunan),
      punyaRincian: rec.agunan.length > 0,
      punyaHt: String(d.ada_ht || "").trim() !== "",
      punyaAlamatDebitur: Boolean(alamatDiisi),
      punyaAlamatPasangan: Boolean(pasDiisi),
      punyaPihak: rec.pihak.length > 0,
      punyaPengambil: Boolean(String(d.pengambil_agunan || "").trim()),
    };
  });
}

/** Periksa entri impor -> { valid (baru), updates (sudah ada), errors, counts }. Tidak menyentuh database. */
function validasiImport(entries, { defaultUnit, existingKeys, extraErrors = [] }) {
  const valid = [];
  const updates = [];
  const errors = extraErrors.filter((e) => !e.info);
  const catatan = extraErrors.filter((e) => e.info);
  const seen = new Map();

  for (const entry of entries) {
    const rowNo = entry.rowNo;
    const fail = (pesan) => errors.push({ baris: rowNo, pesan });
    const nama = String(entry.form.nama_debitur || "").trim();
    if (!nama) {
      fail("Nama debitur kosong.");
      continue;
    }
    if (entry.errorsExtra?.length) {
      entry.errorsExtra.forEach(fail);
      continue;
    }
    const unit = parseUnitCell(entry.unitRaw, defaultUnit);
    if (unit.error) {
      fail(unit.error);
      continue;
    }
    const status = parseStatusCell(entry.statusRaw);
    if (status.error) {
      fail(status.error);
      continue;
    }
    const form = { ...entry.form, status_pinjaman: status.status };
    // unitId diisi nanti saat simpan; di sini hanya validasi isi
    const built = buildPayload(form, { unitCode: unit.unit, unitId: "pending" });
    if (built.error) {
      fail(built.error);
      continue;
    }
    const key = dedupeKey(unit.unit, form.nomor_rekening_pinjaman, nama);
    if (seen.has(key)) {
      fail(`Duplikat dengan baris ${seen.get(key)} di file ini.`);
      continue;
    }
    seen.set(key, rowNo);
    (entry.catatan || []).forEach((pesan) => catatan.push({ baris: rowNo, pesan, info: true }));
    const { unit_id: _ignored, ...payload } = built.payload;
    const data = {
      rowNo,
      unitCode: unit.unit,
      payload,
      form,
      statusDiisi: String(entry.statusRaw ?? "").trim() !== "",
      pihak_lain: entry.pihak_lain,
      pengambil_agunan: entry.pengambil_agunan,
      punya: {
        rincian: entry.punyaRincian,
        ht: entry.punyaHt ?? entry.punyaRincian,
        alamatDebitur: entry.punyaAlamatDebitur,
        alamatPasangan: entry.punyaAlamatPasangan,
        pihak: entry.punyaPihak,
        pengambil: entry.punyaPengambil ?? entry.pengambil_agunan.length > 0,
      },
    };
    const existingId = existingKeys.get(key);
    if (existingId) updates.push({ ...data, existingId });
    else valid.push(data);
  }

  const semua = [...valid, ...updates];
  const counts = {
    total: entries.length,
    valid: valid.length,
    updates: updates.length,
    errors: errors.length,
    blokir: errors.filter((e) => e.blokir).length,
    agunan: semua.reduce((n, v) => n + (v.payload.agunan_rinci?.length || 0), 0),
    ht: semua.filter((v) => v.payload.ada_ht).length,
    tanpaAgunan: semua.filter((v) => !v.payload.agunan_rinci?.length).length,
    perUnit: kodeUnits()
      .map((k) => [k, valid.filter((v) => v.unitCode === k).length])
      .filter(([, n]) => n > 0),
    outstanding: valid.filter((v) => v.payload.status_pinjaman === "OUTSTANDING").length,
  };
  return { valid, updates, errors, catatan, counts };
}

/**
 * Gabungkan data lama dengan isi file: kolom yang diisi menimpa, kolom kosong tidak mengubah.
 * Hasilnya form utuh untuk buildPayload + daftar pihak/pengambil.
 */
function gabungUntukUpdate(item, upd) {
  const isi = (v) => String(v ?? "").trim() !== "";
  const base = {
    ...EMPTY_FORM,
    ...item,
    limit_pinjaman: item.limit_pinjaman == null ? "" : String(item.limit_pinjaman),
    bundel_agunan: item.bundel_agunan == null ? "" : String(item.bundel_agunan),
  };
  const f = upd.form;
  const merged = { ...base };
  [
    "nama_debitur",
    "nomor_rekening_pinjaman",
    "nama_mks",
    "bundel_agunan",
    "nomor_pk",
    "nik_debitur",
    "nama_pasangan",
    "nik_pasangan",
    "nomor_bast",
    "jenis_pinjaman",
    "limit_pinjaman",
    "keterangan_warning",
    "jaminan_utama",
    "moral_obligasi",
  ].forEach((k) => {
    if (isi(f[k])) merged[k] = f[k];
  });
  if (upd.statusDiisi) merged.status_pinjaman = f.status_pinjaman;
  if (upd.punya.alamatDebitur) merged.alamat_debitur = f.alamat_debitur;
  if (upd.punya.alamatPasangan) merged.alamat_pasangan = f.alamat_pasangan;
  if (upd.punya.rincian) merged.agunan_rinci = f.agunan_rinci;
  if (upd.punya.ht || upd.punya.rincian) merged.ada_ht = f.ada_ht;
  return {
    form: merged,
    pihak: upd.punya.pihak ? upd.pihak_lain : item.pihak_lain || [],
    pengambil: upd.punya.pengambil ? upd.pengambil_agunan : item.pengambil_agunan || [],
  };
}

/** Lebar kolom mengikuti isi terpanjang, supaya tidak tumpang tindih. */
function columnWidths(headers, rows, { min = 8, max = 55 } = {}) {
  return headers.map((header, col) => {
    let width = String(header).length;
    for (const row of rows) {
      const value = row[col];
      if (value === null || value === undefined || value === "") continue;
      const longest = String(value)
        .split("\n")
        .reduce((m, line) => Math.max(m, line.length), 0);
      if (longest > width) width = longest;
    }
    return { wch: Math.min(max, Math.max(min, width + 2)) };
  });
}

function buildSheet(headers, rows, options) {
  const sheet = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  sheet["!cols"] = columnWidths(headers, rows, options);
  sheet["!autofilter"] = {
    ref: XLSX.utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: Math.max(1, rows.length), c: headers.length - 1 },
    }),
  };
  return sheet;
}

function localDateStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ============================================================
 * KOMPONEN: Toast, Konfirmasi, Preview Impor, Kartu, Skeleton
 * ============================================================ */
function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === "error";
  return (
    <div className="pointer-events-none fixed inset-x-3 top-3 z-[300] flex justify-center sm:inset-x-auto sm:right-4 sm:top-4 sm:justify-end">
      <style>{`@keyframes lunasToastIn{from{opacity:0;transform:translateY(-12px) scale(.98)}to{opacity:1;transform:none}}`}</style>
      <div
        key={toast.id}
        role={isError ? "alert" : "status"}
        style={{ animation: "lunasToastIn .22s ease-out" }}
        className={`pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border p-3.5 shadow-xl backdrop-blur ${
          isError
            ? "border-red-200 bg-red-50/95 text-red-900"
            : "border-emerald-200 bg-emerald-50/95 text-emerald-900"
        }`}
      >
        <span
          className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
            isError
              ? "bg-red-100 text-red-600"
              : "bg-emerald-100 text-emerald-600"
          }`}
        >
          {isError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">{isError ? "Gagal" : "Berhasil"}</p>
          <p className="mt-0.5 break-words text-xs leading-relaxed">
            {toast.message}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="shrink-0 rounded-lg p-1 opacity-60 hover:opacity-100"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}

function ConfirmModal({ state, onCancel }) {
  if (!state) return null;
  return (
    <div className="fixed inset-0 z-[150] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onCancel} />
      <div className="w-full max-w-sm rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              state.danger
                ? "bg-red-100 text-red-600"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            {state.danger ? <Trash2 size={18} /> : <AlertCircle size={18} />}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900">
              {state.title}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {state.message}
            </p>
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            disabled={state.busy}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={state.onConfirm}
            disabled={state.busy}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white disabled:opacity-60 ${
              state.danger ? "bg-red-600" : "bg-slate-900"
            }`}
          >
            {state.busy && <Loader2 size={15} className="animate-spin" />}
            {state.confirmLabel || "Ya, lanjutkan"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ImportPreviewModal({ preview, progress, onConfirm, onClose, perbarui, setPerbarui }) {
  if (!preview) return null;
  const { counts, errors, updates, fileName, sheetName, catatan = [] } = preview;
  const jumlahProses = counts.blokir ? 0 : counts.valid + (perbarui ? counts.updates : 0);
  const result = progress.result;
  const running = progress.running;
  const percent = progress.total
    ? Math.round((progress.done / progress.total) * 100)
    : 0;
  const issues = [
    ...errors.map((e) => ({ ...e, tipe: "error" })),
    ...catatan.map((e) => ({ ...e, tipe: "info" })),
  ];

  return (
    <div className="fixed inset-0 z-[140] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900">
              {result ? "Hasil Impor Excel" : "Periksa Sebelum Impor"}
            </h2>
            <p className="mt-1 truncate text-xs text-slate-500">
              {fileName} • sheet &quot;{sheetName}&quot;
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-40"
          >
            <X size={19} />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Baris terbaca", counts.total, "text-slate-900"],
              ["Data baru", counts.valid, "text-emerald-700"],
              ["Sudah ada", counts.updates, "text-amber-700"],
              ["Bermasalah", counts.errors, "text-red-700"],
            ].map(([label, value, color]) => (
              <div
                key={label}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3"
              >
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className={`mt-1 text-xl font-bold ${color}`}>{value}</p>
              </div>
            ))}
          </div>
          {counts.valid > 0 && (
            <p className="text-xs text-slate-600">
              Rincian siap impor:{" "}
              {counts.perUnit.map(([k, n], i) => (
                <span key={k}>
                  {i ? ", " : ""}
                  {UNIT_LABEL[k]} = <b>{n}</b>
                </span>
              ))}
              .
              {counts.outstanding > 0 &&
                ` ${counts.outstanding} baris berstatus Belum Lunas tidak akan tampil di daftar ini.`}
            </p>
          )}
          {!result && counts.valid + counts.updates > 0 && (
            <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs text-slate-700">
              Rincian agunan terbaca: <b>{counts.agunan}</b> agunan, <b>{counts.ht}</b> debitur ada HT
              {counts.tanpaAgunan > 0 ? (
                <>
                  {" "}· <b className="text-amber-700">{counts.tanpaAgunan} debitur tanpa rincian agunan</b> (cek sheet Agunan bila
                  seharusnya ada)
                </>
              ) : null}
              .
            </p>
          )}
          {!result && counts.blokir > 0 && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <b>{counts.blokir} baris agunan / pihak lain belum terhubung ke debitur.</b> Isi kolom &quot;No Debitur&quot; sesuai
              kolom No di sheet Data Debitur, lalu impor ulang. Data belum disimpan supaya agunannya tidak hilang.
            </p>
          )}
          {counts.updates > 0 && !result && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-amber-600"
                checked={perbarui}
                disabled={running}
                onChange={(e) => setPerbarui(e.target.checked)}
              />
              <span className="text-xs leading-relaxed text-amber-900">
                <b>Perbarui {counts.updates} data yang sudah ada</b> (
                {updates
                  .slice(0, 3)
                  .map((u) => u.payload.nama_debitur)
                  .join(", ")}
                {counts.updates > 3 ? ", ..." : ""}). Kolom yang diisi di file menimpa data lama, kolom kosong
                tidak mengubah data lama.
              </span>
            </label>
          )}
          {running && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                Menyimpan {progress.done} dari {progress.total} baris...
              </p>
            </div>
          )}
          {result && (
            <div
              className={`rounded-xl border p-3 text-sm ${
                result.failed
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <p className="font-semibold">
                {result.imported} data baru masuk
                {result.updated ? `, ${result.updated} data diperbarui` : ""}.
              </p>
              {result.failed && (
                <p className="mt-1 text-xs">Sisanya gagal: {result.failed}</p>
              )}
            </div>
          )}
          {issues.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold text-slate-700">
                Catatan per baris ({issues.length})
              </p>
              <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2 text-xs">
                {issues.map((issue, index) => (
                  <p
                    key={`${issue.baris}-${index}`}
                    className={
                      issue.tipe === "error" ? "text-red-700" : "text-amber-700"
                    }
                  >
                    <b>Baris {issue.baris}:</b> {issue.pesan}
                  </p>
                ))}
              </div>
            </div>
          )}
          {!result && jumlahProses === 0 && !counts.blokir && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Tidak ada baris yang bisa diimpor. Perbaiki file sesuai catatan di
              atas atau gunakan Template Import.
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 border-t border-slate-200 p-4 sm:flex-row sm:justify-end sm:px-5">
          <button
            type="button"
            onClick={onClose}
            disabled={running}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 disabled:opacity-40"
          >
            {result ? "Tutup" : "Batal"}
          </button>
          {!result && (
            <button
              type="button"
              onClick={onConfirm}
              disabled={running || jumlahProses === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              {running ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Upload size={15} />
              )}
              {running ? "Mengimpor..." : `Simpan ${jumlahProses} Data`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function CardSkeleton() {
  return (
    <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-4">
      <div className="h-4 w-2/3 rounded bg-slate-200" />
      <div className="mt-2 h-3 w-1/2 rounded bg-slate-100" />
      <div className="mt-4 h-12 rounded-lg bg-slate-100" />
      <div className="mt-3 flex gap-2">
        <div className="h-6 w-20 rounded-lg bg-slate-100" />
        <div className="h-6 w-24 rounded-lg bg-slate-100" />
        <div className="h-6 w-16 rounded-lg bg-slate-100" />
      </div>
    </div>
  );
}

const AgunanCard = memo(function AgunanCard({ item, onSelect }) {
  const hasJaminanUtama = Boolean(String(item.jaminan_utama || "").trim());
  const hasMoralObligasi = Boolean(String(item.moral_obligasi || "").trim());
  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="break-words text-sm font-bold text-slate-900">
            {item.nama_debitur}
          </h3>
          <p className="mt-1 break-all text-xs text-slate-500">
            Rekening Pinjaman: {formatValue(item.nomor_rekening_pinjaman)}
          </p>
        </div>
        <ChevronRight size={18} className="mt-1 shrink-0 text-slate-400" />
      </div>
      {(hasJaminanUtama || hasMoralObligasi) && (
        <div
          className={`mt-4 grid grid-cols-1 gap-3 ${hasJaminanUtama && hasMoralObligasi ? "sm:grid-cols-2" : "sm:grid-cols-1"}`}
        >
          {hasJaminanUtama && (
            <div className="min-w-0 rounded-lg bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Jaminan Utama
              </p>
              <p className="mt-1 break-words text-xs font-medium leading-relaxed text-slate-700">
                {item.jaminan_utama}
              </p>
            </div>
          )}
          {hasMoralObligasi && (
            <div className="min-w-0 rounded-lg bg-slate-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Moral Obligasi
              </p>
              <p className="mt-1 break-words text-xs font-medium leading-relaxed text-slate-700">
                {item.moral_obligasi}
              </p>
            </div>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
          Status: {formatStatusPinjaman(item.status_pinjaman)}
        </span>
        <span className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">
          MKS: {formatValue(item.nama_mks)}
        </span>
        <span className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600">
          Bundel: {formatValue(item.bundel_agunan)}
        </span>
      </div>
      {item.keterangan_warning && (
        <div className="mt-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-left text-xs text-amber-800">
          <AlertCircle size={14} className="mt-0.5 shrink-0" />
          <span className="line-clamp-2">{item.keterangan_warning}</span>
        </div>
      )}
    </button>
  );
});

function Field({ label, value, onChange, placeholder = "", type = "text" }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <input
        className={INPUT}
        type={type}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}
function SelectField({ label, value, onChange, children }) {
  return (
    <label className="block">
      <span className={LABEL}>{label}</span>
      <select
        className={INPUT}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        {children}
      </select>
    </label>
  );
}
function TeksOtomatis({ label, value }) {
  return (
    <div className="block min-w-0">
      <span className={LABEL}>
        {label} <span className="font-normal text-emerald-700">· otomatis dari rincian</span>
      </span>
      <p className="min-h-[46px] rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-3 text-sm text-slate-700">
        {value}
      </p>
    </div>
  );
}
function formatLimit(value) {
  if (value === null || value === undefined || value === "") return "-";
  return `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 })} juta`;
}
function formatValue(value) {
  return value === null || value === undefined || value === "" ? "-" : value;
}

function PeopleEditor({ title, people, onChange, addLabel }) {
  function update(index, key, value) {
    onChange(
      people.map((person, i) =>
        i === index ? { ...person, [key]: value } : person,
      ),
    );
  }
  function remove(index) {
    onChange(people.filter((_, i) => i !== index));
  }
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-800">{title}</h3>
        </div>
        <button
          type="button"
          onClick={() => onChange([...people, { nama: "", nik: "" }])}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold"
        >
          <Plus size={14} />
          {addLabel}
        </button>
      </div>
      {people.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
          Belum ada data.
        </div>
      ) : (
        <div className="space-y-2">
          {people.map((person, index) => (
            <div key={index} className="rounded-xl border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-600">
                  Orang ke-{index + 1}
                </span>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  className="text-xs font-semibold text-red-600"
                >
                  Hapus
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Field
                  label="Nama lengkap"
                  value={person.nama}
                  onChange={(v) => update(index, "nama", kapitalLive(v))}
                  placeholder="Nama lengkap"
                />
                <Field
                  label="NIK"
                  value={person.nik}
                  onChange={(v) => update(index, "nik", v)}
                  placeholder="NIK (opsional)"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function FormModal({
  item,
  unit,
  mksOptions,
  onClose,
  onSave,
  onInvalid,
  saving,
}) {
  const [form, setForm] = useState(() => ({
    ...EMPTY_FORM,
    ...(item || {}),
    status_pinjaman: normalizeStatusPinjaman(item?.status_pinjaman),
    limit_pinjaman:
      item?.limit_pinjaman == null ? "" : String(item.limit_pinjaman),
    bundel_agunan:
      item?.bundel_agunan == null ? "" : String(item.bundel_agunan),
    pihak_lain: (item?.pihak_lain || []).map((p) => ({
      nama: p.nama || "",
      nik: p.nik || "",
      hubungan: p.hubungan || "",
      alamat: normAlamat(p.alamat, SUMBER.DEBITUR),
    })),
    pengambil_agunan: (item?.pengambil_agunan || []).map((p) => ({
      nama: p.nama || "",
      nik: p.nik || "",
    })),
    alamat_debitur: normAlamat(item?.alamat_debitur),
    alamat_pasangan: normAlamat(item?.alamat_pasangan, SUMBER.DEBITUR),
    agunan_rinci: daftarRinci(item?.agunan_rinci).map(normAgunan),
    ada_ht: Boolean(item?.ada_ht),
  }));
  const rinciUtama = teksPeran(form.agunan_rinci, "UTAMA");
  const rinciMoral = teksPeran(form.agunan_rinci, "MORAL");
  const change = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  function submit(event) {
    event.preventDefault();
    if (!form.nama_debitur.trim())
      return onInvalid("Nama Debitur wajib diisi.");
    if (form.pihak_lain.some((p) => !p.nama.trim()))
      return onInvalid("Lengkapi nama pihak lain atau hapus baris kosong.");
    if (form.pengambil_agunan.some((p) => !p.nama.trim()))
      return onInvalid(
        "Lengkapi nama pengambil agunan atau hapus baris kosong.",
      );
    if (form.agunan_rinci.some((a) => !String(a.nomor || "").trim()))
      return onInvalid("Lengkapi nomor sertifikat/BPKB pada rincian agunan atau hapus yang kosong.");
    if (form.ada_ht && !form.agunan_rinci.some((a) => a.ht))
      return onInvalid("Pilih agunan yang masuk HT, atau ubah ke \"Tidak ada HT\".");
    onSave({
      ...form,
      unit_excel: unit,
      status_pinjaman: normalizeStatusPinjaman(form.status_pinjaman),
      limit_pinjaman: form.limit_pinjaman.trim(),
      bundel_agunan: form.bundel_agunan,
      pihak_lain: form.pihak_lain.filter((p) => p.nama.trim()),
      pengambil_agunan: form.pengambil_agunan.filter((p) => p.nama.trim()),
    });
  }
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <h2 className="font-bold text-slate-900">
              {item ? "Edit Data Agunan Lunas" : "Tambah Data Agunan Lunas"}
            </h2>
            <p className="mt-1 text-xs text-slate-500">Unit: {unit}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={19} />
          </button>
        </div>
        <form onSubmit={submit} className="min-h-0 flex-1 overflow-y-auto">
          <div className="space-y-6 p-4 sm:p-5">
            <section>
              <h3 className="mb-3 text-sm font-bold text-slate-800">
                Data Debitur
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  label="Nama Debitur *"
                  value={form.nama_debitur}
                  onChange={(v) => change("nama_debitur", kapitalLive(v))}
                />
                <Field
                  label="Nomor Rekening Pinjaman"
                  value={form.nomor_rekening_pinjaman}
                  onChange={(v) => change("nomor_rekening_pinjaman", v)}
                  placeholder="Input nomor rekening pinjaman"
                />
                <Field
                  label="Limit Pinjaman (juta rupiah)"
                  value={form.limit_pinjaman}
                  onChange={(v) => change("limit_pinjaman", v)}
                  placeholder="Contoh: 200 atau 150,6"
                />
                <SelectField
                  label="Jenis Pinjaman"
                  value={form.jenis_pinjaman}
                  onChange={(v) => change("jenis_pinjaman", v)}
                >
                  <option value="">Pilih jenis pinjaman</option>
                  <option value="KUR">KUR</option>
                  <option value="KUM">KUM</option>
                </SelectField>
                <SelectField
                  label="Status Pinjaman"
                  value={form.status_pinjaman}
                  onChange={(v) =>
                    change("status_pinjaman", normalizeStatusPinjaman(v))
                  }
                >
                  {STATUS_PINJAMAN_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SelectField>
                <Field
                  label="NIK Debitur"
                  value={form.nik_debitur}
                  onChange={(v) => change("nik_debitur", v)}
                />
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                Limit: 200 berarti Rp200.000.000; 150,6 berarti Rp150.600.000.
              </p>
            </section>
            <AlamatDebitur form={form} change={change} />
            <section className="space-y-3">
              <h3 className="text-sm font-bold text-slate-800">Pasangan</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                  label="Nama Pasangan"
                  value={form.nama_pasangan}
                  onChange={(v) => change("nama_pasangan", kapitalLive(v))}
                />
                <Field
                  label="NIK Pasangan"
                  value={form.nik_pasangan}
                  onChange={(v) => change("nik_pasangan", v)}
                />
              </div>
              <AlamatPasangan form={form} change={change} />
            </section>
            <PihakLainEditor form={form} change={change} />
            <section>
              <h3 className="mb-3 text-sm font-bold text-slate-800">
                MKS & Arsip
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SelectField
                  label="Nama MKS"
                  value={form.nama_mks}
                  onChange={(v) => change("nama_mks", v)}
                >
                  <option value="">Pilih MKS</option>
                  {mksOptions.map((mks) => (
                    <option key={mks.id} value={mks.nama}>
                      {mks.nama}
                    </option>
                  ))}
                  {form.nama_mks &&
                    !mksOptions.some((mks) => mks.nama === form.nama_mks) && (
                      <option value={form.nama_mks}>
                        {form.nama_mks} (tidak aktif / tidak ada di master)
                      </option>
                    )}
                </SelectField>
                <SelectField
                  label="Bundel Agunan"
                  value={form.bundel_agunan}
                  onChange={(v) => change("bundel_agunan", v)}
                >
                  <option value="">Pilih Bundel</option>
                  {Array.from({ length: 10 }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </SelectField>
                <Field
                  label="Nomor PK"
                  value={form.nomor_pk}
                  onChange={(v) => change("nomor_pk", v)}
                />
                <Field
                  label="Nomor BAST"
                  value={form.nomor_bast}
                  onChange={(v) => change("nomor_bast", v)}
                />
              </div>
            </section>
            <AgunanEditor form={form} change={change} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {rinciUtama ? (
                <TeksOtomatis label="Jaminan Utama" value={rinciUtama} />
              ) : (
                <Field
                  label="Jaminan Utama (teks, bila tanpa rincian)"
                  value={form.jaminan_utama}
                  onChange={(v) => change("jaminan_utama", v)}
                />
              )}
              {rinciMoral ? (
                <TeksOtomatis label="Moral Obligasi" value={rinciMoral} />
              ) : (
                <Field
                  label="Moral Obligasi (teks, bila tanpa rincian)"
                  value={form.moral_obligasi}
                  onChange={(v) => change("moral_obligasi", v)}
                />
              )}
            </div>
            <HakTanggunganEditor form={form} change={change} />
            <PeopleEditor
              title="Nama yang Bisa Mengambil Agunan"
              people={form.pengambil_agunan}
              onChange={(v) => change("pengambil_agunan", v)}
              addLabel="Tambah Orang"
            />
            <section>
              <h3 className="mb-3 text-sm font-bold text-slate-800">
                Keterangan / Warning
              </h3>
              <label className="block">
                <span className={LABEL}>
                  Catatan
                </span>
                <textarea
                  rows={3}
                  className={INPUT}
                  value={form.keterangan_warning || ""}
                  onChange={(e) => change("keterangan_warning", e.target.value)}
                  placeholder="Isi catatan atau warning jika ada..."
                />
              </label>
            </section>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving && <Loader2 size={15} className="animate-spin" />}
              {saving ? "Menyimpan..." : "Simpan Data"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function alamatOrang(item, jenis, index = 0) {
  return alamatEfektif(jenis, index, {
    debitur: normAlamat(item.alamat_debitur),
    pasangan: normAlamat(item.alamat_pasangan, SUMBER.DEBITUR),
    pihak: (item.pihak_lain || []).map((p) => normAlamat(p.alamat)),
  });
}

function RincianDetail({ item }) {
  const rinci = daftarRinci(item.agunan_rinci).map(normAgunan);
  const alamatDeb = teksAlamat(alamatOrang(item, "DEBITUR"));
  const alamatPas = item.nama_pasangan ? teksAlamat(alamatOrang(item, "PASANGAN")) : "";
  if (!rinci.length && !alamatDeb && !alamatPas) return null;
  return (
    <section className="space-y-3">
      {rinci.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-slate-800">
            Rincian Agunan
            {item.ada_ht ? (
              <span className="ml-2 rounded-md bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                Ada HT
              </span>
            ) : null}
          </h3>
          <div className="space-y-2">
            {rinci.map((a, i) => (
              <div key={i} className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {a.peran === "MORAL" ? "Moral obligasi" : "Agunan utama"}
                </p>
                <p className="mt-0.5 break-words text-sm font-semibold text-slate-800">{teksAgunan(a)}</p>
                {[a.kecamatan && `Kec. ${a.kecamatan}`, a.kabupaten && `Kab. ${a.kabupaten}`].filter(Boolean).length ? (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[a.kecamatan && `Kec. ${a.kecamatan}`, a.kabupaten && `Kab. ${a.kabupaten}`].filter(Boolean).join(", ")}
                  </p>
                ) : null}
                {a.ht ? (
                  <p className="mt-1.5 inline-flex flex-wrap gap-x-2 rounded-lg bg-blue-50 px-2 py-1 text-xs text-blue-900">
                    <span className="font-semibold">HT Peringkat {a.peringkat || "I"}</span>
                    {a.nomor_ht ? <span>No. {a.nomor_ht}</span> : null}
                    {a.tanggal_apht ? <span>APHT {a.tanggal_apht.split("-").reverse().join("/")}</span> : null}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}
      {(alamatDeb || alamatPas) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {alamatDeb ? (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-400">Alamat Debitur</p>
              <p className="mt-1 text-sm text-slate-800">{alamatDeb}</p>
            </div>
          ) : null}
          {alamatPas ? (
            <div className="rounded-xl bg-slate-50 p-3">
              <p className="text-[11px] font-medium text-slate-400">Alamat Pasangan</p>
              <p className="mt-1 text-sm text-slate-800">{alamatPas}</p>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function DetailModal({
  item,
  isAdmin,
  onClose,
  onEdit,
  onDelete,
  onProcess,
  onPindah,
  pindahBusy,
  onAgunanDipindah,
}) {
  const [pindahShm, setPindahShm] = useState(null);
  const rows = [
    ["Nomor Urut", item.nomor_urut],
    ["Unit", item.unit_excel],
    ["Status Pinjaman", formatStatusPinjaman(item.status_pinjaman)],
    ...(item.jaminan_utama?.trim()
      ? [["Jaminan Utama", item.jaminan_utama]]
      : []),
    ...(item.moral_obligasi?.trim()
      ? [["Moral Obligasi", item.moral_obligasi]]
      : []),
    ["Nama MKS", item.nama_mks],
    ["Bundel Agunan", item.bundel_agunan],
    ["Nomor PK", item.nomor_pk],
    ["Jenis Pinjaman", item.jenis_pinjaman],
    ["Limit Pinjaman", formatLimit(item.limit_pinjaman)],
    ["NIK Debitur", item.nik_debitur],
    ["Nama Pasangan", item.nama_pasangan],
    ["NIK Pasangan", item.nik_pasangan],
    ["Nomor BAST", item.nomor_bast],
  ];
  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      {pindahShm && (
        <PindahAgunanKePk
          item={item}
          kolom={pindahShm.kolom}
          uraian={pindahShm.uraian}
          onClose={() => setPindahShm(null)}
          onSelesai={async (pesan) => {
            setPindahShm(null);
            await onAgunanDipindah?.(pesan);
          }}
        />
      )}
      <div className="max-h-[94dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl">
        <div className="sticky top-0 flex items-start justify-between border-b border-slate-200 bg-white px-4 py-4 sm:px-5">
          <div>
            <p className="text-xs font-semibold text-slate-400">
              DETAIL AGUNAN LUNAS
            </p>
            <h2 className="mt-1 text-lg font-bold text-slate-900">
              {item.nama_debitur}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Rekening Pinjaman: {formatValue(item.nomor_rekening_pinjaman)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={19} />
          </button>
        </div>
        <div className="space-y-5 p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-400">
                  {label}
                </p>
                <p className="mt-1 break-words text-sm font-semibold text-slate-800">
                  {formatValue(value)}
                </p>
              </div>
            ))}
          </div>
          {item.keterangan_warning && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <div className="mb-1 flex items-center gap-2 font-bold">
                <AlertCircle size={15} />
                Keterangan
              </div>
              <p className="whitespace-pre-wrap">{item.keterangan_warning}</p>
            </div>
          )}
          <RincianDetail item={item} />
          <DaftarAgunanPerShm
            item={item}
            isAdmin={isAdmin}
            onPilih={setPindahShm}
          />
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-800">
              <Users size={16} />
              Pihak Lain
            </h3>
            {item.pihak_lain?.length ? (
              <div className="space-y-2">
                {item.pihak_lain.map((p, i) => (
                  <div
                    key={p.id || i}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <p className="text-sm font-semibold">
                      {p.nama}
                      {p.hubungan ? (
                        <span className="ml-1.5 font-normal text-slate-500">· {p.hubungan}</span>
                      ) : null}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      NIK: {formatValue(p.nik)}
                    </p>
                    {teksAlamat(alamatOrang(item, "PIHAK", i)) ? (
                      <p className="mt-1 text-xs text-slate-500">
                        {teksAlamat(alamatOrang(item, "PIHAK", i))}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Belum ada pihak lain.</p>
            )}
          </section>
          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-800">
              <UserRound size={16} />
              Nama yang Bisa Mengambil Agunan
            </h3>
            {item.pengambil_agunan?.length ? (
              <div className="space-y-2">
                {item.pengambil_agunan.map((p, i) => (
                  <div
                    key={p.id || i}
                    className="rounded-xl border border-slate-200 p-3"
                  >
                    <p className="text-sm font-semibold">
                      {i + 1}. {p.nama}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      NIK: {formatValue(p.nik)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Belum ditentukan.</p>
            )}
          </section>
        </div>
        <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white p-4">
          <button
            type="button"
            onClick={() => onProcess(item)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 sm:flex-none"
          >
            <ClipboardList size={15} />
            Proses Penyerahan
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => onPindah(item)}
                disabled={pindahBusy}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 sm:flex-none"
              >
                {pindahBusy ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <ArrowRightLeft size={15} />
                )}
                Pindahkan ke Pinjaman Lain
              </button>
              <button
                type="button"
                onClick={() => onDelete(item)}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-600"
              >
                <Trash2 size={15} />
                Hapus
              </button>
              <button
                type="button"
                onClick={onEdit}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white"
              >
                <Pencil size={15} />
                Edit Data
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

function TablePreviewModal({ unit, rows, onClose, onSelectItem }) {
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[95dvh] w-full max-w-[96vw] flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[92vh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
          <div>
            <p className="text-xs font-semibold text-slate-400">
              PREVIEW TABEL AGUNAN LUNAS
            </p>
            <h2 className="mt-1 text-base font-bold text-slate-900 sm:text-lg">
              Semua Data Agunan Lunas (PAID OFF) — {unit}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Menampilkan {rows.length} data status Lunas / PAID OFF (urutan
              nomor urut terbesar ke terkecil). Ketuk baris untuk melihat
              detail.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={19} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">
          {rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-14 text-center text-sm text-slate-500">
              Tidak ada data berstatus PAID OFF untuk ditampilkan pada tabel
              preview.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  <tr>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5 text-center">
                      No. Urut
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      Nama Debitur
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5 text-center">
                      Status Pinjaman
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      No. Rekening
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      Jaminan Utama
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      Moral Obligasi
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      Nama MKS
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5 text-center">
                      Bundel
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      No. PK
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5 text-center">
                      Jenis
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5 text-right">
                      Limit
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2.5">
                      No. BAST
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2.5">
                      Keterangan / Warning
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                  {rows.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => onSelectItem(item)}
                      className="cursor-pointer transition hover:bg-slate-50"
                    >
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center font-bold tabular-nums">
                        {formatValue(item.nomor_urut)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 font-semibold text-slate-900">
                        {formatValue(item.nama_debitur)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center font-semibold">
                        {formatStatusPinjaman(item.status_pinjaman)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 tabular-nums">
                        {formatValue(item.nomor_rekening_pinjaman)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {formatValue(item.jaminan_utama)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {formatValue(item.moral_obligasi)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {formatValue(item.nama_mks)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center tabular-nums">
                        {formatValue(item.bundel_agunan)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {formatValue(item.nomor_pk)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 text-center font-semibold">
                        {formatValue(item.jenis_pinjaman)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5 text-right tabular-nums">
                        {formatLimit(item.limit_pinjaman)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2.5">
                        {formatValue(item.nomor_bast)}
                      </td>
                      <td className="px-3 py-2.5">
                        {formatValue(item.keterangan_warning)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

function BundelExportModal({
  unit,
  options,
  data,
  onClose,
  onExportExcel,
  onPrintPdf,
}) {
  const [selectedBundel, setSelectedBundel] = useState(options[0] || "");
  const rowsForSelected = useMemo(() => {
    if (!selectedBundel) return [];
    return [...data]
      .filter(
        (item) =>
          String(item.bundel_agunan ?? "").trim() === String(selectedBundel),
      )
      .sort(compareNomorUrutDesc);
  }, [data, selectedBundel]);

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="flex max-h-[95dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Unduh Data per Bundel dalam Tabel
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Pilih nomor bundel untuk mengunduh PDF (Save as PDF) atau tabel
              Excel (.xlsx).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          <div className="max-w-sm">
            <label className={LABEL}>Bundel Agunan</label>
            <select
              className={INPUT}
              value={selectedBundel}
              onChange={(e) => setSelectedBundel(e.target.value)}
            >
              <option value="">Pilih Bundel</option>
              {options.map((b) => {
                const bCount = data.filter(
                  (item) =>
                    String(item.bundel_agunan ?? "").trim() === String(b),
                ).length;
                return (
                  <option key={b} value={b}>
                    Bundel {b} ({bCount} data)
                  </option>
                );
              })}
            </select>
            <p className="mt-2 text-xs text-slate-500">
              {selectedBundel
                ? `${rowsForSelected.length} data pada Bundel ${selectedBundel} di unit ${unit}.`
                : `Unit ${unit}`}
            </p>
          </div>

          {selectedBundel && rowsForSelected.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full border-collapse text-left text-xs">
                <thead className="bg-slate-100 text-[11px] font-bold uppercase tracking-wide text-slate-700">
                  <tr>
                    <th className="border-b border-r border-slate-200 px-3 py-2 text-center">
                      No
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2">
                      Nama
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2">
                      No. Rekening Pinjaman
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2">
                      Jaminan Utama / Moral
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2">
                      Nama MKS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white text-slate-800">
                  {rowsForSelected.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="border-r border-slate-200 px-3 py-2 text-center tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-900">
                        {formatValue(item.nama_debitur)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2 tabular-nums">
                        {formatValue(item.nomor_rekening_pinjaman)}
                      </td>
                      <td className="border-r border-slate-200 px-3 py-2">
                        {formatJaminanDanMoral(item)}
                      </td>
                      <td className="px-3 py-2">
                        {formatValue(item.nama_mks)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-600"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!selectedBundel || rowsForSelected.length === 0}
            onClick={() => onExportExcel(selectedBundel)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 disabled:opacity-40"
          >
            <Download size={16} />
            Unduh Excel
          </button>
          <button
            type="button"
            disabled={!selectedBundel || rowsForSelected.length === 0}
            onClick={() => onPrintPdf(selectedBundel)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            <Download size={16} />
            Unduh PDF
          </button>
        </div>
      </div>
    </div>
  );
}

function ShareModal({ unit, options, data, onClose, onShare }) {
  const [mks, setMks] = useState("");
  const blankCount = useMemo(
    () => data.filter((item) => isBlankMks(item?.nama_mks)).length,
    [data],
  );
  const count = useMemo(
    () => data.filter((item) => matchesMksFilter(item, mks)).length,
    [data, mks],
  );
  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="w-full max-w-lg rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Kirim Daftar Agunan via WhatsApp
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Pilih MKS atau data blank (tanpa MKS). Gambar hanya berisi nama
              debitur, jaminan utama, dan moral obligasi.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500"
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-4">
          <label className={LABEL}>Nama MKS / Blank</label>
          <select
            className={INPUT}
            value={mks}
            onChange={(e) => setMks(e.target.value)}
          >
            <option value="">Pilih MKS atau Blank</option>
            <option value={BLANK_MKS_VALUE}>
              Tanpa MKS / Blank ({blankCount} data)
            </option>
            {options.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500">
            {mks
              ? `${count} data (${getMksDisplayLabel(mks)}) akan dimasukkan ke gambar.`
              : `Unit ${unit}`}
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!mks || count === 0}
            onClick={() => onShare(mks)}
            className="inline-flex items-center gap-2 rounded-xl bg-green-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            <MessageCircle size={16} />
            Buat Gambar & Kirim
          </button>
        </div>
      </div>
    </div>
  );
}

function OpnameModal({ unit, staffOptions, onClose, onPrint }) {
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [pemeriksa, setPemeriksa] = useState("");
  const [jabatan, setJabatan] = useState("");
  const [petugasId, setPetugasId] = useState("");
  const [tanggal, setTanggal] = useState(localToday);

  const unitLabel = namaUnitSurat(unit).toUpperCase();

  return (
    <div className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-4">
      <LapisKembali tutup={onClose} />
      <div className="w-full max-w-xl rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Proses Opname Agunan Lunas
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {unitLabel}. PDF A4 mengikuti format laporan Stock Opname Agunan
              Kredit Mikro. Setelah dibuka, pilih Save as PDF / Simpan sebagai
              PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500"
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Unit yang dicetak
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">{unitLabel}</p>
          </div>
          <Field
            label="Hari / Tanggal Stock Opname"
            value={tanggal}
            onChange={setTanggal}
            type="date"
          />
          <Field
            label="Nama Pemeriksa"
            value={pemeriksa}
            onChange={setPemeriksa}
            placeholder="Nama pemeriksa"
          />
          <div className="sm:col-span-2">
            <Field
              label="Jabatan Pemeriksa"
              value={jabatan}
              onChange={setJabatan}
              placeholder="Contoh: BM JUJUHAN"
            />
          </div>
          <div className="sm:col-span-2">
            <SelectField
              label="Nama MKA / Admin Unit"
              value={petugasId}
              onChange={setPetugasId}
            >
              <option value="">Pilih MKA / Admin {unit}</option>
              {staffOptions.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.nama}
                  {person.jabatan ? ` — ${person.jabatan}` : ""} ({person.tipe})
                </option>
              ))}
            </SelectField>
            {staffOptions.length === 0 && (
              <p className="mt-2 text-xs text-amber-700">
                Master MKA/Admin untuk unit ini belum tersedia. Periksa data
                pegawai dan akun admin di master data.
              </p>
            )}
          </div>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={() => onPrint({ pemeriksa, jabatan, petugasId, tanggal })}
            disabled={!staffOptions.length || !tanggal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40"
          >
            <Download size={16} />
            Unduh PDF
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AgunanLunasPage() {
  const router = useRouter();
  const { activeUnit } = useUnit();
  const unitCode = activeUnit?.value || "";
  const [data, setData] = useState([]);
  const [role, setRole] = useState(null);
  const [mksOptions, setMksOptions] = useState([]);
  const [opnameOptions, setOpnameOptions] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  useCariUrl((cari) => {
    setSearchInput(cari);
    setSearch(cari);
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [unduhBulanan, setUnduhBulanan] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [modalItem, setModalItem] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showOpname, setShowOpname] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showBundelExport, setShowBundelExport] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [pindahBusy, setPindahBusy] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [perbaruiImpor, setPerbaruiImpor] = useState(true);
  const [importProgress, setImportProgress] = useState({
    running: false,
    done: 0,
    total: 0,
    result: null,
  });
  const isAdmin = role === "ADMIN";

  const cacheRef = useRef({}); // kode unit -> baris (agar pindah unit instan)
  const staffRef = useRef(null); // master unit & pegawai (khusus Admin)
  const userRef = useRef(null);
  const toastTimer = useRef(null);
  const unitCodeRef = useRef(unitCode);
  unitCodeRef.current = unitCode;

  const showToast = useCallback((message, type = "success") => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, type, id: Date.now() });
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      type === "error" ? 6500 : 3800,
    );
  }, []);
  const notifyErr = useCallback(
    (message) => showToast(message, "error"),
    [showToast],
  );
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const loadIdentity = useCallback(async () => {
    if (userRef.current) return userRef.current;
    userRef.current = (async () => {
      const { user, pengguna } = await ambilIdentitas();
      return {
        authId: user.id,
        role: String(pengguna.role || "")
          .trim()
          .toUpperCase(),
      };
    })();
    userRef.current.catch(() => {
      userRef.current = null;
    });
    return userRef.current;
  }, []);

  const loadStaff = useCallback(async () => {
    if (staffRef.current) return staffRef.current;
    const [units, pegawai, admins] = await Promise.all([
      supabase.from("unit").select("id, kode_unit"),
      supabase.from("pegawai").select("id, nama, jabatan, unit_id, aktif"),
      supabase
        .from("pengguna")
        .select("pegawai_id, role, aktif")
        .ilike("role", "admin"),
    ]);
    for (const result of [units, pegawai, admins]) {
      if (result.error) throw result.error;
    }
    const unitIds = {};
    (units.data || []).forEach((u) => {
      unitIds[u.kode_unit] = u.id;
    });
    staffRef.current = {
      unitIds,
      pegawai: (pegawai.data || []).filter((p) => p.aktif !== false),
      adminPegawaiIds: new Set(
        (admins.data || [])
          .filter((a) => a.aktif !== false && a.pegawai_id)
          .map((a) => a.pegawai_id),
      ),
    };
    return staffRef.current;
  }, []);

  const deriveUnitOptions = useCallback((staff, code) => {
    const unitId = staff.unitIds[code];
    const inUnit = staff.pegawai.filter((p) => p.unit_id === unitId);
    const mks = inUnit
      .filter((p) => /^\s*mks\s*$/i.test(p.jabatan || ""))
      .map((p) => ({ id: p.id, nama: p.nama }))
      .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
    const opname = inUnit
      .map((p) => {
        if (/mka/i.test(p.jabatan || ""))
          return { id: p.id, nama: p.nama, jabatan: p.jabatan, tipe: "MKA" };
        if (staff.adminPegawaiIds.has(p.id))
          return { id: p.id, nama: p.nama, jabatan: p.jabatan, tipe: "ADMIN" };
        return null;
      })
      .filter(Boolean)
      .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
    return { mks, opname };
  }, []);

  const fetchUnitRows = useCallback(async (code) => {
    const rows = await fetchAllPages(() =>
      supabase
        .from("agunan_lunas_data")
        .select(ROW_SELECT)
        .eq("unit_excel", code)
        .eq("status_pinjaman", "PAID_OFF")
        .order("nomor_urut", { ascending: false }),
    );
    return rows.map(normalizeRow);
  }, []);

  const loadData = useCallback(async () => {
    const code = unitCode;
    const cached = cacheRef.current[code];
    if (cached) {
      setData(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setRefreshing(true);
    setError("");
    try {
      // identitas dan data diminta bersamaan; izin baca data diperiksa database
      const [identity, rows, staff] = await Promise.all([
        loadIdentity().then((hasil) => {
          if (unitCodeRef.current === code) setRole(hasil.role);
          return hasil;
        }),
        fetchUnitRows(code),
        loadIdentity().then((hasil) => (hasil.role === "ADMIN" ? loadStaff() : null)),
      ]);
      cacheRef.current[code] = rows;
      if (unitCodeRef.current !== code) return;
      setData(rows);
      if (staff) {
        const options = deriveUnitOptions(staff, code);
        setMksOptions(options.mks);
        setOpnameOptions(options.opname);
      } else {
        setMksOptions([]);
        setOpnameOptions([]);
      }
      // Admin: siapkan unit lainnya di latar belakang agar perpindahan unit instan.
      if (identity.role === "ADMIN") {
        kodeUnits().filter((c) => c !== code && !cacheRef.current[c]).forEach(
          (other) => {
            fetchUnitRows(other)
              .then((list) => {
                cacheRef.current[other] = list;
              })
              .catch(() => {});
          },
        );
      }
    } catch (err) {
      if (unitCodeRef.current === code) {
        if (!cacheRef.current[code]) setData([]);
        setError(friendlyError(err, "Terjadi kesalahan saat mengambil data."));
      }
    } finally {
      if (unitCodeRef.current === code) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [unitCode, loadIdentity, loadStaff, fetchUnitRows, deriveUnitOptions]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Pencarian langsung (tertunda 200 ms) dan reset paginasi
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, unitCode]);

  const commitRows = useCallback((updater) => {
    setData((previous) => {
      const next = updater(previous);
      cacheRef.current[unitCodeRef.current] = next;
      return next;
    });
  }, []);

  // `data` selalu terurut (nomor urut terbesar di atas) sejak dari query & commitRows
  const sortedAllData = data;

  const filteredData = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("id");
    if (!keyword) return data;
    return data.filter((item) =>
      String(item.nama_debitur || "")
        .toLocaleLowerCase("id")
        .includes(keyword),
    );
  }, [data, search]);

  const visibleData = useMemo(
    () => filteredData.slice(0, visibleCount),
    [filteredData, visibleCount],
  );

  function submitNameSearch(event) {
    event?.preventDefault?.();
    setSearch(searchInput.trim());
  }

  function clearNameSearch() {
    setSearchInput("");
    setSearch("");
  }
  const summary = useMemo(
    () => ({
      total: data.length,
      kur: data.filter((i) => i.jenis_pinjaman === "KUR").length,
      kum: data.filter((i) => i.jenis_pinjaman === "KUM").length,
    }),
    [data],
  );
  const shareMksOptions = useMemo(
    () =>
      [
        ...new Set([
          ...mksOptions.map((m) => m.nama),
          ...data.map((d) => d.nama_mks).filter((v) => !isBlankMks(v)),
        ]),
      ].sort((a, b) => a.localeCompare(b, "id")),
    [mksOptions, data],
  );

  const bundelOptions = useMemo(() => {
    const fromData = data
      .map((item) => item.bundel_agunan)
      .filter(
        (val) => val !== null && val !== undefined && String(val).trim() !== "",
      )
      .map((val) => String(val).trim());
    const defaults = Array.from({ length: 10 }, (_, i) => String(i + 1));
    return [...new Set([...defaults, ...fromData])].sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
      return a.localeCompare(b, "id");
    });
  }, [data]);

  /* ---------------- Simpan / Hapus ---------------- */
  async function saveData(form) {
    if (saving) return;
    setSaving(true);
    try {
      const identity = await loadIdentity();
      if (identity.role !== "ADMIN")
        throw new Error("Hanya Admin yang boleh menambah atau mengubah data.");
      const staff = await loadStaff();
      const editing = Boolean(modalItem?.id);
      const targetUnit = editing ? modalItem.unit_excel : unitCode;
      const unitId = editing ? modalItem.unit_id : staff.unitIds[unitCode];
      const built = buildPayload(form, { unitCode: targetUnit, unitId });
      if (built.error) throw new Error(built.error);
      const pihak = form.pihak_lain || [];
      const pengambil = form.pengambil_agunan || [];

      let id = modalItem?.id;
      if (editing) {
        await updateAgunanRow(
          modalItem,
          built.payload,
          pihak,
          pengambil,
          identity.authId,
        );
      } else {
        const ids = await insertAgunanRows(
          [
            {
              payload: built.payload,
              pihak_lain: pihak,
              pengambil_agunan: pengambil,
            },
          ],
          { userId: identity.authId, batchId: null, source: "MANUAL" },
        );
        id = ids[0];
      }

      const { data: fresh, error: freshError } = await supabase
        .from("agunan_lunas_data")
        .select(ROW_SELECT)
        .eq("id", id)
        .maybeSingle();
      if (freshError) throw freshError;
      const row = fresh ? normalizeRow(fresh) : null;
      const stillListed =
        row &&
        row.unit_excel === unitCode &&
        normalizeStatusPinjaman(row.status_pinjaman) === "PAID_OFF";
      commitRows((previous) => {
        const rest = previous.filter((r) => r.id !== id);
        return stillListed ? [...rest, row].sort(compareNomorUrutDesc) : rest;
      });

      setShowForm(false);
      setModalItem(null);
      setSelected(null);
      const name = form.nama_debitur.trim();
      showToast(
        editing
          ? `Data ${name} berhasil diperbarui.`
          : `Data ${name} berhasil ditambahkan.`,
      );
      if (row && !stillListed) {
        window.setTimeout(
          () =>
            showToast(
              "Status data bukan Lunas, jadi tidak tampil di daftar ini.",
              "success",
            ),
          900,
        );
      }
    } catch (err) {
      showToast(friendlyError(err, "Data gagal disimpan."), "error");
    } finally {
      setSaving(false);
    }
  }

  function processPenyerahan(item) {
    showToast(`Membuka BAST penyerahan untuk ${item.nama_debitur}...`);
    router.push(`${BAST_PAGE_PATH}?debtor=${encodeURIComponent(item.id)}`);
  }

  // Agunan dipakai lagi di pinjaman lain: langsung jadi draft tanpa mengisi BAST,
  // lalu halaman draft membuka unggah foto bukti.
  async function pindahkanKePinjamanLain(item) {
    if (pindahBusy) return;
    setPindahBusy(true);
    try {
      const { data: existing, error: existingError } = await supabase
        .from("draft_penyerahan_agunan_lunas")
        .select("id, nomor_bast, jenis:payload->>jenis")
        .eq("agunan_lunas_id", item.id)
        .maybeSingle();
      if (existingError) throw existingError;
      if (existing && existing.jenis !== "PINDAH_PINJAMAN")
        throw new Error(
          `${item.nama_debitur} sudah punya draft BAST ${existing.nomor_bast}. Hapus draft itu dulu bila agunannya dipindahkan ke pinjaman lain.`,
        );

      let draftId = existing?.id;
      if (!draftId) {
        const user = await loadIdentity();
        const { data: created, error } = await supabase
          .from("draft_penyerahan_agunan_lunas")
          .insert({
            unit_id: item.unit_id,
            agunan_lunas_id: item.id,
            nama_debitur: item.nama_debitur,
            nomor_rekening_pinjaman: item.nomor_rekening_pinjaman || null,
            nomor_pk: item.nomor_pk || null,
            nomor_bast: "PINDAH PINJAMAN",
            nomor_bast_mode: "MANUAL",
            tanggal_bast: new Date().toLocaleDateString("en-CA", {
              timeZone: "Asia/Jakarta",
            }),
            payload: {
              version: 1,
              jenis: "PINDAH_PINJAMAN",
              // salinan data asal, karena barisnya dihapus setelah bukti disimpan
              agunan_lunas: item,
              ringkasan: {
                unit_kerja: item.unit_excel || "",
                debitur: {
                  nama: item.nama_debitur,
                  nik: item.nik_debitur || "",
                  nomor_pk: item.nomor_pk || "",
                  nomor_rekening_pinjaman: item.nomor_rekening_pinjaman || "",
                },
                pihak_kedua: [],
                agunan: [item.jaminan_utama, item.moral_obligasi]
                  .map((v) => String(v || "").trim())
                  .filter(Boolean),
              },
            },
            created_by: user.authId,
            updated_by: user.authId,
          })
          .select("id")
          .single();
        if (error) throw error;
        draftId = created.id;
      }
      router.push(`${DRAFT_PAGE_PATH}?proses=${encodeURIComponent(draftId)}`);
    } catch (err) {
      showToast(friendlyError(err, "Draft gagal dibuat."), "error");
    } finally {
      setPindahBusy(false);
    }
  }

  function requestDelete(item) {
    setConfirmState({
      title: "Hapus data agunan?",
      message: `Data ${item.nama_debitur} akan dihapus permanen dari daftar Agunan Lunas.`,
      confirmLabel: "Ya, Hapus",
      danger: true,
      busy: false,
      onConfirm: () => deleteData(item),
    });
  }

  async function deleteData(item) {
    setConfirmState((current) =>
      current ? { ...current, busy: true } : current,
    );
    try {
      const { data: removed, error: deleteError } = await supabase
        .from("agunan_lunas_data")
        .delete()
        .eq("id", item.id)
        .select("id");
      if (deleteError) throw deleteError;
      if (!removed?.length)
        throw new Error(
          "Data tidak terhapus. Mungkin sudah dihapus atau Anda tidak punya izin.",
        );
      commitRows((previous) => previous.filter((r) => r.id !== item.id));
      setSelected(null);
      setConfirmState(null);
      showToast(`Data ${item.nama_debitur} berhasil dihapus.`);
    } catch (err) {
      setConfirmState(null);
      showToast(friendlyError(err, "Data gagal dihapus."), "error");
    }
  }

  /* ---------------- Impor Excel ---------------- */
  async function daftarPilihanExcel() {
    let mks = [];
    try {
      const staff = await loadStaff();
      const idKeKode = Object.fromEntries(Object.entries(staff.unitIds).map(([k, v]) => [v, k]));
      mks = staff.pegawai
        .filter((p) => /^\s*mks\s*$/i.test(p.jabatan || "") && idKeKode[p.unit_id])
        .map((p) => String(p.nama || "").trim())
        .filter(Boolean);
    } catch {
      mks = mksOptions.map((m) => m.nama);
    }
    return {
      unit: kodeUnits(),
      mks: [...new Set(mks)].sort((a, b) => a.localeCompare(b, "id")),
      hubungan: HUBUNGAN_PIHAK,
    };
  }

  function unduhBlob(blob, namaFile) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = namaFile;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadTemplate() {
    try {
      const blob = await buatExcelAgunanLunas({ daftar: await daftarPilihanExcel() });
      unduhBlob(blob, "Template-Import-Agunan-Lunas.xlsx");
      showToast("Template import berhasil diunduh.");
    } catch (err) {
      showToast(friendlyError(err, "Template gagal dibuat."), "error");
    }
  }

  async function handleImportFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name))
      return notifyErr(
        "Format file harus .xlsx atau .xls. Gunakan Template Import.",
      );
    if (file.size > MAX_IMPORT_BYTES)
      return notifyErr("Ukuran file maksimal 5 MB.");
    setParsing(true);
    try {
      const buffer = await file.arrayBuffer();
      await muatXlsx();
      const workbook = XLSX.read(buffer, { type: "array" });
      let entries;
      let sheetName;
      let extraErrors = [];
      if (adaFormatLengkap(workbook)) {
        const hasil = bacaFormatLengkap(XLSX, workbook);
        entries = entriFormatLengkap(hasil.records);
        extraErrors = hasil.errors;
        sheetName = "Data Debitur, Agunan, Pihak Lain";
      } else {
        sheetName =
          workbook.SheetNames.find((n) => /^data$/i.test(n.trim())) ||
          workbook.SheetNames.find(
            (n) => !/^(contoh|petunjuk)$/i.test(n.trim()),
          ) ||
          workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];
        if (!sheet || !sheet["!ref"])
          throw new Error('Sheet kosong. Gunakan Template Import terbaru.');
        const rowOffset = XLSX.utils.decode_range(sheet["!ref"]).s.r;
        const rows = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          defval: "",
          raw: false,
          blankrows: true,
        });
        const detected = detectHeader(rows);
        if (!detected)
          throw new Error(
            'Kolom "Nama Debitur" tidak ditemukan. Gunakan Template Import agar judul kolom sesuai.',
          );
        entries = entriFormatLama(rows, detected, rowOffset);
      }
      if (entries.length > MAX_IMPORT_ROWS)
        throw new Error(`Maksimal ${MAX_IMPORT_ROWS} debitur per impor.`);

      const existing = await fetchAllPages(() =>
        supabase
          .from("agunan_lunas_data")
          .select("id, unit_excel, nama_debitur, nomor_rekening_pinjaman")
          .order("nomor_urut", { ascending: true }),
      );
      const existingKeys = new Map(
        existing.map((r) => [
          dedupeKey(r.unit_excel, r.nomor_rekening_pinjaman, r.nama_debitur),
          r.id,
        ]),
      );
      const result = validasiImport(entries, {
        defaultUnit: unitCode,
        existingKeys,
        extraErrors,
      });
      if (result.counts.total === 0)
        throw new Error("Tidak ada baris data di file ini.");
      setImportProgress({ running: false, done: 0, total: 0, result: null });
      setPerbaruiImpor(true);
      setImportPreview({ fileName: file.name, sheetName, ...result });
    } catch (err) {
      showToast(friendlyError(err, "File Excel tidak dapat dibaca."), "error");
    } finally {
      setParsing(false);
    }
  }

  async function runImport() {
    const preview = importPreview;
    const daftarUpdate = perbaruiImpor ? preview?.updates || [] : [];
    if (!preview || importProgress.running) return;
    if (!preview.valid.length && !daftarUpdate.length) return;
    const total = preview.valid.length + daftarUpdate.length;
    setImportProgress({ running: true, done: 0, total, result: null });
    let done = 0;
    let imported = 0;
    let updated = 0;
    let failed = null;
    try {
      const identity = await loadIdentity();
      if (identity.role !== "ADMIN")
        throw new Error("Hanya Admin yang boleh mengimpor data.");
      const staff = await loadStaff();
      const missing = [...new Set(preview.valid.map((v) => v.unitCode))].filter(
        (code) => !staff.unitIds[code],
      );
      if (missing.length)
        throw new Error(
          `Unit ${missing.join(", ")} belum terdaftar di database.`,
        );
      const batchId = crypto.randomUUID();
      for (let i = 0; i < preview.valid.length; i += IMPORT_CHUNK) {
        const chunk = preview.valid.slice(i, i + IMPORT_CHUNK).map((v) => ({
          payload: {
            ...v.payload,
            unit_id: staff.unitIds[v.unitCode],
            unit_excel: v.unitCode,
          },
          pihak_lain: v.pihak_lain,
          pengambil_agunan: v.pengambil_agunan,
        }));
        await insertAgunanRows(chunk, {
          userId: identity.authId,
          batchId,
          source: "EXCEL",
        });
        done += chunk.length;
        imported += chunk.length;
        setImportProgress((state) => ({ ...state, done }));
      }
      for (let i = 0; i < daftarUpdate.length; i += 100) {
        const bagian = daftarUpdate.slice(i, i + 100);
        const { data: lama, error } = await supabase
          .from("agunan_lunas_data")
          .select(ROW_SELECT)
          .in(
            "id",
            bagian.map((u) => u.existingId),
          );
        if (error) throw error;
        const byId = new Map((lama || []).map((r) => [r.id, normalizeRow(r)]));
        for (const upd of bagian) {
          const item = byId.get(upd.existingId);
          if (!item) throw new Error(`Data ${upd.payload.nama_debitur} tidak ditemukan lagi di database.`);
          const gabung = gabungUntukUpdate(item, upd);
          const built = buildPayload(gabung.form, {
            unitCode: item.unit_excel,
            unitId: item.unit_id,
          });
          if (built.error) throw new Error(`${item.nama_debitur}: ${built.error}`);
          await updateAgunanRow(
            item,
            built.payload,
            gabung.pihak,
            gabung.pengambil,
            identity.authId,
          );
          done += 1;
          updated += 1;
          setImportProgress((state) => ({ ...state, done }));
        }
      }
    } catch (err) {
      failed = friendlyError(err, "Sebagian data gagal diimpor.");
    }
    cacheRef.current = {};
    await loadData();
    setImportProgress({
      running: false,
      done,
      total,
      result: { imported, updated, failed },
    });
    const ringkas = [
      imported ? `${imported} data baru` : "",
      updated ? `${updated} data diperbarui` : "",
    ]
      .filter(Boolean)
      .join(", ");
    if (failed) {
      showToast(
        done > 0 ? `${ringkas}. Sisanya gagal: ${failed}` : `Impor gagal: ${failed}`,
        "error",
      );
    } else {
      showToast(`${ringkas} tersimpan.`);
    }
  }

  function closeImportPreview() {
    if (importProgress.running) return;
    setImportPreview(null);
    setImportProgress({ running: false, done: 0, total: 0, result: null });
  }

  /* ---------------- Laporan Agunan Lunas Bulanan (template resmi) ---------------- */
  async function exportLaporanBulanan() {
    if (unduhBulanan) return;
    setUnduhBulanan(true);
    try {
      const code = unitCode;
      const rows = await fetchUnitRows(code);
      cacheRef.current[code] = rows;
      if (code === unitCode) setData(rows);
      if (!rows.length) {
        showToast("Belum ada data Agunan Lunas di unit ini.", "error");
        return;
      }
      const blob = await buatLaporanBulanan(rows, code);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = namaFileLaporanBulanan();
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Laporan bulanan ${UNIT_LABEL[code] || code}: ${rows.length} data diunduh.`);
    } catch (err) {
      showToast(friendlyError(err, "Laporan bulanan gagal dibuat."), "error");
    } finally {
      setUnduhBulanan(false);
    }
  }

  /* ---------------- Ekspor Excel ---------------- */
  async function exportExcel() {
    if (exporting) return;
    setExporting(true);
    try {
      const lists = await Promise.all(
        kodeUnits().map(async (code) => {
          const rows = await fetchUnitRows(code);
          cacheRef.current[code] = rows;
          return rows;
        }),
      );
      if (cacheRef.current[unitCode]) setData(cacheRef.current[unitCode]);
      const semua = lists.flat();
      if (!semua.length) {
        showToast("Belum ada data untuk diunduh.", "error");
        return;
      }
      const blob = await buatExcelAgunanLunas({
        rows: semua,
        daftar: await daftarPilihanExcel(),
        ekspor: true,
      });
      unduhBlob(blob, `Agunan-Lunas-Lengkap-${localDateStamp()}.xlsx`);
      showToast(
        `${semua.length} data diunduh ke Excel (${gabungLabelUnit()}). File ini bisa diedit lalu diimpor kembali.`,
      );
    } catch (err) {
      showToast(friendlyError(err, "Excel gagal dibuat."), "error");
    } finally {
      setExporting(false);
    }
  }

  async function exportByBundel(bundelValue) {
    const target = String(bundelValue ?? "").trim();
    if (!target) return notifyErr("Pilih bundel terlebih dahulu.");

    const rowsForBundel = [...data]
      .filter((item) => String(item.bundel_agunan ?? "").trim() === target)
      .sort(compareNomorUrutDesc);

    if (!rowsForBundel.length) {
      return notifyErr(`Tidak ada data untuk Bundel ${target}.`);
    }

    try {
      const headers = [
        "No",
        "Nama",
        "Status Pinjaman",
        "No. Rekening Pinjaman",
        "Jaminan Utama / Moral",
        "Nama MKS",
        "Nomor Urut",
        "Bundel",
      ];
      const body = rowsForBundel.map((item, idx) => [
        idx + 1,
        item.nama_debitur || "",
        formatStatusPinjaman(item.status_pinjaman),
        item.nomor_rekening_pinjaman || "",
        formatJaminanDanMoral(item),
        item.nama_mks || "",
        Number(item.nomor_urut),
        item.bundel_agunan ?? "",
      ]);
      await muatXlsx();
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        workbook,
        buildSheet(headers, body),
        `Bundel ${target}`,
      );
      XLSX.writeFile(
        workbook,
        `Agunan-Lunas-${unitCode}-Bundel-${target}-${localDateStamp()}.xlsx`,
      );
      setShowBundelExport(false);
      showToast(`Bundel ${target}: ${rowsForBundel.length} data diunduh.`);
    } catch (err) {
      showToast(friendlyError(err, "Excel gagal dibuat."), "error");
    }
  }

  function printBundelPdf(bundelValue) {
    const target = String(bundelValue ?? "").trim();
    if (!target) return notifyErr("Pilih bundel terlebih dahulu.");

    const rowsForBundel = [...data]
      .filter((item) => String(item.bundel_agunan ?? "").trim() === target)
      .sort(compareNomorUrutDesc);

    if (!rowsForBundel.length) {
      return notifyErr(`Tidak ada data untuk Bundel ${target}.`);
    }

    const escapeHtml = (value) =>
      String(value ?? "-").replace(
        /[&<>"']/g,
        (char) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char],
      );

    const unitLabel = namaUnitSurat(unitCode).toUpperCase();
    const tanggalCetak = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }).format(new Date());

    const tableRowsHtml = rowsForBundel
      .map(
        (item, index) => `<tr>
        <td class="col-no">${index + 1}</td>
        <td class="col-nama">${escapeHtml(item.nama_debitur)}</td>
        <td class="col-rek">${escapeHtml(item.nomor_rekening_pinjaman)}</td>
        <td class="col-dok">${escapeHtml(formatJaminanDanMoral(item))}</td>
        <td class="col-mks">${escapeHtml(item.nama_mks)}</td>
      </tr>`,
      )
      .join("");

    const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Agunan Lunas Bundel ${escapeHtml(target)} - ${escapeHtml(unitCode)}</title>
<style>
  @page { size: A4 portrait; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 9pt; margin: 0; }
  .header { margin-bottom: 14px; border-bottom: 1.5px solid #222; padding-bottom: 8px; }
  .header h1 { font-size: 13pt; margin: 0 0 3px; font-weight: 700; }
  .meta { font-size: 9.5pt; color: #333; line-height: 1.4; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5pt; margin-top: 10px; }
  th, td { border: 1px solid #333; padding: 5px 6px; vertical-align: top; overflow-wrap: anywhere; }
  th { background: #f1f5f9; font-weight: 700; text-align: center; }
  .col-no { width: 6%; text-align: center; }
  .col-nama { width: 22%; }
  .col-rek { width: 18%; text-align: center; font-variant-numeric: tabular-nums; }
  .col-dok { width: 38%; }
  .col-mks { width: 16%; }
  .footer-info { margin-top: 10px; font-size: 8.5pt; color: #444; }
  @media print { thead { display: table-header-group; } tr { page-break-inside: avoid; } }
</style>
</head>
<body>
  <div class="header">
    <h1>DAFTAR AGUNAN LUNAS — BUNDEL ${escapeHtml(target)}</h1>
    <div class="meta">
      <div><strong>Unit:</strong> ${escapeHtml(unitLabel)} (${escapeHtml(unitCode)})</div>
      <div><strong>Tanggal Cetak:</strong> ${escapeHtml(tanggalCetak)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="col-no">NO</th>
        <th class="col-nama">NAMA</th>
        <th class="col-rek">NO. REKENING PINJAMAN</th>
        <th class="col-dok">JAMINAN UTAMA / MORAL OBLIGASI</th>
        <th class="col-mks">NAMA MKS</th>
      </tr>
    </thead>
    <tbody>${tableRowsHtml}</tbody>
  </table>

  <div class="footer-info">Total data Bundel ${escapeHtml(target)}: ${rowsForBundel.length}</div>
  <script>window.onload = () => setTimeout(() => { window.focus(); window.print(); }, 400);</script>
</body>
</html>`;

    const printWindow = window.open("", "_blank", "width=1000,height=800");
    if (!printWindow) {
      return notifyErr("Izinkan pop-up browser untuk mengunduh/mencetak PDF.");
    }
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  }

  async function createMksImage(mksFilter) {
    const rows = data
      .filter((item) => matchesMksFilter(item, mksFilter))
      .sort(compareNomorUrutDesc);
    if (!rows.length) {
      throw new Error("Tidak ada data untuk MKS / pilihan yang dipilih.");
    }
    const mksLabel = getMksDisplayLabel(mksFilter);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const width = 1400,
      margin = 64,
      colWidths = [390, 470, 410];
    const wrap = (text, maxWidth, font) => {
      ctx.font = font;
      const words = String(text || "-").split(/\s+/);
      const lines = [];
      let line = "";
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (ctx.measureText(next).width > maxWidth && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
      return lines;
    };
    const prepared = rows.map((item) => {
      const cells = [
        item.nama_debitur,
        item.jaminan_utama || "-",
        item.moral_obligasi || "-",
      ];
      const lines = cells.map((v, i) =>
        wrap(v, colWidths[i] - 36, "24px Arial"),
      );
      return {
        cells,
        lines,
        height: Math.max(82, ...lines.map((v) => v.length * 31 + 34)),
      };
    });
    const headerHeight = 230,
      tableHead = 76,
      totalHeight =
        headerHeight +
        tableHead +
        prepared.reduce((sum, row) => sum + row.height, 0) +
        70;
    canvas.width = width;
    canvas.height = totalHeight;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, totalHeight);
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 42px Arial";
    ctx.fillText("DAFTAR AGUNAN LUNAS", margin, 82);
    ctx.fillStyle = "#475569";
    ctx.font = "26px Arial";
    ctx.fillText(`${unitCode}  •  MKS: ${mksLabel}`, margin, 132);
    ctx.font = "22px Arial";
    ctx.fillText(
      `Tanggal: ${new Date().toLocaleDateString("id-ID")}`,
      margin,
      174,
    );
    let y = headerHeight;
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(margin, y, width - margin * 2, tableHead);
    const headers = ["NAMA DEBITUR", "JAMINAN UTAMA", "MORAL OBLIGASI"];
    let x = margin;
    headers.forEach((header, i) => {
      ctx.fillStyle = "#334155";
      ctx.font = "bold 21px Arial";
      ctx.fillText(header, x + 18, y + 46);
      x += colWidths[i];
    });
    y += tableHead;
    for (const row of prepared) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(margin, y, width - margin * 2, row.height);
      ctx.strokeStyle = "#cbd5e1";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(margin, y + row.height);
      ctx.lineTo(width - margin, y + row.height);
      ctx.stroke();
      let cx = margin;
      row.lines.forEach((lines, i) => {
        ctx.fillStyle = "#0f172a";
        ctx.font = "24px Arial";
        lines.forEach((line, li) =>
          ctx.fillText(line, cx + 18, y + 42 + li * 31),
        );
        cx += colWidths[i];
      });
      y += row.height;
    }
    ctx.fillStyle = "#64748b";
    ctx.font = "18px Arial";
    ctx.fillText(`Jumlah data: ${rows.length}`, margin, totalHeight - 28);
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("Gagal membuat gambar.")),
        "image/png",
      ),
    );
  }

  async function shareByMks(mksFilter) {
    try {
      const blob = await createMksImage(mksFilter);
      const mksLabel = getMksDisplayLabel(mksFilter);
      const fileSlug =
        mksFilter === BLANK_MKS_VALUE
          ? "Tanpa-MKS"
          : mksLabel.replace(/[^a-z0-9]+/gi, "-");
      const file = new File(
        [blob],
        `Agunan-Lunas-${unitCode}-${fileSlug}.png`,
        { type: "image/png" },
      );
      const caption = `Daftar Agunan Lunas ${unitCode} - ${mksLabel}`;
      if (navigator.canShare?.({ files: [file] }) && navigator.share) {
        await navigator.share({ files: [file], title: caption, text: caption });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = file.name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        window.open(
          `https://wa.me/?text=${encodeURIComponent(`${caption}. Gambar sudah diunduh, silakan lampirkan di WhatsApp.`)}`,
          "_blank",
          "noopener,noreferrer",
        );
        showToast(
          "Gambar daftar berhasil diunduh. Lampirkan gambar tersebut pada WhatsApp.",
        );
      }
      setShowShare(false);
    } catch (err) {
      if (err?.name !== "AbortError")
        notifyErr(err.message || "Gagal menyiapkan gambar WhatsApp.");
    }
  }

  function printOpname({ pemeriksa, jabatan, petugasId, tanggal }) {
    const selectedStaff = opnameOptions.find(
      (person) => person.id === petugasId,
    );
    if (!pemeriksa.trim() || !jabatan.trim() || !selectedStaff || !tanggal) {
      return notifyErr(
        "Lengkapi tanggal, nama dan jabatan pemeriksa serta pilih MKA/Admin.",
      );
    }

    const escapeHtml = (value) =>
      String(value ?? "-").replace(
        /[&<>"']/g,
        (char) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[char],
      );

    const unitLabel = namaUnitSurat(unitCode).toUpperCase();
    const dateObject = new Date(`${tanggal}T00:00:00`);
    const formattedDate = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    })
      .format(dateObject)
      .toUpperCase();

    const sortedRows = [...data].sort(compareNomorUrutDesc);

    const rows = sortedRows
      .map((item, index) => {
        const documentText = [item.jaminan_utama, item.moral_obligasi]
          .map((value) => String(value || "").trim())
          .filter(Boolean)
          .join(" / ");
        return `<tr>
        <td class="number">${index + 1}</td>
        <td>${escapeHtml(item.nama_debitur)}</td>
        <td class="account">${escapeHtml(item.nomor_rekening_pinjaman)}</td>
        <td class="document">${escapeHtml(documentText || "-")}</td>
      </tr>`;
      })
      .join("");

    const mkaTitle =
      selectedStaff.tipe === "MKA"
        ? `MKA ${namaPendekUnit(unitCode).toUpperCase()}`
        : "ADMIN UNIT";

    const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>Laporan Stock Opname Agunan Kredit Mikro - ${unitCode}</title>
<style>
  @page { size: A4 portrait; margin: 13mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 9pt; }
  .heading { text-align: center; line-height: 1.25; margin-bottom: 16px; }
  .heading h1 { font-size: 14pt; margin: 0 0 4px; font-weight: 700; }
  .heading .unit-mikro { font-size: 11pt; font-weight: 700; }
  .heading .branch, .heading .area, .heading .date { font-size: 10pt; margin-top: 2px; }
  .section-title { font-weight: 700; font-size: 10pt; margin: 13px 0 5px; }
  .section-dash { margin: 0 0 5px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5pt; }
  th, td { border: 1px solid #333; padding: 5px 6px; vertical-align: top; overflow-wrap: anywhere; }
  th { text-align: center; font-weight: 700; }
  .number { width: 6%; text-align: center; }
  .debtor { width: 25%; }
  .account { width: 22%; text-align: center; font-variant-numeric: tabular-nums; }
  .document { width: 47%; }
  .signature-title { font-weight: 700; margin-top: 22px; margin-bottom: 3px; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 25px; text-align: center; margin-top: 10px; page-break-inside: avoid; }
  .signature { min-height: 105px; }
  .signature .role { font-weight: 700; margin-top: 2px; }
  .signature .name { margin-top: 68px; font-weight: 700; text-decoration: underline; }
  .signature .position { margin-top: 3px; font-size: 8.5pt; }
  @media print { thead { display: table-header-group; } tr { page-break-inside: avoid; } }
</style>
</head>
<body>
  <header class="heading">
    <h1>LAPORAN STOCK OPNAME AGUNAN KREDIT MIKRO</h1>
    <div class="unit-mikro">UNIT MIKRO</div>
    <div class="branch">${escapeHtml(unitLabel)}</div>
    <div class="area">AREA JAMBI</div>
    <div class="date">${escapeHtml(formattedDate)}</div>
  </header>

  <div class="section-title">AGUNAN DI CABANG</div>
  <div class="section-dash">-</div>
  <div class="section-title">AGUNAN LUNAS</div>

  <table>
    <thead>
      <tr>
        <th class="number">NO</th>
        <th class="debtor">NAMA DEBITUR</th>
        <th class="account">NO REKENING</th>
        <th class="document">DOKUMEN</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="signature-title">DIPERIKSA OLEH:</div>
  <div class="signatures">
    <div class="signature">
      <div class="role">PETUGAS PEMERIKSA</div>
      <div class="name">${escapeHtml(pemeriksa)}</div>
      <div class="position">${escapeHtml(jabatan)}</div>
    </div>
    <div class="signature">
      <div class="role">${escapeHtml(mkaTitle)}</div>
      <div class="name">${escapeHtml(selectedStaff.nama)}</div>
      <div class="position">${escapeHtml(selectedStaff.jabatan || selectedStaff.tipe)}</div>
    </div>
  </div>
  <script>window.onload = () => setTimeout(() => { window.focus(); window.print(); }, 500);</script>
</body>
</html>`;

    const printWindow = window.open("", "_blank", "width=1000,height=800");
    if (!printWindow)
      return notifyErr("Izinkan pop-up browser untuk mencetak form opname.");
    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    setShowOpname(false);
  }

  function editSelected() {
    setModalItem(selected);
    setSelected(null);
    setShowForm(true);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Archive size={19} />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Agunan Lunas</h1>
              <p className="text-xs text-slate-500">
                {activeUnit?.name || unitCode} • Hanya Status PAID OFF (Lunas)
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowPreview(true)}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 sm:flex-none sm:text-sm"
            >
              <Table2 size={15} />
              Preview Tabel
            </button>
            <a
              href="/admin/agunan-lunas/history"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 sm:flex-none sm:text-sm"
            >
              <History size={15} />
              History Penyerahan
            </a>
            <button
              type="button"
              onClick={loadData}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 sm:text-sm"
            >
              <RefreshCw
                size={15}
                className={loading || refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Data belum dapat dimuat</p>
              <p>{error}</p>
              <button
                type="button"
                onClick={loadData}
                className="mt-1 font-semibold underline"
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}
        <section className="grid grid-cols-3 gap-2 sm:gap-3">
          {[
            ["Total Debitur (Lunas)", summary.total],
            ["KUR", summary.kur],
            ["KUM", summary.kum],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border border-slate-200 bg-white p-3 sm:rounded-2xl sm:p-4"
            >
              <p className="text-[11px] text-slate-500 sm:text-xs">{label}</p>
              <p className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">
                {value}
              </p>
            </div>
          ))}
        </section>
        {isAdmin && (
          <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Kelola Data
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                <button
                  type="button"
                  onClick={downloadTemplate}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-3 text-xs font-semibold text-blue-800 sm:px-4 sm:text-sm"
                >
                  <FileDown size={15} />
                  Template Import
                </button>
                <label
                  className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 sm:px-4 sm:text-sm ${parsing ? "pointer-events-none opacity-60" : ""}`}
                >
                  {parsing ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Upload size={15} />
                  )}
                  <span>{parsing ? "Membaca file..." : "Impor Excel"}</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls"
                    className="hidden"
                    disabled={parsing || importProgress.running}
                    onChange={handleImportFile}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setModalItem(null);
                    setShowForm(true);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-3 text-xs font-semibold text-white sm:px-4 sm:text-sm"
                >
                  <Plus size={15} />
                  Tambah Manual
                </button>
                <button
                  type="button"
                  onClick={exportExcel}
                  disabled={exporting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 disabled:opacity-60 sm:px-4 sm:text-sm"
                >
                  {exporting ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Download size={15} />
                  )}
                  Unduh Excel Lengkap
                </button>
                <button
                  type="button"
                  onClick={() => setShowBundelExport(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 sm:px-4 sm:text-sm"
                >
                  <Download size={15} />
                  Unduh per Bundel
                </button>
                <button
                  type="button"
                  onClick={exportLaporanBulanan}
                  disabled={unduhBulanan}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-xs font-semibold text-emerald-800 disabled:opacity-60 sm:px-4 sm:text-sm"
                >
                  {unduhBulanan ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <FileSpreadsheet size={15} />
                  )}
                  Unduh Laporan Bulanan
                </button>
                <button
                  type="button"
                  onClick={() => setShowShare(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-green-200 px-3 py-3 text-xs font-semibold text-green-700 sm:px-4 sm:text-sm"
                >
                  <MessageCircle size={15} />
                  Kirim WA per MKS
                </button>
                <button
                  type="button"
                  onClick={() => setShowOpname(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-700 sm:px-4 sm:text-sm"
                >
                  <ClipboardList size={15} />
                  Proses Opname
                </button>
              </div>
            </div>
          </section>
        )}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Daftar Agunan Lunas (PAID OFF)
              </h2>
            </div>
            <form
              onSubmit={submitNameSearch}
              className="flex w-full gap-2 sm:max-w-md"
            >
              <div className="relative min-w-0 flex-1">
                <Search
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari berdasarkan nama debitur..."
                  aria-label="Cari berdasarkan nama debitur"
                  className="w-full rounded-xl border border-slate-200 py-3 pl-9 pr-3 text-sm outline-none focus:border-slate-400"
                />
              </div>
              <button
                type="submit"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white sm:text-sm"
              >
                <Search size={15} />
                Cari Nama
              </button>
              {search && (
                <button
                  type="button"
                  onClick={clearNameSearch}
                  className="rounded-xl border border-slate-200 px-3 py-3 text-xs font-semibold text-slate-600"
                >
                  Reset
                </button>
              )}
            </form>
          </div>
          {loading ? (
            <div className="grid grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <CardSkeleton key={i} />
              ))}
            </div>
          ) : filteredData.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <FileSpreadsheet size={30} className="mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-slate-700">
                {search
                  ? "Nama debitur tidak ditemukan"
                  : "Tidak ada data PAID OFF"}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {search
                  ? "Coba periksa ejaan nama atau gunakan kata kunci lain."
                  : "Belum ada data Agunan Lunas berstatus PAID OFF untuk unit ini."}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 p-3 sm:p-4 lg:grid-cols-2">
                {visibleData.map((item) => (
                  <AgunanCard
                    key={item.id}
                    item={item}
                    onSelect={setSelected}
                  />
                ))}
              </div>
              {visibleData.length < filteredData.length && (
                <div className="flex justify-center px-4 pb-4">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                    className="rounded-xl border border-slate-200 px-5 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
                  >
                    Tampilkan{" "}
                    {Math.min(
                      PAGE_SIZE,
                      filteredData.length - visibleData.length,
                    )}{" "}
                    data lagi
                  </button>
                </div>
              )}
            </>
          )}
          <div className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
            Menampilkan {visibleData.length} dari {filteredData.length}
            {search ? ` hasil pencarian (total ${data.length})` : ""} data (PAID
            OFF)
          </div>
        </section>
      </main>
      {showPreview && (
        <TablePreviewModal
          unit={activeUnit?.name || unitCode}
          rows={sortedAllData}
          onClose={() => setShowPreview(false)}
          onSelectItem={(item) => setSelected(item)}
        />
      )}
      {showBundelExport && (
        <BundelExportModal
          unit={activeUnit?.name || unitCode}
          options={bundelOptions}
          data={data}
          onClose={() => setShowBundelExport(false)}
          onExportExcel={exportByBundel}
          onPrintPdf={printBundelPdf}
        />
      )}
      {selected && (
        <DetailModal
          item={selected}
          isAdmin={isAdmin}
          onClose={() => setSelected(null)}
          onEdit={editSelected}
          onDelete={requestDelete}
          onProcess={processPenyerahan}
          onPindah={pindahkanKePinjamanLain}
          pindahBusy={pindahBusy}
          onAgunanDipindah={async (pesan) => {
            showToast(pesan);
            const id = selected.id;
            await loadData();
            const baru = (cacheRef.current[unitCode] || []).find((r) => r.id === id);
            setSelected(baru || null);
          }}
        />
      )}
      {showForm && isAdmin && (
        <FormModal
          item={modalItem}
          unit={unitCode}
          mksOptions={mksOptions}
          onClose={() => {
            setShowForm(false);
            setModalItem(null);
          }}
          onSave={saveData}
          onInvalid={notifyErr}
          saving={saving}
        />
      )}
      {showShare && (
        <ShareModal
          unit={unitCode}
          options={shareMksOptions}
          data={data}
          onClose={() => setShowShare(false)}
          onShare={shareByMks}
        />
      )}
      {showOpname && (
        <OpnameModal
          unit={unitCode}
          staffOptions={opnameOptions}
          onClose={() => setShowOpname(false)}
          onPrint={printOpname}
        />
      )}
      <ImportPreviewModal
        preview={importPreview}
        progress={importProgress}
        onConfirm={runImport}
        onClose={closeImportPreview}
        perbarui={perbaruiImpor}
        setPerbarui={setPerbaruiImpor}
      />
      <ConfirmModal
        state={confirmState}
        onCancel={() => setConfirmState(null)}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
